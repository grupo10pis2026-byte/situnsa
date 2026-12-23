/**
 * Presentación de los campos de «Editar datos»: nombre legible de cada etiqueta
 * y grupo en el que se muestra. Puro. Qué etiquetas hay lo dice la API, según la
 * plantilla vigente del formato.
 */
import type { CampoDocumentoDTO } from "@pis/contracts";
import {
  datoDeAutoridad,
  ETIQUETAS_AUTORIDAD,
  type EtiquetaAutoridad,
} from "@pis/domain/dist/documentos/datos-documento.js";
import {
  esEtiquetaFecha,
  esEtiquetaHora,
  fechaIso,
  fechaLarga,
  horaLimpia,
} from "@pis/domain/dist/documentos/etiquetas.js";

export interface CampoEditable extends CampoDocumentoDTO {
  /** Nombre legible dentro de su grupo («Apellido paterno»). */
  readonly rotulo: string;
}

export interface GrupoCampos {
  readonly titulo: string;
  readonly campos: CampoEditable[];
  /** Aclaración para quien completa el grupo. */
  readonly nota?: string;
}

const DOCUMENTO = "Datos del documento";
const TRABAJO = "Trabajo";
const REDACCION = "Palabras de la redacción";

/** Nombre de las etiquetas propias de cada documento, en el orden en que se muestran. */
const ROTULOS_DOCUMENTO: Readonly<Record<string, string>> = {
  DECRETO: "N° de decreto",
  OFICIO: "N° de oficio circular",
  RESOLUCION_DECANAL: "N° de resolución decanal",
  DECANAL: "N° de resolución decanal (como se registró)",
  NUMERO_ACTA: "N° de acta (ej. 059)",
  CONSTANCIA_NUM: "N° de constancia (ej. 058)",
  INFORME_SA_NUM: "N° de informe (ej. 064)",
  INFORME_SIMILITUD_NUM: "N° de informe de similitud (ej. 015)",
  OFICIO_OTI: "N° de oficio a OTI (ej. 448-2026)",
  OFICIO_UGI: "N° de oficio a UGI (ej. 448-2026)",
  "FECHA DE DECRETO": "Fecha del decreto",
  FECHA_DECRETO: "Fecha del decreto",
  "FECHA DE OFICIO CIRCULAR": "Fecha del oficio circular",
  FECHA_CIRCULAR: "Fecha del oficio circular",
  FECHA_PRESENTACION: "Fecha de presentación del plan",
  "FECHA DE OBSERVACIONES": "Fecha de las observaciones del plan",
  FECHA_OBSERVACION: "Fecha de las observaciones del plan",
  "FECHA DE OBSERVACIONES 02": "Fecha de las observaciones del borrador",
  "FECHA DE SOLICITUD": "Fecha de la solicitud",
  FECHA_SOLICITUD: "Fecha de la solicitud",
  "FECHA DE CONFORMIDAD": "Fecha de conformidad",
  "FECHA DECANAL": "Fecha de la resolución decanal",
  "FECHA DE NOMBRAMIENTO DE JURADOS": "Fecha de nombramiento del jurado",
  "FECHA DE DICTAMEN": "Fecha del dictamen",
  FECHA_OFICIO_OTI: "Fecha del oficio a OTI",
  FECHA_OFICIO_UGI: "Fecha del oficio a UGI",
  "FECHA DE SIMILITUD": "Fecha del informe de similitud",
  "FECHA DE INVITACIÓN PÚBLICA": "Fecha de la invitación pública",
  "FECHA DE SUSTENTACION": "Fecha de sustentación",
  "HORAS DE LA SUSTENTACION": "Hora de sustentación",
  "LUGAR SUSTENTACION": "Lugar de sustentación",
  "LUGAR SUSTENTACIÓN": "Lugar de sustentación",
  "LUGAR DE SUSTENTACION": "Lugar de sustentación",
  DIA_SUSTENTACION: "Día de sustentación (ej. jueves 30 de julio de 2026)",
  FORMA_SUSTENTACION: "Forma de sustentación (de manera presencial o virtual)",
  RESULTADO_SUSTENTACION: "Resultado de la sustentación",
  VEREDICTO: "Veredicto del jurado",
  VERREDICTO: "Veredicto del jurado",
  "FECHA DE IMPRESION": "Fecha de autorización de impresión",
  "FECHA DE PUBLICACION": "Fecha de autorización de publicación",
  FECHA_EMISION: "Fecha de emisión",
  DIA_EMISION: "Día de emisión",
  MES_EMISION: "Mes de emisión",
  ANIO_EMISION: "Año de emisión",
  FECHA: "Fecha",
  RECOMENDACION: "Observaciones y recomendaciones del plan",
  RECOMENDACIONES_TESIS: "Observaciones y recomendaciones del borrador",
  SIMILITUD: "Porcentaje de similitud (solo el número)",
  "PORCENTAJE DE TURNITIN": "Porcentaje de similitud",
  "EXPEDIENTE DE SIMILITUD": "Expediente de similitud",
  "N° DE TRÁMITE": "N° de trámite",
  "FECHA DE EXP": "Fecha del expediente",
  "HORA DE EXP": "Hora del expediente",
  GRUPO: "Grupo",
  ADMIN: "Personal administrativo",
  CORREO_ADMIN: "Correo del personal administrativo",
  DECANO: "Decano",
  DIRECTOR_USE: "Director de la Unidad",
  ANIO_LEMA: "Lema del año",
  ANIO: "Año",
  ANIO_PRESENTACION: "Año de presentación",
};

