/**
 * Presentación de las etiquetas en un formato: qué parte del nombre muestra
 * <<NOMBRES>> y si cada etiqueta va en «Mayúsculas y minúsculas» o en «Solo
 * mayúsculas» (lo elige el área por formato). Puro.
 */
import { datoDeAutoridad, ETIQUETAS_AUTORIDAD, formatoTituloFormal } from "./datos-documento.js";
import { type PersonaRegistrada, separarAutoridad } from "./nombres-persona.js";

/** Sufijos con que las plantillas nombran a cada participante. */
const SUFIJOS_PARTICIPANTE = [
  ["", "01", "_1", " 01"],
  ["02", "_2", " 02"],
] as const;

/** Etiquetas de nombre: la copia `_P2` de un anexo individual las toma del participante 2. */
export const ETIQUETAS_NOMBRE = ["NOMBRES", "SOLO_NOMBRES", "APELLIDOP", "APELLIDOM"] as const;

/**
 * <<NOMBRES>> muestra solo los nombres de pila cuando la plantilla también usa
 * <<APELLIDOP>> o <<APELLIDOM>> de esa persona. Si no los usa (versiones
 * subidas antes de separar los apellidos), conserva el nombre completo para no
 * emitir documentos sin apellidos. Lo mismo con las autoridades: <<PRESIDENTE>>
 * incluye el grado salvo que la plantilla use <<GRADO PRESIDENTE>>, para que
 * nunca salga repetido, y <<NOMBRES PRESIDENTE>> solo se reduce a los nombres de
 * pila si también usa sus apellidos. `fijas` = escritas a mano en el modal.
 */
export function resolverEtiquetasNombre(
  datos: Readonly<Record<string, string>>,
  etiquetas: Iterable<string>,
  fijas: ReadonlySet<string> = new Set(),
  padron: readonly PersonaRegistrada[] = [],
): Record<string, string> {
  const usadas = new Set(etiquetas);
  const salida: Record<string, string> = { ...datos };
  for (const sufijos of SUFIJOS_PARTICIPANTE) {
    const separa = sufijos.some((s) => usadas.has(`APELLIDOP${s}`) || usadas.has(`APELLIDOM${s}`));
    if (!separa) continue;
    for (const s of sufijos) {
      if (!fijas.has(`NOMBRES${s}`)) salida[`NOMBRES${s}`] = datos[`SOLO_NOMBRES${s}`] ?? "";
    }
  }
  for (const autoridad of ETIQUETAS_AUTORIDAD) {
    const s = separarAutoridad(datos[autoridad] ?? "", padron);
    const separa = usadas.has(`APELLIDOP ${autoridad}`) || usadas.has(`APELLIDOM ${autoridad}`);
    const partes: Readonly<Record<string, string>> = {
      [`GRADO ${autoridad}`]: s.grado,
      [`NOMBRES ${autoridad}`]: separa ? s.nombres : s.nombre,
      [`APELLIDOP ${autoridad}`]: s.paterno,
      [`APELLIDOM ${autoridad}`]: s.materno,
    };
    for (const [etiqueta, valor] of Object.entries(partes)) {
      if (usadas.has(etiqueta) && !fijas.has(etiqueta)) salida[etiqueta] = valor;
    }
    if (usadas.has(`GRADO ${autoridad}`)) salida[autoridad] = s.nombre;
  }
  return salida;
}

/** Elección del área por etiqueta: `true` = solo mayúsculas. Sin clave, el valor por defecto. */
export type MayusculasPorEtiqueta = Readonly<Record<string, boolean>>;

/** Etiquetas que por norma salen en mayúsculas (RN-L07) mientras el área no diga otra cosa. */
const MAYUSCULAS_POR_DEFECTO: ReadonlySet<string> = new Set([
  "PROGRAMA",
  "PROGRAMAS",
  "PROGRAMAS02",
  "VEREDICTO",
  "VERREDICTO",
  "LUGAR SUSTENTACION",
  "LUGAR SUSTENTACIÓN",
  "LUGAR DE SUSTENTACION",
  "LUGAR DE SUSTENTACIÓN",
]);

const NOMBRES_MAYUSCULAS: MayusculasPorEtiqueta = Object.fromEntries(
  ["NOMBRES", "APELLIDOP", "APELLIDOM"].flatMap((e) => [
    [e, true],
    [`${e}02`, true],
  ]),
);

/** Formatos cuyo modelo oficial escribe los nombres en mayúsculas. */
const MAYUSCULAS_POR_FORMATO: Readonly<Record<string, MayusculasPorEtiqueta>> = {
  ACTA_LEVANTAMIENTO: {
    ...NOMBRES_MAYUSCULAS,
    "PRESIDENTE ETAPA 02": true,
    INTEGRANTE: true,
    "SECRETARIO ETAPA 02": true,
  },
  CONSTANCIA_TRAMITE: { ...NOMBRES_MAYUSCULAS, DIRECTOR_USE: true },
  INFORME_SA_TESIS: NOMBRES_MAYUSCULAS,
  INFORME_SA_TRABAJO_ACADEMICO: NOMBRES_MAYUSCULAS,
};

/** Presentación del formato: la de su modelo oficial, salvo lo que haya elegido el área. */
export function mayusculasDeFormato(
  tipo: string,
  eleccion: MayusculasPorEtiqueta = {},
): MayusculasPorEtiqueta {
  return { ...MAYUSCULAS_POR_FORMATO[tipo], ...eleccion };
}

export function vaEnMayusculas(clave: string, eleccion: MayusculasPorEtiqueta): boolean {
  if (Object.hasOwn(eleccion, clave)) return eleccion[clave] === true;
  // Sin elección propia, el grado y los apellidos siguen a su autoridad: «DR. LUIS SOTO».
  const autoridad = datoDeAutoridad(clave)?.autoridad ?? clave;
  return eleccion[autoridad] === true || MAYUSCULAS_POR_DEFECTO.has(clave);
}

/** Valor de la etiqueta como saldrá impreso en el documento. */
export function presentarValor(clave: string, valor: string, mayusculas: boolean): string {
  if (mayusculas) return valor.toLocaleUpperCase("es");
  // Estos datos se guardan en mayúsculas: hay que devolverles las minúsculas.
  return MAYUSCULAS_POR_DEFECTO.has(clave) ? formatoTituloFormal(valor) : valor;
}

export function aplicarMayusculas(
  datos: Readonly<Record<string, string>>,
  eleccion: MayusculasPorEtiqueta,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(datos).map(([clave, valor]) => [
      clave,
      presentarValor(clave, valor, vaEnMayusculas(clave, eleccion)),
    ]),
  );
}
