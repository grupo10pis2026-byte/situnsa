import type { ActualizarDatosInput } from "@pis/contracts";
import { db, expedientes, usuarios } from "@pis/db";
import {
  DomainError,
  fail,
  fechaIso,
  horaLimpia,
  modalidadACanon,
  normalizarAdministrativo,
  ok,
  type Result,
} from "@pis/domain";
import { and, eq, ne, sql } from "drizzle-orm";
import { DrizzleUnitOfWork } from "../../../../infra/db/unit-of-work.js";
import { catalogoProgramas } from "../../../catalogos/programas.repository.js";
import { GenerarDocumentosUseCase } from "../../../documentos/use-cases/generar-documentos/generar-documentos.use-case.js";
import { tiposVinculados } from "../../../numeracion/numeracion.repository.js";
import {
  avanzarAutomaticamente,
  type CierreSubetapa,
  notificarCierres,
} from "../../../seguimiento/avance.js";
import { appendAuditoria } from "../../expedientes.auditoria.js";
import { type DetalleRow, getDetalleById } from "../../expedientes.repository.js";

export interface Actor {
  id: string;
  dni: string;
  rol?: string;
  /** Rol RBAC ADMIN_SISTEMA: único que modifica datos personales de los participantes. */
  esAdmin?: boolean;
}

const CAMPOS_EXPEDIENTE = [
  "titulo",
  "titulo02",
  "programa",
  "nroDecreto",
  "recomendacion",
  "presidente",
  "secretario",
  "coAsesor",
  "asesorNombre",
  "fechaApertura",
  "fechaPresentacion",
  "nroOficio",
  "integrante",
  "presidenteE2",
  "secretarioE2",
  "vocalE2",
  "suplenteE2",
  "decanal",
  "fechaSustentacion",
  "horaSustentacion",
  "lugarSustentacion",
  "modalidadVirtual",
  "modalidad02",
  "modalidadFinal",
] as const;

export const CAMPOS_FECHAS_DOCUMENTOS = [
  "fechaSolicitud",
  "fechaCircular",
  "fechaDecanal",
  "fechaDictamen",
  "fechaConformidad",
  "fechaImpresion",
  "fechaPublicacion",
  "fechaObservacionesBorrador",
  "fechaSimilitud",
  "fechaInvitacionPublica",
  "fechaOficioOti",
  "fechaOficioUgi",
  "fechaNombramientoJurados",
  "fechaDecreto",
  "fechaObservacion",
] as const;

/** Números que asigna cada oficina a sus documentos; se guardan junto a las fechas. */
export const CAMPOS_NUMEROS_DOCUMENTOS = [
  "numeroActa",
  "constanciaNum",
  "informeSaNum",
  "informeSimilitudNum",
  "oficioOti",
  "oficioUgi",
] as const;

/** Fechas y números de documentos presentes en el patch (vacío = borrar). */
export function patchDatosDocumentos(input: ActualizarDatosInput): Record<string, string | null> {
  const patch: Record<string, string | null> = {};
  for (const k of CAMPOS_FECHAS_DOCUMENTOS) {
    const v = input[k];
    if (v !== undefined) patch[k] = fechaIso(v) || v.trim() || null;
  }
  for (const k of CAMPOS_NUMEROS_DOCUMENTOS) {
    const v = input[k];
    if (v !== undefined) patch[k] = v.trim() || null;
  }
  return patch;
}

const CAMPOS_PERSONA = [
  ["Nombres", "nombres"],
  ["ApellidoPaterno", "apellidoPaterno"],
  ["ApellidoMaterno", "apellidoMaterno"],
  ["Dni", "dni"],
  ["Email", "email"],
  ["Telefono", "telefono"],
  ["Cui", "cui"],
  ["Nacionalidad", "nacionalidad"],
  ["Ciudad", "ciudad"],
  ["Direccion", "direccion"],
] as const;

/**
 * Con vínculo en el registro de oficios y decretos (Excel maestro), el N° de
 * oficio circular y de decreto solo cambia desde el registro. Devuelve el
 * mensaje de rechazo o null. Reenviar el mismo valor no es un cambio.
 */
export function numeracionBloqueada(
  patch: Pick<ActualizarDatosInput, "nroOficio" | "nroDecreto">,
  actual: Readonly<Record<string, string | null>>,
  vinculados: ReadonlySet<string>,
): string | null {
  const campos = [
    ["OFICIO", "nroOficio", "oficio circular"],
    ["DECRETO", "nroDecreto", "decreto"],
  ] as const;
  for (const [tipo, campo, nombre] of campos) {
    const v = patch[campo];
    if (v === undefined || !vinculados.has(tipo)) continue;
    const nuevo = v === "" ? null : normalizarAdministrativo(campo, v);
    if (nuevo !== (actual[campo] ?? null)) {
      return `El N° de ${nombre} se asigna desde el registro de oficios y decretos. Desvincúlelo para cambiarlo.`;
    }
  }
  return null;
}

