/**
 * Avance del seguimiento (RN-08 + RN-09 + reglas de avance): cierre de una
 * subetapa dentro de una transacción y avance automático (ticket 03 de
 * `.scratch/ajustes-etapas-titulacion`). Lo usan el botón «Finalizar» y los
 * use-cases que registran el evento que cumple la guarda (dictamen,
 * designación, validación, V°B° o carga de documento, acta, decreto).
 */
import {
  catalogoSubetapas,
  type DbExecutor,
  documentos,
  expedientes,
  juradosExpediente,
  mensajes,
  subetapas,
  sustentaciones,
  validacionesInstitucionales,
} from "@pis/db";
import {
  admiteCierreAutomatico,
  CLAVES_CIERRE_AUTOMATICO,
  type ContextoAvance,
  DomainError,
  type EstadoDocumento,
  type EstadoExpediente,
  evaluarCierreSubetapa,
  fail,
  ok,
  type Result,
  type ValidacionRegistrada,
} from "@pis/domain";
import { and, asc, eq } from "drizzle-orm";
import { enqueueCorreo } from "../../infra/jobs/colas.js";
import { propuestaVigente } from "../cierre/propuestas.repository.js";
import { appendAuditoria } from "../expedientes/expedientes.auditoria.js";
import { leerChecklist, observadoDesdeDe } from "../expedientes/expedientes.repository.js";

export interface Actor {
  id: string;
  dni: string;
}

/** Resultado interno de cerrar una subetapa (para auditoría y correo). */
export interface CierreSubetapa {
  id: string;
  expedienteId: string;
  etapa: number;
  orden: number;
  nombre: string;
  siguienteNombre: string | null;
  siguienteId: string | null;
  estadoExpediente: string;
  cambioEstado: string | null;
}

/** Lee todo lo que las reglas de avance necesitan, dentro de la transacción. */
export async function contextoAvance(
  tx: DbExecutor,
  exp: {
    id: string;
    estado: string;
    metadata: unknown;
    nroDecreto: string | null;
    decanal: string | null;
  },
  claveSubetapa: string | null,
  hoy: Date,
): Promise<ContextoAvance> {
  const docs = await tx
    .select({ tipo: documentos.tipo, version: documentos.version, estado: documentos.estado })
    .from(documentos)
    .where(eq(documentos.expedienteId, exp.id));
  const ultimos = new Map<string, { version: number; estado: EstadoDocumento }>();
  for (const d of docs) {
    const prev = ultimos.get(d.tipo);
    if (!prev || d.version > prev.version)
      ultimos.set(d.tipo, { version: d.version, estado: d.estado });
  }
  const designados = await tx
    .select({
      instancia: juradosExpediente.instancia,
      rol: juradosExpediente.rol,
      dictamen: juradosExpediente.dictamen,
    })
    .from(juradosExpediente)
    .where(eq(juradosExpediente.expedienteId, exp.id));
  const sust = await tx
    .select({ fecha: sustentaciones.fecha, actaVeredicto: sustentaciones.actaVeredicto })
    .from(sustentaciones)
    .where(eq(sustentaciones.expedienteId, exp.id))
    .limit(1);
  const vals = await tx
    .select({
      instancia: validacionesInstitucionales.instancia,
      estado: validacionesInstitucionales.estado,
      porcentaje: validacionesInstitucionales.porcentaje,
      detalle: validacionesInstitucionales.detalle,
    })
    .from(validacionesInstitucionales)
    .where(eq(validacionesInstitucionales.expedienteId, exp.id));
  const propuesta = await propuestaVigente(tx, exp.id);
  return {
    estado: exp.estado as EstadoExpediente,
    observadoDesde: observadoDesdeDe(exp.metadata),
    claveSubetapa,
    checklist: await leerChecklist(tx),
    documentos: new Map([...ultimos].map(([tipo, v]) => [tipo, v.estado])),
    terna: designados.filter((d) => d.instancia === "TERNA"),
    jurados: designados.filter((d) => d.instancia === "JURADO"),
    sustentacion: sust[0] ?? null,
    propuestaFechas: propuesta ? { desde: propuesta.desde, hasta: propuesta.hasta } : null,
    validaciones: new Map<string, ValidacionRegistrada>(
      vals.map((v) => [
        v.instancia,
        { estado: v.estado, porcentaje: v.porcentaje, detalle: v.detalle },
      ]),
    ),
    datosAdmin: { nroDecreto: exp.nroDecreto, decanal: exp.decanal },
    hoy,
  };
}

