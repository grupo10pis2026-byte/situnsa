/**
 * Lectura de grupos de documentos y resolución de cada miembro a su archivo
 * vigente (documento cargado de mayor versión o formato generado del tipo).
 */
import type { GrupoDocumentosDTO } from "@pis/contracts";
import {
  type DbExecutor,
  documentos,
  documentosGenerados,
  expedientes,
  gruposDocumentos,
  gruposDocumentosItems,
  usuarios,
} from "@pis/db";
import {
  DomainError,
  type FuenteDocumentoGrupo,
  fail,
  ok,
  type Result,
  resolverNombreArchivoDescarga,
} from "@pis/domain";
import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";

/** Archivo resuelto: en disco (`ruta`) y, como respaldo, su copia en la BD. */
export interface ArchivoMiembro {
  readonly id: string;
  readonly fuente: FuenteDocumentoGrupo;
  readonly tipo: string;
  readonly nombre: string;
  readonly version: number;
  readonly ruta: string;
  readonly tieneCopiaBd: boolean;
}

/** Metadatos de la versión vigente (sin el `bytea`: listar no debe cargar archivos). */
interface Vigente {
  readonly id: string;
  readonly version: number;
  readonly ruta: string;
  readonly tieneCopiaBd: boolean;
}

interface Vigentes {
  cargados: Map<string, Vigente>;
  generados: Map<string, Vigente>;
}

async function vigentesDe(db: DbExecutor, expedienteId: string): Promise<Vigentes> {
  const [docs, gens] = await Promise.all([
    db
      .select({
        id: documentos.id,
        tipo: documentos.tipo,
        version: documentos.version,
        ruta: documentos.ruta,
        tieneCopiaBd: sql<boolean>`${documentos.archivoContenido} is not null`,
      })
      .from(documentos)
      .where(eq(documentos.expedienteId, expedienteId)),
    db
      .select({
        id: documentosGenerados.id,
        tipo: documentosGenerados.tipo,
        version: documentosGenerados.version,
        ruta: documentosGenerados.ruta,
        tieneCopiaBd: sql<boolean>`${documentosGenerados.archivoContenido} is not null`,
      })
      .from(documentosGenerados)
      .where(eq(documentosGenerados.expedienteId, expedienteId)),
  ]);
  const cargados = new Map<string, Vigente>();
  for (const d of docs) {
    const prev = cargados.get(d.tipo);
    if (!prev || d.version > prev.version) cargados.set(d.tipo, d);
  }
  return { cargados, generados: new Map(gens.map((g) => [g.tipo, g])) };
}

/** Mismo criterio que el checklist: `…_P1` hereda el documento del tipo base (1 tesista). */
function vigenteDe(v: Vigentes, fuente: FuenteDocumentoGrupo, tipo: string): Vigente | undefined {
  const mapa = fuente === "CARGADO" ? v.cargados : v.generados;
  return mapa.get(tipo) ?? (tipo.endsWith("_P1") ? mapa.get(tipo.slice(0, -3)) : undefined);
}

const TROZO_BD = 1024 * 1024;

/**
 * Copia del archivo guardada en la BD, leída por trozos: nunca se carga el
 * `bytea` completo en memoria. Respaldo para cuando el volumen no lo tiene.
 */
export async function* leerCopiaBd(
  db: DbExecutor,
  fuente: FuenteDocumentoGrupo,
  id: string,
): AsyncGenerator<Uint8Array> {
  const tabla = fuente === "CARGADO" ? documentos : documentosGenerados;
  for (let desde = 1; ; desde += TROZO_BD) {
    const [fila] = await db
      .select({
        trozo: sql<Buffer | null>`substring(${tabla.archivoContenido} from ${desde}::int for ${TROZO_BD}::int)`,
      })
      .from(tabla)
      .where(eq(tabla.id, id));
    const trozo = fila?.trozo;
    if (!trozo || trozo.length === 0) return;
    yield trozo;
    if (trozo.length < TROZO_BD) return;
  }
}

