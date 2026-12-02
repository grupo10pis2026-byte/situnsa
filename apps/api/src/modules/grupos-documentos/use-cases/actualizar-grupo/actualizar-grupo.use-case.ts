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
import { appendAuditoria } from "../../../expedientes/expedientes.auditoria.js";
import {
  expedienteEditable,
  grupoDeExpediente,
  insertarMiembros,
  nombreOcupado,
} from "../../grupos-documentos.repository.js";
import type { Actor } from "../crear-grupo/crear-grupo.use-case.js";

/** Renombra el grupo y reemplaza sus documentos (orden incluido). */
export class ActualizarGrupoUseCase {
  async execute(input: {
    expedienteId: string;
    grupoId: string;
    nombre: string;
    documentos: readonly MiembroGrupo[];
    actor: Actor;
  }): Promise<Result<{ id: string }, DomainError>> {
    const v = validarGrupoDocumentos(input);
    if (!v.ok) return v;
    const { nombre, documentos } = v.value;
    const clave = claveNombreGrupo(nombre);
    return new DrizzleUnitOfWork(db).run(async (tx) => {
      const exp = await expedienteEditable(tx, input.expedienteId);
      if (!exp.ok) return exp;
      const grupo = await grupoDeExpediente(tx, input.expedienteId, input.grupoId);
      if (!grupo) return fail(new DomainError("NO_ENCONTRADO", "Grupo no encontrado"));
      if (await nombreOcupado(tx, input.expedienteId, clave, grupo.id)) {
        return fail(new DomainError("DATOS_DUPLICADOS", `Ya existe un grupo llamado «${nombre}»`));
      }
      await tx
        .update(gruposDocumentos)
        .set({ nombre, nombreClave: clave, updatedAt: new Date() })
        .where(eq(gruposDocumentos.id, grupo.id));
      await tx.delete(gruposDocumentosItems).where(eq(gruposDocumentosItems.grupoId, grupo.id));
      await insertarMiembros(tx, grupo.id, documentos);
      const renombrado = grupo.nombre !== nombre ? ` (antes «${grupo.nombre}»)` : "";
      await appendAuditoria(tx, {
        expedienteId: input.expedienteId,
        actorId: input.actor.id || null,
        actorDni: input.actor.dni,
        estadoAnterior: exp.value.estado,
        estadoNuevo: exp.value.estado,
        detalle: `Grupo de documentos «${nombre}»${renombrado} actualizado (${documentos.length} documento(s))`,
      });
      return ok({ id: grupo.id });
    });
  }
}
