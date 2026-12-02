/**
 * Grupos de documentos comunes a todos los expedientes: CRUD (ts-rest) +
 * descargas en ZIP por expediente (rutas nativas Fastify, streaming).
 *
 * El ZIP no puede delegarse a Nginx (X-Accel sirve un archivo existente):
 * se arma al vuelo leyendo cada archivo por stream (dos pasadas: CRC y
 * envío), sin juntar los PDF en memoria.
 */
import { Readable } from "node:stream";
import { gruposDocumentosContract } from "@pis/contracts";
import { db, expedientes, gruposDocumentos } from "@pis/db";
import { nombreArchivoSeguro, nombresEntradasZip, nombreZipGrupo } from "@pis/domain";
import { initServer } from "@ts-rest/fastify";
import { asc, eq } from "drizzle-orm";
import type { FastifyInstance, FastifyReply } from "fastify";
import { autorizar, denegado } from "../../infra/auth/autorizacion.js";
import {
  errorEnvelope,
  PATRON_UUID,
  respuestaErrorConConflicto,
} from "../../infra/http/errores.js";
import { OPCIONES_TS_REST } from "../../infra/http/manejador-errores.js";
import { LocalStorageService } from "../../infra/storage/local-storage.service.js";
import { type EntradaZipStream, prepararZip } from "../../infra/zip/zip-stream.js";
import { requireAuth } from "../../middleware/require-auth.js";
import {
  type ArchivoMiembro,
  catalogoElegibles,
  grupoPorId,
  itemsDeGrupos,
  leerCopiaBd,
  listarGrupos,
  resolverArchivos,
} from "./grupos-documentos.repository.js";
import { ActualizarGrupoUseCase } from "./use-cases/actualizar-grupo/actualizar-grupo.use-case.js";
import { CrearGrupoUseCase } from "./use-cases/crear-grupo/crear-grupo.use-case.js";
import { EliminarGrupoUseCase } from "./use-cases/eliminar-grupo/eliminar-grupo.use-case.js";

const s = initServer();
const storage = new LocalStorageService();

/** Ver y descargar: quien ve los documentos del expediente. Editar: el área (E1). */
const PERMISO_VER = { permiso: ["documentos", "ver"] as [string, string] };
const PERMISO_EDITAR = { permiso: ["expedientes", "editar"] as [string, string] };

const ACTOR_DESCONOCIDO = { id: "", dni: "desconocido" };

