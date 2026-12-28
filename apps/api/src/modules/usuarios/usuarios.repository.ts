import { type AccesosFallidosDTO, AccesosFallidosDTOSchema, type UsuarioDTO } from "@pis/contracts";
import {
  type DbExecutor,
  db,
  intentosAcceso,
  RETENCION_INTENTOS_DIAS,
  sesiones,
  usuarios,
} from "@pis/db";
import { estadoCuenta } from "@pis/domain";
import { asc, count, desc, eq, gte, lt, sql } from "drizzle-orm";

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

const MAX_ACCESOS_FALLIDOS = 200;
const haceDias = (dias: number, ahora: Date) => new Date(ahora.getTime() - dias * 86_400_000);

/** Ingresos rechazados de los últimos `dias`, los más recientes primero. */
export async function listarAccesosFallidos(
  dias: number,
  tx: DbExecutor = db,
  ahora: Date = new Date(),
): Promise<AccesosFallidosDTO> {
  const enPeriodo = gte(intentosAcceso.ocurridoAt, haceDias(dias, ahora));
  const [total] = await tx.select({ n: count() }).from(intentosAcceso).where(enPeriodo);
  const filas = await tx
    .select({ i: intentosAcceso, u: usuarios })
    .from(intentosAcceso)
    .leftJoin(usuarios, eq(usuarios.id, intentosAcceso.usuarioId))
    .where(enPeriodo)
    .orderBy(desc(intentosAcceso.ocurridoAt))
    .limit(MAX_ACCESOS_FALLIDOS);
  return AccesosFallidosDTOSchema.parse({
    total: total?.n ?? 0,
    items: filas.map(({ i, u }) => ({
      id: i.id,
      fecha: i.ocurridoAt.toISOString(),
      via: i.via,
      motivo: i.motivo,
      ip: i.ip,
      agente: i.agente,
      usuario: u ? { id: u.id, nombre: `${u.nombres} ${u.apellidos}`, dni: u.dni } : null,
    })),
  });
}

/** Tarea diaria: borra los intentos que superan el plazo de conservación. */
export async function purgarAccesosFallidos(
  tx: DbExecutor = db,
  ahora: Date = new Date(),
): Promise<void> {
  await tx
    .delete(intentosAcceso)
    .where(lt(intentosAcceso.ocurridoAt, haceDias(RETENCION_INTENTOS_DIAS, ahora)));
}
