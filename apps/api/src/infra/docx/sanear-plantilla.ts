/**
 * Saneamiento de una plantilla DOCX subida por el área: la lleva a las mismas
 * normas que las plantillas base (sin resaltados, ortografía, etiquetas de
 * grado y apellidos, datos de un caso real sustituidos por su etiqueta). Puro e
 * idempotente: sanear dos veces no cambia nada. Conserva estilos, tablas e
 * imágenes; lo que no puede decidir solo lo devuelve en `revisar`.
 */
import PizZip from "pizzip";
import { analizarPlantillaDocx, completarNombres } from "./analizar-plantilla.js";
import { ARCHIVOS_XML_DOCX } from "./render-docx.js";

export interface OpcionesSaneamiento {
  readonly tipo: string;
  readonly variante: number;
  /** Mesa de Partes se entrega en blanco: solo ortografía y resaltados. */
  readonly mesaDePartes: boolean;
}

export interface Saneamiento {
  readonly buffer: Buffer;
  readonly etiquetas: string[];
  /** Qué se corrigió, en lenguaje claro. Vacío = ya cumplía las normas. */
  readonly cambios: string[];
  /** Posibles datos de un caso real que debe mirar una persona. */
  readonly revisar: string[];
}

const PATRON_PARRAFO = /<w:p(?: [^>]*)?>(?:(?!<w:p[ >]).)*?<\/w:p>/gs;
const PATRON_FILA = /<w:tr(?: [^>]*)?>(?:(?!<w:tr[ >]).)*?<\/w:tr>/gs;
const PATRON_T = /(<w:t(?: [^>]*)?>)([^<]*)(<\/w:t>)/g;

/** Amarillos y naranjas con que se marcaban los campos por completar. */
const SOMBREADO = /(<w:shd [^>]*w:fill=")(?:fff59d|fce5cd|fff2cc|ffff00|ffe599|ffd966|f9cb9c)(")/gi;
const RESALTADO = /<w:highlight w:val="(?!white|none)[A-Za-z]+" ?\/>/g;

/**
 * Errores de las plantillas originales. Solo erratas inequívocas: la redacción
 * oficial («don», «alumnos egresados», «Co Asesor»…) no se toca.
 */
const ORTOGRAFIA: ReadonlyArray<readonly [RegExp, string]> = [
  [/Unidad Segunda Especialidad/g, "Unidad de Segunda Especialidad"],
  [/Unidad de Segundas Especialidad(?=[\s.,;]|$)/g, "Unidad de Segunda Especialidad"],
  [/Faculta de(?=\s)/g, "Facultad de"],
  [/FACULTA DE(?=\s)/g, "FACULTAD DE"],
  [/PRODUCCIÓN SERVICIOS/g, "PRODUCCIÓN Y SERVICIOS"],
  [/Producción Servicios/g, "Producción y Servicios"],
  [/Ingeniería de producción/g, "Ingeniería de Producción"],
  [/En virtud al(?=\s)/g, "En virtud del"],
  [/Todo Ello/g, "Todo ello"],
  [/y registro el(?=\s)/g, "y registró el"],
  [
    /Que se adjunta a la presente, los que deberán ser subsanadas/g,
    "Que se adjuntan a la presente, las que deberán ser subsanadas",
  ],
  [/con un X(?=[\s.,;:)]|$)/g, "con una X"],
  [/Visto la(?=\s)/g, "Vista la"],
  [/APROBADO POR (?=<<VEREDICTO>>)/g, ""],
  [/trabajo de académico/g, "trabajo académico"],
  [/Numero de/g, "Número de"],
  [/con la toda documentación/g, "con toda la documentación"],
  [/junto con la toda documentación/g, "junto con toda la documentación"],
  [/así mismo colocar/g, "asimismo colocar"],
  [/al amparo de la dispuesto/g, "al amparo de lo dispuesto"],
  [/51° de D\.S\./g, "51° del D.S."],
  [/texto único Ordenado de a Ley/gi, "Texto Único Ordenado de la Ley"],
  [/NO REGISTRA ANTECEDENTESD/g, "NO REGISTRAR ANTECEDENTES"],
  [/verdad de los derechos, teniendo/g, "verdad de los hechos, teniendo"],
  [/para os que/g, "para los que"],
  [/que le corresponde probar/g, "que les corresponde probar"],
  [/por Parte Externos/g, "por Pares Externos"],
  [/Patente de Inversión/g, "Patente de Invención"],
  [/Articulo digitalizado/g, "Artículo digitalizado"],
  [/esta expedita/g, "está expedita"],
  [/donde desarrollo el(?=\s)/g, "donde desarrolló el"],
  [/expedid por/g, "expedido por"],
  [/material utilizando/g, "material utilizado"],
  [/de vigencias de(?=\s)/g, "de vigencia de"],
  [/Autor \(res\)/g, "Autor(es)"],
  [/de del original/g, "del original"],
  [/para lo que ha sido/g, "para los que ha sido"],
  [/(?<!Plan de )(?<!\p{L})Tesis (presentad|titulad)o(?!\p{L})/gu, "Tesis $1a"],
  [/HIPOTESIS/g, "HIPÓTESIS"],
  [/INDICE/g, "ÍNDICE"],
  [/CAPITUL(?:I)?O(?=\s)/g, "CAPÍTULO"],
  [/CARATULA/g, "CARÁTULA"],
  [/e-mail :\s*/g, "e-mail: "],
  [/VILLAVICIO MELGARREJO/g, "VILLAVICENCIO MELGAREJO"],
];

