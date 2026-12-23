/**
 * Copia el jurado de E3 a los "Datos del expediente" (campos ETAPA 02 del
 * legado), que son los que leen las plantillas de documentos.
 *
 * - PRESIDENTE/SECRETARIO/SUPLENTE → presidenteE2/secretarioE2/suplenteE2.
 * - VOCAL → vocalE2 (el legado no tenía vocal; su "INTEGRANTE" es el asesor
 *   y no se toca).
 * - Al anular solo se vacían los campos que aún tienen el nombre que puso el
 *   sorteo: una corrección manual posterior se respeta.
 */
import { type DbExecutor, expedientes } from "@pis/db";
import { eq } from "drizzle-orm";

export const CAMPO_POR_ROL = {
  PRESIDENTE: "presidenteE2",
  SECRETARIO: "secretarioE2",
  VOCAL: "vocalE2",
  SUPLENTE: "suplenteE2",
} as const;

/** Nombre con grado, tal como se muestra en el sorteo y en los documentos. */
export const nombreCompleto = (j: { nombres: string; apellidos: string; grado?: string | null }) =>
  `${j.grado ? `${j.grado} ` : ""}${j.nombres} ${j.apellidos}`.trim();

export type CampoJurado = (typeof CAMPO_POR_ROL)[keyof typeof CAMPO_POR_ROL];
export type DatosJurado = Partial<Record<CampoJurado, string | null>>;

interface Asignacion {
  readonly rol: string;
  readonly nombre: string;
}

const campoDe = (rol: string): CampoJurado | undefined =>
  Object.hasOwn(CAMPO_POR_ROL, rol) ? CAMPO_POR_ROL[rol as keyof typeof CAMPO_POR_ROL] : undefined;

const igual = (a: string | null | undefined, b: string) =>
  (a ?? "").trim().replace(/\s+/g, " ").toLowerCase() ===
  b.trim().replace(/\s+/g, " ").toLowerCase();

/** Campos a escribir para las asignaciones dadas (roles sin campo se ignoran). */
export function datosDeAsignaciones(asignaciones: readonly Asignacion[]): DatosJurado {
  const datos: DatosJurado = {};
  for (const a of asignaciones) {
    const campo = campoDe(a.rol);
    if (campo) datos[campo] = a.nombre.trim();
  }
  return datos;
}

/** Campos a vaciar al anular: solo los que conservan el nombre del miembro que sale. */
export function datosAlRetirar(
  actuales: Readonly<Record<CampoJurado, string | null>>,
  salientes: readonly Asignacion[],
): DatosJurado {
  const datos: DatosJurado = {};
  for (const s of salientes) {
    const campo = campoDe(s.rol);
    if (campo && igual(actuales[campo], s.nombre)) datos[campo] = null;
  }
  return datos;
}

/** Escribe los campos en el expediente (dentro de la misma transacción). */
export async function escribirDatosJurado(
  tx: DbExecutor,
  expedienteId: string,
  datos: DatosJurado,
): Promise<void> {
  if (Object.keys(datos).length === 0) return;
  await tx
    .update(expedientes)
    .set({ ...datos, updatedAt: new Date() })
    .where(eq(expedientes.id, expedienteId));
}

/** Lee los campos de jurado actuales del expediente. */
export async function leerDatosJurado(
  tx: DbExecutor,
  expedienteId: string,
): Promise<Record<CampoJurado, string | null>> {
  const fila = await tx
    .select({
      presidenteE2: expedientes.presidenteE2,
      secretarioE2: expedientes.secretarioE2,
      vocalE2: expedientes.vocalE2,
      suplenteE2: expedientes.suplenteE2,
    })
    .from(expedientes)
    .where(eq(expedientes.id, expedienteId))
    .limit(1);
  return fila[0] ?? { presidenteE2: null, secretarioE2: null, vocalE2: null, suplenteE2: null };
}
