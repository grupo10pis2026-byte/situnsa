/**
 * Catálogo de formatos gestionables: un formato = plantilla DOCX física
 * (tipo canónico × variante 1|2 tesistas). Se arma desde el catálogo
 * canónico de `@pis/contracts` y los nombres de `@pis/domain` (PLANTILLAS).
 * La categoría Mesa de Partes (`MP`) agrupa formatos en blanco para el
 * postulante: no se generan con datos del expediente.
 */
import {
  DOCUMENTOS_1_TESISTA_ETAPA_01,
  DOCUMENTOS_1_TESISTA_ETAPA_02,
  DOCUMENTOS_2_TESISTAS_ETAPA_01,
  DOCUMENTOS_2_TESISTAS_ETAPA_02,
  ETAPA_MESA_DE_PARTES,
  FORMATOS_MESA_DE_PARTES,
  METADATA_DOCUMENTOS_2_TESISTAS_E2,
} from "@pis/contracts";
import { esPorParticipante, PLANTILLAS } from "@pis/domain";
import { archivoBasePlantilla } from "../../infra/docx/render-docx.js";

export type Variante = 1 | 2;
export type EtapaFormato = "E1" | "E2" | "MP";
/** Etapas del expediente (las que se generan con «Insertar datos en documentos»). */
export type EtapaExpediente = "E1" | "E2";

export interface FormatoCatalogo {
  readonly tipo: string;
  readonly variante: Variante;
  /** Etapa vigente (la original o la que eligió el área). */
  readonly etapa: EtapaFormato;
  /**
   * Etapa de la plantilla base del repositorio (ubica el archivo en
   * `ETAPA01/ETAPA02/MESA_DE_PARTES`); `null` en un formato agregado por el área.
   */
  readonly etapaBase: EtapaFormato | null;
  /** true = formato nuevo agregado por el área (sin plantilla base). */
  readonly agregado: boolean;
  /** true = el área lo eliminó: no se genera ni se lista (se puede restaurar). */
  readonly archivado: boolean;
  /** Nombre vigente (el original o el que eligió el área). */
  readonly nombre: string;
  /** Nombre con el que viene del sistema; `null` en un formato agregado por el área. */
  readonly nombreOriginal: string | null;
  readonly archivoBase: string;
  /** Requisito del wizard de Mesa de Partes que cubre (solo formatos `MP` del sistema). */
  readonly requisito: string | null;
}

/** Fila de `formatos_catalogo` que importa al catálogo (ver `@pis/db`). */
export interface AjusteCatalogo {
  readonly tipo: string;
  readonly variante: number;
  readonly etapa: string;
  readonly nombre: string | null;
  readonly agregado: boolean;
  readonly archivado: boolean;
}

/** Tipos alternativos del motor que comparten archivo físico con un tipo canónico. */
const ALIAS: Readonly<Record<string, string>> = {
  SOLICITUD_INSCRIPCION: "ANEXO_17",
  OFICIO_CIRCULAR: "OFICIO_CIRCULAR_TERNA",
  OBSERVACIONES_PLAN_TESIS: "OBSERVACIONES_PLAN",
  INFORME_ASESORAMIENTO: "ANEXO_08",
  ANEXO_18: "ANEXO_08",
  ANEXO_33: "RESOLUCION_DECANAL",
};

/**
 * Tipo canónico del formato que usa `tipo` al generar: con 1 tesista los
 * `_P1/_P2` comparten la plantilla individual; con 2 tesistas los anexos
 * por participante usan su propia plantilla (`_P1` por defecto).
 */
export function tipoFormatoCanonico(tipo: string, variante: Variante): string {
  const t = ALIAS[tipo] ?? tipo;
  if (variante === 1) return t.replace(/_P[12]$/, "");
  if (esPorParticipante(t)) return `${t}_P1`;
  return t;
}

function nombreDe(tipo: string): string {
  // El Anexo 17 se genera como SOLICITUD_INSCRIPCION: sin el alias saldría su código.
  const p =
    PLANTILLAS.find((x) => x.tipo === tipo) ?? PLANTILLAS.find((x) => ALIAS[x.tipo] === tipo);
  if (p) return p.nombre;
  const base = PLANTILLAS.find((x) => x.tipo === tipo.replace(/_P[12]$/, ""));
  const n = tipo.match(/_P([12])$/)?.[1];
  return base ? `${base.nombre}${n ? ` — participante ${n}` : ""}` : tipo;
}

