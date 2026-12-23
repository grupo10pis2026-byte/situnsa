/**
 * Lectura de grupos de documentos y resolución de cada miembro a su archivo
 * vigente (documento cargado de mayor versión o formato generado del tipo).
 */
import type { ElegibleGrupoDTO, GrupoDocumentosDTO } from "@pis/contracts";
import {
  type DbExecutor,
  documentos,
  documentosGenerados,
  gruposDocumentos,
  gruposDocumentosItems,
  usuarios,
} from "@pis/db";
import {
  type FuenteDocumentoGrupo,
  PLANTILLAS,
  resolverNombreArchivoDescarga,
  tipoBaseGrupo,
  tiposVigentesDeMiembro,
} from "@pis/domain";
import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import { leerChecklist } from "../expedientes/expedientes.repository.js";
import { esDeMesaDePartes, nombreElegido } from "../formatos/catalogo-formatos.js";
import { catalogoVigente, nombresDeExpediente } from "../formatos/formatos.repository.js";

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

/**
 * Tipos que se pueden agrupar: plantillas del sistema y formatos agregados por
 * el área (cargados y generados) + requisitos del checklist (solo cargados).
 */
export async function catalogoElegibles(db: DbExecutor): Promise<ElegibleGrupoDTO[]> {
  const [checklist, formatos] = await Promise.all([leerChecklist(db), catalogoVigente(db)]);
  // Un grupo sirve para 1 y 2 tesistas: el nombre del área vale si no difiere entre variantes.
  const renombrado = (tipo: string): string | null => {
    const nombres = ([1, 2] as const)
      .filter((v) => formatos.some((f) => f.variante === v && f.tipo === tipo))
      .map((v) => nombreElegido(formatos, tipo, v));
    return nombres.every((n) => n === nombres[0]) ? (nombres[0] ?? null) : null;
  };
  const generables = new Map<string, { nombre: string; etapa: string }>();
  for (const p of PLANTILLAS) {
    if (tipoBaseGrupo(p.tipo) === p.tipo) generables.set(p.tipo, p);
  }
  for (const f of formatos) {
    if (f.agregado && !esDeMesaDePartes(f) && !generables.has(f.tipo)) generables.set(f.tipo, f);
  }
  const cargables = new Map<string, { nombre: string; etapa: string }>(
    checklist.map((c) => [c.tipo, c]),
  );
  for (const [tipo, g] of generables) if (!cargables.has(tipo)) cargables.set(tipo, g);
  const lista = (fuente: FuenteDocumentoGrupo, m: typeof generables): ElegibleGrupoDTO[] =>
    [...m]
      .map(([tipo, x]) => ({ fuente, tipo, nombre: renombrado(tipo) ?? x.nombre, etapa: x.etapa }))
      .sort((x, y) => x.etapa.localeCompare(y.etapa));
  return [...lista("CARGADO", cargables), ...lista("GENERADO", generables)];
}

export async function listarGrupos(db: DbExecutor): Promise<GrupoDocumentosDTO[]> {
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
    .orderBy(asc(gruposDocumentos.createdAt));
  if (grupos.length === 0) return [];
  const [items, catalogo] = await Promise.all([
    itemsDeGrupos(
      db,
      grupos.map((g) => g.id),
    ),
    catalogoElegibles(db),
  ]);
  const nombres = new Map(catalogo.map((c) => [`${c.fuente}:${c.tipo}`, c.nombre]));
  return grupos.map((g) => ({
    id: g.id,
    nombre: g.nombre,
    creadoPor: g.creadorNombres ? `${g.creadorNombres} ${g.creadorApellidos ?? ""}`.trim() : null,
    createdAt: g.createdAt.toISOString(),
    updatedAt: g.updatedAt.toISOString(),
    documentos: items
      .filter((i) => i.grupoId === g.id)
      .map((i) => ({
        fuente: i.fuente,
        tipo: i.tipo,
        nombre: nombres.get(`${i.fuente}:${i.tipo}`) ?? i.tipo,
      })),
  }));
}

export async function grupoPorId(db: DbExecutor, grupoId: string) {
  const [g] = await db
    .select()
    .from(gruposDocumentos)
    .where(eq(gruposDocumentos.id, grupoId))
    .limit(1);
  return g ?? null;
}

/**
 * Archivos vigentes del expediente para cada miembro (mismo orden). Un miembro
 * puede dar dos archivos (2 tesistas) o ninguno (se lista en el LEEME).
 */
export async function resolverArchivos(
  db: DbExecutor,
  expedienteId: string,
  codigoExpediente: string,
  miembros: ReadonlyArray<{ fuente: FuenteDocumentoGrupo; tipo: string }>,
): Promise<ArchivoMiembro[][]> {
  const [v, elegidos] = await Promise.all([
    vigentesDe(db, expedienteId),
    nombresDeExpediente(expedienteId, db),
  ]);
  return miembros.map((m) => {
    const mapa = m.fuente === "CARGADO" ? v.cargados : v.generados;
    return tiposVigentesDeMiembro(m.tipo, (t) => mapa.has(t)).flatMap((tipo): ArchivoMiembro[] => {
      const fila = mapa.get(tipo);
      if (!fila) return [];
      const ext = fila.ruta.toLowerCase().endsWith(".docx") ? "docx" : "pdf";
      const base = resolverNombreArchivoDescarga(codigoExpediente, tipo, ext, elegidos[tipo]);
      // El formato generado y el documento firmado del mismo tipo comparten nombre.
      const nombre = m.fuente === "GENERADO" ? base.replace(/(\.[a-z]+)$/u, " (formato)$1") : base;
      return [{ ...fila, fuente: m.fuente, tipo, nombre }];
    });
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

/** ¿Otro grupo ya usa ese nombre (sin distinguir mayúsculas ni tildes)? */
export async function nombreOcupado(
  db: DbExecutor,
  nombreClave: string,
  excepto?: string,
): Promise<boolean> {
  const filas = await db
    .select({ id: gruposDocumentos.id })
    .from(gruposDocumentos)
    .where(
      and(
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