export function registerGruposDocumentosRoutes(app: FastifyInstance): void {
  const router = s.router(gruposDocumentosContract, {
    listarGrupos: async ({ request }) => {
      const a = await autorizar(request.actor, PERMISO_VER);
      if (!a.ok) return denegado(a);
      return { status: 200 as const, body: { items: await listarGrupos(db) } };
    },
    catalogoGrupos: async ({ request }) => {
      const a = await autorizar(request.actor, PERMISO_EDITAR);
      if (!a.ok) return denegado(a);
      return { status: 200 as const, body: { items: await catalogoElegibles(db) } };
    },
    crearGrupo: async ({ body, request }) => {
      const a = await autorizar(request.actor, PERMISO_EDITAR);
      if (!a.ok) return denegado(a);
      const r = await new CrearGrupoUseCase().execute({
        nombre: body.nombre,
        documentos: body.documentos,
        actor: request.actor ?? ACTOR_DESCONOCIDO,
      });
      if (!r.ok) return respuestaErrorConConflicto(r.error);
      return { status: 201 as const, body: await grupoDTO(r.value.id) };
    },
    actualizarGrupo: async ({ params, body, request }) => {
      const a = await autorizar(request.actor, PERMISO_EDITAR);
      if (!a.ok) return denegado(a);
      const r = await new ActualizarGrupoUseCase().execute({
        grupoId: params.grupoId,
        nombre: body.nombre,
        documentos: body.documentos,
      });
      if (!r.ok) return respuestaErrorConConflicto(r.error);
      return { status: 200 as const, body: await grupoDTO(r.value.id) };
    },
    eliminarGrupo: async ({ params, request }) => {
      const a = await autorizar(request.actor, PERMISO_EDITAR);
      if (!a.ok) return denegado(a);
      const r = await new EliminarGrupoUseCase().execute({ grupoId: params.grupoId });
      if (!r.ok) return respuestaErrorConConflicto(r.error);
      return { status: 200 as const, body: r.value };
    },
  });
  void app.register(async (scoped) => {
    scoped.addHook("preHandler", requireAuth);
    await scoped.register(s.plugin(router), OPCIONES_TS_REST);
  });

  /** GET …/grupos-documentos/descargar → un ZIP con una carpeta por grupo. */
  app.get<{ Params: { id: string } }>(
    "/api/expedientes/:id/grupos-documentos/descargar",
    { preHandler: async (req, reply) => requireAuth(req, reply) },
    async (req, reply) => {
      if (!PATRON_UUID.test(req.params.id)) {
        await reply.status(404).send(errorEnvelope("NO_ENCONTRADO", "Expediente no encontrado"));
        return;
      }
      const a = await autorizar(req.actor, { ...PERMISO_VER, expedienteId: req.params.id });
      if (!a.ok) {
        await reply.status(a.status).send(a.body);
        return;
      }
      const codigo = await codigoDe(req.params.id);
      if (!codigo) {
        await reply.status(404).send(errorEnvelope("NO_ENCONTRADO", "Expediente no encontrado"));
        return;
      }
      const grupos = await db
        .select({ id: gruposDocumentos.id, nombre: gruposDocumentos.nombre })
        .from(gruposDocumentos)
        .orderBy(asc(gruposDocumentos.createdAt));
      if (grupos.length === 0) {
        await reply
          .status(404)
          .send(errorEnvelope("NO_ENCONTRADO", "Aún no hay grupos de documentos"));
        return;
      }
      await enviarZip(reply, req.params.id, codigo, grupos, {
        carpetas: true,
        nombreZip: nombreZipGrupo(codigo, "Grupos de documentos"),
      });
    },
  );

  /** GET …/grupos-documentos/:grupoId/descargar → ZIP del grupo. */
  app.get<{ Params: { id: string; grupoId: string } }>(
    "/api/expedientes/:id/grupos-documentos/:grupoId/descargar",
    { preHandler: async (req, reply) => requireAuth(req, reply) },
    async (req, reply) => {
      if (!PATRON_UUID.test(req.params.id) || !PATRON_UUID.test(req.params.grupoId)) {
        await reply.status(404).send(errorEnvelope("NO_ENCONTRADO", "Grupo no encontrado"));
        return;
      }
      const a = await autorizar(req.actor, { ...PERMISO_VER, expedienteId: req.params.id });
      if (!a.ok) {
        await reply.status(a.status).send(a.body);
        return;
      }
      const [codigo, grupo] = await Promise.all([
        codigoDe(req.params.id),
        grupoPorId(db, req.params.grupoId),
      ]);
      if (!codigo || !grupo) {
        await reply.status(404).send(errorEnvelope("NO_ENCONTRADO", "Grupo no encontrado"));
        return;
      }
      await enviarZip(reply, req.params.id, codigo, [grupo], {
        carpetas: false,
        nombreZip: nombreZipGrupo(codigo, grupo.nombre),
      });
    },
  );
}

async function grupoDTO(grupoId: string) {
  const grupos = await listarGrupos(db);
  const g = grupos.find((x) => x.id === grupoId);
  if (!g) throw new Error("Grupo recién guardado no encontrado");
  return g;
}

async function codigoDe(expedienteId: string): Promise<string | null> {
  const [exp] = await db
    .select({ codigo: expedientes.codigo })
    .from(expedientes)
    .where(eq(expedientes.id, expedienteId))
    .limit(1);
  return exp?.codigo ?? null;
}

/** Fuente legible para el LEEME. */
const ETIQUETA_FUENTE = { CARGADO: "documento cargado", GENERADO: "formato generado" } as const;

