import { db, gruposDocumentos } from "@pis/db";
import { DomainError, fail, ok, type Result } from "@pis/domain";
import { eq } from "drizzle-orm";
import { DrizzleUnitOfWork } from "../../../../infra/db/unit-of-work.js";
import { grupoPorId } from "../../grupos-documentos.repository.js";

/** Elimina el grupo; los documentos de los expedientes no se tocan (los miembros caen en cascada). */
export class EliminarGrupoUseCase {
  async execute(input: { grupoId: string }): Promise<Result<{ id: string }, DomainError>> {
    return new DrizzleUnitOfWork(db).run(async (tx) => {
      const grupo = await grupoPorId(tx, input.grupoId);
      if (!grupo) return fail(new DomainError("NO_ENCONTRADO", "Grupo no encontrado"));
      await tx.delete(gruposDocumentos).where(eq(gruposDocumentos.id, grupo.id));
      return ok({ id: grupo.id });
    });
  }
}
