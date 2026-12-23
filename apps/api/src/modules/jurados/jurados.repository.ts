import type {
  ElegiblesSorteoDTO,
  ExpedienteSorteoDTO,
  JuradoPadronDTO,
  SorteoDTO,
} from "@pis/contracts";
import type { DbExecutor, Jurado, SorteoJurado } from "@pis/db";
import { expedientes, jurados, juradosExpediente, sorteosJurado, usuarios } from "@pis/db";
import {
  type CandidatoSorteo,
  type ContextoExclusion,
  type EstadoExpediente,
  esRolSorteo,
  filtrarElegibles,
  type OpcionesSorteo,
  ROLES_SORTEO,
  sortearJurado,
  sortearReemplazo,
} from "@pis/domain";
import { and, asc, desc, eq, inArray, notInArray, sql } from "drizzle-orm";
import { efectivo, instanciaPorEstado } from "../cierre/use-cases/cierre.use-cases.js";
import { nombreCompleto } from "./datos-expediente.js";
import { rngDesdeSemilla } from "./rng-semilla.js";

/**
 * Estados en los que el jurado ya no trabaja sobre el expediente: no cuentan
 * para la carga activa (tope de carga del sorteo).
 */
export const ESTADOS_SIN_CARGA: readonly EstadoExpediente[] = [
  "SUSTENTADO",
  "EN_VALIDACION",
  "EN_APROBACION",
  "TITULO_EMITIDO",
  "DESAPROBADO_TRUNCO",
  "ANULADO",
];

export { nombreCompleto };

/** Carga activa (jurado E3–E4 en trámite) y total histórico por jurado. */
async function cargas(
  db: DbExecutor,
  ids?: readonly string[],
): Promise<Map<string, { activa: number; total: number }>> {
  if (ids && ids.length === 0) return new Map();
  const rows = await db
    .select({
      juradoId: juradosExpediente.juradoId,
      activa: sql<number>`count(*) filter (where ${juradosExpediente.instancia} = 'JURADO' and ${notInArray(expedientes.estado, [...ESTADOS_SIN_CARGA])})`,
      total: sql<number>`count(*)`,
    })
    .from(juradosExpediente)
    .innerJoin(expedientes, eq(expedientes.id, juradosExpediente.expedienteId))
    .where(ids ? inArray(juradosExpediente.juradoId, [...ids]) : undefined)
    .groupBy(juradosExpediente.juradoId);
  return new Map(
    rows.map((r) => [r.juradoId, { activa: Number(r.activa), total: Number(r.total) }]),
  );
}

export function dtoPadron(j: Jurado, c?: { activa: number; total: number }): JuradoPadronDTO {
  return {
    id: j.id,
    dni: j.dni,
    nombres: j.nombres,
    apellidoPaterno: j.apellidoPaterno,
    apellidoMaterno: j.apellidoMaterno,
    apellidos: j.apellidos,
    grado: j.grado,
    email: j.email,
    telefono: j.telefono,
    especialidad: j.especialidad,
    activo: j.activo,
    cargaActiva: c?.activa ?? 0,
    totalDesignaciones: c?.total ?? 0,
  };
}

export async function listarPadron(db: DbExecutor, activo?: boolean): Promise<JuradoPadronDTO[]> {
  const filas = await db
    .select()
    .from(jurados)
    .where(activo === undefined ? undefined : eq(jurados.activo, activo))
    .orderBy(asc(jurados.apellidos), asc(jurados.nombres));
  const c = await cargas(db);
  return filas.map((j) => dtoPadron(j, c.get(j.id)));
}

export async function juradoPadron(db: DbExecutor, id: string): Promise<JuradoPadronDTO | null> {
  const fila = (await db.select().from(jurados).where(eq(jurados.id, id)).limit(1))[0];
  if (!fila) return null;
  return dtoPadron(fila, (await cargas(db, [id])).get(id));
}

/* ─────────────────────────── Contexto del sorteo ─────────────────────────── */

export interface MiembroJurado {
  vinculoId: string;
  juradoId: string;
  rol: string;
  dictamen: string;
  createdAt: Date;
}

export interface ContextoSorteo {
  candidatos: CandidatoSorteo[];
  exclusion: ContextoExclusion;
  inactivos: number;
  /** Jurado (E3–E4) designado hoy en el expediente. */
  miembros: MiembroJurado[];
}

