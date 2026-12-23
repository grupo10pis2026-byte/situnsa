/**
 * Datos del expediente → etiquetas de documento (alias del legacy V26:
 * <<DECRETO>>, <<OFICIO>>, <<COASESOR>>, <<MOD_F>>…). Aplica RN-L07
 * (administrativos en MAYÚSCULAS, TESIS tal cual la escribió el autor) y
 * RN-L08 (asesor en formato profesional con su grado). Puro.
 */

import {
  type ModalidadCanon,
  modalidadAEtiqueta,
  normalizarAdministrativo,
} from "../expediente/modalidades.js";
import { fechaLarga, fechaIso as fechaNormalizada, partesFecha } from "./etiquetas.js";
import { gradoCanonico } from "./grados.js";
import {
  type PersonaRegistrada,
  separarAutoridad,
  separarNombreCompleto,
  unirApellidos,
} from "./nombres-persona.js";

export interface PersonaDocumento {
  readonly nombres: string;
  readonly apellidoPaterno: string;
  readonly apellidoMaterno: string;
  readonly dni: string;
  readonly cui?: string | null;
  readonly grado?: string | null;
  readonly email?: string | null;
  readonly telefono?: string | null;
  readonly nacionalidad?: string | null;
  readonly direccion?: string | null;
  readonly ciudad?: string | null;
}

export interface ExpedienteDocumento {
  readonly codigo: string;
  readonly titulo: string;
  readonly programa: string;
  readonly modalidad: ModalidadCanon;
  readonly participante1: PersonaDocumento | null;
  readonly participante2: PersonaDocumento | null;
  readonly asesor: PersonaDocumento | null;
  /** Personas registradas: separan los apellidos de las autoridades, que se guardan como texto. */
  readonly padron?: readonly PersonaRegistrada[];
  readonly datosAdmin: Readonly<Record<string, string | null>>;
  readonly sustentacion?: {
    readonly fecha: string;
    readonly hora: string;
    readonly lugar: string;
    readonly actaVeredicto: string | null;
  } | null;
  /** Jurado sorteado (E3) registrado en Cierre; si falta se usan los datos legacy. */
  readonly jurado?: ReadonlyArray<{ readonly rol: string; readonly nombre: string }>;
  /** Validaciones institucionales que citan los informes (E5). */
  readonly validaciones?: {
    readonly similitud: number | null;
    readonly urlRepositorio: string | null;
  } | null;
}

const MODALIDAD_FINAL: Readonly<Record<ModalidadCanon, string>> = {
  TESIS: "La Tesis",
  TRABAJO_ACADEMICO: "El Trabajo Académico",
  ARTICULO: "La Tesis Formato Artículo",
};

const VEREDICTO: Readonly<Record<string, string>> = {
  FELICITACION: "APROBADO CON FELICITACIÓN PÚBLICA",
  UNANIMIDAD: "APROBADO POR UNANIMIDAD",
  MAYORIA: "APROBADO POR MAYORÍA",
  DESAPROBACION: "DESAPROBADO",
};

/** Veredicto en medio de una oración («concluyó con la aprobación por unanimidad»). */
const RESULTADO_SUSTENTACION: Readonly<Record<string, string>> = {
  FELICITACION: "la aprobación con felicitación pública",
  UNANIMIDAD: "la aprobación por unanimidad",
  MAYORIA: "la aprobación por mayoría",
  DESAPROBACION: "la desaprobación",
};

const DIAS_SEMANA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** «jueves 30 de julio de 2026»; vacío si no hay una fecha reconocible. */
function fechaConDia(fecha: string | null | undefined): string {
  const iso = fechaNormalizada(fecha);
  if (!iso) return "";
  const dia = DIAS_SEMANA[new Date(`${iso}T12:00:00Z`).getUTCDay()];
  return dia ? `${dia} ${fechaLarga(iso)}` : "";
}

/** «de manera virtual» o «de manera presencial» según el lugar registrado. */
function formaSustentacion(lugar: string): string {
  if (!lugar) return "";
  return /virtual|meet|zoom|teams|https?:|en l[ií]nea/i.test(lugar)
    ? "de manera virtual"
    : "de manera presencial";
}

function nombreCompleto(p: PersonaDocumento | null): string {
  return p ? `${p.nombres} ${unirApellidos(p)}`.replace(/\s+/g, " ").trim() : "";
}

