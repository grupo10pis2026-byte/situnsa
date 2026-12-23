/**
 * Sorteo de jurados (RF-04, RN-04.1). Kernel puro: sin I/O ni azar propio.
 *
 * - El padrón es la tabla `jurados`; aquí solo llegan los activos.
 * - Exclusiones con motivo: asesor del expediente (siempre), miembros de la
 *   terna de E1 y jurados que alcanzaron el tope de carga (opcionales:
 *   pendientes de decisión del cliente), quienes ya integran el jurado y los
 *   que el operador excluye a mano en el acto (quedan registrados).
 * - Los roles se asignan por **orden de extracción**: 1º presidente,
 *   2º secretario, 3º vocal, 4º suplente.
 * - El generador aleatorio se inyecta (`Rng`) para que el sorteo sea
 *   reproducible desde su semilla y los tests sean deterministas.
 */

import { DomainError } from "../shared/domain-error.base.js";
import { fail, ok, type Result } from "../shared/result.js";

/** Orden de extracción ⇒ rol. */
export const ROLES_SORTEO = ["PRESIDENTE", "SECRETARIO", "VOCAL", "SUPLENTE"] as const;
export type RolSorteo = (typeof ROLES_SORTEO)[number];

/** Entero uniforme en [0, max). */
export type Rng = (max: number) => number;

export interface CandidatoSorteo {
  id: string;
  dni: string;
  nombres: string;
  apellidos: string;
  /** Grado académico (Dr., Mg.…): forma parte del nombre registrado. */
  grado?: string | null;
  /** Designaciones como jurado (E3–E4) en expedientes aún en trámite. */
  carga: number;
}

export interface OpcionesSorteo {
  /** Excluir a quienes integraron la terna de E1 del mismo expediente. */
  excluirTerna: boolean;
  /** Máximo de expedientes activos por jurado; `null` = sin tope. */
  topeCarga: number | null;
  /** Ids de jurados excluidos a mano en el acto (quedan registrados). */
  excluir?: readonly string[];
}

export const OPCIONES_SORTEO_POR_DEFECTO: OpcionesSorteo = { excluirTerna: false, topeCarga: null };

export interface ContextoExclusion {
  /** DNI del asesor (cuenta de usuario) si el expediente lo tiene. */
  asesorDni: string | null;
  /** Nombre del asesor en texto (legacy) para cuando no hay DNI. */
  asesorNombre: string | null;
  /** Ids de jurados que integraron la terna de E1. */
  terna: ReadonlySet<string>;
  /** Ids de jurados que ya integran el jurado vigente (no pueden repetir). */
  yaDesignados: ReadonlySet<string>;
}

export type MotivoExclusion = "ASESOR" | "TERNA" | "TOPE_CARGA" | "YA_DESIGNADO" | "MANUAL";

export interface Excluido extends CandidatoSorteo {
  motivo: MotivoExclusion;
}

const GRADOS = new Set([
  "DR",
  "DRA",
  "MG",
  "MGTR",
  "MAG",
  "MSC",
  "MBA",
  "PHD",
  "ING",
  "LIC",
  "ABG",
  "ECON",
  "CPC",
]);

/** Palabras significativas de un nombre (sin tildes, grados ni signos). */
export function tokensNombre(texto: string): string[] {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .split(/[^A-ZÑ]+/)
    .filter((t) => t.length > 1 && !GRADOS.has(t));
}

/**
 * ¿El nombre del jurado y el del asesor (texto libre) son la misma persona?
 * Coinciden si las palabras del más corto (al menos 2) están todas en el otro:
 * "DR. JUAN PÉREZ" ⊂ "JUAN CARLOS PEREZ GOMEZ".
 */
export function mismoNombre(a: string, b: string): boolean {
  const ta = tokensNombre(a);
  const tb = tokensNombre(b);
  const [corto, largo] = ta.length <= tb.length ? [ta, new Set(tb)] : [tb, new Set(ta)];
  return corto.length >= 2 && corto.every((t) => largo.has(t));
}

function esAsesor(c: CandidatoSorteo, ctx: ContextoExclusion): boolean {
  if (ctx.asesorDni && c.dni === ctx.asesorDni) return true;
  return !!ctx.asesorNombre?.trim() && mismoNombre(`${c.nombres} ${c.apellidos}`, ctx.asesorNombre);
}