/**
 * Cierra una subetapa EN_CURSO dentro de la transacción recibida (RN-08 +
 * RN-09 + reglas de avance):
 * 1. Solo EN_CURSO → FINALIZADO (secuencial).
 * 2. Evalúa las guardas de salida (reglas-avance.ts) y, si corresponde,
 *    transita el estado macro del expediente (FSM).
 * 3. Habilita la siguiente subetapa y audita.
 * Si la guarda no se cumple devuelve el error SIN haber escrito nada. La
 * usan el botón «Finalizar» y el avance automático (`avance-automatico.ts`).
 */
export async function finalizarSubetapaEnTx(
  tx: DbExecutor,
  subetapaId: string,
  actor: Actor,
  ahora: Date,
  origen?: string,
): Promise<Result<CierreSubetapa, DomainError>> {
  const rows = await tx.select().from(subetapas).where(eq(subetapas.id, subetapaId)).limit(1);
  const sub = rows[0];
  if (!sub) return fail(new DomainError("NO_ENCONTRADO", "Subetapa no encontrada"));
  if (sub.estado !== "EN_CURSO") {
    return fail(
      new DomainError(
        "TRANSICION_INVALIDA",
        `Solo se puede finalizar una subetapa EN_CURSO (actual: ${sub.estado})`,
      ),
    );
  }
  const expRows = await tx
    .select({
      id: expedientes.id,
      codigo: expedientes.codigo,
      estado: expedientes.estado,
      metadata: expedientes.metadata,
      nroDecreto: expedientes.nroDecreto,
      decanal: expedientes.decanal,
    })
    .from(expedientes)
    .where(eq(expedientes.id, sub.expedienteId))
    .limit(1);
  const exp = expRows[0];
  if (!exp) return fail(new DomainError("NO_ENCONTRADO", "Expediente no encontrado"));

  const ctx = await contextoAvance(tx, exp, sub.clave, ahora);
  const decision = evaluarCierreSubetapa(ctx);
  if (!decision.ok) return fail(decision.error);
  const destino = decision.value.transicion;

  if (destino) {
    const { observadoDesde: _previo, ...base } = (exp.metadata ?? {}) as Record<string, unknown>;
    const metadata = destino === "OBSERVADO" ? { ...base, observadoDesde: exp.estado } : base;
    await tx
      .update(expedientes)
      .set({ estado: destino, metadata, updatedAt: ahora })
      .where(eq(expedientes.id, exp.id));
    if (destino === "OBSERVADO") {
      // Las observaciones de terna/jurado se publican al tesista (registro delegado).
      const instancia = sub.etapa === 1 ? "TERNA" : "JURADO";
      const obs = await tx
        .select({ rol: juradosExpediente.rol, comentario: juradosExpediente.comentario })
        .from(juradosExpediente)
        .where(
          and(
            eq(juradosExpediente.expedienteId, exp.id),
            eq(juradosExpediente.instancia, instancia),
            eq(juradosExpediente.dictamen, "OBSERVADO"),
          ),
        );
      const detalle = obs
        .map((o) => `${o.rol}: ${o.comentario?.trim() || "sin comentario"}`)
        .join(" · ");
      await tx.insert(mensajes).values({
        expedienteId: exp.id,
        autorId: actor.id,
        texto: `Observaciones de ${instancia === "TERNA" ? "la terna" : "el jurado"}: ${detalle}`,
      });
    }
  } else {
    await tx.update(expedientes).set({ updatedAt: ahora }).where(eq(expedientes.id, exp.id));
  }

  await tx
    .update(subetapas)
    .set({ estado: "FINALIZADO", fin: ahora })
    .where(eq(subetapas.id, subetapaId));
  // RN-09: avance secuencial (etapa, orden).
  const siguientes = await tx
    .select()
    .from(subetapas)
    .where(and(eq(subetapas.expedienteId, sub.expedienteId), eq(subetapas.estado, "NO_INICIADO")))
    .orderBy(asc(subetapas.etapa), asc(subetapas.orden))
    .limit(1);
  const siguiente = siguientes[0] ?? null;
  if (siguiente) {
    await tx
      .update(subetapas)
      .set({ estado: "EN_CURSO", inicio: ahora, alertadaAt: null })
      .where(eq(subetapas.id, siguiente.id));
  }
  const estadoFinal = destino ?? exp.estado;
  await appendAuditoria(tx, {
    expedienteId: exp.id,
    actorId: actor.id,
    actorDni: actor.dni,
    estadoAnterior: exp.estado,
    estadoNuevo: estadoFinal,
    detalle: `Subetapa ${sub.etapa}.${sub.orden} finalizada${origen ? ` (${origen})` : ""}${siguiente ? `; habilitada ${siguiente.etapa}.${siguiente.orden}` : "; seguimiento completo"}${destino ? `; expediente → ${destino}` : ""}`,
  });
  return ok({
    id: sub.id,
    expedienteId: exp.id,
    etapa: sub.etapa,
    orden: sub.orden,
    nombre: sub.nombre,
    siguienteId: siguiente?.id ?? null,
    siguienteNombre: siguiente ? `${siguiente.etapa}.${siguiente.orden} ${siguiente.nombre}` : null,
    estadoExpediente: estadoFinal,
    cambioEstado: destino,
  });
}