/** Campos de datos personales (participante1/2 × CAMPOS_PERSONA) presentes en el patch. */
export function camposPersonales(input: ActualizarDatosInput): string[] {
  const presentes: string[] = [];
  for (const prefijo of ["participante1", "participante2"] as const) {
    for (const [sufijo] of CAMPOS_PERSONA) {
      const k = `${prefijo}${sufijo}`;
      if (input[k as keyof ActualizarDatosInput] !== undefined) presentes.push(k);
    }
  }
  return presentes;
}

/** Columnas de `usuarios` a cambiar para un participante. */
export function patchPersona(
  input: ActualizarDatosInput,
  prefijo: "participante1" | "participante2",
): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  for (const [sufijo, columna] of CAMPOS_PERSONA) {
    const v = input[`${prefijo}${sufijo}` as keyof ActualizarDatosInput];
    if (v === undefined) continue;
    if (typeof v !== "string") continue;
    const limpio = v.trim();
    // Nombres, apellido paterno, DNI y correo son obligatorios: vacío no los borra.
    if (limpio === "") {
      if (["nombres", "apellidoPaterno", "dni", "email"].includes(columna)) continue;
      // Sin apellido materno se guarda vacío (la columna no admite nulos).
      patch[columna] = columna === "apellidoMaterno" ? "" : null;
    } else patch[columna] = columna === "email" ? limpio.toLowerCase() : limpio;
  }
  return patch;
}

/**
 * PATCH autoguardado §6 (formulario legacy exacto): UoW + concurrencia +
 * RN-L04 (programa de catálogo) + RN-L07 (mayúsculas) + RN-L10 (modalidad) +
 * matriz (tesista: solo su contacto) + auditoría.
 */
