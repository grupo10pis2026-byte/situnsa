import { db, gruposDocumentos } from "@pis/db";
import {
  claveNombreGrupo,
  DomainError,
  fail,
  type MiembroGrupo,
  ok,
  type Result,
  validarGrupoDocumentos,
} from "@pis/domain";
import { DrizzleUnitOfWork } from "../../../../infra/db/unit-of-work.js";
import { appendAuditoria } from "../../../expedientes/expedientes.auditoria.js";
import {
  expedienteEditable,
  insertarMiembros,
  nombreOcupado,
} from "../../grupos-documentos.repository.js";

export interface Actor {
  id: string;
  dni: string;
}

/** Crea un grupo de documentos con nombre único dentro del expediente. */
export class CrearGrupoUseCase {
  async execute(input: {
    expedienteId: string;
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
      if (await nombreOcupado(tx, input.expedienteId, clave)) {
        return fail(new DomainError("DATOS_DUPLICADOS", `Ya existe un grupo llamado «${nombre}»`));
      }
      const [g] = await tx
        .insert(gruposDocumentos)
        .values({
          expedienteId: input.expedienteId,
          nombre,
          nombreClave: clave,
          creadoPor: input.actor.id || null,
        })
        .returning({ id: gruposDocumentos.id });
      if (!g) return fail(new DomainError("VALIDACION_FALLIDA", "No se pudo crear el grupo"));
      await insertarMiembros(tx, g.id, documentos);
      await appendAuditoria(tx, {
        expedienteId: input.expedienteId,
        actorId: input.actor.id || null,
        actorDni: input.actor.dni,
        estadoAnterior: exp.value.estado,
        estadoNuevo: exp.value.estado,
        detalle: `Grupo de documentos «${nombre}» creado (${documentos.length} documento(s))`,
      });
      return ok({ id: g.id });
    });
  }
}
