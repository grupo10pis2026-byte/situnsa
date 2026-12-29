import type { UsuarioDTO } from "@pis/contracts";
import {
  type DbExecutor,
  db,
  roles,
  sesiones,
  tokensAcceso,
  usuarios,
  usuariosRoles,
} from "@pis/db";
import {
  DomainError,
  fail,
  ok,
  type Result,
  ROLES_ADMINISTRACION,
  type RolPersonal,
  validarAltaPersonal,
  validarCambioCuenta,
} from "@pis/domain";
import { and, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { DrizzleUnitOfWork } from "../../../infra/db/unit-of-work.js";
import { EmitirAccesoUseCase } from "../../auth/use-cases/acceso/emitir-acceso.use-case.js";
import { usuarioPorId } from "../usuarios.repository.js";

/**
 * Casos de uso de la página Usuarios (solo administración). Ninguna cuenta se
 * borra: se desactiva y se revocan sus sesiones. Los correos salen tras el
 * commit. La auditoría va al log estructurado (no a la cadena de custodia de
 * expedientes, que es solo de transiciones).
 */

export interface Actor {
  id: string;
  dni: string;
}

/** Roles RBAC de cada rol del personal (mismo mapa que el seed de seguridad). */
export const ROLES_RBAC: Record<RolPersonal, readonly string[]> = {
  ADMIN_FIPS: ["ADMIN_SISTEMA", "RESP_TITULACION"],
  SECRETARIA: ["ADMIN_SISTEMA", "RESP_TITULACION"],
  DECANO: ["AUTORIDAD"],
};

const noEncontrado = () => fail(new DomainError("NO_ENCONTRADO", "Usuario no encontrado"));
const duplicado = (m: string) => fail(new DomainError("DATOS_DUPLICADOS", m));

function registrar(actor: Actor, accion: string): void {
  console.log(JSON.stringify({ canal: "auditoria-usuarios", actor: actor.dni, accion }));
}

/** Reemplaza los roles RBAC del usuario por los de su rol del personal. */
async function asignarRolesRbac(
  tx: DbExecutor,
  usuarioId: string,
  rol: RolPersonal,
): Promise<Result<true, DomainError>> {
  const nombres = ROLES_RBAC[rol];
  const filas = await tx
    .select({ id: roles.id, nombre: roles.nombre })
    .from(roles)
    .where(inArray(roles.nombre, [...nombres]));
  if (filas.length !== nombres.length)
    return fail(
      new DomainError(
        "REQUISITO_PENDIENTE",
        "Faltan roles del sistema: ejecuta la siembra base de seguridad",
      ),
    );
  await tx.delete(usuariosRoles).where(eq(usuariosRoles.usuarioId, usuarioId));
  await tx.insert(usuariosRoles).values(filas.map((f) => ({ usuarioId, rolId: f.id })));
  return ok(true);
}

async function revocarSesiones(tx: DbExecutor, usuarioId: string, ahora: Date): Promise<void> {
  await tx
    .update(sesiones)
    .set({ revocadaAt: ahora })
    .where(and(eq(sesiones.usuarioId, usuarioId), isNull(sesiones.revocadaAt)));
}

// ── Alta del personal ──────────────────────────────────────────────────

export interface NuevoUsuario {
  dni: string;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string;
  email: string;
  rol: string;
}

export class CrearUsuarioUseCase {
  constructor(private readonly emitirAcceso = new EmitirAccesoUseCase()) {}

  async execute(input: NuevoUsuario, actor: Actor): Promise<Result<UsuarioDTO, DomainError>> {
    const v = validarAltaPersonal(input);
    if (!v.ok) return v;
    const datos = v.value;

    const r = await new DrizzleUnitOfWork(db).run(
      async (tx): Promise<Result<string, DomainError>> => {
        const [porDni] = await tx
          .select({ nombres: usuarios.nombres, apellidos: usuarios.apellidos })
          .from(usuarios)
          .where(eq(usuarios.dni, datos.dni))
          .limit(1);
        if (porDni)
          return duplicado(
            `Ya existe un usuario con el DNI ${datos.dni} (${porDni.nombres} ${porDni.apellidos})`,
          );
        const [porCorreo] = await tx
          .select({ id: usuarios.id })
          .from(usuarios)
          .where(sql`lower(${usuarios.email}) = ${datos.email}`)
          .limit(1);
        if (porCorreo) return duplicado(`El correo ${datos.email} ya está registrado`);

        const [creado] = await tx
          .insert(usuarios)
          .values({ ...datos, activo: true })
          .returning({ id: usuarios.id });
        if (!creado) return fail(new DomainError("VALIDACION_FALLIDA", "No se pudo crear"));
        const asignados = await asignarRolesRbac(tx, creado.id, datos.rol);
        if (!asignados.ok) return asignados;
        return ok(creado.id);
      },
    );
    if (!r.ok) return r;
    registrar(actor, `crear usuario ${datos.dni} (${datos.rol})`);
    // La cuenta nace sin clave: el enlace de activación sale tras el commit.
    await this.emitirAcceso.execute([r.value], "ACTIVACION");
    const dto = await usuarioPorId(r.value);
    return dto ? ok(dto) : noEncontrado();
  }
}

// ── Activar / desactivar / cambiar rol o correo ────────────────────────

export interface CambiosUsuario {
  activo?: boolean;
  rol?: RolPersonal;
  email?: string;
}

export class EditarUsuarioUseCase {
  constructor(
    private readonly ahora: () => Date = () => new Date(),
    private readonly emitirAcceso = new EmitirAccesoUseCase(),
  ) {}

  async execute(
    id: string,
    cambios: CambiosUsuario,
    actor: Actor,
  ): Promise<Result<UsuarioDTO, DomainError>> {
    const ahora = this.ahora();
    const r = await new DrizzleUnitOfWork(db).run(
      async (tx): Promise<Result<UsuarioDTO, DomainError>> => {
        // Bloquea las cuentas de administración activas: dos administradores
        // que se desactivan a la vez no pueden dejar el sistema sin ninguno.
        const admins = await tx
          .select({ id: usuarios.id })
          .from(usuarios)
          .where(and(eq(usuarios.activo, true), inArray(usuarios.rol, [...ROLES_ADMINISTRACION])))
          .for("update");
        const [objetivo] = await tx
          .select({
            id: usuarios.id,
            rol: usuarios.rol,
            activo: usuarios.activo,
            email: usuarios.email,
          })
          .from(usuarios)
          .where(eq(usuarios.id, id))
          .for("update");
        if (!objetivo) return noEncontrado();
        // El asesor tiene su propia regla (no con un taller en curso): se
        // desactiva desde Asesores, donde se comprueba.
        if (objetivo.rol === "ASESOR" && cambios.activo === false && objetivo.activo)
          return fail(
            new DomainError(
              "REQUISITO_PENDIENTE",
              "Los asesores se desactivan desde la página Asesores",
            ),
          );

        const gate = validarCambioCuenta({
          actorId: actor.id,
          objetivo,
          cambio: cambios,
          administracionActivas: admins.length,
        });
        if (!gate.ok) return gate;
        const efectivo = gate.value;

        const nuevoRol = efectivo.rol as RolPersonal | undefined;
        const { email } = efectivo;
        if (email !== undefined) {
          const [otro] = await tx
            .select({ id: usuarios.id })
            .from(usuarios)
            .where(and(sql`lower(${usuarios.email}) = ${email}`, ne(usuarios.id, id)))
            .limit(1);
          if (otro) return duplicado(`El correo ${email} ya está registrado`);
          // Los enlaces enviados al correo anterior (quizá de otra persona)
          // dejan de servir, y no cuentan para el tope por hora del nuevo.
          await tx.delete(tokensAcceso).where(eq(tokensAcceso.usuarioId, id));
        }
        await tx
          .update(usuarios)
          .set({
            ...(efectivo.activo !== undefined ? { activo: efectivo.activo } : {}),
            ...(nuevoRol !== undefined ? { rol: nuevoRol } : {}),
            // El vínculo con Google era del correo anterior: se rehace al entrar.
            ...(email !== undefined ? { email, googleSub: null } : {}),
          })
          .where(eq(usuarios.id, id));
        if (nuevoRol !== undefined) {
          const rr = await asignarRolesRbac(tx, id, nuevoRol);
          if (!rr.ok) return rr;
        }
        // Desactivar o cambiar el rol cierra sus sesiones abiertas.
        if (efectivo.activo === false || nuevoRol !== undefined)
          await revocarSesiones(tx, id, ahora);

        const dto = await usuarioPorId(id, tx, ahora);
        return dto ? ok(dto) : noEncontrado();
      },
    );
    if (r.ok) {
      const partes = [
        cambios.activo === undefined ? null : cambios.activo ? "activar" : "desactivar",
        cambios.rol ? `rol ${cambios.rol}` : null,
        cambios.email === undefined ? null : "correo",
      ].filter((p) => p !== null);
      registrar(actor, `editar usuario ${r.value.dni}: ${partes.join(", ")}`);
      // Aún sin clave: su enlace de activación acaba de anularse, va uno nuevo.
      if (cambios.email !== undefined && r.value.activo && !r.value.tieneClave)
        await this.emitirAcceso.execute([id], "ACTIVACION");
    }
    return r;
  }
}

// ── Desbloquear ────────────────────────────────────────────────────────

export class DesbloquearUsuarioUseCase {
  async execute(id: string, actor: Actor): Promise<Result<UsuarioDTO, DomainError>> {
    const r = await new DrizzleUnitOfWork(db).run(
      async (tx): Promise<Result<UsuarioDTO, DomainError>> => {
        const [u] = await tx
          .update(usuarios)
          .set({ intentosFallidos: 0, bloqueadoHasta: null })
          .where(eq(usuarios.id, id))
          .returning({ id: usuarios.id });
        if (!u) return noEncontrado();
        const dto = await usuarioPorId(id, tx);
        return dto ? ok(dto) : noEncontrado();
      },
    );
    if (r.ok) registrar(actor, `desbloquear usuario ${r.value.dni}`);
    return r;
  }
}

// ── Enviar enlace de acceso ────────────────────────────────────────────

export type TipoAcceso = "ACTIVACION" | "RESTABLECER";

/** Sin clave aún → activación; con clave → restablecimiento. */
export function tipoAccesoPara(tieneClave: boolean): TipoAcceso {
  return tieneClave ? "RESTABLECER" : "ACTIVACION";
}

export class EnviarAccesoUsuarioUseCase {
  constructor(private readonly emitirAcceso = new EmitirAccesoUseCase()) {}

  async execute(
    id: string,
    actor: Actor,
  ): Promise<Result<{ tipo: TipoAcceso; email: string }, DomainError>> {
    const u = await usuarioPorId(id);
    if (!u) return noEncontrado();
    if (!u.activo)
      return fail(
        new DomainError("REQUISITO_PENDIENTE", "La cuenta está desactivada: actívala primero"),
      );
    const tipo = tipoAccesoPara(u.tieneClave);
    const emitidos = await this.emitirAcceso.execute([id], tipo);
    if (emitidos.length === 0)
      return fail(new DomainError("REQUISITO_PENDIENTE", "No se pudo emitir el enlace"));
    registrar(actor, `enviar ${tipo.toLowerCase()} a ${u.dni}`);
    return ok({ tipo, email: u.email });
  }
}