/**
 * Separa el padrón activo en elegibles y excluidos (con el primer motivo que
 * aplica). Los elegibles quedan ordenados por DNI: ese orden canónico es el
 * que se guarda y el que permite reproducir el sorteo desde la semilla.
 */
export function filtrarElegibles(
  candidatos: readonly CandidatoSorteo[],
  ctx: ContextoExclusion,
  opciones: OpcionesSorteo,
): { elegibles: CandidatoSorteo[]; excluidos: Excluido[] } {
  const elegibles: CandidatoSorteo[] = [];
  const excluidos: Excluido[] = [];
  const manual = new Set(opciones.excluir ?? []);
  for (const c of candidatos) {
    let motivo: MotivoExclusion | null = null;
    if (ctx.yaDesignados.has(c.id)) motivo = "YA_DESIGNADO";
    else if (esAsesor(c, ctx)) motivo = "ASESOR";
    else if (opciones.excluirTerna && ctx.terna.has(c.id)) motivo = "TERNA";
    else if (opciones.topeCarga !== null && c.carga >= opciones.topeCarga) motivo = "TOPE_CARGA";
    else if (manual.has(c.id)) motivo = "MANUAL";
    if (motivo) excluidos.push({ ...c, motivo });
    else elegibles.push(c);
  }
  const porDni = (x: CandidatoSorteo, y: CandidatoSorteo) => x.dni.localeCompare(y.dni);
  return { elegibles: elegibles.sort(porDni), excluidos: excluidos.sort(porDni) };
}

/**
 * Extrae `n` candidatos sin reemplazo (Fisher–Yates parcial). El orden del
 * resultado es el orden de extracción. Puro: el mismo `rng` da el mismo
 * resultado sobre la misma lista.
 */
export function extraer<T>(lista: readonly T[], n: number, rng: Rng): Result<T[], DomainError> {
  if (n < 1) return fail(new DomainError("VALIDACION_FALLIDA", "Debe sortearse al menos 1"));
  if (lista.length < n) {
    return fail(
      new DomainError(
        "VALIDACION_FALLIDA",
        `Hay ${lista.length} jurado(s) elegible(s) y el sorteo requiere ${n}. Amplía el padrón o revisa las exclusiones.`,
      ),
    );
  }
  const bolsa = [...lista];
  const salida: T[] = [];
  for (let i = 0; i < n; i++) {
    const restantes = bolsa.length - i;
    const k = i + rng(restantes);
    if (!Number.isInteger(k) || k < i || k >= bolsa.length) {
      return fail(new DomainError("VALIDACION_FALLIDA", "Generador aleatorio fuera de rango"));
    }
    const tmp = bolsa[i] as T;
    bolsa[i] = bolsa[k] as T;
    bolsa[k] = tmp;
    salida.push(bolsa[i] as T);
  }
  return ok(salida);
}

export interface Extraido<T> {
  candidato: T;
  rol: RolSorteo;
  /** 1 = primera bolilla. */
  orden: number;
}

/** Sorteo completo: 3 titulares + 1 suplente con rol por orden de extracción. */
export function sortearJurado<T>(
  elegibles: readonly T[],
  rng: Rng,
): Result<Extraido<T>[], DomainError> {
  const r = extraer(elegibles, ROLES_SORTEO.length, rng);
  if (!r.ok) return r;
  return ok(
    r.value.map((candidato, i) => ({
      candidato,
      rol: ROLES_SORTEO[i] as RolSorteo,
      orden: i + 1,
    })),
  );
}

/** Reemplazo de un miembro: se sortea uno solo y hereda el rol de la vacante. */
export function sortearReemplazo<T>(
  elegibles: readonly T[],
  rol: RolSorteo,
  rng: Rng,
): Result<Extraido<T>, DomainError> {
  const r = extraer(elegibles, 1, rng);
  if (!r.ok) return r;
  return ok({ candidato: r.value[0] as T, rol, orden: 1 });
}

export function esRolSorteo(rol: string): rol is RolSorteo {
  return (ROLES_SORTEO as readonly string[]).includes(rol);
}

export const ETIQUETA_MOTIVO_EXCLUSION: Record<MotivoExclusion, string> = {
  ASESOR: "Asesor del expediente",
  TERNA: "Integró la terna de E1",
  TOPE_CARGA: "Alcanzó el tope de expedientes activos",
  YA_DESIGNADO: "Ya integra el jurado",
  MANUAL: "Excluido en el acto",
};
