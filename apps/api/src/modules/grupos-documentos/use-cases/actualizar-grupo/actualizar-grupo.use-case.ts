import { db, gruposDocumentos, gruposDocumentosItems } from "@pis/db";
import {
  claveNombreGrupo,
  DomainError,
  fail,
  type MiembroGrupo,
  ok,
  type Result,
  validarGrupoDocumentos,
} from "@pis/domain";
import { eq } from "drizzle-orm";
import { DrizzleUnitOfWork } from "../../../../infra/db/unit-of-work.js";
import { grupoPorId, insertarMiembros, nombreOcupado } from "../../grupos-documentos.repository.js";

/** Renombra el grupo y reemplaza sus documentos (orden incluido). */
export class ActualizarGrupoUseCase {
  async execute(input: {
    grupoId: string;
    nombre: string;
    documentos: readonly MiembroGrupo[];
  }): Promise<Result<{ id: string }, DomainError>> {
    const v = validarGrupoDocumentos(input);
    if (!v.ok) return v;
    const { nombre, documentos } = v.value;
    const clave = claveNombreGrupo(nombre);
    return new DrizzleUnitOfWork(db).run(async (tx) => {
      const grupo = await grupoPorId(tx, input.grupoId);
      if (!grupo) return fail(new DomainError("NO_ENCONTRADO", "Grupo no encontrado"));
      if (await nombreOcupado(tx, clave, grupo.id)) {
        return fail(new DomainError("DATOS_DUPLICADOS", `Ya existe un grupo llamado «${nombre}»`));
      }
      await tx
        .update(gruposDocumentos)
        .set({ nombre, nombreClave: clave, updatedAt: new Date() })
        .where(eq(gruposDocumentos.id, grupo.id));
      await tx.delete(gruposDocumentosItems).where(eq(gruposDocumentosItems.grupoId, grupo.id));
      await insertarMiembros(tx, grupo.id, documentos);
      return ok({ id: grupo.id });
    });
  }
}
