import { DomainError } from "../shared/domain-error.base.js";
import { fail, ok, type Result } from "../shared/result.js";

/**
 * Encuesta de satisfacción del taller (pedido del cliente, dic. 2026):
 * una sola encuesta para todos los talleres (escala 1 a 5), que el
 * Administrador edita y "lanza" a un taller en una fecha. El alumno tiene un
 * plazo de días para responder; si no responde no pasa nada (solo es aviso).
 */

export type EstadoLanzamiento = "PROGRAMADA" | "ABIERTA" | "CERRADA";

export const DIAS_PLAZO_MIN = 1;
export const DIAS_PLAZO_MAX = 30;
export const PREGUNTA_MIN = 5;
export const PREGUNTA_MAX = 300;

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

function negar(code: DomainError["code"], message: string) {
  return fail(new DomainError(code, message));
}

/** Suma días a una fecha civil (YYYY-MM-DD), sin zona horaria. */
export function sumarDiasCivil(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/**
 * Último día para responder: el plazo cuenta el día del lanzamiento
 * (5 días desde el lunes = hasta el viernes inclusive).
 */
export function fechaLimiteEncuesta(fechaLanzamiento: string, dias: number): string {
  return sumarDiasCivil(fechaLanzamiento, Math.max(1, dias) - 1);
}

export function estadoLanzamiento(
  l: { fechaLanzamiento: string; fechaLimite: string },
  hoy: string,
): EstadoLanzamiento {
  if (hoy < l.fechaLanzamiento) return "PROGRAMADA";
  if (hoy <= l.fechaLimite) return "ABIERTA";
  return "CERRADA";
}

/**
 * Programar un lanzamiento: fecha de hoy en adelante, plazo de 1 a 30 días y
 * sin cruzarse con otro lanzamiento del mismo taller.
 */
export function validarLanzamiento(
  input: { fecha: string; dias: number },
  hoy: string,
  existentes: ReadonlyArray<{ fechaLanzamiento: string; fechaLimite: string }>,
): Result<{ fechaLimite: string }, DomainError> {
  if (!FECHA.test(input.fecha)) return negar("VALIDACION_FALLIDA", "Elige la fecha");
  if (input.fecha < hoy) return negar("VALIDACION_FALLIDA", "La fecha no puede ser anterior a hoy");
  if (!Number.isInteger(input.dias) || input.dias < DIAS_PLAZO_MIN || input.dias > DIAS_PLAZO_MAX)
    return negar("VALIDACION_FALLIDA", `El plazo va de ${DIAS_PLAZO_MIN} a ${DIAS_PLAZO_MAX} días`);
  const fechaLimite = fechaLimiteEncuesta(input.fecha, input.dias);
  const cruce = existentes.find(
    (e) => input.fecha <= e.fechaLimite && fechaLimite >= e.fechaLanzamiento,
  );
  if (cruce)
    return negar(
      "VALIDACION_FALLIDA",
      `Se cruza con otro lanzamiento del taller (${cruce.fechaLanzamiento} al ${cruce.fechaLimite})`,
    );
  return ok({ fechaLimite });
}

export function validarTextoPregunta(texto: string): Result<string, DomainError> {
  const t = texto.trim().replace(/\s+/g, " ");
  if (t.length < PREGUNTA_MIN)
    return negar("VALIDACION_FALLIDA", "Escribe la pregunta (al menos 5 caracteres)");
  if (t.length > PREGUNTA_MAX)
    return negar("VALIDACION_FALLIDA", `La pregunta pasa de ${PREGUNTA_MAX} caracteres`);
  return ok(t);
}

/** Promedio 1–5 expresado como porcentaje (5 = 100 %). */
export function porcentajeSatisfaccion(promedio: number | null): number | null {
  return promedio === null ? null : Math.round((promedio / 5) * 100);
}
