/**
 * Reglas puras de los documentos del expediente (sin React ni I/O): nombres
 * oficiales, firma, campos pendientes, aviso prioritario y el modelo de vista
 * que comparten la tarjeta, la fila y la tabla compacta.
 */

export const PERSONAL = ["ADMIN_FIPS", "SECRETARIA", "DECANO"];
/** Roles que pueden registrar observaciones (mismo criterio que ModalObservacionesDocumento). */
export const ROLES_OBSERVADORES = [
  "ADMIN_FIPS",
  "SECRETARIA",
  "DECANO",
  "ASESOR",
  "ADMIN_SISTEMA",
  "RESP_TITULACION",
];

/**
 * Nombres oficiales según el listado normativo y de la facultad (para guiar al usuario
 * y al personal en el subtítulo plomo de cada tarjeta).
 */
export const NOMBRES_LISTADO_OFICIAL: Record<string, string> = {
  // Etapa 01
  SOLICITUD_INSCRIPCION: "Anexo 17 — Solicitud de inscripción del plan",
  ANEXO_17: "Anexo 17 — Solicitud de inscripción",
  ACEPTACION_ASESORIA: "Designación de asesor",
  PLAN_ESTRUCTURADO: "Tesis / Plan de Trabajo Académico",
  DJ_CONFIDENCIALIDAD: "Autorización de uso de información (Confidencialidad)",
  ANEXO_18: "Acta de conformidad de asesoramiento de proyecto",
  ANEXO_33: "Nombramiento de jurado evaluador",
  CARATULA_PLAN: "Carátula oficial de plan de tesis",
  DECRETO_APROBACION: "Decreto de aprobación del plan",
  ETIQUETAS: "Etiquetas institucionales de plan y empastado",
  OFICIO_CIRCULAR_TERNA: "Oficio circular — Designación de terna evaluadora",
  OFICIO_CIRCULAR: "Oficio circular — Designación de terna evaluadora",
  OBSERVACIONES_PLAN: "Formato de observaciones de plan de tesis",
  OBSERVACIONES_PLAN_TESIS: "Formato de observaciones de plan de tesis",

  // Etapa 02
  ACTA_CONFORMIDAD: "Acta de conformidad (Unidad)",
  ACTA_DICTAMEN: "Acta de dictamen (Unidad)",
  ACTA_SUSTENTACION: "Acta de sustentación (Unidad)",
  ANEXO_27: "Solicitud titulación — Anexo 27 (Alumno)",
  ANEXO_01_DJ: "Anexo 1 Autorización publicación digital (Alumno)",
  ANEXO_01_DJ_P1: "Anexo 1 Autorización publicación — Participante 01",
  ANEXO_01_DJ_P2: "Anexo 1 Autorización publicación — Participante 02",
  ANEXO_02_DJ: "DJ antecedentes penales / no terrorismo — Anexo 2 (Alumno)",
  ANEXO_02_DJ_P1: "Anexo 2 DJ no antecedentes — Participante 01",
  ANEXO_02_DJ_P2: "Anexo 2 DJ no antecedentes — Participante 02",
  ANEXO_32_VERACIDAD: "Declaración Jurada autenticidad — Anexo 32 (Alumno)",
  DJ_DATOS_PERSONALES: "DJ de veracidad de datos personales — Grados y Títulos (Alumno)",
  DJ_DATOS_PERSONALES_P1: "DJ de datos personales — Participante 01",
  DJ_DATOS_PERSONALES_P2: "DJ de datos personales — Participante 02",
  ACTA_LEVANTAMIENTO: "Acta de levantamiento de observaciones (Jurado)",
  CONSTANCIA_TRAMITE: "Constancia interna de expediente en trámite (Unidad)",
  AUTORIZACION_IMPRESION: "Autorización de impresión de tesis",
  AUTORIZACION_PUBLICACION: "Autorización de publicación de tesis",
  CARATULA_FINAL: "Carátula oficial de tesis final",
  ANEXO_08: "Acta de conformidad de asesoramiento de proyecto (Anexo 08)",
  INFORME_ASESORAMIENTO: "Acta de conformidad de asesoramiento de proyecto (Anexo 08)",
  INFORME_SIMILITUD: "Informe de similitud (Unidad)",
  OBSERVACIONES_TESIS: "Formato de observaciones de borrador de tesis",
  INVITACION_PUBLICA: "Invitación pública a sustentación",
  OFICIO_OTI_SIMILITUD: "Oficio formal a OTI para reporte de similitud",
  OFICIO_UGI_REPOSITORIO: "Oficio formal a UGI para repositorio institucional",
  RESOLUCION_DECANAL: "Nombramiento de jurado — Resolución Decanal (Unidad)",
  INFORME_SECRETARIA: "Aprobación de Consejo y emisión diploma (Informe Secretaría)",
  INFORME_SA_TESIS: "Informe de Secretaría Académica a la Comisión — Tesis",
  INFORME_SA_TRABAJO_ACADEMICO: "Informe de Secretaría Académica a la Comisión — Trabajo Académico",
};