/** Padrón activo con carga + datos de exclusión del expediente. */
export async function contextoSorteo(
  db: DbExecutor,
  expediente: { id: string; asesorId: string | null; asesorNombre: string | null },
): Promise<ContextoSorteo> {
  const padron = await db.select().from(jurados);
  const c = await cargas(db);
  const vinculos = await db
    .select({
      vinculoId: juradosExpediente.id,
      juradoId: juradosExpediente.juradoId,
      instancia: juradosExpediente.instancia,
      rol: juradosExpediente.rol,
      dictamen: juradosExpediente.dictamen,
      createdAt: juradosExpediente.createdAt,
    })
    .from(juradosExpediente)
    .where(eq(juradosExpediente.expedienteId, expediente.id))
    .orderBy(asc(juradosExpediente.createdAt));
  const asesor = expediente.asesorId
    ? (
        await db
          .select({ dni: usuarios.dni })
          .from(usuarios)
          .where(eq(usuarios.id, expediente.asesorId))
          .limit(1)
      )[0]
    : undefined;
  const miembros = vinculos
    .filter((v) => v.instancia === "JURADO")
    .map(({ instancia: _i, ...m }) => m);
  return {
    candidatos: padron
      .filter((j) => j.activo)
      .map((j) => ({
        id: j.id,
        dni: j.dni,
        nombres: j.nombres,
        apellidos: j.apellidos,
        grado: j.grado,
        carga: c.get(j.id)?.activa ?? 0,
      })),
    inactivos: padron.filter((j) => !j.activo).length,
    miembros,
    exclusion: {
      asesorDni: asesor?.dni ?? null,
      asesorNombre: expediente.asesorNombre,
      terna: new Set(vinculos.filter((v) => v.instancia === "TERNA").map((v) => v.juradoId)),
      yaDesignados: new Set(miembros.map((m) => m.juradoId)),
    },
  };
}

export function vistaElegibles(
  ctx: ContextoSorteo,
  opciones: OpcionesSorteo,
  requeridos: number,
): ElegiblesSorteoDTO {
  const { elegibles, excluidos } = filtrarElegibles(ctx.candidatos, ctx.exclusion, opciones);
  const persona = (x: CandidatoSorteo) => ({
    juradoId: x.id,
    dni: x.dni,
    nombre: nombreCompleto(x),
    carga: x.carga,
  });
  return {
    elegibles: elegibles.map(persona),
    excluidos: excluidos.map((x) => ({ ...persona(x), motivo: x.motivo })),
    inactivos: ctx.inactivos,
    requeridos,
  };
}

export const REQUERIDOS_SORTEO_COMPLETO = ROLES_SORTEO.length;

/* ─────────────────────────────── DTO sorteo ─────────────────────────────── */

/** Recalcula el sorteo desde la semilla y la copia de elegibles guardada. */
export function verificarSorteo(s: SorteoJurado): boolean {
  const rng = rngDesdeSemilla(s.semilla);
  const esperado = s.resultado.map((r) => r.juradoId);
  if (s.tipo === "COMPLETO") {
    const r = sortearJurado(s.elegibles, rng);
    return r.ok && r.value.map((x) => x.candidato.juradoId).join() === esperado.join();
  }
  const rol = s.resultado[0]?.rol ?? "";
  if (!esRolSorteo(rol)) return false;
  const r = sortearReemplazo(s.elegibles, rol, rng);
  return r.ok && esperado.length === 1 && r.value.candidato.juradoId === esperado[0];
}

export async function listarSorteos(db: DbExecutor, expedienteId: string): Promise<SorteoDTO[]> {
  const filas = await db
    .select({ s: sorteosJurado, nombres: usuarios.nombres, apellidos: usuarios.apellidos })
    .from(sorteosJurado)
    .leftJoin(usuarios, eq(usuarios.id, sorteosJurado.sorteadoPor))
    .where(eq(sorteosJurado.expedienteId, expedienteId))
    .orderBy(desc(sorteosJurado.createdAt));
  return filas.map(({ s, nombres, apellidos }) => ({
    id: s.id,
    tipo: s.tipo === "REEMPLAZO" ? "REEMPLAZO" : "COMPLETO",
    estado: s.estado === "ANULADO" ? "ANULADO" : "VIGENTE",
    createdAt: s.createdAt.toISOString(),
    sorteadoPor: nombres ? `${nombres} ${apellidos ?? ""}`.trim() : null,
    modalidadActo: s.modalidadActo,
    asistenciaTesista: s.asistenciaTesista,
    justificacion: s.justificacion,
    grabacionUrl: s.grabacionUrl,
    motivo: s.motivo,
    opciones: s.opciones,
    elegibles: s.elegibles,
    excluidos: s.excluidos,
    resultado: s.resultado,
    semilla: s.semilla,
    verificado: verificarSorteo(s),
    anuladoMotivo: s.anuladoMotivo,
    anuladoAt: s.anuladoAt?.toISOString() ?? null,
  }));
}

