import { db, documentos, documentosGenerados, expedientes, usuarios } from "@pis/db";
import {
  aplicarMayusculas,
  type DocumentoRenderizado,
  DomainError,
  type EtapaPlantilla,
  esDocumentoTesista,
  fail,
  mayusculasDeFormato,
  ok,
  type Result,
  renderizarPlantilla,
  resolverNombreArchivo,
  resolverSubcarpetaEtapa,
  VERSION_PLANTILLAS,
} from "@pis/domain";
import { and, desc, eq, sql } from "drizzle-orm";
import { DrizzleUnitOfWork } from "../../../../infra/db/unit-of-work.js";
import { etiquetasDeDocx } from "../../../../infra/docx/analizar-plantilla.js";
import { convertirDocxAPdf } from "../../../../infra/docx/docx-to-pdf.js";
import { procesarDocxBuffer } from "../../../../infra/docx/render-docx.js";
import { type MetaPdf, renderizarPdf } from "../../../../infra/pdf/render-documento.js";
import type { AlmacenamientoPort } from "../../../../infra/storage/almacenamiento.port.js";
import { LocalStorageService } from "../../../../infra/storage/local-storage.service.js";
import { appendAuditoria } from "../../../expedientes/expedientes.auditoria.js";
import { archivoDeNombre, tipoFormatoCanonico } from "../../../formatos/catalogo-formatos.js";
import {
  mayusculasPorFormato,
  resolverPlantillaDocx,
} from "../../../formatos/formatos.repository.js";
import { tiposVinculados } from "../../../numeracion/numeracion.repository.js";
import {
  autoridadesCompletas,
  cambiosAGuardar,
  datosDelFormato,
  descartarOverridesNumeracion,
  normalizarOverrides,
  prepararGeneracion,
} from "../../preparar-generacion.js";

export interface Actor {
  id: string;
  dni: string;
  /** Único que cambia los datos personales de los participantes. */
  esAdmin?: boolean;
}

export interface FormatoGenerado {
  id: string;
  tipo: string;
  nombre: string;
  version: number;
  pendientes: string[];
}

/**
 * "INSERTAR DATOS EN DOCUMENTOS" (HU-0016/0017/0018/0020/0030, legacy
 * `insertarDatosEnDocumento`): genera los formatos de la etapa con los datos
 * vigentes del expediente. Los campos sin dato quedan resaltados y se
 * informan como pendientes (semáforo amarillo de la tarjeta documental).
 */
export class GenerarDocumentosUseCase {
  constructor(
    private readonly storage: AlmacenamientoPort = new LocalStorageService(),
    private readonly renderer: (
      doc: DocumentoRenderizado,
      meta: MetaPdf,
    ) => Promise<Uint8Array> = renderizarPdf,
    /** DOCX → PDF (Gotenberg) para los formatos agregados por el área. */
    private readonly convertir: (
      docx: Buffer,
      nombre: string,
    ) => Promise<Buffer> = convertirDocxAPdf,
  ) {}

