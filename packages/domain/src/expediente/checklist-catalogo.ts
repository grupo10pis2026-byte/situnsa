/** Catálogo de checklist documental por etapa (INTERFACES §§7–8, RF-01/RF-03). Puro, sin I/O. */

import type { ClaveSubetapa } from "./seguimiento-catalogo.js";

export interface ChecklistDef {
  readonly tipo: string;
  readonly nombre: string;
  readonly etapa: "E1" | "E2";
  readonly obligatorio: boolean;
  /**
   * Subetapa que no puede finalizarse sin este documento (guarda de
   * reglas-avance.ts) y en la que el tesista lo carga (RN-06). `null` =
   * documento informativo sin guarda.
   */
  readonly requeridoEn: ClaveSubetapa | null;
}

/** Etapa 01 — documentos de entrada del plan (carga del tesista, E1.1). */
export const CHECKLIST_E1: readonly ChecklistDef[] = [
  {
    tipo: "SOLICITUD_INSCRIPCION",
    nombre: "Solicitud de inscripción del plan",
    etapa: "E1",
    obligatorio: true,
    requeridoEn: "E1_PRESENTACION_PLAN",
  },
  {
    tipo: "ACEPTACION_ASESORIA",
    nombre: "Formato de aceptación de asesoría",
    etapa: "E1",
    obligatorio: true,
    requeridoEn: "E1_PRESENTACION_PLAN",
  },
  {
    tipo: "PLAN_ESTRUCTURADO",
    nombre: "Plan estructurado de tesis",
    etapa: "E1",
    obligatorio: true,
    requeridoEn: "E1_PRESENTACION_PLAN",
  },
  {
    tipo: "DJ_CONFIDENCIALIDAD",
    nombre: "DJ de confidencialidad",
    etapa: "E1",
    obligatorio: true,
    requeridoEn: "E1_PRESENTACION_PLAN",
  },
  {
    tipo: "ANEXO_18",
    nombre: "Anexo 18",
    etapa: "E1",
    obligatorio: true,
    requeridoEn: "E1_PRESENTACION_PLAN",
  },
  {
    tipo: "ANEXO_33",
    nombre: "Anexo 33",
    etapa: "E1",
    obligatorio: true,
    requeridoEn: "E1_PRESENTACION_PLAN",
  },
];

/** Etapa 02 — actas y anexos del borrador/sustentación (RF-03/04/05). */
export const CHECKLIST_E2: readonly ChecklistDef[] = [
  {
    tipo: "ACTA_CONFORMIDAD",
    nombre: "Acta de conformidad de tesis",
    etapa: "E2",
    obligatorio: true,
    requeridoEn: "E2_CARGA_DOCUMENTOS",
  },
  {
    tipo: "ACTA_DICTAMEN",
    nombre: "Acta de dictamen de tesis",
    etapa: "E2",
    obligatorio: true,
    requeridoEn: "E3_CONFORMIDAD_FINAL",
  },
  {
    tipo: "ACTA_SUSTENTACION",
    nombre: "Acta de sustentación",
    etapa: "E2",
    obligatorio: true,
    requeridoEn: "E4_SUSTENTACION",
  },
  {
    tipo: "ANEXO_27",
    nombre: "Anexo N° 27 — Solicitud para optar título 2da especialidad",
    etapa: "E2",
    obligatorio: true,
    requeridoEn: "E2_CARGA_DOCUMENTOS",
  },
  {
    tipo: "ANEXO_01_DJ",
    nombre: "Anexo N° 01 — Declaración jurada",
    etapa: "E2",
    obligatorio: true,
    requeridoEn: "E2_CARGA_DOCUMENTOS",
  },
  {
    tipo: "ANEXO_02_DJ",
    nombre: "Anexo N° 02 — DJ no antecedentes penales y terrorismo",
    etapa: "E2",
    obligatorio: true,
    requeridoEn: "E2_CARGA_DOCUMENTOS",
  },
  {
    tipo: "ANEXO_32_VERACIDAD",
    nombre: "Anexo N° 32 — DJ veracidad de la información",
    etapa: "E2",
    obligatorio: true,
    requeridoEn: "E2_CARGA_DOCUMENTOS",
  },
  {
    // Formato de Secretaría General (Grados y Títulos): no bloquea la subetapa.
    tipo: "DJ_DATOS_PERSONALES",
    nombre: "DJ de veracidad de datos personales",
    etapa: "E2",
    obligatorio: false,
    requeridoEn: "E2_CARGA_DOCUMENTOS",
  },
  {
    tipo: "AUTORIZACION_IMPRESION",
    nombre: "Autorización de impresión de tesis",
    etapa: "E2",
    obligatorio: true,
    requeridoEn: "E4_SUSTENTACION",
  },
  {
    tipo: "AUTORIZACION_PUBLICACION",
    nombre: "Autorización de publicación de tesis",
    etapa: "E2",
    obligatorio: true,
    requeridoEn: "E5_REPOSITORIO",
  },
  {
    tipo: "CARATULA_FINAL",
    nombre: "Carátula plan de tesis final",
    etapa: "E2",
    obligatorio: false,
    requeridoEn: "E4_SUSTENTACION",
  },
];

