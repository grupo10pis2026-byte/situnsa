import type {
  ActualizarAutoridadInput,
  AutoridadDTO,
  AutoridadTipo,
  CrearAutoridadInput,
} from "@pis/contracts";
import { autoridades, type DbExecutor, db, usuarios } from "@pis/db";
import {
  type ApellidosPersona,
  DomainError,
  fail,
  mismaPersona,
  normalizarGrado,
  ok,
  type Result,
} from "@pis/domain";
import { and, eq, inArray, ne } from "drizzle-orm";
import { DrizzleUnitOfWork } from "../../../infra/db/unit-of-work.js";
import {
  actualizarCargosDe,
  autoridadPorId,
  type DatosPersona,
  listarAutoridades,
} from "../autoridades.repository.js";

/**
 * Padrón de presidentes, secretarios y co-asesores. Es una lista de personas,
 * no de cuentas: registrar a alguien no le da acceso al sistema, y desactivarlo
 * aquí solo lo quita de los desplegables (su cuenta, si la tiene, no cambia).
 */

export interface Actor {
  id: string;
  dni: string;
}

type Nombre = ApellidosPersona & { readonly nombres: string };

const CARGO: Readonly<Record<AutoridadTipo, string>> = {
  PRESIDENTE: "presidente",
  SECRETARIO: "secretario",
  ASESOR: "asesor",
  CO_ASESOR: "co-asesor",
};

const noEncontrada = () => fail(new DomainError("NO_ENCONTRADO", "Autoridad no encontrada"));
const duplicado = (m: string) => fail(new DomainError("DATOS_DUPLICADOS", m));

function registrar(actor: Actor, accion: string): void {
  console.log(JSON.stringify({ canal: "auditoria-autoridades", actor: actor.dni, accion }));
}

/** Puro: ¿el DNI pertenece a otra persona? Evita que un DNI mal escrito mezcle dos fichas. */
export function comprobarTitular(
  dni: string,
  persona: Nombre,
  registradas: readonly Nombre[],
): Result<true, DomainError> {
  const otra = registradas.find((r) => !mismaPersona(r, persona));
  if (!otra) return ok(true);
  const nombre = `${otra.nombres} ${otra.apellidoPaterno} ${otra.apellidoMaterno}`.trim();
  return duplicado(`El DNI ${dni} ya está registrado a nombre de ${nombre}`);
}

/** Puro: solo se elimina a quien no figura en expedientes o conserva otro cargo. */
export function puedeEliminar(enUso: number, otrosCargos: number): Result<true, DomainError> {
  if (enUso === 0 || otrosCargos > 0) return ok(true);
  return fail(
    new DomainError(
      "REQUISITO_PENDIENTE",
      `Figura en ${enUso} expediente(s): desactívela en lugar de eliminarla`,
    ),
  );
}

async function registrosConDni(tx: DbExecutor, dni: string) {
  const [cargos, cuentas] = await Promise.all([
    tx.select().from(autoridades).where(eq(autoridades.dni, dni)),
    tx
      .select({
        nombres: usuarios.nombres,
        apellidoPaterno: usuarios.apellidoPaterno,
        apellidoMaterno: usuarios.apellidoMaterno,
      })
      .from(usuarios)
      .where(eq(usuarios.dni, dni)),
  ]);
  return { cargos, cuentas };
}

/** Aplica los datos a todos los cargos de la persona y a su cuenta de asesor o jurado. */
async function guardarPersona(tx: DbExecutor, dni: string, datos: DatosPersona): Promise<void> {
  await actualizarCargosDe(tx, dni, datos);
  await tx
    .update(usuarios)
    // Ni el correo (con él inicia sesión) ni el estado de la cuenta se tocan desde aquí.
    .set({
      nombres: datos.nombres,
      apellidoPaterno: datos.apellidoPaterno,
      apellidoMaterno: datos.apellidoMaterno,
      ...(datos.grado ? { grado: datos.grado } : {}),
      ...(datos.telefono ? { telefono: datos.telefono } : {}),
    })
    .where(and(eq(usuarios.dni, dni), inArray(usuarios.rol, ["ASESOR", "JURADO"])));
}