/**
 * Avisa al tesista, DESPUÉS del commit, de las subetapas cerradas en una
 * misma operación (manual + las que se cerraron solas a continuación).
 */
export async function notificarCierres(cierres: readonly CierreSubetapa[]): Promise<void> {
  const ultimo = cierres[cierres.length - 1];
  if (!ultimo) return;
  const cambioEstado = cierres.some((c) => c.cambioEstado);
  const lista = cierres.map((c) => `${c.etapa}.${c.orden} «${c.nombre}»`);
  await enqueueCorreo({
    expedienteId: ultimo.expedienteId,
    asunto: cambioEstado ? "Tu trámite cambió de estado" : "Avance en tu trámite de titulación",
    titulo:
      cierres.length === 1
        ? `Subetapa ${ultimo.etapa}.${ultimo.orden} finalizada`
        : `${cierres.length} subetapas finalizadas`,
    texto: [
      cierres.length === 1
        ? `Se finalizó la subetapa ${lista[0]}.`
        : `Se finalizaron las subetapas ${lista.join(", ")}.`,
      ultimo.siguienteNombre
        ? `Ahora en curso: ${ultimo.siguienteNombre}.`
        : "Tu seguimiento está completo.",
    ].join("\n\n"),
  });
}

/** Tope de cierres encadenados en una misma operación (defensa ante bucles). */
const MAX_CIERRES_ENCADENADOS = 10;

/**
 * Claves con cierre automático activo: las marcadas en el catálogo (HU-0052)
 * o, si el catálogo está vacío, las del código. Nunca incluye claves sin
 * requisito propio (se cerrarían en cadena sin que nadie las atienda).
 */
async function clavesAutomaticas(tx: DbExecutor): Promise<ReadonlySet<string>> {
  const filas = await tx
    .select({ clave: catalogoSubetapas.clave, automatico: catalogoSubetapas.cierreAutomatico })
    .from(catalogoSubetapas);
  if (filas.length === 0) return CLAVES_CIERRE_AUTOMATICO;
  return new Set(
    filas
      .filter((f) => f.automatico && admiteCierreAutomatico(f.clave))
      .map((f) => f.clave as string),
  );
}

/**
 * Cierra, dentro de la transacción del evento, la subetapa EN_CURSO del
 * expediente si tiene cierre automático y su guarda ya se cumple; repite con
 * la siguiente. Si una guarda no se cumple se detiene sin error: el evento
 * se registra igual. Devuelve los cierres para avisar tras el commit
 * (`notificarCierres`).
 */
export async function avanzarAutomaticamente(
  tx: DbExecutor,
  expedienteId: string,
  actor: Actor,
  ahora: Date,
  evento: string,
): Promise<CierreSubetapa[]> {
  const cierres: CierreSubetapa[] = [];
  const automaticas = await clavesAutomaticas(tx);
  if (automaticas.size === 0) return cierres;
  for (let i = 0; i < MAX_CIERRES_ENCADENADOS; i++) {
    const enCurso = await tx
      .select({ id: subetapas.id, clave: subetapas.clave })
      .from(subetapas)
      .where(and(eq(subetapas.expedienteId, expedienteId), eq(subetapas.estado, "EN_CURSO")))
      .orderBy(asc(subetapas.etapa), asc(subetapas.orden))
      .limit(1);
    const sub = enCurso[0];
    if (!sub?.clave || !automaticas.has(sub.clave)) break;
    const r = await finalizarSubetapaEnTx(tx, sub.id, actor, ahora, `cierre automático: ${evento}`);
    if (!r.ok) break;
    cierres.push(r.value);
  }
  return cierres;
}