  async execute(
    expedienteId: string,
    etapa: EtapaPlantilla,
    actor: Actor,
    ahoraUopciones?:
      | Date
      | { tipo?: string | undefined; overrides?: Record<string, string> | undefined }
      | undefined,
    opciones?:
      | { tipo?: string | undefined; overrides?: Record<string, string> | undefined }
      | undefined,
  ): Promise<Result<{ generados: FormatoGenerado[] }, DomainError>> {
    const ahora = ahoraUopciones instanceof Date ? ahoraUopciones : new Date();
    const opts = ahoraUopciones instanceof Date ? opciones : ahoraUopciones;
    const preparada = await prepararGeneracion(expedienteId, etapa, ahora, opts?.tipo);
    if (!preparada.ok) return preparada;
    const { detalle, numTesistas, datosBase, padron, items } = preparada.value;
    const vinculados = opts?.overrides ? await tiposVinculados(expedienteId) : new Set<string>();
    const pedidos = descartarOverridesNumeracion(opts?.overrides ?? {}, vinculados);
    const escritos = normalizarOverrides(pedidos, datosBase.ANIO ?? "");

    // Versión activa de «Gestión de formatos» o, si no hay, la plantilla base.
    const conPlantilla = await Promise.all(
      items.map(async (item) => {
        const resuelta = await resolverPlantillaDocx(item.tipo, item.etapaBase, numTesistas);
        return { item, resuelta, etiquetas: resuelta ? etiquetasDeDocx(resuelta.buffer) : [] };
      }),
    );
    // Una autoridad corregida por partes también cambia su nombre completo.
    const etiquetasUsadas = new Set(conPlantilla.flatMap((c) => c.etiquetas));
    const autoridades = autoridadesCompletas(escritos, datosBase, etiquetasUsadas);
    Object.assign(escritos, autoridades);
    // El texto del PDF de respaldo nombra a cada persona con su propia etiqueta.
    const datosTexto = { ...datosBase, ...escritos };

    // Presentación elegida en «Gestión de formatos» (solo mayúsculas o no, por etiqueta).
    const mayusculas = await mayusculasPorFormato(numTesistas);

    // Render fuera de la transacción (CPU); la escritura va en un COMMIT.
    const renderizados = (
      await Promise.all(
        conPlantilla.map(async ({ item: p, resuelta, etiquetas }) => {
          const plantillaDocx = resuelta?.buffer ?? null;
          const canon = tipoFormatoCanonico(p.tipo, numTesistas);
          const eleccion = mayusculasDeFormato(canon, mayusculas.get(canon));
          let bytesDocx: Buffer | null = null;
          let pendientesDocx: string[] = [];
          if (plantillaDocx) {
            const datos = datosDelFormato(
              p.tipo,
              etiquetas,
              datosBase,
              padron,
              escritos,
              opts?.tipo,
            );
            const res = procesarDocxBuffer(plantillaDocx, aplicarMayusculas(datos, eleccion));
            bytesDocx = res.buffer;
            pendientesDocx = res.pendientes;
          }
          const versionPlantilla = resuelta?.versionPlantilla ?? VERSION_PLANTILLAS;

          let bytesPdf: Buffer | null = null;
          let pendientes = plantillaDocx ? pendientesDocx : [];

          // Fidelidad máxima: si hay DOCX rellenado, convertirlo a PDF con Gotenberg
          if (bytesDocx) {
            try {
              bytesPdf = await this.convertir(bytesDocx, `${p.tipo}.docx`);
            } catch (err) {
              console.error(
                `[GenerarDocumentosUseCase] No se pudo convertir ${p.tipo} a PDF con Gotenberg:`,
                err,
              );
              if (p.plantilla) {
                const doc = renderizarPlantilla(
                  p.plantilla,
                  aplicarMayusculas(datosTexto, eleccion),
                );
                const pdf = await this.renderer(doc, {
                  codigo: detalle.codigo,
                  versionPlantilla,
                  generadoEn: ahora,
                });
                bytesPdf = Buffer.from(pdf);
                if (!plantillaDocx) pendientes = [...doc.pendientes];
              }
            }
          } else if (p.plantilla) {
            const doc = renderizarPlantilla(p.plantilla, aplicarMayusculas(datosTexto, eleccion));
            const pdf = await this.renderer(doc, {
              codigo: detalle.codigo,
              versionPlantilla,
              generadoEn: ahora,
            });
            bytesPdf = Buffer.from(pdf);
            pendientes = [...doc.pendientes];
          }

          if (!bytesDocx && !bytesPdf) return null;

          return {
            item: p,
            versionPlantilla,
            bytesDocx,
            bytesPdf,
            pendientes,
          };
        }),
      )
    ).filter((x): x is NonNullable<typeof x> => x !== null);

    const uow = new DrizzleUnitOfWork(db);
    // Archivos escritos en esta transacción (se borran si hay rollback) y
    // borradores reemplazados (se borran solo tras el commit).
    const rutasGuardadas: string[] = [];
    const rutasDescartadas: string[] = [];
    const borrar = async (rutas: string[]) => {
      for (const ruta of rutas) await this.storage.delete?.(ruta)?.catch(() => undefined);
    };
    const r = await uow.run(async (tx) => {
      if (opts?.overrides) {
        const cambios = cambiosAGuardar(
          { ...pedidos, ...autoridades },
          {
            tipo: opts.tipo,
            esAdmin: actor.esAdmin,
            vinculados,
          },
        );
        const deDocumentos = { ...cambios.numeros, ...cambios.fechas };
        if (Object.keys(cambios.expediente).length > 0) {
          await tx
            .update(expedientes)
            .set({ ...cambios.expediente, updatedAt: ahora })
            .where(eq(expedientes.id, expedienteId));
        }
        if (Object.keys(deDocumentos).length > 0) {
          const [fila] = await tx
            .select({ metadata: expedientes.metadata })
            .from(expedientes)
            .where(eq(expedientes.id, expedienteId))
            .for("update");
          const meta = (fila?.metadata as Record<string, unknown> | null) ?? {};
          const previos = (meta.fechasDocumentos as Record<string, unknown> | null) ?? {};
          await tx
            .update(expedientes)
            .set({ metadata: { ...meta, fechasDocumentos: { ...previos, ...deDocumentos } } })
            .where(eq(expedientes.id, expedienteId));
        }
        if (Object.keys(cambios.participante1).length > 0 && detalle.participante1?.id) {
          await tx
            .update(usuarios)
            .set(cambios.participante1)
            .where(eq(usuarios.id, detalle.participante1.id));
        }
        if (Object.keys(cambios.participante2).length > 0 && detalle.participante2?.id) {
          await tx
            .update(usuarios)
            .set(cambios.participante2)
            .where(eq(usuarios.id, detalle.participante2.id));
        }
      }

      const generados: FormatoGenerado[] = [];
      for (const {
        item: plantilla,
        versionPlantilla,
        bytesDocx,
        bytesPdf,
        pendientes,
      } of renderizados) {
        const previo = await tx
          .select({
            id: documentosGenerados.id,
            version: documentosGenerados.version,
            ruta: documentosGenerados.ruta,
          })
          .from(documentosGenerados)
          .where(
            and(
              eq(documentosGenerados.expedienteId, expedienteId),
              eq(documentosGenerados.tipo, plantilla.tipo),
            ),
          )
          .limit(1);
        const version = (previo[0]?.version ?? 0) + 1;

        // 1. Guardar formato editable en documentos_generados
        const bytesGenerado = bytesDocx ?? bytesPdf;
        if (!bytesGenerado) continue;
        const extGenerado = bytesDocx ? "docx" : "pdf";
        // El borrador anterior se reemplaza; su archivo se borra tras el commit.
        if (previo[0]?.ruta) rutasDescartadas.push(previo[0].ruta);
        const { ruta, sha256 } = await this.storage.save(
          expedienteId,
          `${plantilla.tipo}_v${version}.${extGenerado}`,
          bytesGenerado,
          "generados",
        );
        rutasGuardadas.push(ruta);
        const valores = {
          etapa: plantilla.etapa,
          ruta,
          sha256,
          version,
          versionPlantilla,
          pendientes,
          archivoContenido: bytesGenerado,
          tamanoBytes: bytesGenerado.length,
          createdAt: ahora,
        };
        let id: string;
        if (previo[0]) {
          await tx
            .update(documentosGenerados)
            .set(valores)
            .where(eq(documentosGenerados.id, previo[0].id));
          id = previo[0].id;
        } else {
          const ins = await tx
            .insert(documentosGenerados)
            .values({ expedienteId, tipo: plantilla.tipo, ...valores })
            .returning({ id: documentosGenerados.id });
          if (!ins[0]) return fail(new DomainError("VALIDACION_FALLIDA", "No se pudo guardar"));
          id = ins[0].id;
        }

        // 2. Auto-subir y adjuntar el PDF oficial generado directamente al checklist
        // SOLO para documentos institucionales emitidos por la facultad/jurado.
        // NUNCA sobreescribir ni eliminar los documentos entregados formalmente por el tesista.
        if (!esDocumentoTesista(plantilla.tipo) && bytesPdf) {
          // Nueva versión en `documentos`: las anteriores se conservan (custodia).
          // Mismo lock que la carga web para no duplicar versiones del tipo.
          await tx.execute(
            sql`select pg_advisory_xact_lock(hashtextextended(${`${expedienteId}:${plantilla.tipo}`}, 0))`,
          );
          const [ultimoDoc] = await tx
            .select({ version: documentos.version })
            .from(documentos)
            .where(
              and(eq(documentos.expedienteId, expedienteId), eq(documentos.tipo, plantilla.tipo)),
            )
            .orderBy(desc(documentos.version))
            .limit(1);
          const versionDoc = (ultimoDoc?.version ?? 0) + 1;
          const pdfGuardado = await this.storage.save(
            expedienteId,
            `${plantilla.tipo}_v${versionDoc}.pdf`,
            bytesPdf,
          );
          rutasGuardadas.push(pdfGuardado.ruta);

          await tx.insert(documentos).values({
            expedienteId,
            tipo: plantilla.tipo,
            etapa: plantilla.etapa,
            ruta: pdfGuardado.ruta,
            version: versionDoc,
            sha256: pdfGuardado.sha256,
            estado: "CARGADO",
            origen: "SISTEMA",
            driveSyncEstado:
              process.env.GOOGLE_DRIVE_ENABLED === "true" ? "PENDIENTE" : "NO_APLICA",
            archivoContenido: bytesPdf,
            tamanoBytes: bytesPdf.length,
            createdAt: ahora,
          });
        }

        generados.push({
          id,
          tipo: plantilla.tipo,
          nombre: plantilla.nombre,
          version,
          pendientes,
        });
      }
      await tx
        .update(expedientes)
        .set({ updatedAt: ahora })
        .where(eq(expedientes.id, expedienteId));

      const conPendientes = generados.filter((g) => g.pendientes.length > 0).length;
      await appendAuditoria(tx, {
        expedienteId,
        actorId: actor.id,
        actorDni: actor.dni,
        estadoAnterior: detalle.estado,
        estadoNuevo: detalle.estado,
        detalle: `Inserción de datos en documentos ${etapa}: ${generados.length} formato(s), ${conPendientes} con campos pendientes`,
      });
      return ok({ generados });
    });
    await borrar(r.ok ? rutasDescartadas : rutasGuardadas);

    if (r.ok && process.env.GOOGLE_DRIVE_ENABLED === "true") {
      try {
        const { getBoss } = await import("../../../../infra/jobs/pg-boss.client.js");
        const { COLAS } = await import("../../../../infra/jobs/colas.js");
        const boss = await getBoss();
        const subcarpeta = resolverSubcarpetaEtapa(etapa);

        const conDocx = new Set(
          renderizados.filter((x) => x.bytesDocx !== null).map((x) => x.item.tipo),
        );
        const agregados = new Set(
          renderizados.filter((x) => x.item.plantilla === null).map((x) => x.item.tipo),
        );
        for (const gen of r.value.generados) {
          const ext = conDocx.has(gen.tipo) ? "docx" : "pdf";
          const nombreArchivo = agregados.has(gen.tipo)
            ? archivoDeNombre(gen.nombre).replace(/\.docx$/, `.${ext}`)
            : resolverNombreArchivo(gen.tipo, numTesistas, ext);
          await boss.send(
            COLAS.SYNC_DRIVE_INSTITUCIONAL,
            {
              documentoGeneradoId: gen.id,
              expedienteId,
              subcarpeta,
              nombreArchivo,
            },
            { retryLimit: 5, retryDelay: 10, retryBackoff: true },
          );
        }
      } catch (err) {
        console.error("[GenerarDocumentosUseCase] no se pudo encolar sync drive", err);
      }
    }

    return r;
  }
}
