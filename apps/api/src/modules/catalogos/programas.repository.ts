import type { ProgramaDTO, ProgramaGestionDTO } from "@pis/contracts";
import {
  type DbExecutor,
  db,
  expedientes,
  type Programa,
  programas,
  proyectosTaller,
  solicitudes,
} from "@pis/db";
import { and, asc, count, eq } from "drizzle-orm";

/**
 * Consulta del catálogo que necesitan los trámites (RN-L04/L14). Es una
 * interfaz para que los casos de uso se prueben sin base de datos.
 */
export interface CatalogoProgramas {
  /** Activo: se puede elegir en un registro nuevo. */
  esVigente(nombre: string): Promise<boolean>;
  /** Existe, aunque esté inactivo: vale para trámites que ya estaban en curso. */
  existe(nombre: string, tx?: DbExecutor): Promise<boolean>;
}

export const catalogoProgramas: CatalogoProgramas = {
  async esVigente(nombre) {
    const filas = await db
      .select({ codigo: programas.codigo })
      .from(programas)
      .where(and(eq(programas.nombre, nombre), eq(programas.activo, true)))
      .limit(1);
    return filas.length > 0;
  },
  async existe(nombre, tx = db) {
    const filas = await tx
      .select({ codigo: programas.codigo })
      .from(programas)
      .where(eq(programas.nombre, nombre))
      .limit(1);
    return filas.length > 0;
  },
};

export async function listarProgramasVigentes(): Promise<ProgramaDTO[]> {
  return db
    .select({ codigo: programas.codigo, nombre: programas.nombre })
    .from(programas)
    .where(eq(programas.activo, true))
    .orderBy(asc(programas.nombre));
}

/** Registros que llevan cada nombre de programa (expedientes, solicitudes y proyectos). */
async function usosPorNombre(tx: DbExecutor): Promise<Map<string, number>> {
  const grupos = [
    await tx
      .select({ nombre: expedientes.programa, n: count() })
      .from(expedientes)
      .groupBy(expedientes.programa),
    await tx
      .select({ nombre: solicitudes.programa, n: count() })
      .from(solicitudes)
      .groupBy(solicitudes.programa),
    await tx
      .select({ nombre: proyectosTaller.programa, n: count() })
      .from(proyectosTaller)
      .groupBy(proyectosTaller.programa),
  ].flat();
  const usos = new Map<string, number>();
  for (const g of grupos) {
    if (g.nombre) usos.set(g.nombre, (usos.get(g.nombre) ?? 0) + g.n);
  }
  return usos;
}

const aDTO = (p: Programa, usos: Map<string, number>): ProgramaGestionDTO => ({
  codigo: p.codigo,
  nombre: p.nombre,
  activo: p.activo,
  usos: usos.get(p.nombre) ?? 0,
});

export async function listarProgramasGestion(tx: DbExecutor = db): Promise<ProgramaGestionDTO[]> {
  const filas = await tx.select().from(programas).orderBy(asc(programas.nombre));
  const usos = await usosPorNombre(tx);
  return filas.map((p) => aDTO(p, usos));
}

export async function programaGestion(
  tx: DbExecutor,
  codigo: string,
): Promise<ProgramaGestionDTO | null> {
  const filas = await tx.select().from(programas).where(eq(programas.codigo, codigo)).limit(1);
  return filas[0] ? aDTO(filas[0], await usosPorNombre(tx)) : null;
}
