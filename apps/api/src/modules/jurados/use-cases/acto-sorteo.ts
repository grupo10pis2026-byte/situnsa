import { DomainError, type EstadoExpediente, fail, ok, type Result } from "@pis/domain";
import { efectivo, instanciaPorEstado } from "../../cierre/use-cases/cierre.use-cases.js";

/** Datos del acto público del sorteo (RN-04.1). */
export interface ActoSorteo {
  modalidadActo: "PRESENCIAL" | "VIRTUAL";
  asistenciaTesista: boolean;
  justificacion?: string;
  grabacionUrl?: string;
}

export interface Actor {
  id: string;
  dni: string;
}

/** Puro: un acto virtual exige justificación (RN-04.1). */
export function validarActo(acto: ActoSorteo): Result<true, DomainError> {
  if (acto.modalidadActo === "VIRTUAL" && !acto.justificacion?.trim()) {
    return fail(
      new DomainError("VALIDACION_FALLIDA", "El sorteo virtual exige registrar la justificación"),
    );
  }
  return ok(true);
}

/** Puro: el jurado sorteado solo se designa en E2–E4 (misma regla que la designación manual). */
export function validarEtapaJurado(exp: {
  estado: EstadoExpediente;
  metadata: unknown;
}): Result<true, DomainError> {
  if (instanciaPorEstado(efectivo(exp)) !== "JURADO") {
    return fail(
      new DomainError(
        "TRANSICION_INVALIDA",
        `En el estado ${exp.estado} no corresponde sortear el jurado`,
      ),
    );
  }
  return ok(true);
}

/** El usuario stub/sistema no tiene uuid: no se referencia. */
export const actorUuid = (a: Actor): string | null => (a.id ? a.id : null);