/** Casilla de datos personales → etiqueta (sin sufijo de participante). */
const CASILLAS: Readonly<Record<string, string>> = {
  "apellidos y nombres": "APELLIDOS",
  "dni/c.e./pasaporte": "DNI",
  dni: "DNI",
  "documento de identidad (dni)": "DNI",
  dirección: "DIRECCION",
  "distrito y ciudad": "CIUDAD",
  "teléfono/celular": "TELEFONO",
  "número de celular": "TELEFONO",
  "correo electrónico": "CORREO",
  cui: "CUI",
  nacionalidad: "NACIONALIDAD",
  "programa de estudio": "PROGRAMAS",
  "programa de estudios": "PROGRAMAS",
};

/** Contacto institucional y autoridades que firman: no son datos de un caso. */
const INSTITUCIONAL =
  /fips_\w+@unsa\.edu\.pe|985671696|(?:(?:Dra?|Mg)\.\s*)?(?:\p{L}+\s+){1,3}(?:Tanco Fern[aá]ndez|Villavicencio Melgarejo|Vidal Duarte|Cuadros Valdivia)|(?:Mg\.\s*)?Piccone D[ií]az/giu;

const etiqueta = (clave: string) => `<<${clave}>>`;
const apellidosYNombres = (s: string) => `<<APELLIDOP${s}>> <<APELLIDOM${s}>> <<NOMBRES${s}>>`;
const desescapar = (t: string) =>
  t
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
const escapar = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function textoDe(xml: string): string {
  return desescapar([...xml.matchAll(PATRON_T)].map((m) => m[2] ?? "").join(""));
}

/**
 * Cambia el texto de un párrafo tocando solo los fragmentos afectados: lo
 * nuevo toma el formato del fragmento donde empieza el cambio.
 */
function escribirTexto(parrafo: string, nuevo: string): string {
  const textos = [...parrafo.matchAll(PATRON_T)].map((m) => desescapar(m[2] ?? ""));
  const viejo = textos.join("");
  if (viejo === nuevo) return parrafo;
  let ini = 0;
  const tope = Math.min(viejo.length, nuevo.length);
  while (ini < tope && viejo[ini] === nuevo[ini]) ini++;
  let cola = 0;
  while (cola < tope - ini && viejo.at(-1 - cola) === nuevo.at(-1 - cola)) cola++;
  // Nunca se corta dentro de una etiqueta: quedaría repartida en dos fragmentos.
  const corte = nuevo.lastIndexOf("<<", ini);
  if (corte >= 0 && nuevo.indexOf(">>", corte) + 2 > ini) ini = Math.min(ini, corte);
  const finNuevo = nuevo.length - cola;
  const abre = nuevo.lastIndexOf("<<", finNuevo - 1);
  if (abre >= 0) cola = Math.min(cola, Math.max(0, nuevo.length - nuevo.indexOf(">>", abre) - 2));
  const fin = viejo.length - cola;
  const insertar = nuevo.slice(ini, nuevo.length - cola);
  let pos = 0;
  let puesto = false;
  let i = 0;
  return parrafo.replace(PATRON_T, (nodo, abreT: string, _t: string, cierra: string) => {
    const t = textos[i] ?? "";
    const ultimo = i === textos.length - 1;
    i++;
    const desde = pos;
    const hasta = pos + t.length;
    pos = hasta;
    const toca = !puesto && (hasta > ini || (ultimo && hasta >= ini));
    if (!toca && (desde >= fin || hasta <= ini)) return nodo;
    const antes = t.slice(0, Math.max(0, ini - desde));
    const despues = t.slice(Math.min(t.length, Math.max(0, fin - desde)));
    const texto = `${antes}${toca ? insertar : ""}${despues}`;
    if (toca) puesto = true;
    if (texto === t) return nodo;
    const conEspacios = abreT.includes("xml:space")
      ? abreT
      : abreT.replace(/^<w:t/, '<w:t xml:space="preserve"');
    return `${conEspacios}${escapar(texto)}${cierra}`;
  });
}