/** Stream desde el volumen o, si no está ahí, desde la copia en la BD (por trozos). */
async function abrible(archivo: ArchivoMiembro): Promise<EntradaZipStream["abrir"] | null> {
  if (await storage.existe(archivo.ruta)) {
    return async function* () {
      const a = await storage.abrir(archivo.ruta);
      if (!a) throw new Error(`Archivo no disponible: ${archivo.ruta}`);
      yield* a.stream;
    };
  }
  return archivo.tieneCopiaBd ? () => leerCopiaBd(db, archivo.fuente, archivo.id) : null;
}

/** Evita carpetas repetidas tras limpiar caracteres reservados («a/b» y «a-b»). */
function carpetasUnicas(nombres: readonly string[]): string[] {
  const usadas = new Set<string>();
  return nombres.map((n) => {
    const base = nombreArchivoSeguro(n) || "Grupo";
    let carpeta = base;
    for (let i = 2; usadas.has(carpeta.toLowerCase()); i++) carpeta = `${base} (${i})`;
    usadas.add(carpeta.toLowerCase());
    return carpeta;
  });
}

async function enviarZip(
  reply: FastifyReply,
  expedienteId: string,
  codigo: string,
  grupos: ReadonlyArray<{ id: string; nombre: string }>,
  opciones: { carpetas: boolean; nombreZip: string },
): Promise<void> {
  const items = await itemsDeGrupos(
    db,
    grupos.map((g) => g.id),
  );
  const archivos = await resolverArchivos(db, expedienteId, codigo, items);
  const carpetas = carpetasUnicas(grupos.map((g) => g.nombre));
  const entradas: EntradaZipStream[] = [];
  const faltantes: string[] = [];

  for (const [gi, grupo] of grupos.entries()) {
    const disponibles: Array<{ archivo: ArchivoMiembro; abrir: EntradaZipStream["abrir"] }> = [];
    for (const [i, item] of items.entries()) {
      if (item.grupoId !== grupo.id) continue;
      const previos = disponibles.length;
      for (const archivo of archivos[i] ?? []) {
        const abrir = await abrible(archivo);
        if (abrir) disponibles.push({ archivo, abrir });
      }
      if (disponibles.length === previos)
        faltantes.push(`- ${grupo.nombre}: ${item.tipo} (${ETIQUETA_FUENTE[item.fuente]})`);
    }
    const nombres = nombresEntradasZip(disponibles.map((d) => d.archivo.nombre));
    const prefijo = opciones.carpetas ? `${carpetas[gi]}/` : "";
    for (const [i, d] of disponibles.entries()) {
      entradas.push({ nombre: `${prefijo}${nombres[i]}`, abrir: d.abrir });
    }
  }

  if (entradas.length === 0) {
    await reply
      .status(404)
      .send(errorEnvelope("NO_ENCONTRADO", `${codigo} no tiene documentos de ese grupo todavía`));
    return;
  }
  if (faltantes.length > 0) {
    const texto = new TextEncoder().encode(
      [
        `Expediente ${codigo}`,
        "",
        "Documentos del grupo que no estaban disponibles al momento de la descarga",
        "(aún no se cargaron o no se generaron):",
        "",
        ...faltantes,
        "",
      ].join("\r\n"),
    );
    entradas.push({ nombre: "LEEME - documentos faltantes.txt", abrir: () => [texto] });
  }

  const zip = await prepararZip(entradas, new Date());
  if (!zip) {
    await reply
      .status(400)
      .send(
        errorEnvelope(
          "VALIDACION_FALLIDA",
          "El grupo supera el tamaño máximo descargable (4 GB). Divídalo en grupos más pequeños.",
        ),
      );
    return;
  }
  const ascii = opciones.nombreZip
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9._ -]/g, "_");
  await reply
    .header("Content-Type", "application/zip")
    .header("Content-Length", String(zip.bytes))
    .header(
      "Content-Disposition",
      `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(opciones.nombreZip)}`,
    )
    .header("Cache-Control", "private, no-store")
    .status(200)
    .send(Readable.from(zip.stream()));
}