function entrada(tipo: string, variante: Variante, etapa: EtapaFormato): FormatoCatalogo {
  const nombre = nombreDe(tipo);
  return {
    tipo,
    variante,
    etapa,
    etapaBase: etapa,
    agregado: false,
    archivado: false,
    nombre,
    nombreOriginal: nombre,
    archivoBase: archivoBasePlantilla(tipo, variante) ?? `${tipo}.docx`,
    requisito: null,
  };
}

function entradaMesaDePartes(
  f: (typeof FORMATOS_MESA_DE_PARTES)[number],
  variante: Variante,
): FormatoCatalogo {
  return {
    tipo: f.tipo,
    variante,
    etapa: ETAPA_MESA_DE_PARTES,
    etapaBase: ETAPA_MESA_DE_PARTES,
    agregado: false,
    archivado: false,
    nombre: f.nombre,
    nombreOriginal: f.nombre,
    archivoBase: archivoBasePlantilla(f.tipo, variante) ?? archivoDeNombre(f.nombre),
    requisito: f.requisito,
  };
}

function construir(): FormatoCatalogo[] {
  const lista: FormatoCatalogo[] = [];
  for (const t of DOCUMENTOS_1_TESISTA_ETAPA_01) lista.push(entrada(t, 1, "E1"));
  for (const t of DOCUMENTOS_1_TESISTA_ETAPA_02) lista.push(entrada(t, 1, "E2"));
  for (const t of DOCUMENTOS_2_TESISTAS_ETAPA_01) lista.push(entrada(t, 2, "E1"));
  for (const t of DOCUMENTOS_2_TESISTAS_ETAPA_02) {
    const meta = METADATA_DOCUMENTOS_2_TESISTAS_E2[t];
    const tipos = meta.alcance === "participante" && meta.subdocumentos ? meta.subdocumentos : [t];
    for (const sub of tipos) lista.push(entrada(sub, 2, "E2"));
  }
  for (const variante of [1, 2] as const) {
    for (const f of FORMATOS_MESA_DE_PARTES) lista.push(entradaMesaDePartes(f, variante));
  }
  return lista;
}

/** Formatos del sistema en su etapa original (sin los ajustes del área). */
export const CATALOGO_FORMATOS: readonly FormatoCatalogo[] = construir();

export function esEtapaFormato(v: unknown): v is EtapaFormato {
  return v === "E1" || v === "E2" || v === ETAPA_MESA_DE_PARTES;
}

/** true = formato de Mesa de Partes (en blanco para el postulante, no se genera). */
export function esDeMesaDePartes(f: { readonly etapa: EtapaFormato }): boolean {
  return f.etapa === ETAPA_MESA_DE_PARTES;
}

/** Nombre del archivo que se descarga para un formato agregado (sin caracteres de ruta). */
export function archivoDeNombre(nombre: string): string {
  const limpio = nombre
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return `${limpio || "FORMATO"}.docx`;
}

/**
 * Catálogo vigente = formatos del sistema (con la etapa y el nombre que eligió el área)
 * + formatos agregados por el área. Puro: los ajustes vienen de la DB.
 * `incluirArchivados` sirve para resolver nombres de documentos ya generados.
 */
export function aplicarAjustes(
  base: readonly FormatoCatalogo[],
  ajustes: readonly AjusteCatalogo[],
  opciones: { incluirArchivados?: boolean } = {},
): FormatoCatalogo[] {
  const clave = (tipo: string, variante: number) => `${variante}:${tipo}`;
  const porClave = new Map(ajustes.map((a) => [clave(a.tipo, a.variante), a]));
  const lista: FormatoCatalogo[] = [];
  for (const f of base) {
    const a = porClave.get(clave(f.tipo, f.variante));
    if (!a || a.agregado) {
      lista.push(f);
      continue;
    }
    if (a.archivado && !opciones.incluirArchivados) continue;
    const nombre = a.nombre?.trim() || f.nombre;
    lista.push({
      ...f,
      etapa: esEtapaFormato(a.etapa) ? a.etapa : f.etapa,
      archivado: a.archivado,
      nombre,
      // Con nombre propio, la plantilla también se descarga con ese nombre.
      archivoBase: nombre === f.nombre ? f.archivoBase : archivoDeNombre(nombre),
    });
  }
  const enBase = new Set(base.map((f) => clave(f.tipo, f.variante)));
  for (const a of ajustes) {
    if (!a.agregado || enBase.has(clave(a.tipo, a.variante))) continue;
    if (a.archivado && !opciones.incluirArchivados) continue;
    if (!esEtapaFormato(a.etapa) || (a.variante !== 1 && a.variante !== 2)) continue;
    const nombre = a.nombre?.trim() || a.tipo;
    lista.push({
      tipo: a.tipo,
      variante: a.variante,
      etapa: a.etapa,
      etapaBase: null,
      agregado: true,
      archivado: a.archivado,
      nombre,
      nombreOriginal: null,
      archivoBase: archivoDeNombre(nombre),
      requisito: null,
    });
  }
  return lista;
}