export const CHECKLIST_COMPLETO: readonly ChecklistDef[] = [...CHECKLIST_E1, ...CHECKLIST_E2];

/**
 * Tipos de documentos cuya elaboración y carga corresponde al ALUMNO / TESISTA.
 * El tesista NO sube actas, autorizaciones ni documentos oficiales emitidos por jurados/Unidad.
 */
export const DOCUMENTOS_CARGA_TESISTA = new Set([
  // Etapa 01
  "SOLICITUD_INSCRIPCION",
  "ACEPTACION_ASESORIA",
  "PLAN_ESTRUCTURADO",
  "DJ_CONFIDENCIALIDAD",
  "ANEXO_18",
  "ANEXO_33",

  // Etapa 02
  "ANEXO_27",
  "ANEXO_01_DJ",
  "ANEXO_01_DJ_P1",
  "ANEXO_01_DJ_P2",
  "ANEXO_02_DJ",
  "ANEXO_02_DJ_P1",
  "ANEXO_02_DJ_P2",
  "ANEXO_32_VERACIDAD",
  "DJ_DATOS_PERSONALES",
  "DJ_DATOS_PERSONALES_P1",
  "DJ_DATOS_PERSONALES_P2",
]);

/** Documentos que con 2 tesistas se desdoblan en `_P1` y `_P2` (uno por participante). */
const DOCUMENTOS_POR_PARTICIPANTE = new Set(["ANEXO_01_DJ", "ANEXO_02_DJ", "DJ_DATOS_PERSONALES"]);

export function esPorParticipante(tipo: string): boolean {
  return DOCUMENTOS_POR_PARTICIPANTE.has(tipo);
}

/** Comprueba si el documento debe ser entregado por el tesista */
export function esDocumentoTesista(tipo: string): boolean {
  return DOCUMENTOS_CARGA_TESISTA.has(tipo);
}

/** Comprueba si el documento es emitido institucionalmente por la facultad / jurados / asesor */
export function esDocumentoInstitucional(tipo: string): boolean {
  return !DOCUMENTOS_CARGA_TESISTA.has(tipo);
}

/**
 * RN-06: documentos que el tesista puede cargar en este momento — los
 * requeridos en la subetapa activa, los OBSERVADOS (subsanación) y, durante
 * el levantamiento de observaciones del plan (E1.5), la nueva versión del plan.
 * Los documentos autogenerados o institucionales NUNCA pueden ser cargados por el tesista.
 */
export function cargaHabilitadaTesista(
  doc: { tipo: string; requeridoEn: string | null; estado: string },
  subetapaActiva: string | null,
): boolean {
  if (!esDocumentoTesista(doc.tipo)) return false;
  if (doc.estado === "OBSERVADO") return true;
  if (!subetapaActiva) return false;
  if (doc.requeridoEn === subetapaActiva) return true;
  return subetapaActiva === "E1_LEVANTAMIENTO" && doc.tipo === "PLAN_ESTRUCTURADO";
}