/** Extrae y unifica los campos pendientes de la plantilla y del documento */
export function obtenerCamposPendientesUnificados(
  formatoPendientes?: string[],
  faltantes: string[] = [],
): string[] {
  return Array.from(
    new Set([
      ...(formatoPendientes ?? []),
      ...faltantes
        .filter(
          (f) =>
            f.startsWith("Campo pendiente: ") || f.startsWith("Campo pendiente en el formato: "),
        )
        .map((f) => f.replace(/^Campo pendiente( en el formato)?: /, "").trim()),
      ...faltantes.filter(
        (f) =>
          !f.startsWith("Campo pendiente: ") &&
          !f.startsWith("Campo pendiente en el formato: ") &&
          f !== "Falta adjuntar el archivo",
      ),
    ]),
  ).filter(Boolean);
}

/** Determina si un tipo documental requiere firma física o digital del interesado o jurado */
export function requiereFirma(tipo: string): boolean {
  const TIPOS_CON_FIRMA = new Set([
    "SOLICITUD_INSCRIPCION",
    "ANEXO_17",
    "ACEPTACION_ASESORIA",
    "DJ_CONFIDENCIALIDAD",
    "ANEXO_18",
    "ANEXO_33",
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
    "ACTA_CONFORMIDAD",
    "ACTA_LEVANTAMIENTO",
    "CONSTANCIA_TRAMITE",
    "ACTA_DICTAMEN",
    "ACTA_SUSTENTACION",
    "ANEXO_08",
    "AUTORIZACION_IMPRESION",
    "AUTORIZACION_PUBLICACION",
    "RESOLUCION_DECANAL",
  ]);
  return TIPOS_CON_FIRMA.has(tipo);
}

export type AvisoDocumento = {
  tono: "peligro" | "aviso" | "info" | "exito";
  texto: string;
  detalle?: string[];
};

/**
 * Elige el ÚNICO aviso visible de la tarjeta, por prioridad:
 * observaciones pendientes > campos por completar > todo conforme (si cargado/generado) > paso de firma/adjunto.
 * El paso de firma/adjunto solo se muestra a quien puede cargar el archivo;
 * para el resto el estado (StatusBadge) ya comunica que falta.
 */
export function resolverAvisoDocumento(e: {
  observacionesPendientes: number;
  camposPendientes: string[];
  requiereFirma: boolean;
  tieneArchivo: boolean;
  tieneFormato: boolean;
  faltaAdjuntar: boolean;
  puedeCargar: boolean;
}): AvisoDocumento | null {
  if (e.observacionesPendientes > 0) {
    const n = e.observacionesPendientes;
    return {
      tono: "peligro",
      texto: `${n} ${n > 1 ? "observaciones" : "observación"} por corregir`,
    };
  }
  if (e.camposPendientes.length > 0) {
    const n = e.camposPendientes.length;
    return {
      tono: "aviso",
      texto: `${n} campo${n > 1 ? "s" : ""} por completar`,
      detalle: e.camposPendientes,
    };
  }
  if (
    (e.tieneArchivo || e.tieneFormato) &&
    e.camposPendientes.length === 0 &&
    e.observacionesPendientes === 0
  ) {
    return {
      tono: "exito",
      texto: "Todo conforme: sin datos faltantes",
    };
  }
  if (!e.tieneArchivo && e.puedeCargar) {
    if (e.requiereFirma) {
      return { tono: "info", texto: "Descarga el formato, fírmalo y súbelo con Adjuntar." };
    }
    if (e.faltaAdjuntar && !e.tieneFormato) {
      return { tono: "info", texto: "Adjunta el archivo requerido (PDF o Word)." };
    }
  }
  return null;
}

// ── Modelo de vista compartido por fila, tabla compacta y panel ─────────