const sinTexto = (t: string) => /^[\s_.…]*$/.test(t);
const claveCasilla = (t: string) =>
  t
    .trim()
    .toLowerCase()
    .replace(/\(completos\)/, "")
    .replace(/[\s:]+$/, "")
    .replace(/^numero/, "número");

export function sanearPlantilla(
  bytes: Uint8Array,
  opciones: OpcionesSaneamiento,
): Saneamiento | null {
  const analisis = analizarPlantillaDocx(bytes);
  if (!analisis) return null;
  const { mesaDePartes } = opciones;
  const cambios = new Set<string>();
  const revisar = new Set<string>();
  const previo = mesaDePartes
    ? { ...analisis, apellidos: [], autoridades: [] }
    : completarNombres(analisis);
  if (previo.reparadas > 0) cambios.add("Etiquetas partidas por Word, unidas");
  else if (!analisis.buffer.equals(Buffer.from(bytes))) cambios.add("<<GRADO>> con su autoridad");
  if (previo.apellidos.length > 0) cambios.add("Etiquetas de apellido junto a <<NOMBRES>>");
  if (previo.autoridades.length > 0) {
    cambios.add("Grado, nombres y apellidos de cada autoridad en etiquetas separadas");
  }

  const zip = new PizZip(previo.buffer);
  let documento = zip.file("word/document.xml")?.asText() ?? "";
  const parrafos = [...documento.matchAll(PATRON_PARRAFO)].map((m) => textoDe(m[0]).trim());
  const seFechaAlEmitir =
    /^(SOLICITUD_INSCRIPCION|ANEXO_17|ANEXO_0[12]_DJ)/.test(opciones.tipo) ||
    parrafos.some((t) => /^ANEXO (?:N° ?)?(?:0?1|0?2|17)$/i.test(t));

  const corregirParrafo = (parrafo: string, texto: string, anterior: string): string => {
    let t = texto;
    const cambiar = (nuevo: string, motivo: string) => {
      if (nuevo === t) return;
      t = nuevo;
      cambios.add(motivo);
    };
    cambiar(
      ORTOGRAFIA.reduce((x, [patron, bien]) => x.replace(patron, bien), t),
      "Ortografía y redacción",
    );
    if (!mesaDePartes) {
      if (
        /informar que:\s*$/i.test(anterior) &&
        /^\s*\p{Lu}{2,}(?: \p{Lu}{2,}){2,5}\s*$/u.test(t)
      ) {
        cambiar(apellidosYNombres(""), "Datos de un caso real, sustituidos por etiquetas");
      }
      cambiar(
        t.replace(/^(\s*)SEGUNDA ESPECIALIDAD EN [\p{Lu}\s,]+$/u, `$1${etiqueta("PROGRAMAS")}`),
        "Programa fijo, sustituido por <<PROGRAMAS>>",
      );
      cambiar(
        t.replace(
          /(Arequipa,\s*)X+\s+de\s+X+\s+de(?:l)?\s+(?:20\d\d|X+)\.?/gi,
          `$1${etiqueta("FECHA_EMISION")}.`,
        ),
        "Fecha por completar (XX de XX), sustituida por <<FECHA_EMISION>>",
      );
      cambiar(
        t.replace(
          /(INFORME DE SIMILITUD )N[o°º]\s*XX\s*-\s*20\d\d/g,
          `$1N° ${etiqueta("INFORME_SIMILITUD_NUM")}-${etiqueta("ANIO")}`,
        ),
        "Número por completar (No XX), sustituido por su etiqueta",
      );
      cambiar(
        t.replace(/<<DECANAL>>(?:-20\d\d)?(?:-FIPS)?/g, etiqueta("RESOLUCION_DECANAL")),
        "Número de resolución decanal completo y sin repetir el año",
      );
      if (seFechaAlEmitir) {
        cambiar(
          t.replace(/<<FECHA>>/g, etiqueta("FECHA_EMISION")),
          "Fecha de sustentación, sustituida por la de emisión",
        );
      }
    }
    return escribirTexto(parrafo, t);
  };

  const vistas = new Map<string, number>();
  let tituloEnFilaSiguiente = false;
  let modalidadEnFilaSiguiente = false;
  const corregirFila = (fila: string): string => {
    const textos = [...fila.matchAll(PATRON_PARRAFO)].map((m) => textoDe(m[0]));
    const nuevos = new Map<number, string>();
    const conTexto = textos.flatMap((t, i) => (t.trim() ? [i] : []));
    if (tituloEnFilaSiguiente) {
      const ultimo = conTexto.at(-1);
      const t = ultimo === undefined ? "" : (textos[ultimo] ?? "");
      if (ultimo !== undefined && t.trim().length > 20 && !t.includes("<<") && !sinTexto(t)) {
        nuevos.set(ultimo, etiqueta("TESIS"));
        cambios.add("Datos de un caso real, sustituidos por etiquetas");
      }
      const primero = conTexto[0];
      if (
        modalidadEnFilaSiguiente &&
        primero !== undefined &&
        textos[primero]?.trim() === "Tesis"
      ) {
        nuevos.set(primero, etiqueta("TIPO_TRABAJO"));
        cambios.add("Modalidad fija, sustituida por <<TIPO_TRABAJO>>");
      }
    }
    tituloEnFilaSiguiente = conTexto.some(
      (i) => textos[i]?.trim() === "Título de la Investigación",
    );
    modalidadEnFilaSiguiente =
      tituloEnFilaSiguiente && conTexto.some((i) => textos[i]?.trim() === "Modalidad");
    // Casilla → celda contigua: si está vacía se deja para llenarla a mano.
    const celdas: number[][] = [];
    let k = 0;
    for (const celda of fila.split("</w:tc>").slice(0, -1)) {
      celdas.push([...celda.matchAll(PATRON_PARRAFO)].map(() => k++));
    }
    celdas.forEach((celda, orden) => {
      const base = CASILLAS[claveCasilla(celda.map((i) => textos[i]).join(""))];
      if (!base) return;
      const veces = (vistas.get(base) ?? 0) + 1;
      vistas.set(base, veces);
      const valores = (celdas[orden + 1] ?? []).filter((i) => textos[i]?.trim());
      const j = valores[0];
      if (j === undefined || valores.length > 1) return;
      const valor = textos[j] ?? "";
      if (sinTexto(valor) || CASILLAS[claveCasilla(valor)] || /^\s*(?:firma|huella)/i.test(valor)) {
        return;
      }
      const suf =
        opciones.variante === 2 && veces === 2 && !/_P[12]$/.test(opciones.tipo) ? "02" : "";
      if (base === "APELLIDOS") {
        const ordenado = valor.replace(
          /<<NOMBRES(\w*)>> <<APELLIDOP\1>> <<APELLIDOM\1>>/,
          (_m, s: string) => apellidosYNombres(s),
        );
        if (ordenado !== valor) {
          nuevos.set(j, ordenado);
          cambios.add("«Apellidos y Nombres» con los apellidos primero");
        }
      }
      if (valor.includes("<<")) return;
      const claveEtiqueta = base === "PROGRAMAS" ? base : `${base}${suf}`;
      nuevos.set(j, base === "APELLIDOS" ? apellidosYNombres(suf) : etiqueta(claveEtiqueta));
      cambios.add("Datos de un caso real, sustituidos por etiquetas");
    });
    if (nuevos.size === 0) return fila;
    let i = 0;
    return fila.replace(PATRON_PARRAFO, (p) => {
      const nuevo = nuevos.get(i++);
      return nuevo === undefined ? p : escribirTexto(p, nuevo);
    });
  };

  let huboCambio = false;
  for (const ruta of ARCHIVOS_XML_DOCX) {
    const original = zip.file(ruta)?.asText();
    if (!original) continue;
    let xml = original.replace(RESALTADO, "").replace(SOMBREADO, "$1auto$2");
    if (xml !== original) cambios.add("Resaltados amarillos y naranjas, quitados");
    if (!mesaDePartes) xml = xml.replace(PATRON_FILA, corregirFila);
    let anterior = "";
    xml = xml.replace(PATRON_PARRAFO, (p) => {
      const texto = textoDe(p);
      const nuevo = corregirParrafo(p, texto, anterior);
      if (texto.trim()) anterior = texto;
      return nuevo;
    });
    if (xml !== original) {
      zip.file(ruta, xml);
      huboCambio = true;
    }
    if (ruta === "word/document.xml") documento = xml;
  }

  if (!mesaDePartes) {
    for (const m of documento.matchAll(PATRON_PARRAFO)) {
      const t = textoDe(m[0]).replace(INSTITUCIONAL, "");
      if (/(?<!\d)\d{8}(?!\d)/.test(t)) revisar.add("Número de 8 dígitos (¿DNI o CUI?)");
      if (/(?<!\d)9\d{8}(?!\d)/.test(t)) revisar.add("Número de celular");
      if (/[\w.]+@[\w.]+\.\w+/.test(t)) revisar.add("Correo electrónico");
      if (/(?:^|\s)(?:Dra?|M[Gg]|Ing)\.\s*\p{Lu}\p{L}+\s+\p{Lu}/u.test(t))
        revisar.add("Nombre propio con grado (¿jurado o asesor de un caso?)");
    }
  }
  const buffer = huboCambio
    ? zip.generate({ type: "nodebuffer", compression: "DEFLATE" })
    : previo.buffer;
  return {
    buffer,
    etiquetas: analizarPlantillaDocx(buffer)?.etiquetas ?? previo.etiquetas,
    cambios: [...cambios],
    revisar: [...revisar],
  };
}