function formatoDeTipo(
  catalogo: readonly FormatoCatalogo[],
  tipo: string,
  variante: Variante,
): FormatoCatalogo | null {
  const canon = tipoFormatoCanonico(tipo, variante);
  return catalogo.find((f) => f.variante === variante && f.tipo === canon) ?? null;
}

/**
 * Etapa en la que el expediente muestra un tipo documental según el catálogo
 * de su variante. `soloAjustes` = solo si el área lo movió o lo agregó (el
 * checklist conserva su etapa configurada); sin él, la etapa vigente del
 * formato (documentos ya generados, aunque el formato se haya movido después).
 * Los formatos de Mesa de Partes no pertenecen a ninguna etapa del expediente.
 */
export function etapaEnExpediente(
  catalogo: readonly FormatoCatalogo[],
  tipo: string,
  variante: Variante,
  opciones: { soloAjustes?: boolean } = {},
): EtapaExpediente | null {
  const f = formatoDeTipo(catalogo, tipo, variante);
  if (!f || f.etapa === ETAPA_MESA_DE_PARTES) return null;
  if (opciones.soloAjustes && !f.agregado && f.etapa === f.etapaBase) return null;
  return f.etapa;
}

/** true = el área cambió el nombre de un formato del sistema. */
export function estaRenombrado(f: Pick<FormatoCatalogo, "nombre" | "nombreOriginal">): boolean {
  return f.nombreOriginal !== null && f.nombre !== f.nombreOriginal;
}

/** Usan la plantilla de otro tipo, pero son otro documento: no heredan su nombre. */
const DOCUMENTO_PROPIO: ReadonlySet<string> = new Set(["ANEXO_18", "ANEXO_33"]);

/**
 * Nombre que el área le dio al formato de `tipo`: el de un formato agregado
 * (incluso archivado) o el de uno del sistema que renombró. `null` = se usa el
 * nombre habitual del documento.
 */
export function nombreElegido(
  catalogo: readonly FormatoCatalogo[],
  tipo: string,
  variante: Variante,
): string | null {
  const buscado = DOCUMENTO_PROPIO.has(tipo) ? tipo : (ALIAS[tipo] ?? tipo);
  const f = catalogo.find((x) => x.variante === variante && x.tipo === buscado);
  return f && (f.agregado || estaRenombrado(f)) ? f.nombre : null;
}

/** Nombres elegidos por el área en la variante, por tipo documental (incluye los alias). */
export function nombresElegidos(
  catalogo: readonly FormatoCatalogo[],
  variante: Variante,
): Record<string, string> {
  const tipos = [
    ...catalogo.filter((f) => f.variante === variante).map((f) => f.tipo),
    ...Object.keys(ALIAS),
  ];
  return Object.fromEntries(
    tipos.flatMap((t) => {
      const nombre = nombreElegido(catalogo, t, variante);
      return nombre ? [[t, nombre]] : [];
    }),
  );
}

/** Prefijo de los tipos de formatos agregados: nunca choca con un tipo del sistema. */
export const PREFIJO_AGREGADO = "AREA_";

/**
 * Tipo estable para un formato agregado, derivado del nombre
 * (`Constancia de egresado` → `AREA_CONSTANCIA_DE_EGRESADO`), con sufijo
 * `_2`, `_3`… si ya existe en la variante.
 */
export function tipoParaNombre(nombre: string, existentes: ReadonlySet<string>): string {
  const slug = nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
  const base = `${PREFIJO_AGREGADO}${slug || "FORMATO"}`;
  if (!existentes.has(base)) return base;
  for (let n = 2; ; n++) {
    const candidato = `${base}_${n}`;
    if (!existentes.has(candidato)) return candidato;
  }
}

export function buscarFormato(tipo: string, variante: number): FormatoCatalogo | null {
  return CATALOGO_FORMATOS.find((f) => f.tipo === tipo && f.variante === variante) ?? null;
}
