import { DomainError } from "../shared/domain-error.base.js";
import { fail, ok, type Result } from "../shared/result.js";

/**
 * Grupos de documentos, comunes a todos los expedientes: el área junta tipos
 * de documento bajo un nombre (p. ej. «Para Consejo de Facultad») y en cada
 * expediente se descargan sus archivos en un ZIP. Cada miembro se identifica por fuente + tipo
 * (no por versión): el ZIP siempre lleva la versión vigente.
 * Reglas puras; sin I/O (isomórfico, apto para el navegador).
 */

export const FUENTES_DOCUMENTO_GRUPO = ["CARGADO", "GENERADO"] as const;
export type FuenteDocumentoGrupo = (typeof FUENTES_DOCUMENTO_GRUPO)[number];

export interface MiembroGrupo {
  readonly fuente: FuenteDocumentoGrupo;
  readonly tipo: string;
}

export const NOMBRE_GRUPO_MAX = 120;
export const MIEMBROS_GRUPO_MAX = 100;

/**
 * Tipo común a 1 y 2 tesistas: los grupos son globales, así que
 * `ANEXO_01_DJ_P1` y `_P2` se guardan como `ANEXO_01_DJ`.
 */
export function tipoBaseGrupo(tipo: string): string {
  return tipo.replace(/_P[12]$/u, "");
}

/**
 * Tipos concretos que aporta un miembro en un expediente: con documentos por
 * participante, uno por cada uno (el 1 hereda el común); si no, el común.
 */
export function tiposVigentesDeMiembro(tipo: string, existe: (tipo: string) => boolean): string[] {
  const base = tipoBaseGrupo(tipo);
  const [p1, p2] = [`${base}_P1`, `${base}_P2`];
  if (existe(p1) || existe(p2)) {
    return [existe(p1) ? p1 : base, p2].filter(existe);
  }
  return existe(base) ? [base] : [];
}

/** Espacios colapsados y recortados (lo que se guarda y se compara). */
export function normalizarNombreGrupo(nombre: string): string {
  return nombre.replace(/\s+/g, " ").trim();
}

/** Clave de unicidad: sin distinguir mayúsculas ni tildes. */
export function claveNombreGrupo(nombre: string): string {
  return normalizarNombreGrupo(nombre).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * Valida nombre y miembros: nombre no vacío, al menos un documento, sin
 * repetidos (se conserva el primer orden de aparición).
 */
export function validarGrupoDocumentos(input: {
  nombre: string;
  documentos: readonly MiembroGrupo[];
}): Result<{ nombre: string; documentos: MiembroGrupo[] }, DomainError> {
  const nombre = normalizarNombreGrupo(input.nombre);
  if (!nombre) return fail(new DomainError("VALIDACION_FALLIDA", "Indique el nombre del grupo"));
  if (nombre.length > NOMBRE_GRUPO_MAX) {
    return fail(
      new DomainError(
        "VALIDACION_FALLIDA",
        `El nombre del grupo admite hasta ${NOMBRE_GRUPO_MAX} caracteres`,
      ),
    );
  }
  const vistos = new Set<string>();
  const documentos: MiembroGrupo[] = [];
  for (const d of input.documentos) {
    const tipo = tipoBaseGrupo(d.tipo.trim());
    if (!tipo || !FUENTES_DOCUMENTO_GRUPO.includes(d.fuente)) continue;
    const clave = `${d.fuente}:${tipo}`;
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    documentos.push({ fuente: d.fuente, tipo });
  }
  if (documentos.length === 0) {
    return fail(new DomainError("VALIDACION_FALLIDA", "Seleccione al menos un documento"));
  }
  if (documentos.length > MIEMBROS_GRUPO_MAX) {
    return fail(
      new DomainError(
        "VALIDACION_FALLIDA",
        `Un grupo admite hasta ${MIEMBROS_GRUPO_MAX} documentos`,
      ),
    );
  }
  return ok({ nombre, documentos });
}

/** Nombre de archivo seguro (sin separadores ni caracteres reservados de Windows). */
export function nombreArchivoSeguro(nombre: string): string {
  return nombre
    .replace(/[/\\?%*:|"<>]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/\p{Cc}/gu, "")
    .replace(/^[.\s]+|[.\s]+$/g, "")
    .trim();
}

/** `SET001 - Para Consejo.zip` */
export function nombreZipGrupo(codigoExpediente: string, nombreGrupo: string): string {
  const grupo = nombreArchivoSeguro(nombreGrupo) || "Grupo";
  return `${codigoExpediente} - ${grupo}.zip`;
}

/**
 * Nombres de las entradas del ZIP: prefijo de orden (`01 - …`) para respetar
 * el orden del grupo y desambiguar nombres repetidos (cargado vs. formato
 * del mismo tipo).
 */
export function nombresEntradasZip(nombres: readonly string[]): string[] {
  const ancho = Math.max(2, String(nombres.length).length);
  return nombres.map((n, i) => {
    const limpio = nombreArchivoSeguro(n) || `documento-${i + 1}`;
    return `${String(i + 1).padStart(ancho, "0")} - ${limpio}`;
  });
}
