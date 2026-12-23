import type {
  ActualizarJuradoPadronInput,
  CrearJuradoPadronInput,
  JuradoPadronDTO,
} from "@pis/contracts";
import { db, jurados, juradosExpediente } from "@pis/db";
import { DomainError, fail, normalizarGrado, ok, type Result } from "@pis/domain";
import { and, eq, ne } from "drizzle-orm";
import { DrizzleUnitOfWork } from "../../../../infra/db/unit-of-work.js";
import { juradoPadron } from "../../jurados.repository.js";

/** Texto opcional: vacío ⇒ null; `undefined` ⇒ no se toca. */
function opcional(v: string | null | undefined): string | null | undefined {
  if (v === undefined) return undefined;
  return v?.trim() ? v.trim() : null;
}

/** Puro: normaliza el alta (recorta espacios, correo en minúsculas, vacío ⇒ null). */
export function normalizarAlta(input: CrearJuradoPadronInput) {
  return {
    dni: input.dni,
    nombres: input.nombres.trim(),
    apellidoPaterno: input.apellidoPaterno.trim(),
    apellidoMaterno: input.apellidoMaterno.trim(),
    grado: normalizarGrado(input.grado),
    email: opcional(input.email)?.toLowerCase() ?? null,
    telefono: opcional(input.telefono) ?? null,
    especialidad: opcional(input.especialidad) ?? null,
  };
}

const duplicado = () =>
  fail(new DomainError("DATOS_DUPLICADOS", "Ya existe un jurado con ese DNI en el padrón"));

export class CrearJuradoPadronUseCase {
  async execute(input: CrearJuradoPadronInput): Promise<Result<JuradoPadronDTO, DomainError>> {
    const datos = normalizarAlta(input);
    return new DrizzleUnitOfWork(db).run(async (tx) => {
      const existe = await tx
        .select({ id: jurados.id })
        .from(jurados)
        .where(eq(jurados.dni, datos.dni))
        .limit(1);
      if (existe[0]) return duplicado();
      const fila = await tx.insert(jurados).values(datos).returning({ id: jurados.id });
      const dto = fila[0] ? await juradoPadron(tx, fila[0].id) : null;
      if (!dto) return fail(new DomainError("VALIDACION_FALLIDA", "No se pudo registrar"));
      return ok(dto);
    });
  }
}

export class ActualizarJuradoPadronUseCase {
  async execute(
    id: string,
    input: ActualizarJuradoPadronInput,
  ): Promise<Result<JuradoPadronDTO, DomainError>> {
    return new DrizzleUnitOfWork(db).run(async (tx) => {
      const actual = await tx.select().from(jurados).where(eq(jurados.id, id)).limit(1);
      if (!actual[0]) return fail(new DomainError("NO_ENCONTRADO", "Jurado no encontrado"));
      if (input.dni !== undefined && input.dni !== actual[0].dni) {
        const otro = await tx
          .select({ id: jurados.id })
          .from(jurados)
          .where(and(eq(jurados.dni, input.dni), ne(jurados.id, id)))
          .limit(1);
        if (otro[0]) return duplicado();
      }
      const cambios = {
        ...(input.dni !== undefined ? { dni: input.dni } : {}),
        ...(input.nombres !== undefined ? { nombres: input.nombres.trim() } : {}),
        ...(input.apellidoPaterno !== undefined
          ? { apellidoPaterno: input.apellidoPaterno.trim() }
          : {}),
        ...(input.apellidoMaterno !== undefined
          ? { apellidoMaterno: input.apellidoMaterno.trim() }
          : {}),
        ...(input.grado !== undefined ? { grado: normalizarGrado(input.grado) } : {}),
        ...(input.email !== undefined
          ? { email: opcional(input.email)?.toLowerCase() ?? null }
          : {}),
        ...(input.telefono !== undefined ? { telefono: opcional(input.telefono) ?? null } : {}),
        ...(input.especialidad !== undefined
          ? { especialidad: opcional(input.especialidad) ?? null }
          : {}),
        ...(input.activo !== undefined ? { activo: input.activo } : {}),
      };
      await tx
        .update(jurados)
        .set({ ...cambios, updatedAt: new Date() })
        .where(eq(jurados.id, id));
      const dto = await juradoPadron(tx, id);
      if (!dto) return fail(new DomainError("NO_ENCONTRADO", "Jurado no encontrado"));
      return ok(dto);
    });
  }
}

/**
 * Eliminar solo si nunca fue designado: sus designaciones y sorteos son
 * historia del expediente. Para retirarlo del sorteo se desactiva.
 */
export class EliminarJuradoPadronUseCase {
  async execute(id: string): Promise<Result<{ id: string }, DomainError>> {
    return new DrizzleUnitOfWork(db).run(async (tx) => {
      const actual = await tx
        .select({ id: jurados.id })
        .from(jurados)
        .where(eq(jurados.id, id))
        .limit(1);
      if (!actual[0]) return fail(new DomainError("NO_ENCONTRADO", "Jurado no encontrado"));
      const usado = await tx
        .select({ id: juradosExpediente.id })
        .from(juradosExpediente)
        .where(eq(juradosExpediente.juradoId, id))
        .limit(1);
      if (usado[0]) {
        return fail(
          new DomainError(
            "VALIDACION_FALLIDA",
            "El jurado tiene designaciones en expedientes: desactívalo en lugar de eliminarlo",
          ),
        );
      }
      await tx.delete(jurados).where(eq(jurados.id, id));
      return ok({ id });
    });
  }
}