const ROTULOS_TRABAJO: Readonly<Record<string, string>> = {
  TESIS: "Título",
  TESIS02: "Título (participante 2)",
  MODALIDAD: "Modalidad del plan",
  MODALIDAD02: "Modalidad del plan (participante 2)",
  PROGRAMA: "Programa",
  PROGRAMAS: "Programa",
  PROGRAMAS02: "Programa (participante 2)",
  PROGR_MIN: "Programa en minúsculas",
  PROGR_MIN02: "Programa en minúsculas (participante 2)",
};

const ROTULOS_REDACCION: Readonly<Record<string, string>> = {
  MOD_F: "Modalidad final (La Tesis / El Trabajo Académico)",
  "MODALIDAD FINAL": "Modalidad final (La Tesis / El Trabajo Académico)",
  MOD_F_MIN: "Modalidad final en una oración (la Tesis)",
  DEL_MOD_F: "Con preposición (de la Tesis / del Trabajo Académico)",
  TIPO_TRABAJO: "Tipo de trabajo (Tesis / Trabajo Académico)",
  TITULADA: "titulada / titulado",
  PRESENTADA: "presentada / presentado",
  PRESENTADA_POR: "Presentada por / Presentado por",
};

/** Datos de una persona, en el orden en que se muestran. */
const ROTULOS_PERSONA: Readonly<Record<string, string>> = {
  GRADO: "Grado",
  NOMBRES: "Nombres",
  SOLO_NOMBRES: "Nombres",
  NOM_MIN: "Nombre completo",
  APELLIDOP: "Apellido paterno",
  APELLIDOM: "Apellido materno",
  DNI: "DNI",
  CUI: "CUI",
  CORREO: "Correo",
  CORREO_MIN: "Correo en minúsculas",
  TELEFONO: "Teléfono",
  DIRECCION: "Dirección",
  CIUDAD: "Distrito y ciudad",
  NACIONALIDAD: "Nacionalidad",
};

const TITULOS_AUTORIDAD: Readonly<Record<EtiquetaAutoridad, string>> = {
  ASESOR: "Asesor",
  COASESOR: "Coasesor (si existe)",
  "CO ASESOR": "Coasesor (si existe)",
  PRESIDENTE: "Presidente",
  SECRETARIO: "Secretario",
  INTEGRANTE: "Integrante (asesor)",
  SUPLENTE: "Suplente",
  "PRESIDENTE ETAPA 02": "Presidente del jurado (etapa 2)",
  "SECRETARIO ETAPA 02": "Secretario del jurado (etapa 2)",
  "VOCAL ETAPA 02": "Vocal del jurado (etapa 2)",
  "SUPLENTE ETAPA 02": "Suplente del jurado (etapa 2)",
};

const PATRON_PERSONA = new RegExp(
  `^(${Object.keys(ROTULOS_PERSONA).join("|")})(?:[ _]?0?([12]))?$`,
);

const ORDEN_GRUPOS = [
  DOCUMENTO,
  TRABAJO,
  "Tesista 1",
  "Tesista 2",
  ...new Set(Object.values(TITULOS_AUTORIDAD)),
  REDACCION,
];

const ORDEN_CLAVES = [
  ...Object.keys(ROTULOS_DOCUMENTO),
  ...Object.keys(ROTULOS_TRABAJO),
  ...Object.keys(ROTULOS_REDACCION),
];

/** «OTRA_ETIQUETA NUEVA» → «Otra etiqueta nueva». */
function rotuloGenerico(clave: string): string {
  const texto = clave.replace(/_/g, " ").toLocaleLowerCase("es");
  return texto.charAt(0).toLocaleUpperCase("es") + texto.slice(1);
}

function orden(lista: readonly string[], valor: string): number {
  const i = lista.indexOf(valor);
  return i < 0 ? lista.length : i;
}

