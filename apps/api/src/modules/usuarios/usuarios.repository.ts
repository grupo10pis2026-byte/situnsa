import type { UsuarioDTO } from "@pis/contracts";
import { type DbExecutor, db, sesiones, usuarios } from "@pis/db";
import { estadoCuenta } from "@pis/domain";
import { asc, eq, sql } from "drizzle-orm";

/**
 * Lectura de cuentas para la página Usuarios. Nunca devuelve el hash de la
 * clave: solo si existe (`tieneClave`).
 */

function aFecha(v: Date | string | null): Date | null {
  if (v === null) return null;
  return v instanceof Date ? v : new Date(v);
}

function consulta(tx: DbExecutor) {
  return tx
    .select({
      id: usuarios.id,
      dni: usuarios.dni,
      nombres: usuarios.nombres,
      apellidoPaterno: usuarios.apellidoPaterno,
      apellidoMaterno: usuarios.apellidoMaterno,
      apellidos: usuarios.apellidos,
      email: usuarios.email,
      rol: usuarios.rol,
      activo: usuarios.activo,
      tieneClave: sql<boolean>`${usuarios.passwordHash} is not null`,
      bloqueadoHasta: usuarios.bloqueadoHasta,
      createdAt: usuarios.createdAt,
      // Columnas cualificadas a mano: dentro de `sql` Drizzle omite la tabla
      // y "id" se resolvería contra sesiones (subconsulta siempre vacía).
      ultimoAcceso: sql<Date | null>`(
        select max(s.creada_at) from sesiones s where s.usuario_id = "usuarios"."id"
      )`.mapWith(sesiones.creadaAt),
    })
    .from(usuarios);
}

type Fila = Awaited<ReturnType<ReturnType<typeof consulta>["execute"]>>[number];

function aDTO(f: Fila, ahora: Date): UsuarioDTO {
  const bloqueadoHasta = aFecha(f.bloqueadoHasta);
  const ultimo = aFecha(f.ultimoAcceso);
  return {
    id: f.id,
    dni: f.dni,
    nombres: f.nombres,
    apellidoPaterno: f.apellidoPaterno,
    apellidoMaterno: f.apellidoMaterno,
    apellidos: f.apellidos,
    email: f.email,
    rol: f.rol,
    activo: f.activo,
    tieneClave: f.tieneClave,
    bloqueadoHasta:
      bloqueadoHasta && bloqueadoHasta.getTime() > ahora.getTime()
        ? bloqueadoHasta.toISOString()
        : null,
    estado: estadoCuenta({ activo: f.activo, tieneClave: f.tieneClave, bloqueadoHasta }, ahora),
    ultimoAcceso: ultimo ? ultimo.toISOString() : null,
    creadoEn: (aFecha(f.createdAt) ?? ahora).toISOString(),
  };
}

export async function listarUsuarios(
  tx: DbExecutor = db,
  ahora: Date = new Date(),
): Promise<UsuarioDTO[]> {
  const filas = await consulta(tx).orderBy(asc(usuarios.apellidos), asc(usuarios.nombres));
  return filas.map((f) => aDTO(f, ahora));
}

export async function usuarioPorId(
  id: string,
  tx: DbExecutor = db,
  ahora: Date = new Date(),
): Promise<UsuarioDTO | null> {
  const [f] = await consulta(tx).where(eq(usuarios.id, id)).limit(1);
  return f ? aDTO(f, ahora) : null;
}
