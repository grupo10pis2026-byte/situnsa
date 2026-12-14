import { db } from "@pis/db";
import { DomainError, fail, ok, type Result } from "@pis/domain";
import { DrizzleUnitOfWork } from "../../../infra/db/unit-of-work.js";
import {
  type Actor,
  avanzarAutomaticamente,
  finalizarSubetapaEnTx,
  notificarCierres,
} from "../avance.js";

export type { Actor } from "../avance.js";

export interface SubetapaFinalizada {
  id: string;
  etapa: number;
  orden: number;
  estado: string;
  siguienteId: string | null;
  estadoExpediente: string;
}

/**
 * Finalizar subetapa a pedido del responsable. Tras cerrarla, intenta el
 * avance automático de las siguientes (ticket 03): todo en un COMMIT.
 */
export class FinalizarSubetapaUseCase {
  async execute(
    subetapaId: string,
    actor: Actor,
    ahora: Date = new Date(),
  ): Promise<Result<SubetapaFinalizada, DomainError>> {
    const uow = new DrizzleUnitOfWork(db);
    const r = await uow.run(async (tx) => {
      const cierre = await finalizarSubetapaEnTx(tx, subetapaId, actor, ahora);
      if (!cierre.ok) return cierre;
      const automaticos = await avanzarAutomaticamente(
        tx,
        cierre.value.expedienteId,
        actor,
        ahora,
        "tras finalizar la anterior",
      );
      return ok([cierre.value, ...automaticos]);
    });
    if (!r.ok) return r;
    await notificarCierres(r.value);
    const [v] = r.value;
    const ultimo = r.value[r.value.length - 1];
    if (!v || !ultimo) return fail(new DomainError("NO_ENCONTRADO", "Subetapa no encontrada"));
    return ok({
      id: v.id,
      etapa: v.etapa,
      orden: v.orden,
      estado: "FINALIZADO",
      siguienteId: ultimo.siguienteId,
      estadoExpediente: ultimo.estadoExpediente,
    });
  }
}