/** Presentaciones intercambiables de la lista de documentos de una etapa. */
export type ModoVistaDocumentos = "filas" | "tabla" | "panel";

export const MODOS_VISTA_DOCUMENTOS: readonly ModoVistaDocumentos[] = ["filas", "tabla", "panel"];

/** Qué puede hacer el rol actual con este documento (la API revalida todo). */
export interface PermisosDocumento {
  ver: boolean;
  editar: boolean;
  cargar: boolean;
  /** Tesista con documento propio cuya carga se habilita en otra subetapa. */
  cargaBloqueada: boolean;
  observaciones: boolean;
  visar: boolean;
  /** Abrir el cotejo de datos (análisis o corrección del formato). */
  detalle: boolean;
  descargar: boolean;
}

export interface DocumentoVista {
  tipo: string;
  nombre: string;
  /** Nombre oficial · código (solo personal) · versión. */
  subtitulo: string;
  estado: string;
  /** Versión del archivo cargado (null = sin archivo). */
  version: number | null;
  /** Versión del formato generado con «Insertar datos» (null = sin formato). */
  versionFormato: number | null;
  firma: boolean;
  aviso: AvisoDocumento | null;
  observacionesPendientes: number;
  etiquetaEtapa: string | null;
  error: string | null;
  permisos: PermisosDocumento;
  ocupado: { subiendo: boolean; visando: boolean; analizando: boolean };
}

export type ClaveAccionDocumento =
  | "ver"
  | "editar"
  | "adjuntar"
  | "observaciones"
  | "visar"
  | "detalle"
  | "descargar";

export type AccionesDocumento = Record<ClaveAccionDocumento, () => void>;

const ORDEN_ACCIONES: readonly ClaveAccionDocumento[] = [
  "ver",
  "editar",
  "adjuntar",
  "observaciones",
  "visar",
  "detalle",
  "descargar",
];

/** Acciones que el rol puede ejecutar ahora mismo, en orden estable. */
export function accionesDisponibles(v: DocumentoVista): ClaveAccionDocumento[] {
  const p = v.permisos;
  const disponible: Record<ClaveAccionDocumento, boolean> = {
    ver: p.ver,
    editar: p.editar,
    adjuntar: p.cargar,
    observaciones: p.observaciones,
    visar: p.visar,
    detalle: p.detalle && v.aviso?.tono === "aviso",
    descargar: p.descargar,
  };
  return ORDEN_ACCIONES.filter((k) => disponible[k]);
}

/**
 * La acción que se deja visible en filas y tabla (el resto va al menú «⋯»):
 * lo que el rol tiene que hacer a continuación con este documento.
 */
export function accionPrincipal(v: DocumentoVista): ClaveAccionDocumento | null {
  const p = v.permisos;
  if (p.cargar && v.observacionesPendientes > 0) return "adjuntar";
  if (p.visar) return "visar";
  if (p.cargar && v.version === null && !p.ver) return "adjuntar";
  if (p.ver) return "ver";
  if (p.cargar) return "adjuntar";
  return null;
}

/** Acciones en el orden del panel lateral: la principal primero. */
export function accionesOrdenadas(v: DocumentoVista): ClaveAccionDocumento[] {
  const principal = accionPrincipal(v);
  const resto = accionesDisponibles(v).filter((k) => k !== principal);
  return principal ? [principal, ...resto] : resto;
}

/** Etiqueta corta de cada acción (en filas y tabla no se usan mayúsculas sostenidas). */
export function etiquetaAccion(clave: ClaveAccionDocumento, v: DocumentoVista): string {
  switch (clave) {
    case "ver":
      return "Ver";
    case "editar":
      return "Editar datos";
    case "adjuntar":
      return v.version === null ? "Adjuntar" : "Volver a subir";
    case "observaciones":
      return v.observacionesPendientes > 0
        ? `Observaciones (${v.observacionesPendientes})`
        : "Observaciones";
    case "visar":
      return "Dar V°B°";
    case "detalle":
      return "Ver campos pendientes";
    case "descargar":
      return "Descargar";
  }
}

/**
 * Resumen de una o dos palabras del aviso para filas y tabla («2 obs.»,
 * «3 campos»). El texto completo queda como etiqueta accesible / tooltip.
 */