export async function listarGrupos(
  db: DbExecutor,
  expedienteId: string,
): Promise<GrupoDocumentosDTO[]> {
  const grupos = await db
    .select({
      id: gruposDocumentos.id,
      nombre: gruposDocumentos.nombre,
      createdAt: gruposDocumentos.createdAt,
      updatedAt: gruposDocumentos.updatedAt,
      creadorNombres: usuarios.nombres,
      creadorApellidos: usuarios.apellidos,
    })
    .from(gruposDocumentos)
    .leftJoin(usuarios, eq(usuarios.id, gruposDocumentos.creadoPor))
    .where(eq(gruposDocumentos.expedienteId, expedienteId))
    .orderBy(asc(gruposDocumentos.createdAt));
  if (grupos.length === 0) return [];
  const items = await db
    .select()
    .from(gruposDocumentosItems)
    .where(
      inArray(
        gruposDocumentosItems.grupoId,
        grupos.map((g) => g.id),
      ),
    )
    .orderBy(asc(gruposDocumentosItems.orden));
  const v = await vigentesDe(db, expedienteId);
  return grupos.map((g) => ({
    id: g.id,
    nombre: g.nombre,
    creadoPor: g.creadorNombres ? `${g.creadorNombres} ${g.creadorApellidos ?? ""}`.trim() : null,
    createdAt: g.createdAt.toISOString(),
    updatedAt: g.updatedAt.toISOString(),
    documentos: items
      .filter((i) => i.grupoId === g.id)
      .map((i) => {
        const fila = vigenteDe(v, i.fuente, i.tipo);
        return {
          fuente: i.fuente,
          tipo: i.tipo,
          disponible: fila !== undefined,
          version: fila?.version ?? null,
        };
      }),
  }));
}

export async function grupoDeExpediente(db: DbExecutor, expedienteId: string, grupoId: string) {
  const [g] = await db
    .select()
    .from(gruposDocumentos)
    .where(and(eq(gruposDocumentos.id, grupoId), eq(gruposDocumentos.expedienteId, expedienteId)))
    .limit(1);
  return g ?? null;
}

/**
 * Resuelve los miembros de los grupos a archivos vigentes (mismo orden);
 * `null` si el documento ya no existe (se lista en el LEEME del ZIP).
 */
export async function resolverArchivos(
  db: DbExecutor,
  expedienteId: string,
  codigoExpediente: string,
  miembros: ReadonlyArray<{ fuente: FuenteDocumentoGrupo; tipo: string }>,
): Promise<Array<ArchivoMiembro | null>> {
  const v = await vigentesDe(db, expedienteId);
  const filas = miembros.map((m) => vigenteDe(v, m.fuente, m.tipo));
  return miembros.map((m, i): ArchivoMiembro | null => {
    const fila = filas[i];
    if (!fila) return null;
    const ext = fila.ruta.toLowerCase().endsWith(".docx") ? "docx" : "pdf";
    const base = resolverNombreArchivoDescarga(codigoExpediente, m.tipo, ext);
    // El formato generado y el documento firmado del mismo tipo comparten nombre.
    const nombre = m.fuente === "GENERADO" ? base.replace(/(\.[a-z]+)$/u, " (formato)$1") : base;
    return { ...fila, fuente: m.fuente, tipo: m.tipo, nombre };
  });
}

export async function itemsDeGrupos(db: DbExecutor, grupoIds: readonly string[]) {
  if (grupoIds.length === 0) return [];
  return db
    .select()
    .from(gruposDocumentosItems)
    .where(inArray(gruposDocumentosItems.grupoId, [...grupoIds]))
    .orderBy(asc(gruposDocumentosItems.orden));
}

/** Expediente al que se le pueden editar grupos (existe y no está anulado). */
export async function expedienteEditable(
  db: DbExecutor,
  expedienteId: string,
): Promise<Result<{ estado: string; codigo: string }, DomainError>> {
  const [exp] = await db
    .select({ estado: expedientes.estado, codigo: expedientes.codigo })
    .from(expedientes)
    .where(eq(expedientes.id, expedienteId))
    .limit(1);
  if (!exp) return fail(new DomainError("NO_ENCONTRADO", "Expediente no encontrado"));
  if (exp.estado === "ANULADO") {
    return fail(new DomainError("TRANSICION_INVALIDA", "El expediente está anulado"));
  }
  return ok(exp);
}

/** ¿Otro grupo del expediente ya usa ese nombre (sin distinguir mayúsculas ni tildes)? */
export async function nombreOcupado(
  db: DbExecutor,
  expedienteId: string,
  nombreClave: string,
  excepto?: string,
): Promise<boolean> {
  const filas = await db
    .select({ id: gruposDocumentos.id })
    .from(gruposDocumentos)
    .where(
      and(
        eq(gruposDocumentos.expedienteId, expedienteId),
        eq(gruposDocumentos.nombreClave, nombreClave),
        ...(excepto ? [ne(gruposDocumentos.id, excepto)] : []),
      ),
    )
    .limit(1);
  return filas.length > 0;
}

export async function insertarMiembros(
  db: DbExecutor,
  grupoId: string,
  miembros: ReadonlyArray<{ fuente: FuenteDocumentoGrupo; tipo: string }>,
): Promise<void> {
  await db
    .insert(gruposDocumentosItems)
    .values(miembros.map((m, orden) => ({ grupoId, fuente: m.fuente, tipo: m.tipo, orden })));
}