export function toTitleCase(s: string): string {
  if (!s) return "";
  return s.toLowerCase().replace(/(?:^|\s|\/)\S/g, (char) => char.toUpperCase());
}

/** Preposiciones y artículos que van en minúscula intermedia en nombres en español. */
const PREPOSICIONES_NOMBRES = new Set(["de", "del", "la", "las", "los", "y", "e"]);

/**
 * Formatea nombres de personas con mayúsculas iniciales (Title Case formal),
 * conservando preposiciones intermedias en minúscula ("del", "de la") y
 * abreviaturas académicas estándar ("Dr.", "Dra.", "Mg.", "MSc.", "Ing.", "Lic.").
 */
export function formatoNombrePersona(textoEntrada: string | null | undefined): string {
  if (!textoEntrada) return "";
  const limpio = textoEntrada.trim().replace(/\s+/g, " ");
  if (!limpio) return "";

  const palabras = limpio.split(" ");
  const resultado: string[] = [];

  for (let i = 0; i < palabras.length; i++) {
    const palabra = palabras[i];
    if (!palabra) continue;

    const normalizada = palabra.toLowerCase().replace(/[,;:]+$/u, "");
    const puntuacionFinal = palabra.slice(normalizada.length);

    // Grado académico (Dr., Dra., Mg., etc.)
    const grado = gradoCanonico(normalizada);
    if (grado) {
      resultado.push(`${grado}${puntuacionFinal}`);
      continue;
    }

    // Partículas intermedias en minúsculas (de, del, la, las, los, y, e)
    if (i > 0 && PREPOSICIONES_NOMBRES.has(normalizada)) {
      resultado.push(`${normalizada}${puntuacionFinal}`);
      continue;
    }

    // Capitalizar con mayúscula inicial (respetando guiones como Jean-Luc o paréntesis)
    const partesGuion = palabra.split("-").map((sub) => {
      if (!sub) return "";
      const match = /^([^\p{L}\p{N}]*)([\p{L}\p{N}])(.*)$/u.exec(sub);
      if (match && match[1] !== undefined && match[2] !== undefined && match[3] !== undefined) {
        const prefijo = match[1];
        const inicial = match[2];
        const resto = match[3];
        return `${prefijo}${inicial.toUpperCase()}${resto.toLowerCase()}`;
      }
      return sub.charAt(0).toUpperCase() + sub.slice(1).toLowerCase();
    });

    resultado.push(partesGuion.join("-"));
  }

  return resultado.join(" ");
}

/** Palabras menores que van en minúscula en títulos formales en español (salvo inicio). */
const PALABRAS_MENORES_TITULO = new Set([
  "de",
  "del",
  "la",
  "las",
  "el",
  "los",
  "un",
  "una",
  "unos",
  "unas",
  "en",
  "para",
  "por",
  "con",
  "sin",
  "sobre",
  "a",
  "al",
  "y",
  "e",
  "o",
  "u",
]);

/** Acrónimos y siglas que deben permanecer en mayúsculas en títulos académicos. */
const ACRONIMOS_TITULO: Record<string, string> = {
  unsa: "UNSA",
  fips: "FIPS",
  epis: "EPIS",
  tic: "TIC",
  tics: "TICs",
  ti: "TI",
  ia: "IA",
  api: "API",
  apis: "APIs",
  rest: "REST",
  sql: "SQL",
  iot: "IoT",
  ml: "ML",
  gps: "GPS",
  erp: "ERP",
  crm: "CRM",
  scm: "SCM",
  iso: "ISO",
  ieee: "IEEE",
  sunedu: "SUNEDU",
  minedu: "MINEDU",
  reniec: "RENIEC",
  cui: "CUI",
  dni: "DNI",
  web: "Web",
  app: "App",
  apps: "Apps",
  so: "SO",
  pdf: "PDF",
  v26: "V26",
};

/**
 * Formato formal para títulos de tesis y trabajos académicos según normativa
 * institucional y de documentos oficiales:
 * 1. Sin comillas (« », “ ”, " ", ' ').
 * 2. Sin punto final (.).
 * 3. Si viene en mayúsculas sostenidas o minúsculas sostenidas, se formatea
 *    en mayúsculas iniciales / tipo título formal, conservando acrónimos
 *    (UNSA, FIPS, IA, TIC, etc.) y preposiciones/artículos en minúscula.
 * 4. Si ya viene con mayúsculas y minúsculas mixtas del autor, se respeta su
 *    capitalización cuidando comillas y puntuación final.
 */