export class CrearAutoridadUseCase {
  async execute(
    input: CrearAutoridadInput,
    actor: Actor,
  ): Promise<Result<AutoridadDTO, DomainError>> {
    const { tipo, dni } = input;
    const datos: DatosPersona = {
      nombres: input.nombres,
      apellidoPaterno: input.apellidoPaterno,
      apellidoMaterno: input.apellidoMaterno,
      email: input.email,
      telefono: input.telefono || null,
      grado: normalizarGrado(input.grado),
    };
    const r = await new DrizzleUnitOfWork(db).run(
      async (tx): Promise<Result<AutoridadDTO, DomainError>> => {
        const { cargos, cuentas } = await registrosConDni(tx, dni);
        const titular = comprobarTitular(dni, datos, [...cargos, ...cuentas]);
        if (!titular.ok) return titular;
        const mismo = cargos.find((c) => c.tipo === tipo);
        if (mismo)
          return duplicado(
            `Esa persona ya está registrada como ${CARGO[tipo]}${mismo.activo ? "" : " (inactiva): actívela en la lista"}`,
          );
        const [fila] = await tx
          .insert(autoridades)
          .values({ ...datos, tipo, dni })
          .returning({ id: autoridades.id });
        if (!fila) return fail(new DomainError("VALIDACION_FALLIDA", "No se pudo registrar"));
        await guardarPersona(tx, dni, datos);
        const dto = await autoridadPorId(tx, fila.id);
        return dto ? ok(dto) : noEncontrada();
      },
    );
    if (r.ok) registrar(actor, `crear ${CARGO[tipo]} ${dni}`);
    return r;
  }
}

export class ActualizarAutoridadUseCase {
  async execute(
    id: string,
    cambios: ActualizarAutoridadInput,
    actor: Actor,
  ): Promise<Result<AutoridadDTO, DomainError>> {
    const { activo, dni: nuevoDni, ...persona } = cambios;
    const r = await new DrizzleUnitOfWork(db).run(
      async (tx): Promise<Result<AutoridadDTO, DomainError>> => {
        const [actual] = await tx
          .select()
          .from(autoridades)
          .where(and(eq(autoridades.id, id), ne(autoridades.tipo, "ASESOR")))
          .for("update");
        if (!actual) return noEncontrada();

        const dni = nuevoDni ?? actual.dni;
        const datos: DatosPersona = {
          nombres: persona.nombres ?? actual.nombres,
          apellidoPaterno: persona.apellidoPaterno ?? actual.apellidoPaterno,
          apellidoMaterno: persona.apellidoMaterno ?? actual.apellidoMaterno,
          email: persona.email ?? actual.email,
          telefono: persona.telefono !== undefined ? persona.telefono || null : actual.telefono,
          grado: persona.grado !== undefined ? normalizarGrado(persona.grado) : actual.grado,
        };
        if (dni !== actual.dni) {
          const { cargos, cuentas } = await registrosConDni(tx, dni);
          const titular = comprobarTitular(dni, datos, [...cargos, ...cuentas]);
          if (!titular.ok) return titular;
          const suyos = await tx
            .select({ tipo: autoridades.tipo })
            .from(autoridades)
            .where(eq(autoridades.dni, actual.dni));
          if (cargos.some((c) => suyos.some((s) => s.tipo === c.tipo)))
            return duplicado(`Esa persona ya está registrada con el DNI ${dni}`);
          await tx.update(autoridades).set({ dni }).where(eq(autoridades.dni, actual.dni));
        }
        if (dni !== actual.dni || Object.keys(persona).length > 0)
          await guardarPersona(tx, dni, datos);
        // El estado es de este cargo: puede dejar de ser presidente y seguir como secretario.
        if (activo !== undefined)
          await tx
            .update(autoridades)
            .set({ activo, updatedAt: new Date() })
            .where(eq(autoridades.id, id));
        const dto = await autoridadPorId(tx, id);
        return dto ? ok(dto) : noEncontrada();
      },
    );
    if (r.ok)
      registrar(actor, `editar ${CARGO[r.value.tipo]} ${r.value.dni}: ${Object.keys(cambios)}`);
    return r;
  }
}

export class EliminarAutoridadUseCase {
  async execute(id: string, actor: Actor): Promise<Result<{ id: string }, DomainError>> {
    const r = await new DrizzleUnitOfWork(db).run(
      async (tx): Promise<Result<AutoridadDTO, DomainError>> => {
        const padron = await listarAutoridades(tx);
        const dto = padron.find((a) => a.id === id);
        if (!dto || dto.tipo === "ASESOR") return noEncontrada();
        const otros = padron.filter((a) => a.dni === dto.dni && a.id !== id);
        const gate = puedeEliminar(dto.expedientes, otros.length);
        if (!gate.ok) return gate;
        await tx.delete(autoridades).where(eq(autoridades.id, id));
        return ok(dto);
      },
    );
    if (!r.ok) return r;
    registrar(actor, `eliminar ${CARGO[r.value.tipo]} ${r.value.dni}`);
    return ok({ id });
  }
}
