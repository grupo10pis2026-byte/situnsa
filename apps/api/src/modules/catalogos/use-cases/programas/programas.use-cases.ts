import type {
  ActualizarProgramaInput,
  CrearProgramaInput,
  ProgramaGestionDTO,
} from "@pis/contracts";
import { type DbExecutor, db, programas } from "@pis/db";
import {
  clavePrograma,
  DomainError,
  fail,
  normalizarCodigoPrograma,
  normalizarNombrePrograma,
  ok,
  type Result,
} from "@pis/domain";
import { eq } from "drizzle-orm";
import { DrizzleUnitOfWork } from "../../../../infra/db/unit-of-work.js";
import { programaGestion } from "../../programas.repository.js";

export interface Actor {
  id: string;
  dni: string;
}

/** El catálogo no tiene expediente: se registra en el log estructurado (como Configuración). */
function registrar(actor: Actor, accion: string): void {
  console.log(JSON.stringify({ canal: "auditoria-config", actor: actor.dni, accion }));
}

/**
 * Puro: motivo por el que el código o el nombre ya están tomados, o null.
 * El nombre se compara por clave lógica (RN-L14: sin tildes ni puntuación).
 */
export function motivoDuplicado(
  existentes: ReadonlyArray<{ codigo: string; nombre: string }>,
  candidato: { codigo: string; nombre: string },
  esAlta: boolean,
): string | null {
  if (esAlta && existentes.some((p) => p.codigo === candidato.codigo)) {
    return `Ya existe una segunda especialidad con el código ${candidato.codigo}`;
  }
  const clave = clavePrograma(candidato.nombre);
  const igual = existentes.find(
    (p) => p.codigo !== candidato.codigo && clavePrograma(p.nombre) === clave,
  );
  return igual ? `Ya existe esa segunda especialidad: ${igual.nombre} (${igual.codigo})` : null;
}

async function duplicado(
  tx: DbExecutor,
  candidato: { codigo: string; nombre: string },
  esAlta: boolean,
): Promise<Result<true, DomainError>> {
  const existentes = await tx
    .select({ codigo: programas.codigo, nombre: programas.nombre })
    .from(programas);
  const motivo = motivoDuplicado(existentes, candidato, esAlta);
  return motivo ? fail(new DomainError("DATOS_DUPLICADOS", motivo)) : ok(true);
}

const noEncontrado = () =>
  fail(new DomainError("NO_ENCONTRADO", "Segunda especialidad no encontrada"));

export class CrearProgramaUseCase {
  async execute(
    input: CrearProgramaInput,
    actor: Actor,
  ): Promise<Result<ProgramaGestionDTO, DomainError>> {
    const datos = {
      codigo: normalizarCodigoPrograma(input.codigo),
      nombre: normalizarNombrePrograma(input.nombre),
    };
    const r = await new DrizzleUnitOfWork(db).run(async (tx) => {
      const libre = await duplicado(tx, datos, true);
      if (!libre.ok) return libre;
      await tx.insert(programas).values(datos);
      const dto = await programaGestion(tx, datos.codigo);
      return dto ? ok(dto) : noEncontrado();
    });
    if (r.ok) registrar(actor, `crear programa ${datos.codigo}: ${datos.nombre}`);
    return r;
  }
}

/**
 * Cambia el nombre o el estado. Los trámites ya registrados guardan el nombre
 * como texto y lo conservan: renombrar solo afecta a los registros nuevos.
 */
export class ActualizarProgramaUseCase {
  async execute(
    codigo: string,
    input: ActualizarProgramaInput,
    actor: Actor,
  ): Promise<Result<ProgramaGestionDTO, DomainError>> {
    const r = await new DrizzleUnitOfWork(db).run(async (tx) => {
      const actual = await programaGestion(tx, codigo);
      if (!actual) return noEncontrado();
      const nombre =
        input.nombre === undefined ? actual.nombre : normalizarNombrePrograma(input.nombre);
      if (nombre !== actual.nombre) {
        const libre = await duplicado(tx, { codigo, nombre }, false);
        if (!libre.ok) return libre;
      }
      await tx
        .update(programas)
        .set({ nombre, activo: input.activo ?? actual.activo, updatedAt: new Date() })
        .where(eq(programas.codigo, codigo));
      const dto = await programaGestion(tx, codigo);
      return dto ? ok({ dto, anterior: actual }) : noEncontrado();
    });
    if (!r.ok) return r;
    const { dto, anterior } = r.value;
    if (dto.nombre !== anterior.nombre) {
      registrar(actor, `renombrar programa ${codigo}: ${anterior.nombre} → ${dto.nombre}`);
    }
    if (dto.activo !== anterior.activo) {
      registrar(actor, `${dto.activo ? "activar" : "desactivar"} programa ${codigo}`);
    }
    return ok(dto);
  }
}

/** Eliminar solo si ningún trámite lleva su nombre; para retirarlo se desactiva. */
export class EliminarProgramaUseCase {
  async execute(codigo: string, actor: Actor): Promise<Result<{ codigo: string }, DomainError>> {
    const r = await new DrizzleUnitOfWork(db).run(async (tx) => {
      const actual = await programaGestion(tx, codigo);
      if (!actual) return noEncontrado();
      if (actual.usos > 0) {
        return fail(
          new DomainError(
            "VALIDACION_FALLIDA",
            `Hay ${actual.usos} registro(s) con esta segunda especialidad: desactívela en lugar de eliminarla`,
          ),
        );
      }
      await tx.delete(programas).where(eq(programas.codigo, codigo));
      return ok({ codigo });
    });
    if (r.ok) registrar(actor, `eliminar programa ${codigo}`);
    return r;
  }
}