export function avisoAbreviado(a: AvisoDocumento | null): string | null {
  if (!a) return null;
  if (a.tono === "peligro") {
    const n = Number.parseInt(a.texto, 10);
    return Number.isNaN(n) ? "Observado" : `${n} obs.`;
  }
  if (a.tono === "aviso") {
    const n = a.detalle?.length ?? Number.parseInt(a.texto, 10);
    return Number.isNaN(n) ? "Incompleto" : `${n} campo${n === 1 ? "" : "s"}`;
  }
  if (a.tono === "exito") return "Conforme";
  return "Por adjuntar";
}

/** Texto del tooltip del aviso: el aviso completo y, si hay, su detalle. */
export function textoAvisoCompleto(a: AvisoDocumento): string {
  return a.detalle && a.detalle.length > 0 ? `${a.texto}: ${a.detalle.join(", ")}` : a.texto;
}

// ── Propuestas exploratorias: «Por atender» y «Tablero» ──────────────────

const plural = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios);

/** Une una lista en castellano: «A», «A y B», «A, B y C». */
export function unirLista(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}`;
}

export interface PasoSiguiente {
  /** Frase en lenguaje natural de lo que toca hacer. */
  texto: string;
  accion: ClaveAccionDocumento | null;
  tono: "peligro" | "aviso" | "info" | "exito";
}

/**
 * Lo que el rol actual tiene que hacer con el documento, dicho en una frase
 * («Corrige 2 observaciones y vuelve a subirlo»). Null si no le toca nada.
 */
export function pasoSiguiente(v: DocumentoVista): PasoSiguiente | null {
  const p = v.permisos;
  const n = v.observacionesPendientes;
  if (n > 0 && p.cargar) {
    return {
      texto: `Corrige ${n} ${plural(n, "observación", "observaciones")} y vuelve a subirlo.`,
      accion: "adjuntar",
      tono: "peligro",
    };
  }
  if (v.aviso?.tono === "aviso" && (p.editar || p.detalle)) {
    const campos = v.aviso.detalle ?? [];
    const lista = campos.length > 0 && campos.length <= 3 ? `: ${unirLista(campos)}` : "";
    const cuantos = campos.length || Number.parseInt(v.aviso.texto, 10) || 0;
    return {
      texto: `Completa ${cuantos} ${plural(cuantos, "dato", "datos")}${lista}.`,
      accion: p.editar ? "editar" : "detalle",
      tono: "aviso",
    };
  }
  if (p.visar) {
    return { texto: "Revísalo y da el V°B° si está conforme.", accion: "visar", tono: "exito" };
  }
  if (p.cargar && v.version === null && !p.ver) {
    return {
      texto: v.firma
        ? "Descarga el formato, fírmalo y adjúntalo."
        : "Adjunta el archivo (PDF o Word).",
      accion: "adjuntar",
      tono: "info",
    };
  }
  return null;
}

export type GrupoAtencion = "atencion" | "espera" | "listo";

/** Agrupa por lo que hay que hacer, no por estado técnico. */
export function grupoAtencion(v: DocumentoVista): GrupoAtencion {
  if (pasoSiguiente(v)) return "atencion";
  if (v.estado === "APROBADO") return "listo";
  return "espera";
}

/** Por qué un documento está «en espera» (nadie de este rol tiene que actuar). */
export function motivoEspera(v: DocumentoVista): string {
  if (v.permisos.cargaBloqueada) return "Se habilitará cuando el trámite llegue a su subetapa.";
  if (v.estado === "OBSERVADO") return "Observado: esperando la corrección.";
  if (v.estado === "CARGADO") return "Cargado: en revisión.";
  if (v.versionFormato !== null) return "Generado: falta su aprobación.";
  return "Pendiente: lo gestiona otra área.";
}

export type ColumnaTablero = "PENDIENTE" | "CARGADO" | "OBSERVADO" | "APROBADO";

export const COLUMNAS_TABLERO: ReadonlyArray<{ estado: ColumnaTablero; titulo: string }> = [
  { estado: "PENDIENTE", titulo: "Pendientes" },
  { estado: "CARGADO", titulo: "En revisión" },
  { estado: "OBSERVADO", titulo: "Observados" },
  { estado: "APROBADO", titulo: "Aprobados" },
];

/** Columna del tablero según el estado (estados desconocidos → Pendientes). */
export function columnaTablero(v: DocumentoVista): ColumnaTablero {
  return COLUMNAS_TABLERO.find((c) => c.estado === v.estado)?.estado ?? "PENDIENTE";
}