export function formatoTituloFormal(tituloEntrada: string | null | undefined): string {
  if (!tituloEntrada) return "";
  // 1. Quitar comillas exteriores e interiores y punto final
  const limpio = tituloEntrada
    .trim()
    .replace(/^[«“"'\s]+|[»”"'\s]+$/gu, "")
    .replace(/[«»“”]/gu, "")
    .replace(/\.+$/gu, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!limpio) return "";

  // 2. Evaluar si está en mayúsculas o minúsculas sostenidas
  const soloLetras = limpio.replace(/[^\p{L}]/gu, "");
  const esTodoMayusculas = soloLetras.length > 5 && soloLetras === soloLetras.toUpperCase();
  const esTodoMinusculas = soloLetras.length > 5 && soloLetras === soloLetras.toLowerCase();

  if (!esTodoMayusculas && !esTodoMinusculas) {
    // Ya viene con mezcla de mayúsculas/minúsculas del autor; solo devolver limpio
    return limpio;
  }

  // 3. Formatear como título formal (Title Case académico)
  const palabras = limpio.split(" ");
  const formateadas: string[] = [];

  for (let i = 0; i < palabras.length; i++) {
    const pal = palabras[i];
    if (!pal) continue;

    const normalizada = pal.toLowerCase().replace(/[,;:.-]+$/u, "");
    const puntuacionFinal = pal.slice(normalizada.length);

    // ¿Es un acrónimo reconocido?
    if (ACRONIMOS_TITULO[normalizada]) {
      formateadas.push(`${ACRONIMOS_TITULO[normalizada]}${puntuacionFinal}`);
      continue;
    }

    // ¿Es palabra menor intermedia? (salvo si la anterior terminó en dos puntos o guion)
    const palabraPrevia = i > 0 ? (palabras[i - 1] ?? "") : "";
    const esDespuesDePuntuacion = /[:\-–—]$/u.test(palabraPrevia);
    if (i > 0 && !esDespuesDePuntuacion && PALABRAS_MENORES_TITULO.has(normalizada)) {
      formateadas.push(`${normalizada}${puntuacionFinal}`);
      continue;
    }

    // Capitalizar palabra (respetando guiones)
    const subpartes = pal.split("-").map((sub) => {
      if (!sub) return "";
      const match = /^([^\p{L}\p{N}]*)([\p{L}\p{N}])(.*)$/u.exec(sub);
      if (match && match[1] !== undefined && match[2] !== undefined && match[3] !== undefined) {
        const prefijo = match[1];
        const inicial = match[2];
        const resto = match[3];
        const normSub = `${inicial}${resto}`.toLowerCase();
        if (ACRONIMOS_TITULO[normSub]) {
          return `${prefijo}${ACRONIMOS_TITULO[normSub]}`;
        }
        return `${prefijo}${inicial.toUpperCase()}${resto.toLowerCase()}`;
      }
      return sub.charAt(0).toUpperCase() + sub.slice(1).toLowerCase();
    });

    formateadas.push(subpartes.join("-"));
  }

  return formateadas.join(" ");
}

/** RN-L08: Formato profesional con grado académico y Title Case ("Dr. Nombres Apellidos"). */
export function formatoAsesor(p: PersonaDocumento | null): string {
  if (!p) return "";
  const grado = (p.grado ?? "").trim();
  const nombre = nombreCompleto(p);
  const combinado = grado ? `${grado} ${nombre}` : nombre;
  return formatoNombrePersona(combinado);
}

function texto(v: string | null | undefined): string {
  return (v ?? "").trim();
}

/** "A", "A y B", "A, B y C". */
function unirLista(partes: readonly string[]): string {
  if (partes.length <= 1) return partes[0] ?? "";
  return `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}`;
}

const ORDEN_ROL = ["PRESIDENTE", "SECRETARIO", "VOCAL", "SUPLENTE"];

/** Jurado en texto corrido: "Dr. Ana Ruiz (presidente), …" con mayúsculas iniciales. */
function textoJurado(exp: ExpedienteDocumento): string {
  const registrado = [...(exp.jurado ?? [])].sort(
    (x, y) => ORDEN_ROL.indexOf(x.rol) - ORDEN_ROL.indexOf(y.rol),
  );
  if (registrado.length > 0) {
    return unirLista(
      registrado.map((j) => `${formatoNombrePersona(j.nombre)} (${j.rol.toLowerCase()})`),
    );
  }
  const a = exp.datosAdmin;
  const legacy: Array<[string, string]> = [
    ["presidente", formatoNombrePersona(texto(a.presidenteE2))],
    ["secretario", formatoNombrePersona(texto(a.secretarioE2))],
    ["vocal", formatoNombrePersona(texto(a.vocalE2))],
    ["suplente", formatoNombrePersona(texto(a.suplenteE2))],
  ];
  return unirLista(legacy.filter(([, n]) => n).map(([rol, n]) => `${n} (${rol})`));
}

/** Nombres y apellidos por separado, con los mismos sufijos que <<NOMBRES>>. */
function etiquetasNombreSeparado(
  completo: string,
  persona: PersonaDocumento | null,
  sufijos: readonly string[],
): Record<string, string> {
  const s = separarNombreCompleto(completo, persona ?? { nombres: "", apellidoPaterno: "" });
  const salida: Record<string, string> = {};
  for (const suf of sufijos) {
    salida[`SOLO_NOMBRES${suf}`] = s.nombres;
    salida[`APELLIDOP${suf}`] = s.paterno;
    salida[`APELLIDOM${suf}`] = s.materno;
  }
  return salida;
}

/**
 * Autoridades del expediente. Cada una tiene una etiqueta por dato: <<GRADO X>>,
 * <<NOMBRES X>>, <<APELLIDOP X>> y <<APELLIDOM X>>. <<X>> a secas (versiones
 * anteriores) escribe el nombre completo.
 */
export const ETIQUETAS_AUTORIDAD = [
  "PRESIDENTE",
  "SECRETARIO",
  "ASESOR",
  "COASESOR",
  "CO ASESOR",
  "INTEGRANTE",
  "SUPLENTE",
  "PRESIDENTE ETAPA 02",
  "SECRETARIO ETAPA 02",
  "VOCAL ETAPA 02",
  "SUPLENTE ETAPA 02",
] as const;

export type EtiquetaAutoridad = (typeof ETIQUETAS_AUTORIDAD)[number];

const PATRON_DATO_AUTORIDAD = new RegExp(
  `^(GRADO|NOMBRES|APELLIDOP|APELLIDOM) (${ETIQUETAS_AUTORIDAD.join("|")})$`,
);

/** «APELLIDOP ASESOR» → dato «APELLIDOP» de la autoridad «ASESOR»; `null` si no es de una. */
export function datoDeAutoridad(
  clave: string,
): { readonly dato: string; readonly autoridad: EtiquetaAutoridad } | null {
  const m = PATRON_DATO_AUTORIDAD.exec(clave);
  return m?.[1] && m[2] ? { dato: m[1], autoridad: m[2] as EtiquetaAutoridad } : null;
}

/**
 * Número completo de la resolución decanal («058-2026-FIPS») a partir de lo que
 * se haya registrado: «447», «058-2026», «RESOLUCIÓN DECANAL 058-2026»…
 */
export function numeroResolucionDecanal(registrado: string, anio: string): string {
  const numero = registrado.trim().replace(/^\D+/, "");
  if (!numero) return registrado.trim();
  if (/^\d+$/.test(numero)) return `${numero}-${anio}-FIPS`;
  return /^\d+\s*-\s*\d{4}$/.test(numero) ? `${numero.replace(/\s+/g, "")}-FIPS` : numero;
}

/** El asesor vinculado al expediente va primero: es quien mejor identifica al nombre escrito. */
export function padronDeExpediente(
  exp: Pick<ExpedienteDocumento, "asesor" | "padron">,
): PersonaRegistrada[] {
  return [...(exp.asesor ? [exp.asesor] : []), ...(exp.padron ?? [])];
}

/** Mapa etiqueta → valor (claves en mayúsculas, como las normaliza segmentar). */
export function construirDatosDocumento(
  exp: ExpedienteDocumento,
  hoy: Date,
): Record<string, string> {
  const a = exp.datosAdmin;
  const p1 = exp.participante1;
  const p2 = exp.participante2;
  const p1Nombre = formatoNombrePersona(nombreCompleto(p1));
  const p2Nombre = formatoNombrePersona(nombreCompleto(p2));
  const nombresConjuntos = [p1Nombre, p2Nombre].filter(Boolean).join(" y ");
  const dnisConjuntos = [p1?.dni, p2?.dni].filter((d): d is string => !!d).join(" / ");
  const asesor = formatoNombrePersona(texto(a.asesorNombre)) || formatoAsesor(exp.asesor);
  const coasesor = formatoNombrePersona(texto(a.coAsesor));
  const modFinal =
    // La que se elige en el expediente; `modalidadVirtual` solo existe en registros antiguos.
    texto(a.modalidadFinal) || texto(a.modalidadVirtual) || MODALIDAD_FINAL[exp.modalidad];
  // Fecha civil de Arequipa (UTC-5), no la del servidor.
  const fechaIso = hoy.toLocaleDateString("en-CA", { timeZone: "America/Lima" });
  const sust = exp.sustentacion ?? null;
  const tituloFormal = formatoTituloFormal(exp.titulo);
  const veredictoVal =
    (sust?.actaVeredicto ? (VEREDICTO[sust.actaVeredicto] ?? sust.actaVeredicto) : null) ||
    (texto(a.veredicto) ? (VEREDICTO[texto(a.veredicto)] ?? texto(a.veredicto)) : "");
  const numeroActa = texto(a.numeroActa) || texto(a.actaNumero);

  const finalMasculino = /^el\s/i.test(modFinal);
  // Primero las claves del menú «Fechas de Documentos»; después, las de registros antiguos.
  const fechaDecanal =
    texto(a.fechaDecanal) || texto(a.fechaNombramientoJurados) || texto(a.fechaJurados);
  const fechaJurados =
    texto(a.fechaNombramientoJurados) || texto(a.fechaDecanal) || texto(a.fechaJurados);
  const fechaInvitacion =
    fechaLarga(texto(a.fechaInvitacionPublica) || texto(a.fechaInvitacion)) || fechaLarga(fechaIso);

  const datos: Record<string, string> = {
    CODIGO: exp.codigo,
    TESIS: tituloFormal,
    "TESIS 02": tituloFormal,
    TESIS02: tituloFormal,
    NOMBRES: p2 ? p1Nombre : nombresConjuntos,
    NOMBRES_1: p1Nombre,
    NOMBRES_2: p2Nombre,
    "NOMBRES 01": p1Nombre,
    "NOMBRES 02": p2Nombre,
    NOMBRES01: p1Nombre,
    NOMBRES02: p2Nombre,
    NOMBRES_CONJUNTOS: nombresConjuntos,
    // <<NOMBRES>> se reduce a los nombres de pila en `resolverEtiquetasNombre`.
    ...etiquetasNombreSeparado(p1Nombre, p1, ["", "01", "_1", " 01"]),
    ...etiquetasNombreSeparado(p2Nombre, p2, ["02", "_2", " 02"]),
    DNI: p2 ? (p1?.dni ?? "") : dnisConjuntos,
    DNI_1: p1?.dni ?? "",
    DNI_2: p2?.dni ?? "",
    "DNI 01": p1?.dni ?? "",
    "DNI 02": p2?.dni ?? "",
    DNI01: p1?.dni ?? "",
    DNI02: p2?.dni ?? "",
    DNIS_CONJUNTOS: dnisConjuntos,
    CUI: texto(p1?.cui),
    CUI_1: texto(p1?.cui),
    CUI_2: texto(p2?.cui),
    "CUI 01": texto(p1?.cui),
    "CUI 02": texto(p2?.cui),
    CUI01: texto(p1?.cui),
    CUI02: texto(p2?.cui),
    PROGRAMA: exp.programa,
    PROGRAMAS: exp.programa,
    MODALIDAD: modalidadAEtiqueta(exp.modalidad),
    MOD_F: modFinal,
    "MODALIDAD FINAL": modFinal,
    // Concordancia con la modalidad final en medio de una oración («la Tesis titulada»).
    MOD_F_MIN: modFinal.replace(/^(La|El)(?=\s)/, (articulo) => articulo.toLowerCase()),
    // Contracción: «de la Tesis» / «del Trabajo Académico».
    DEL_MOD_F: modFinal.replace(/^La(?=\s)/, "de la").replace(/^El(?=\s)/, "del"),
    // Modalidad final sin artículo: «Tesis», «Trabajo Académico». Sale de la misma que
    // <<TITULADA>> y <<PRESENTADA>>: nunca «Tesis presentado».
    TIPO_TRABAJO: modFinal.replace(/^(La|El)\s+/, ""),
    TITULADA: finalMasculino ? "titulado" : "titulada",
    PRESENTADA: finalMasculino ? "presentado" : "presentada",
    // Al inicio de una línea.
    PRESENTADA_POR: finalMasculino ? "Presentado por" : "Presentada por",
    ASESOR: asesor,
    COASESOR: coasesor,
    "CO ASESOR": coasesor,
    DECRETO: texto(a.nroDecreto),
    "N° DECRETO": texto(a.nroDecreto),
    OFICIO: texto(a.nroOficio),
    RECOMENDACION: texto(a.recomendacion),
    PRESIDENTE: formatoNombrePersona(texto(a.presidente)),
    SECRETARIO: formatoNombrePersona(texto(a.secretario)),
    INTEGRANTE: formatoNombrePersona(texto(a.integrante)) || asesor,
    // Sin jurado registrado la etiqueta queda pendiente: nunca se imprime a otra persona.
    "PRESIDENTE ETAPA 02": formatoNombrePersona(texto(a.presidenteE2) || texto(a.presidente)),
    "SECRETARIO ETAPA 02": formatoNombrePersona(texto(a.secretarioE2) || texto(a.secretario)),
    "VOCAL ETAPA 02": formatoNombrePersona(texto(a.vocalE2)),
    "SUPLENTE ETAPA 02": formatoNombrePersona(texto(a.suplenteE2)),
    SUPLENTE: formatoNombrePersona(texto(a.suplenteE2)),
    DECANAL: normalizarAdministrativo("decanal", texto(a.decanal)),
    RESOLUCION_DECANAL: numeroResolucionDecanal(
      normalizarAdministrativo("decanal", texto(a.decanal)),
      (fechaNormalizada(fechaDecanal) || fechaIso).slice(0, 4),
    ),
    // Fecha de la resolución: sin dato queda pendiente, no se asume la de hoy.
    "FECHA DECANAL": fechaLarga(fechaDecanal),
    "FECHA APERTURA": fechaLarga(a.fechaApertura),
    "FECHA PRESENTACION": fechaLarga(a.fechaPresentacion),
    FECHA: fechaLarga(sust?.fecha ?? a.fechaSustentacion),
    HORA: texto(sust?.hora ?? a.horaSustentacion),
    "HORAS DE LA SUSTENTACION": texto(sust?.hora ?? a.horaSustentacion) || "09:00",
    "LUGAR SUSTENTACION": normalizarAdministrativo(
      "lugarSustentacion",
      texto(sust?.lugar ?? a.lugarSustentacion),
    ),
    "LUGAR SUSTENTACIÓN": normalizarAdministrativo(
      "lugarSustentacion",
      texto(sust?.lugar ?? a.lugarSustentacion),
    ),
    "LUGAR DE SUSTENTACION": normalizarAdministrativo(
      "lugarSustentacion",
      texto(sust?.lugar ?? a.lugarSustentacion),
    ),
    "LUGAR DE SUSTENTACIÓN": normalizarAdministrativo(
      "lugarSustentacion",
      texto(sust?.lugar ?? a.lugarSustentacion),
    ),
    VEREDICTO: veredictoVal,
    VERREDICTO: veredictoVal,
    NUMERO_ACTA: numeroActa,
    "NUMERO DE ACTA": numeroActa,
    "N° DE ACTA": numeroActa,
    ACTA_NUMERO: numeroActa,
    "N° DE TRÁMITE": exp.codigo,
    "N° DE TRAMITE": exp.codigo,
    "NRO DE TRAMITE": exp.codigo,
    EXPEDIENTE: exp.codigo,
    GRUPO: texto(a.grupo) || "GRUPO 01",
    REPOSITORIO: texto(exp.validaciones?.urlRepositorio) || "http://repositorio.unsa.edu.pe",
    ASE_MINU: toTitleCase(asesor),
    JURADO: textoJurado(exp),
    SIMILITUD:
      exp.validaciones?.similitud !== null && exp.validaciones?.similitud !== undefined
        ? String(exp.validaciones.similitud)
        : "",
    "URL REPOSITORIO": texto(exp.validaciones?.urlRepositorio),
    FECHA_EMISION: fechaLarga(fechaIso),
    ANIO: fechaIso.slice(0, 4),
    ...partesFecha(fechaIso),
    ANIO_PRESENTACION: (fechaNormalizada(a.fechaPresentacion) || fechaIso).slice(0, 4),
    // Constancia interna: sin sustentación registrada quedan pendientes.
    DIA_SUSTENTACION: fechaConDia(sust?.fecha ?? a.fechaSustentacion),
    FORMA_SUSTENTACION: formaSustentacion(texto(sust?.lugar ?? a.lugarSustentacion)),
    RESULTADO_SUSTENTACION:
      RESULTADO_SUSTENTACION[texto(sust?.actaVeredicto) || texto(a.veredicto)] ?? "",
    // Números que asigna cada oficina: se guardan en el expediente (pestaña Datos).
    CONSTANCIA_NUM: texto(a.constanciaNum),
    INFORME_SA_NUM: texto(a.informeSaNum),
    // Etiquetas de formato y compatibilidad con ETIQUETAS.docx
    NOM_MIN: p2
      ? `${toTitleCase(p1Nombre)}\n${toTitleCase(p2Nombre)}`
      : toTitleCase(nombresConjuntos),
    NOM_MIN02: toTitleCase(p2Nombre),
    NOM_MIN_1: toTitleCase(p1Nombre),
    NOM_MIN_2: toTitleCase(p2Nombre),
    PROGR_MIN: formatoTituloFormal(exp.programa),
    CORREO: texto(p1?.email ?? a.correo),
    CORREO_MIN: texto(p1?.email ?? a.correo).toLowerCase(),
    CORREO02: texto(p2?.email ?? a.correo02),
    CORREO_MIN02: texto(p2?.email ?? a.correo02).toLowerCase(),
    NACIONALIDAD: texto(p1?.nacionalidad ?? a.nacionalidad) || "Peruana",
    NACIONALIDAD02: texto(p2?.nacionalidad ?? a.nacionalidad02) || "Peruana",
    CIUDAD: texto(p1?.ciudad ?? a.ciudad) || "Arequipa",
    CIUDAD02: texto(p2?.ciudad ?? a.ciudad02) || "Arequipa",
    TELEFONO: texto(p1?.telefono ?? a.telefono),
    TELEFONO02: texto(p2?.telefono ?? a.telefono02),
    DIRECCION: texto(p1?.direccion ?? a.direccion) || "Av. Independencia s/n - Cercado",
    DIRECCION02: texto(p2?.direccion ?? a.direccion02) || "Av. Independencia s/n - Cercado",
    FECHA_DECRETO: fechaLarga(a.fechaDecreto) || fechaLarga(fechaIso),
    "FECHA DE DECRETO": fechaLarga(a.fechaDecreto) || fechaLarga(fechaIso),
    FECHA_CIRCULAR: fechaLarga(a.fechaCircular ?? a.fechaOficio) || fechaLarga(fechaIso),
    "FECHA DE OFICIO CIRCULAR":
      fechaLarga(a.fechaCircular ?? a.fechaOficio) || fechaLarga(fechaIso),
    FECHA_OBSERVACION:
      fechaLarga(a.fechaObservacion ?? a.fechaObservaciones) || fechaLarga(fechaIso),
    "FECHA DE OBSERVACIONES":
      fechaLarga(a.fechaObservacion ?? a.fechaObservaciones) || fechaLarga(fechaIso),
    FECHA_SOLICITUD: fechaLarga(a.fechaSolicitud ?? a.fechaApertura) || fechaLarga(fechaIso),
    "FECHA DE SOLICITUD": fechaLarga(a.fechaSolicitud ?? a.fechaApertura) || fechaLarga(fechaIso),
    FECHA_PRESENTACION: fechaLarga(a.fechaPresentacion) || fechaLarga(fechaIso),
    "FECHA DE PRESENTACIÓN": fechaLarga(a.fechaPresentacion) || fechaLarga(fechaIso),
    PROGRAMAS02: exp.programa,
    PROGR_MIN02: formatoTituloFormal(exp.programa),
    MODALIDAD02: modalidadAEtiqueta(exp.modalidad),
    ADMIN: formatoNombrePersona(texto(a.admin)),
    CORREO_ADMIN: texto(a.correoAdmin),
    FECHA_EXP: fechaLarga(a.fechaExp ?? a.fechaApertura),
    "FECHA DE EXP": fechaLarga(a.fechaExp ?? a.fechaApertura),
    HORA_EXP: texto(a.horaExp),
    "HORA DE EXP": texto(a.horaExp),
    DECANO: formatoNombrePersona(texto(a.decano) || "Dr. Paúl Vicente Tanco Fernández"),
    DIRECTOR_USE: formatoNombrePersona(
      texto(a.directorUse) || "Dr. Cecilio Mauro Villavicencio Melgarejo",
    ),
    ANIO_LEMA: texto(a.anioLema) || "Año de la Esperanza y el Fortalecimiento de la Democracia",
    FECHA_CONFORMIDAD: fechaLarga(a.fechaConformidad) || fechaLarga(fechaIso),
    "FECHA DE CONFORMIDAD": fechaLarga(a.fechaConformidad) || fechaLarga(fechaIso),
    FECHA_DICTAMEN: fechaLarga(a.fechaDictamen) || fechaLarga(fechaIso),
    "FECHA DE DICTAMEN": fechaLarga(a.fechaDictamen) || fechaLarga(fechaIso),
    FECHA_CONFORMIDAD_ASESOR:
      fechaLarga(a.fechaConformidadAsesor ?? a.fechaConformidad) || fechaLarga(fechaIso),
    FECHA_IMPRESION: fechaLarga(a.fechaImpresion) || fechaLarga(fechaIso),
    "FECHA DE IMPRESION": fechaLarga(a.fechaImpresion) || fechaLarga(fechaIso),
    FECHA_PUBLICACION: fechaLarga(a.fechaPublicacion) || fechaLarga(fechaIso),
    "FECHA DE PUBLICACION": fechaLarga(a.fechaPublicacion) || fechaLarga(fechaIso),
    "FECHA DE SUSTENTACION": fechaLarga(sust?.fecha ?? a.fechaSustentacion ?? fechaIso),
    "FECHA DE SUSTENTACIÓN": fechaLarga(sust?.fecha ?? a.fechaSustentacion ?? fechaIso),
    "FECHA DE OBSERVACIONES 02":
      fechaLarga(
        texto(a.fechaObservacionesBorrador) ||
          texto(a.fechaObservaciones02) ||
          texto(a.fechaObservacion),
      ) || fechaLarga(fechaIso),
    "FECHA DE SIMILITUD": fechaLarga(a.fechaSimilitud) || fechaLarga(fechaIso),
    "EXPEDIENTE DE SIMILITUD": texto(a.expedienteSimilitud) || exp.codigo,
    "PORCENTAJE DE TURNITIN":
      exp.validaciones?.similitud !== null && exp.validaciones?.similitud !== undefined
        ? `${exp.validaciones.similitud} %`
        : texto(a.porcentajeTurnitin),
    FECHA_INVITACION: fechaInvitacion,
    "FECHA DE INVITACIÓN PÚBLICA": fechaInvitacion,
    "FECHA DE INVITACION PUBLICA": fechaInvitacion,
    FECHA_OFICIO_OTI: fechaLarga(a.fechaOficioOti) || fechaLarga(fechaIso),
    FECHA_OFICIO_UGI: fechaLarga(a.fechaOficioUgi) || fechaLarga(fechaIso),
    "FECHA JURADOS": fechaLarga(fechaJurados) || fechaLarga(fechaIso),
    "FECHA DE NOMBRAMIENTO DE JURADOS": fechaLarga(fechaJurados) || fechaLarga(fechaIso),
    OFICIO_OTI: texto(a.oficioOti),
    OFICIO_UGI: texto(a.oficioUgi),
    INFORME_SIMILITUD_NUM: texto(a.informeSimilitudNum),
    RECOMENDACIONES_TESIS:
      texto(a.recomendacionesTesis) || texto(a.recomendacion) || "Ninguna observación registrada.",
  };
  const padron = padronDeExpediente(exp);
  for (const autoridad of ETIQUETAS_AUTORIDAD) {
    const s = separarAutoridad(datos[autoridad] ?? "", padron);
    datos[`GRADO ${autoridad}`] = s.grado;
    datos[`NOMBRES ${autoridad}`] = s.nombres;
    datos[`APELLIDOP ${autoridad}`] = s.paterno;
    datos[`APELLIDOM ${autoridad}`] = s.materno;
  }
  return datos;
}