function ubicar(clave: string, tipo: string): { grupo: string; rotulo: string; orden: number } {
  const parte = datoDeAutoridad(clave);
  const autoridad = parte?.autoridad ?? ETIQUETAS_AUTORIDAD.find((a) => a === clave);
  if (autoridad) {
    const rotulo = parte ? (ROTULOS_PERSONA[parte.dato] ?? parte.dato) : "Nombre completo";
    const posicion = parte ? orden(Object.keys(ROTULOS_PERSONA), parte.dato) : -1;
    return { grupo: TITULOS_AUTORIDAD[autoridad], rotulo, orden: posicion };
  }
  const persona = PATRON_PERSONA.exec(clave);
  if (persona?.[1]) {
    // En la copia del participante 2, las etiquetas sin número son las suyas.
    const numero = persona[2] ?? (tipo.endsWith("_P2") ? "2" : "1");
    return {
      grupo: `Tesista ${numero}`,
      rotulo: ROTULOS_PERSONA[persona[1]] ?? clave,
      orden: orden(Object.keys(ROTULOS_PERSONA), persona[1]),
    };
  }
  const posicion = orden(ORDEN_CLAVES, clave);
  const trabajo = ROTULOS_TRABAJO[clave];
  if (trabajo) return { grupo: TRABAJO, rotulo: trabajo, orden: posicion };
  const redaccion = ROTULOS_REDACCION[clave];
  if (redaccion) return { grupo: REDACCION, rotulo: redaccion, orden: posicion };
  return {
    grupo: DOCUMENTO,
    rotulo: ROTULOS_DOCUMENTO[clave] ?? rotuloGenerico(clave),
    orden: posicion,
  };
}

/** Autoridad sin registrar en el padrón: el sistema no sabe separar sus apellidos. */
function sinSeparar(campos: readonly CampoDocumentoDTO[]): boolean {
  const vacio = (dato: string) =>
    campos.some((c) => datoDeAutoridad(c.clave)?.dato === dato && !c.valor);
  return vacio("APELLIDOP") && vacio("APELLIDOM") && !vacio("NOMBRES");
}

const NOTA_SIN_SEPARAR =
  "Esta persona no figura en Autoridades: su nombre completo está en «Nombres» y así sale en el documento.";

/** Todos los campos del formato, agrupados y ordenados para el formulario. */
export function agruparCampos(tipo: string, campos: readonly CampoDocumentoDTO[]): GrupoCampos[] {
  const grupos = new Map<string, Array<{ campo: CampoEditable; orden: number }>>();
  for (const c of campos) {
    const u = ubicar(c.clave, tipo);
    const lista = grupos.get(u.grupo) ?? [];
    lista.push({ campo: { ...c, rotulo: u.rotulo }, orden: u.orden });
    grupos.set(u.grupo, lista);
  }
  return [...grupos]
    .sort(([a], [b]) => orden(ORDEN_GRUPOS, a) - orden(ORDEN_GRUPOS, b))
    .map(([titulo, lista]) => {
      const ordenados = lista.sort((a, b) => a.orden - b.orden).map((x) => x.campo);
      return {
        titulo,
        campos: ordenados,
        ...(sinSeparar(ordenados) ? { nota: NOTA_SIN_SEPARAR } : {}),
      };
    });
}

/** Valor escrito tal como saldrá en el documento. */
function valorFinal(clave: string, escrito: string): string {
  const v = escrito.trim();
  if (esEtiquetaFecha(clave)) return fechaLarga(v);
  if (esEtiquetaHora(clave)) return horaLimpia(v) || v;
  if (clave === "PORCENTAJE DE TURNITIN" && /^\d+([.,]\d+)?$/.test(v)) return `${v} %`;
  if (clave === "SIMILITUD") return v.replace(/\s*%$/, "");
  return v;
}

/**
 * Lo que de verdad cambió respecto del valor actual. Un campo vaciado no cuenta:
 * se conserva el dato que tenía.
 */
export function cambiosDeCampos(
  campos: readonly CampoDocumentoDTO[],
  escritos: Readonly<Record<string, string>>,
): Record<string, string> {
  const salida: Record<string, string> = {};
  for (const { clave, valor } of campos) {
    const final = valorFinal(clave, escritos[clave] ?? "");
    if (final && final !== valorFinal(clave, valor)) salida[clave] = final;
  }
  return salida;
}

/** Fecha a medio escribir («12/0»): no se puede imprimir así. */
export function esFechaIncompleta(clave: string, valor: string): boolean {
  return esEtiquetaFecha(clave) && Boolean(valor.trim()) && !fechaIso(valor);
}