export class ActualizarDatosUseCase {
  async execute(
    id: string,
    input: ActualizarDatosInput,
    actor: Actor,
  ): Promise<Result<DetalleRow, DomainError>> {
    // Datos personales de los participantes: solo un administrador. El resto
    // del personal los ve en solo lectura (también en Gestión de Tesistas).
    const personales = camposPersonales(input);
    if (personales.length > 0 && !actor.esAdmin) {
      return fail(
        new DomainError(
          "PERMISO_DENEGADO",
          "Solo un administrador puede modificar los datos personales del tesista",
        ),
      );
    }
    const patch: ActualizarDatosInput = input;
    // RN-L10: etiqueta del ComboBox → enum canónico.
    let canon: "TESIS" | "TRABAJO_ACADEMICO" | "ARTICULO" | undefined;
    if (patch.modalidad !== undefined) {
      const c = modalidadACanon(patch.modalidad);
      if (!c) return fail(new DomainError("VALIDACION_FALLIDA", "Modalidad inválida"));
      canon = c;
    }
    const uow = new DrizzleUnitOfWork(db);
    let cierres: CierreSubetapa[] = [];
    const r = await uow.run(async (tx) => {
      const actual = await getDetalleById(tx, id);
      if (!actual) return fail(new DomainError("NO_ENCONTRADO", "Expediente no encontrado"));
      if (patch.expectedUpdatedAt && patch.expectedUpdatedAt !== actual.updatedAt) {
        return fail(
          new DomainError(
            "CONFLICTO_CONCURRENCIA",
            "Otro usuario guardó cambios más recientes. Recarga antes de sobrescribir.",
          ),
        );
      }
      // RN-L04: programa de catálogo ("Seleccione" inválido). Reenviar el que ya
      // tenía siempre vale: pudo renombrarse en el catálogo después del registro.
      if (
        patch.programa !== undefined &&
        patch.programa !== actual.programa &&
        !(await catalogoProgramas.existe(patch.programa, tx))
      ) {
        return fail(new DomainError("VALIDACION_FALLIDA", "Programa inválido: elige del catálogo"));
      }
      const bloqueo = numeracionBloqueada(patch, actual.datosAdmin, await tiposVinculados(id, tx));
      if (bloqueo) return fail(new DomainError("VALIDACION_FALLIDA", bloqueo));
      const patchExp: Record<string, unknown> = { updatedAt: new Date() };
      for (const k of CAMPOS_EXPEDIENTE) {
        const v = patch[k];
        if (v !== undefined) {
          if (v === "") {
            patchExp[k] = null;
          } else if (
            k === "fechaApertura" ||
            k === "fechaPresentacion" ||
            k === "fechaSustentacion"
          ) {
            patchExp[k] = fechaIso(v) || null;
          } else if (k === "horaSustentacion") {
            patchExp[k] = horaLimpia(v) || v.trim();
          } else {
            patchExp[k] = normalizarAdministrativo(k, v);
          }
        }
      }
      // Fechas y números de documentos: en metadata
      const fechasDocPatch = patchDatosDocumentos(patch);
      if (Object.keys(fechasDocPatch).length > 0) {
        const filaExp = (
          await tx
            .select({ metadata: expedientes.metadata })
            .from(expedientes)
            .where(eq(expedientes.id, id))
        )[0];
        const metaActual = (filaExp?.metadata as Record<string, unknown> | null) ?? {};
        const fechasActuales =
          (metaActual.fechasDocumentos as Record<string, string | null> | null) ?? {};
        patchExp.metadata = {
          ...metaActual,
          fechasDocumentos: {
            ...fechasActuales,
            ...fechasDocPatch,
          },
        };
      }

      if (patch.titulo !== undefined) {
        // En tesis de 2 personas comparten título de tesis: sincronizar titulo02
        patchExp.titulo02 = patchExp.titulo;
      }
      if (canon) patchExp.modalidad = canon;
      await tx.update(expedientes).set(patchExp).where(eq(expedientes.id, id));
      // INC-02: un correo o DNI de otra persona se informa como conflicto (409),
      // nunca como error SQL de la restricción única.
      for (const [persona, correo, dni] of [
        [actual.participante1, patch.participante1Email, patch.participante1Dni],
        [actual.participante2, patch.participante2Email, patch.participante2Dni],
      ] as const) {
        if (!persona) continue;
        if (correo?.trim()) {
          const otro = await tx
            .select({ id: usuarios.id })
            .from(usuarios)
            .where(
              and(
                sql`lower(${usuarios.email}) = ${correo.trim().toLowerCase()}`,
                ne(usuarios.id, persona.id),
              ),
            )
            .limit(1);
          if (otro.length > 0) {
            return fail(
              new DomainError(
                "DATOS_DUPLICADOS",
                `El correo ${correo} ya está registrado para otra persona`,
              ),
            );
          }
        }
        if (dni) {
          const otro = await tx
            .select({ id: usuarios.id })
            .from(usuarios)
            .where(and(eq(usuarios.dni, dni), ne(usuarios.id, persona.id)))
            .limit(1);
          if (otro.length > 0) {
            return fail(
              new DomainError(
                "DATOS_DUPLICADOS",
                `El DNI ${dni} ya está registrado para otra persona`,
              ),
            );
          }
        }
      }
      if (actual.participante1) {
        const p1 = patchPersona(patch, "participante1");
        if (Object.keys(p1).length > 0) {
          await tx.update(usuarios).set(p1).where(eq(usuarios.id, actual.participante1.id));
        }
      }
      if (actual.participante2) {
        const p2 = patchPersona(patch, "participante2");
        if (Object.keys(p2).length > 0) {
          await tx.update(usuarios).set(p2).where(eq(usuarios.id, actual.participante2.id));
        }
      }
      await appendAuditoria(tx, {
        expedienteId: id,
        actorId: actor.id,
        actorDni: actor.dni,
        estadoAnterior: actual.estado,
        estadoNuevo: actual.estado,
        detalle:
          personales.length > 0
            ? `Actualización de datos personales por administrador: ${personales.join(", ")}`
            : "Actualización de datos (autoguardado)",
      });
      // N° de decreto (E1.6) o resolución decanal (E3.1) pueden completar una guarda.
      cierres = await avanzarAutomaticamente(tx, id, actor, new Date(), "datos del expediente");
      const detalle = await getDetalleById(tx, id);
      if (!detalle) return fail(new DomainError("NO_ENCONTRADO", "Expediente no encontrado"));
      return ok(detalle);
    });

    if (r.ok) {
      await notificarCierres(cierres);
      try {
        const numEtapa = r.value.avance?.etapaActual ?? r.value.subetapaActiva?.etapa ?? 1;
        const etapa = (numEtapa >= 2 ? "E2" : "E1") as "E1" | "E2" | "E6";
        await new GenerarDocumentosUseCase().execute(id, etapa, { id: actor.id, dni: actor.dni });
        // Generar mueve `updatedAt`: se devuelve el vigente para que el siguiente
        // autoguardado del mismo usuario no se tome por un conflicto.
        const vigente = await getDetalleById(db, id);
        if (vigente) return ok(vigente);
      } catch (err) {
        console.warn("[ActualizarDatosUseCase] Advertencia sincronizando formatos generados:", err);
      }
    }

    return r;
  }
}
