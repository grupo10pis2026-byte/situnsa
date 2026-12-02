import { db, gruposDocumentos } from "@pis/db";
import { DomainError, fail, ok, type Result } from "@pis/domain";
import { eq } from "drizzle-orm";
import { DrizzleUnitOfWork } from "../../../../infra/db/unit-of-work.js";
import { appendAuditoria } from "../../../expedientes/expedientes.auditoria.js";
import { expedienteEditable, grupoDeExpediente } from "../../grupos-documentos.repository.js";
import type { Actor } from "../crear-grupo/crear-grupo.use-case.js";

/** Elimina el grupo; los documentos del expediente no se tocan (los miembros caen en cascada). */
export class EliminarGrupoUseCase {
  async execute(input: {
    expedienteId: string;
    grupoId: string;
    actor: Actor;
  }): Promise<Result<{ id: string }, DomainError>> {
    return new DrizzleUnitOfWork(db).run(async (tx) => {
      const exp = await expedienteEditable(tx, input.expedienteId);
      if (!exp.ok) return exp;
      const grupo = await grupoDeExpediente(tx, input.expedienteId, input.grupoId);
      if (!grupo) return fail(new DomainError("NO_ENCONTRADO", "Grupo no encontrado"));
      await tx.delete(gruposDocumentos).where(eq(gruposDocumentos.id, grupo.id));
      await appendAuditoria(tx, {
        expedienteId: input.expedienteId,
        actorId: input.actor.id || null,
        actorDni: input.actor.dni,
        estadoAnterior: exp.value.estado,
        estadoNuevo: exp.value.estado,
        detalle: `Grupo de documentos «${grupo.nombre}» eliminado`,
      });
      return ok({ id: grupo.id });
    });
  }
}