export async function sorteoPorId(
  db: DbExecutor,
  expedienteId: string,
  sorteoId: string,
): Promise<SorteoDTO | null> {
  return (await listarSorteos(db, expedienteId)).find((s) => s.id === sorteoId) ?? null;
}

/** Datos del expediente para calcular elegibles (sin bloqueo: solo lectura). */
export async function expedienteBasico(db: DbExecutor, id: string) {
  const rows = await db
    .select({
      id: expedientes.id,
      asesorId: expedientes.asesorId,
      asesorNombre: expedientes.asesorNombre,
    })
    .from(expedientes)
    .where(eq(expedientes.id, id))
    .limit(1);
  return rows[0] ?? null;
}

/** Datos del expediente que necesita el sorteo, con bloqueo de fila (evita dos sorteos a la vez). */
export async function expedienteParaSorteo(tx: DbExecutor, id: string) {
  const rows = await tx
    .select({
      id: expedientes.id,
      estado: expedientes.estado,
      metadata: expedientes.metadata,
      asesorId: expedientes.asesorId,
      asesorNombre: expedientes.asesorNombre,
    })
    .from(expedientes)
    .where(eq(expedientes.id, id))
    .limit(1)
    .for("update");
  const r = rows[0];
  return r ? { ...r, estado: r.estado as EstadoExpediente } : null;
}

/** Correos de los jurados con email (para notificar el resultado). */
export async function correosDe(db: DbExecutor, ids: readonly string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const rows = await db
    .select({ email: jurados.email })
    .from(jurados)
    .where(and(inArray(jurados.id, [...ids])));
  return rows.map((r) => r.email?.trim() ?? "").filter((e) => e.includes("@"));
}

/* ──────────────────────────── Bandeja del sorteo ──────────────────────────── */

/** Estados candidatos (el filtro fino lo hace `instanciaPorEstado`, igual que el sorteo). */
const ESTADOS_BANDEJA: readonly EstadoExpediente[] = [
  "PLAN_APROBADO",
  "EN_BORRADOR",
  "EN_DICTAMEN",
  "APTO_SUSTENTACION",
  "OBSERVADO",
];

/** Expedientes donde corresponde sortear o reemplazar el jurado (E2–E4). */
export async function expedientesParaSorteo(db: DbExecutor): Promise<ExpedienteSorteoDTO[]> {
  const filas = await db
    .select({
      id: expedientes.id,
      codigo: expedientes.codigo,
      titulo: expedientes.titulo,
      estado: expedientes.estado,
      metadata: expedientes.metadata,
      asesorNombre: expedientes.asesorNombre,
      nombres: usuarios.nombres,
      apellidos: usuarios.apellidos,
    })
    .from(expedientes)
    .leftJoin(usuarios, eq(usuarios.id, expedientes.participante1Id))
    .where(inArray(expedientes.estado, [...ESTADOS_BANDEJA]))
    .orderBy(asc(expedientes.codigo));
  const enEtapa = filas.filter(
    (f) => instanciaPorEstado(efectivo({ estado: f.estado, metadata: f.metadata })) === "JURADO",
  );
  const ids = enEtapa.map((f) => f.id);
  if (ids.length === 0) return [];
  const miembros = await db
    .select({ expedienteId: juradosExpediente.expedienteId, n: sql<number>`count(*)` })
    .from(juradosExpediente)
    .where(
      and(inArray(juradosExpediente.expedienteId, ids), eq(juradosExpediente.instancia, "JURADO")),
    )
    .groupBy(juradosExpediente.expedienteId);
  const ultimos = await db
    .select({
      expedienteId: sorteosJurado.expedienteId,
      ultimo: sql<Date>`max(${sorteosJurado.createdAt})`,
    })
    .from(sorteosJurado)
    .where(and(inArray(sorteosJurado.expedienteId, ids), eq(sorteosJurado.estado, "VIGENTE")))
    .groupBy(sorteosJurado.expedienteId);
  const nPor = new Map(miembros.map((m) => [m.expedienteId, Number(m.n)]));
  const ultPor = new Map(ultimos.map((u) => [u.expedienteId, new Date(u.ultimo).toISOString()]));
  return enEtapa.map((f) => ({
    expedienteId: f.id,
    codigo: f.codigo,
    titulo: f.titulo,
    estado: f.estado,
    tesista: f.nombres ? `${f.nombres} ${f.apellidos ?? ""}`.trim() : null,
    asesor: f.asesorNombre,
    miembros: nPor.get(f.id) ?? 0,
    ultimoSorteo: ultPor.get(f.id) ?? null,
  }));
}
