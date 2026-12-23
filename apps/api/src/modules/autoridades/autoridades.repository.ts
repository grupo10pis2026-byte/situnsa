import type { AutoridadDTO, AutoridadTipo } from "@pis/contracts";
import { autoridades, type DbExecutor, expedientes, jurados, usuarios } from "@pis/db";
import { contarExpedientes, type PersonaRegistrada } from "@pis/domain";
import { and, eq, inArray } from "drizzle-orm";

/**
 * Asesores, autoridades y jurados registrados (también los inactivos: siguen
 * figurando en expedientes anteriores). Sirve para separar los apellidos del
 * nombre que el expediente guarda como texto.
 */
export async function padronDeAutoridades(ex: DbExecutor): Promise<PersonaRegistrada[]> {
  const [deAutoridades, deJurados, deUsuarios] = await Promise.all([
    ex
      .select({
        nombres: autoridades.nombres,
        apellidoPaterno: autoridades.apellidoPaterno,
        apellidoMaterno: autoridades.apellidoMaterno,
        grado: autoridades.grado,
      })
      .from(autoridades),
    ex
      .select({
        nombres: jurados.nombres,
        apellidoPaterno: jurados.apellidoPaterno,
        apellidoMaterno: jurados.apellidoMaterno,
        grado: jurados.grado,
      })
      .from(jurados),
    ex
      .select({
        nombres: usuarios.nombres,
        apellidoPaterno: usuarios.apellidoPaterno,
        apellidoMaterno: usuarios.apellidoMaterno,
        grado: usuarios.grado,
      })
      .from(usuarios)
      .where(inArray(usuarios.rol, ["ASESOR", "JURADO"])),
  ]);
  return [...deAutoridades, ...deJurados, ...deUsuarios];
}

type Ficha = Omit<AutoridadDTO, "expedientes">;

/** Textos con que cada expediente nombra a sus autoridades. */
async function autoridadesPorExpediente(ex: DbExecutor): Promise<Array<Array<string | null>>> {
  const filas = await ex
    .select({
      asesor: expedientes.asesorNombre,
      coAsesor: expedientes.coAsesor,
      presidente: expedientes.presidente,
      secretario: expedientes.secretario,
      integrante: expedientes.integrante,
      presidenteE2: expedientes.presidenteE2,
      secretarioE2: expedientes.secretarioE2,
      vocalE2: expedientes.vocalE2,
      suplenteE2: expedientes.suplenteE2,
    })
    .from(expedientes);
  return filas.map((f) => Object.values(f));
}

/**
 * Autoridades elegibles en el expediente, por orden alfabético. Los asesores se
 * leen siempre de `usuarios` (los gestiona el módulo de asesores): las filas
 * ASESOR de `autoridades` son una copia antigua y solo cuentan si esa persona
 * ya no tiene cuenta.
 */
export async function listarAutoridades(
  ex: DbExecutor,
  filtro: { id?: string; tipo?: AutoridadTipo; activo?: boolean } = {},
): Promise<AutoridadDTO[]> {
  const [registradas, cuentas, textos] = await Promise.all([
    ex
      .select()
      .from(autoridades)
      .where(
        and(
          filtro.id ? eq(autoridades.id, filtro.id) : undefined,
          filtro.tipo ? eq(autoridades.tipo, filtro.tipo) : undefined,
        ),
      ),
    filtro.id || (filtro.tipo && filtro.tipo !== "ASESOR")
      ? []
      : ex
          .select()
          .from(usuarios)
          .where(inArray(usuarios.rol, ["ASESOR"])),
    autoridadesPorExpediente(ex),
  ]);
  const conCuenta = new Set(cuentas.map((u) => u.dni));
  const fichas: Ficha[] = [
    ...registradas.filter((a) => a.tipo !== "ASESOR" || !conCuenta.has(a.dni)),
    ...cuentas.map((u) => ({ ...u, tipo: "ASESOR" })),
  ]
    .filter((p) => filtro.activo === undefined || p.activo === filtro.activo)
    .map((p) => ({
      id: p.id,
      tipo: p.tipo as AutoridadTipo,
      dni: p.dni,
      nombres: p.nombres,
      apellidoPaterno: p.apellidoPaterno,
      apellidoMaterno: p.apellidoMaterno,
      apellidos: p.apellidos,
      email: p.email,
      telefono: p.telefono,
      grado: p.grado,
      activo: p.activo,
      createdAt: p.createdAt.toISOString(),
    }));
  const usos = contarExpedientes(fichas, textos);
  return fichas
    .map((f) => ({ ...f, expedientes: usos.get(f) ?? 0 }))
    .sort((a, b) =>
      `${a.apellidos} ${a.nombres}`.localeCompare(`${b.apellidos} ${b.nombres}`, "es"),
    );
}

export async function autoridadPorId(ex: DbExecutor, id: string): Promise<AutoridadDTO | null> {
  return (await listarAutoridades(ex, { id }))[0] ?? null;
}

export interface DatosPersona {
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string;
  email: string;
  telefono: string | null;
  grado: string | null;
}

/** Una persona, una ficha: sus datos se corrigen a la vez en todos sus cargos. */
export async function actualizarCargosDe(
  tx: DbExecutor,
  dni: string,
  datos: DatosPersona,
): Promise<void> {
  const { grado, ...resto } = datos;
  await tx
    .update(autoridades)
    // El grado es obligatorio en el padrón: uno vacío no borra el registrado.
    .set({ ...resto, ...(grado ? { grado } : {}), updatedAt: new Date() })
    .where(eq(autoridades.dni, dni));
}
