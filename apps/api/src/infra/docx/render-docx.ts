import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { datoDeAutoridad, ETIQUETAS_AUTORIDAD, valorEnContexto } from "@pis/domain";
import PizZip from "pizzip";

export interface ResultadoDocx {
  readonly buffer: Buffer;
  readonly pendientes: string[];
}

/** Partes del paquete .docx donde viven etiquetas (cuerpo, encabezados y pies). */
export const ARCHIVOS_XML_DOCX = [
  "word/document.xml",
  "word/header1.xml",
  "word/header2.xml",
  "word/header3.xml",
  "word/footer1.xml",
  "word/footer2.xml",
  "word/footer3.xml",
] as const;

/** Clave canónica de una etiqueta (`<< fecha_circular >>` → `FECHA_CIRCULAR`). */
export function claveEtiqueta(tag: string): string {
  return tag.trim().replace(/\s+/g, " ").toUpperCase();
}

export function escapeXmlValue(str: string): string {
  const sanitized = str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  // En OpenXML, saltos de línea se expresan cerrando y reabriendo el run de texto con un <w:br/>
  return sanitized.split("\n").join('</w:t><w:br/><w:t xml:space="preserve">');
}

/** Texto del párrafo anterior a la posición (sin marcas XML y con las etiquetas como <<X>>). */
function textoPrevioEnParrafo(xml: string, posicion: number): string {
  const antes = xml.slice(0, posicion);
  const inicio = Math.max(antes.lastIndexOf("<w:p>"), antes.lastIndexOf("<w:p "), 0);
  return antes
    .slice(inicio)
    .replace(/<(?!<)[^<>]*>(?!>)/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

/**
 * Motor OpenXML DOCX: Reemplaza las etiquetas canónicas <<CAMPO>> y &lt;&lt;CAMPO&gt;&gt;
 * en el archivo .docx preservando estilos, fuentes, tablas y las imágenes internas (word/media/).
 * Aplica la regla del piloto Google Script: etiquetas sin valor se conservan con resaltado amarillo (#FFF59D).
 */
export function procesarDocxBuffer(
  plantillaBuffer: Buffer,
  datos: Readonly<Record<string, string>>,
): ResultadoDocx {
  const zip = new PizZip(plantillaBuffer);
  const pendientes = new Set<string>();

  const PATRON_TAG = /(?:<<|&lt;&lt;)([^<>&]+)(?:>>|&gt;&gt;)/g;

  const PATRON_APELLIDO = / ?(?:<<|&lt;&lt;)(\s*APELLIDO[PM][^<>&]*)(?:>>|&gt;&gt;)/gi;

  const PATRON_GRADO = /(?:<<|&lt;&lt;)(\s*GRADO [^<>&]+)(?:>>|&gt;&gt;) ?/gi;
  const gradosConocidos = new Set(ETIQUETAS_AUTORIDAD.map((e) => `GRADO ${e}`));

  const tieneCoasesor = Boolean((datos.COASESOR ?? datos["CO ASESOR"] ?? "").trim());

  for (const rutaXml of ARCHIVOS_XML_DOCX) {
    const file = zip.file(rutaXml);
    if (!file) continue;

    let xml = file.asText();

    // Si no hay coasesor registrado, omitir el bloque de Coasesor en carátulas
    if (!tieneCoasesor) {
      // 1. Elimina la dupla de párrafos "Coasesor:" seguido de "<<COASESOR>>" en líneas separadas (misma estructura que Asesor)
      xml = xml.replace(
        /<w:p\b[^>]*>(?:(?!<w:p\b).)*?Coasesor:(?:(?!<w:p\b).)*?<\/w:p>\s*<w:p\b[^>]*>(?:(?!<w:p\b).)*?(?:COASESOR|CO ASESOR).*?<\/w:p>/gs,
        "",
      );
      // 2. Elimina si viniera en un solo párrafo "Coasesor: <<COASESOR>>"
      xml = xml.replace(
        /<w:p\b[^>]*>(?:(?!<w:p\b).)*?Coasesor:(?:(?!<w:p\b).)*?(?:COASESOR|CO ASESOR).*?<\/w:p>/gs,
        "",
      );
      // 3. Fallback defensivo: párrafo suelto de "Coasesor:"
      xml = xml.replace(/<w:p\b[^>]*>(?:(?!<w:p\b).)*?Coasesor:\s*<\/w:t>.*?<\/w:p>/gs, "");
    } else {
      // Si tiene coasesor y alguna plantilla viniera con "Coasesor: <<COASESOR>>" en un solo párrafo,
      // asegurar que el nombre quede en la siguiente línea, de la misma forma que Asesor.
      xml = xml.replace(
        /<w:p\b([^>]*)>((?:(?!<w:p\b).)*?Coasesor:\s*<\/w:t><\/w:r>)\s*(<w:r\b[^>]*>(?:(?!<w:r\b).)*?(?:<<|&lt;&lt;)\s*(?:COASESOR|CO ASESOR)\s*(?:>>|&gt;&gt;).*?<\/w:p>)/gs,
        `<w:p$1>$2</w:p><w:p w:rsidR="00000000" w:rsidRDefault="00000000"><w:pPr><w:ind w:left="3686" w:firstLine="0"/><w:jc w:val="both"/><w:rPr><w:rFonts w:ascii="Calibri" w:cs="Calibri" w:eastAsia="Calibri" w:hAnsi="Calibri"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:pPr>$3`,
      );
    }

    // Persona con un solo apellido: <<APELLIDOM>> se omite (con su espacio), no queda pendiente.
    // Autoridad que no figura en el padrón: <<NOMBRES X>> ya lleva su nombre completo y
    // sus apellidos se omiten; sin autoridad, el único campo pendiente es <<NOMBRES X>>.
    const usadas = new Set([...xml.matchAll(PATRON_TAG)].map((m) => claveEtiqueta(m[1] ?? "")));
    xml = xml.replace(PATRON_APELLIDO, (texto, tag: string) => {
      const clave = claveEtiqueta(tag);
      if ((datos[clave] ?? "").trim()) return texto;
      const deAutoridad = datoDeAutoridad(clave);
      if (deAutoridad && usadas.has(`NOMBRES ${deAutoridad.autoridad}`)) return "";
      if (clave.startsWith("APELLIDOP")) return texto;
      const paterno = datos[clave.replace("APELLIDOM", "APELLIDOP")] ?? "";
      return paterno.trim() ? "" : texto;
    });

    // Autoridad sin grado registrado: <<GRADO …>> se omite (con su espacio), no queda pendiente.
    xml = xml.replace(PATRON_GRADO, (texto, tag: string) => {
      const clave = claveEtiqueta(tag);
      return gradosConocidos.has(clave) && !(datos[clave] ?? "").trim() ? "" : texto;
    });

    xml = xml.replace(PATRON_TAG, (_match, tag: string, posicion: number, completo: string) => {
      const clave = claveEtiqueta(tag);
      const valor = (datos[clave] ?? "").trim();
      if (valor) {
        const previo = clave.startsWith("APELLIDOP")
          ? textoPrevioEnParrafo(completo, posicion)
          : "";
        return escapeXmlValue(valorEnContexto(clave, valor, previo));
      }
      const autoridad = datoDeAutoridad(clave)?.autoridad ?? clave;
      if (autoridad === "COASESOR" || autoridad === "CO ASESOR") {
        return "";
      }
      // Falta la persona entera: se pide una sola vez, con la etiqueta que la registra.
      pendientes.add((datos[autoridad] ?? "").trim() ? clave : autoridad);
      return `</w:t></w:r><w:r><w:rPr><w:highlight w:val="yellow"/></w:rPr><w:t xml:space="preserve">&lt;&lt;${clave}&gt;&gt;</w:t></w:r><w:r><w:t xml:space="preserve">`;
    });

    zip.file(rutaXml, xml);
  }

  const buffer = zip.generate({ type: "nodebuffer", compression: "DEFLATE" });
  return {
    buffer,
    pendientes: [...pendientes].sort(),
  };
}

function resolverDirectorioMaestras(): string {
  if (process.env.PLANTILLAS_MAESTRAS_PATH && existsSync(process.env.PLANTILLAS_MAESTRAS_PATH)) {
    return process.env.PLANTILLAS_MAESTRAS_PATH;
  }
  const rutaDocker = "/app/packages/domain/plantillas/maestras";
  if (existsSync(rutaDocker)) {
    return rutaDocker;
  }
  let dirActual = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 6; i++) {
    const candidata = join(dirActual, "packages/domain/plantillas/maestras");
    if (existsSync(candidata)) {
      return candidata;
    }
    const padre = dirname(dirActual);
    if (padre === dirActual) break;
    dirActual = padre;
  }
  return join(
    dirname(fileURLToPath(import.meta.url)),
    "../../../../../packages/domain/plantillas/maestras",
  );
}

const DIR_MAESTRAS = resolverDirectorioMaestras();

const MAPA_ARCHIVOS: Record<string, { 1: string; 2: string }> = {
  // Etapa 01
  SOLICITUD_INSCRIPCION: { 1: "ANEXO 17 - 01 TESISTA.docx", 2: "ANEXO 17 - 02 TESISTA.docx" },
  ANEXO_17: { 1: "ANEXO 17 - 01 TESISTA.docx", 2: "ANEXO 17 - 02 TESISTA.docx" },
  CARATULA_PLAN: {
    1: "CARATULA_PLAN DE TESIS.docx",
    2: "CARATULA_PLAN DE TESIS - 02 TESISTA.docx",
  },
  DECRETO_APROBACION: { 1: "DECRETO - 01 TESISTA.docx", 2: "DECRETO - 02 TESISTA.docx" },
  OFICIO_CIRCULAR_TERNA: {
    1: "OFICIO CIRCULAR- 01 TESISTA.docx",
    2: "OFICIO CIRCULAR- 02 TESISTA.docx",
  },
  OFICIO_CIRCULAR: { 1: "OFICIO CIRCULAR- 01 TESISTA.docx", 2: "OFICIO CIRCULAR- 02 TESISTA.docx" },
  OBSERVACIONES_PLAN: {
    1: "OBSERVACIONES DE PLAN DE TESIS - 01 TESISTA.docx",
    2: "OBSERVACIONES DE PLAN DE TESIS - 02 TESISTA.docx",
  },
  OBSERVACIONES_PLAN_TESIS: {
    1: "OBSERVACIONES DE PLAN DE TESIS - 01 TESISTA.docx",
    2: "OBSERVACIONES DE PLAN DE TESIS - 02 TESISTA.docx",
  },
  ETIQUETAS: {
    1: "ETIQUETAS.docx",
    2: "ETIQUETAS.docx",
  },

  // Etapa 02
  ACTA_CONFORMIDAD: {
    1: "ACTA DE CONFORMIDAD_TESIS - 01 TESISTA.docx",
    2: "ACTA DE CONFORMIDAD_TESIS - 02 TESISTA.docx",
  },
  ACTA_DICTAMEN: {
    1: "ACTA DE DICTAMEN_TESIS - 01 TESISTA.docx",
    2: "ACTA DE DICTAMEN_TESIS 02 TESISTA.docx",
  },
  ACTA_SUSTENTACION: {
    1: "ACTA DE SUSTENTACIÓN - 01 TESISTA.docx",
    2: "ACTA DE SUSTENTACIÓN - 02 TESISTA.docx",
  },
  ANEXO_08: {
    1: "ANEXO N° 08 INFORME DE CONFORMIDAD DE ASESORAMIENTO - 01 TESISTA.docx",
    2: "ANEXO N° 08 INFORME DE CONFORMIDAD DE ASESORAMIENTO - 02 TESISTA.docx",
  },
  INFORME_ASESORAMIENTO: {
    1: "ANEXO N° 08 INFORME DE CONFORMIDAD DE ASESORAMIENTO - 01 TESISTA.docx",
    2: "ANEXO N° 08 INFORME DE CONFORMIDAD DE ASESORAMIENTO - 02 TESISTA.docx",
  },
  ANEXO_18: {
    1: "ANEXO N° 08 INFORME DE CONFORMIDAD DE ASESORAMIENTO - 01 TESISTA.docx",
    2: "ANEXO N° 08 INFORME DE CONFORMIDAD DE ASESORAMIENTO - 02 TESISTA.docx",
  },
  ANEXO_27: {
    1: "ANEXO N° 27 SOLICITUD (2) PARA OPTAR TITULO 2DA. ESPECIALIDAD - 01 TESISTA.docx",
    2: "ANEXO N° 27 SOLICITUD (2) PARA OPTAR TITULO 2DA. ESPECIALIDAD - 02 TESISTA.docx",
  },
  ANEXO_02_DJ: {
    1: "ANEXO N°2 - 01 TESISTA - DECLARACIÓN JURADA.docx",
    2: "ANEXO N°2  _ 01 PARTICIPANTE - 02 TESISTA - DECLARACIÓN JURADA.docx",
  },
  ANEXO_02_DJ_P1: {
    1: "ANEXO N°2 - 01 TESISTA - DECLARACIÓN JURADA.docx",
    2: "ANEXO N°2  _ 01 PARTICIPANTE - 02 TESISTA - DECLARACIÓN JURADA.docx",
  },
  ANEXO_02_DJ_P2: {
    1: "ANEXO N°2 - 01 TESISTA - DECLARACIÓN JURADA.docx",
    2: "ANEXO N°2  _ 02 PARTICIPANTE - 02 TESISTA - DECLARACIÓN JURADA.docx",
  },
  ANEXO_32_VERACIDAD: {
    1: "ANEXO N°32 DECLARACIÓN JURADA VERACIDAD DE LA INFORMACIÓN - 01 TESISTA.docx",
    2: "ANEXO N°32 DECLARACIÓN JURADA VERACIDAD DE LA INFORMACIÓN - 02 TESISTA.docx",
  },
  AUTORIZACION_IMPRESION: {
    1: "AUTORIZACIÓN DE IMPRESIÓN_TESIS - 01 TESISTA.docx",
    2: "AUTORIZACIÓN DE IMPRESIÓN_TESIS - 02 TESISTA.docx",
  },
  AUTORIZACION_PUBLICACION: {
    1: "AUTORIZACIÓN DE PUBLICACIÓN_TESIS - 01 TESISTA.docx",
    2: "AUTORIZACIÓN DE PUBLICACIÓN_TESIS - 02 TESISTA.docx",
  },
  ANEXO_01_DJ: { 1: "Anexo-1 - 01 TESISTA.docx", 2: "Anexo-1 _ 01 PARTICIPANTE - 02 TESISTA.docx" },
  ANEXO_01_DJ_P1: {
    1: "Anexo-1 - 01 TESISTA.docx",
    2: "Anexo-1 _ 01 PARTICIPANTE - 02 TESISTA.docx",
  },
  ANEXO_01_DJ_P2: {
    1: "Anexo-1 - 01 TESISTA.docx",
    2: "Anexo-1 _ 02 PARTICIPANTE - 02 TESISTA.docx",
  },
  CARATULA_FINAL: {
    1: "CARATULA_PLAN DE TESIS FINAL - 01 TESISTA.docx",
    2: "CARATULA_PLAN DE TESIS FINAL - 02 TESISTA.docx",
  },
  OBSERVACIONES_TESIS: {
    1: "FORMATO - FIPS FORMATO DE OBSERVACIONES DE TESIS - 01 TESISTA.docx",
    2: "FORMATO - FIPS FORMATO DE OBSERVACIONES DE TESIS - 02 TESISTA.docx",
  },
  INFORME_SIMILITUD: {
    1: "FORMATO INFORME SIMILITUD 00X-UINVESTIGACION-FIPS-2026 (XX_) - 01 TESISTA.docx",
    2: "FORMATO INFORME SIMILITUD 00X-UINVESTIGACION-FIPS-2026 (XX_) - 02TESISTA.docx",
  },
  INVITACION_PUBLICA: {
    1: "INVITACIÓN PÚBLICA_TESIS-01 TESISTA.docx",
    2: "INVITACIÓN PÚBLICA_TESIS - 02 TESISTA.docx",
  },
  OFICIO_OTI_SIMILITUD: {
    1: "OFICIO N° 322-2026-USE-FIPS A OTI SIMILITUD - 01 TESISTA.docx",
    2: "OFICIO N° 322-2026-USE-FIPS A OTI SIMILITUD - 02 TESISTA.docx",
  },
  OFICIO_UGI_REPOSITORIO: {
    1: "OFICIO N° XXX-2026-USE-FIPS A UGI REPOSITORIO - 01 TESISTA.docx",
    2: "OFICIO N° XXX-2026-USE-FIPS A UGI REPOSITORIO - 02 TESISTA.docx",
  },
  RESOLUCION_DECANAL: {
    1: "RESOLUCIÓN DECANAL - 01 TESISTA.docx",
    2: "RESOLUCIÓN DECANAL - 02 TESISTA.docx",
  },
  ANEXO_33: {
    1: "RESOLUCIÓN DECANAL - 01 TESISTA.docx",
    2: "RESOLUCIÓN DECANAL - 02 TESISTA.docx",
  },
  ACTA_LEVANTAMIENTO: {
    1: "ACTA DE LEVANTAMIENTO DE OBSERVACIONES - 01 TESISTA.docx",
    2: "ACTA DE LEVANTAMIENTO DE OBSERVACIONES - 02 TESISTA.docx",
  },
  CONSTANCIA_TRAMITE: {
    1: "CONSTANCIA INTERNA EXPEDIENTE EN TRÁMITE - 01 TESISTA.docx",
    2: "CONSTANCIA INTERNA EXPEDIENTE EN TRÁMITE - 02 TESISTA.docx",
  },
  DJ_DATOS_PERSONALES: {
    1: "DECLARACIÓN JURADA VERACIDAD DE DATOS PERSONALES - 01 TESISTA.docx",
    2: "DECLARACIÓN JURADA VERACIDAD DE DATOS PERSONALES _ 01 PARTICIPANTE - 02 TESISTA.docx",
  },
  DJ_DATOS_PERSONALES_P1: {
    1: "DECLARACIÓN JURADA VERACIDAD DE DATOS PERSONALES - 01 TESISTA.docx",
    2: "DECLARACIÓN JURADA VERACIDAD DE DATOS PERSONALES _ 01 PARTICIPANTE - 02 TESISTA.docx",
  },
  DJ_DATOS_PERSONALES_P2: {
    1: "DECLARACIÓN JURADA VERACIDAD DE DATOS PERSONALES - 01 TESISTA.docx",
    2: "DECLARACIÓN JURADA VERACIDAD DE DATOS PERSONALES _ 02 PARTICIPANTE - 02 TESISTA.docx",
  },
  // Informes de Secretaría Académica a la Comisión (etapa 6, según la modalidad).
  INFORME_SA_TESIS: {
    1: "INFORME DE SECRETARÍA ACADÉMICA - TESIS - 01 TESISTA.docx",
    2: "INFORME DE SECRETARÍA ACADÉMICA - TESIS - 02 TESISTA.docx",
  },
  INFORME_SA_TRABAJO_ACADEMICO: {
    1: "INFORME DE SECRETARÍA ACADÉMICA - TRABAJO ACADÉMICO - 01 TESISTA.docx",
    2: "INFORME DE SECRETARÍA ACADÉMICA - TRABAJO ACADÉMICO - 02 TESISTA.docx",
  },
  // Mesa de Partes (formatos en blanco para el postulante, carpeta MESA_DE_PARTES).
  // MP_ANEXO_18 y MP_AUTORIZACION_EMPRESA no tienen base: el área sube la primera versión.
  MP_ANEXO_17: {
    1: "ANEXO 17 - SOLICITUD DE INSCRIPCION - 01 TESISTA.docx",
    2: "ANEXO 17 - SOLICITUD DE INSCRIPCION - 02 TESISTA.docx",
  },
  MP_PLAN_TESIS: { 1: "ESQUEMA PLAN DE TESIS.docx", 2: "ESQUEMA PLAN DE TESIS.docx" },
  MP_PLAN_TRABAJO_ACADEMICO: {
    1: "ESQUEMA PLAN DE TRABAJO ACADEMICO.docx",
    2: "ESQUEMA PLAN DE TRABAJO ACADEMICO.docx",
  },
};

const ETAPAS_E1 = new Set([
  "SOLICITUD_INSCRIPCION",
  "ANEXO_17",
  "CARATULA_PLAN",
  "DECRETO_APROBACION",
  "OFICIO_CIRCULAR_TERNA",
  "OFICIO_CIRCULAR",
  "OBSERVACIONES_PLAN",
  "OBSERVACIONES_PLAN_TESIS",
  "ETIQUETAS",
]);

/** Nombre del archivo base del repositorio para el tipo y la variante (1|2 tesistas). */
export function archivoBasePlantilla(tipo: string, numTesistas = 1): string | null {
  const config = MAPA_ARCHIVOS[tipo];
  if (!config) return null;
  return numTesistas > 1 ? config[2] : config[1];
}

const ETAPAS_E2_FISICO = new Set(["ANEXO_18", "ANEXO_33"]);

/** Ruta absoluta de la plantilla base (puede no existir en disco). */
export function rutaPlantillaBase(tipo: string, etapa: string, numTesistas = 1): string | null {
  const archivo = archivoBasePlantilla(tipo, numTesistas);
  if (!archivo) return null;
  const subcarpeta = numTesistas > 1 ? "2tesistas" : "1tesista";
  const etapaDir =
    etapa === "MP"
      ? "MESA_DE_PARTES"
      : ETAPAS_E2_FISICO.has(tipo)
        ? "ETAPA02"
        : ETAPAS_E1.has(tipo) || etapa === "E1"
          ? "ETAPA01"
          : "ETAPA02";
  return join(DIR_MAESTRAS, subcarpeta, etapaDir, archivo);
}

/**
 * Obtiene el buffer de la plantilla maestra oficial correspondiente según tipo y cantidad de participantes.
 * Las versiones subidas desde "Gestión de formatos" se resuelven en
 * `modules/formatos/formatos.repository.ts` (`resolverPlantillaDocx`).
 */
export function obtenerPlantillaDocx(tipo: string, etapa: string, numTesistas = 1): Buffer | null {
  const rutaCompleta = rutaPlantillaBase(tipo, etapa, numTesistas);
  if (!rutaCompleta) return null;
  if (!existsSync(rutaCompleta)) {
    console.error(`[obtenerPlantillaDocx] No se encontró plantilla en: ${rutaCompleta}`);
    return null;
  }

  return readFileSync(rutaCompleta);
}
