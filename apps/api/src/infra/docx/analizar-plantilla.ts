/**
 * Análisis y saneamiento de una plantilla DOCX subida desde "Gestión de
 * formatos". Word suele partir `<<CAMPO>>` en varios runs (`<w:r>`) al
 * editar, corregir ortografía o cambiar formato: el motor de render busca la
 * etiqueta dentro de un solo `<w:t>` y la dejaría como pendiente. Aquí se
 * unen esas etiquetas en el primer run (conserva su formato) y se listan
 * las etiquetas presentes para validarlas antes de activar la versión.
 */
import { datoDeAutoridad, ETIQUETAS_AUTORIDAD } from "@pis/domain";
import PizZip from "pizzip";
import { ARCHIVOS_XML_DOCX, claveEtiqueta } from "./render-docx.js";

const PATRON_T = /(<w:t(?:\s[^>]*)?>)([\s\S]*?)(<\/w:t>)/g;
const PATRON_PARRAFO = /<w:p\b[^>]*>[\s\S]*?<\/w:p>/g;
/** Etiqueta sobre el texto ya escapado de los `<w:t>` (`&lt;&lt;CAMPO&gt;&gt;` o `>>`). */
const PATRON_TAG_ESCAPADO = /&lt;&lt;[^<>&]*?(?:&gt;&gt;|>>)/g;
const PATRON_TAG = /(?:<<|&lt;&lt;)([^<>&]+)(?:>>|&gt;&gt;)/g;

/**
 * Une en un solo `<w:t>` las etiquetas repartidas en varios dentro de un
 * párrafo. Devuelve el XML y cuántas etiquetas se repararon.
 */
export function unirEtiquetasFragmentadas(xml: string): { xml: string; reparadas: number } {
  let reparadas = 0;
  const salida = xml.replace(PATRON_PARRAFO, (parrafo) => {
    const nodos = [...parrafo.matchAll(PATRON_T)];
    if (nodos.length < 2) return parrafo;
    const textos = nodos.map((n) => n[2] ?? "");
    const unido = textos.join("");
    // Dueño (índice de nodo) de cada carácter del texto unido.
    const duenos: number[] = [];
    textos.forEach((t, i) => {
      for (let k = 0; k < t.length; k++) duenos.push(i);
    });
    let cambio = false;
    for (const m of unido.matchAll(PATRON_TAG_ESCAPADO)) {
      const ini = m.index ?? 0;
      const fin = ini + m[0].length;
      const primero = duenos[ini];
      if (primero === undefined || duenos[fin - 1] === primero) continue;
      for (let k = ini; k < fin; k++) duenos[k] = primero;
      reparadas++;
      cambio = true;
    }
    if (!cambio) return parrafo;
    const nuevos = textos.map(() => "");
    for (let k = 0; k < unido.length; k++) {
      const d = duenos[k] ?? 0;
      nuevos[d] = `${nuevos[d] ?? ""}${unido[k] ?? ""}`;
    }
    let i = 0;
    return parrafo.replace(PATRON_T, (_m, abre: string, _t: string, cierra: string) => {
      const texto = nuevos[i] ?? "";
      const original = textos[i] ?? "";
      i++;
      if (texto === original) return `${abre}${texto}${cierra}`;
      const abreConEspacios = abre.includes("xml:space")
        ? abre
        : abre.replace(/^<w:t/, '<w:t xml:space="preserve"');
      return `${abreConEspacios}${texto}${cierra}`;
    });
  });
  return { xml: salida, reparadas };
}

const AUTORIDADES: ReadonlySet<string> = new Set(ETIQUETAS_AUTORIDAD);

/**
 * `<<GRADO>>` a secas es el grado de la autoridad que se nombra a continuación:
 * `<<GRADO>> <<PRESIDENTE>>` → `<<GRADO PRESIDENTE>> <<PRESIDENTE>>`. Si no le
 * sigue una autoridad se deja igual (quedará como etiqueta no reconocida).
 */
export function vincularGrados(xml: string): string {
  const tags = [...xml.matchAll(PATRON_TAG)];
  let salida = "";
  let desde = 0;
  tags.forEach((m, i) => {
    const siguiente = claveEtiqueta(tags[i + 1]?.[1] ?? "");
    const autoridad = datoDeAutoridad(siguiente)?.autoridad ?? siguiente;
    if (claveEtiqueta(m[1] ?? "") !== "GRADO" || !AUTORIDADES.has(autoridad)) return;
    salida += `${xml.slice(desde, m.index)}&lt;&lt;GRADO ${autoridad}&gt;&gt;`;
    desde = m.index + m[0].length;
  });
  return salida + xml.slice(desde);
}

/** Una etiqueta por dato: las cuatro de una autoridad, en el orden en que se imprimen. */
const DATOS_AUTORIDAD = ["GRADO", "NOMBRES", "APELLIDOP", "APELLIDOM"] as const;

/**
 * `<<PRESIDENTE>>` a secas → `<<GRADO PRESIDENTE>> <<NOMBRES PRESIDENTE>>
 * <<APELLIDOP PRESIDENTE>> <<APELLIDOM PRESIDENTE>>`. Si la plantilla ya
 * escribía delante su grado, no se repite.
 */
export function separarAutoridades(xml: string): string {
  const tags = [...xml.matchAll(PATRON_TAG)];
  let salida = "";
  let desde = 0;
  tags.forEach((m, i) => {
    const autoridad = claveEtiqueta(m[1] ?? "");
    if (!AUTORIDADES.has(autoridad)) return;
    const conGrado = claveEtiqueta(tags[i - 1]?.[1] ?? "") === `GRADO ${autoridad}`;
    const datos = conGrado ? DATOS_AUTORIDAD.slice(1) : DATOS_AUTORIDAD;
    salida += xml.slice(desde, m.index);
    salida += datos.map((d) => `&lt;&lt;${d} ${autoridad}&gt;&gt;`).join(" ");
    desde = m.index + m[0].length;
  });
  return salida + xml.slice(desde);
}

/** Etiquetas de autoridad a secas que `completarNombres` separa en sus cuatro datos. */
export function autoridadesUnidas(etiquetas: readonly string[]): string[] {
  return etiquetas.filter((e) => AUTORIDADES.has(e));
}

/** Las mismas etiquetas con cada autoridad ya separada en sus cuatro datos. */
export function conAutoridadesSeparadas(etiquetas: readonly string[]): string[] {
  const separadas = etiquetas.flatMap((e) =>
    AUTORIDADES.has(e) ? DATOS_AUTORIDAD.map((d) => `${d} ${e}`) : [e],
  );
  return [...new Set(separadas)].sort();
}

export function etiquetasEnXml(xml: string): string[] {
  const claves = new Set<string>();
  for (const m of xml.matchAll(PATRON_TAG)) claves.add(claveEtiqueta(m[1] ?? ""));
  return [...claves];
}

export interface AnalisisPlantilla {
  /** DOCX saneado (etiquetas unidas) listo para guardar. */
  readonly buffer: Buffer;
  readonly etiquetas: string[];
  readonly reparadas: number;
}

/** `null` si los bytes no son un DOCX (zip con `word/document.xml`). */
export function analizarPlantillaDocx(bytes: Uint8Array): AnalisisPlantilla | null {
  let zip: PizZip;
  try {
    zip = new PizZip(bytes);
  } catch {
    return null;
  }
  if (!zip.file("word/document.xml")) return null;
  const etiquetas = new Set<string>();
  let reparadas = 0;
  let cambio = false;
  for (const ruta of ARCHIVOS_XML_DOCX) {
    const archivo = zip.file(ruta);
    if (!archivo) continue;
    const r = unirEtiquetasFragmentadas(archivo.asText());
    reparadas += r.reparadas;
    const xml = vincularGrados(r.xml);
    if (xml !== r.xml || r.reparadas > 0) {
      zip.file(ruta, xml);
      cambio = true;
    }
    for (const e of etiquetasEnXml(xml)) etiquetas.add(e);
  }
  const buffer = cambio
    ? zip.generate({ type: "nodebuffer", compression: "DEFLATE" })
    : Buffer.from(bytes);
  return { buffer, etiquetas: [...etiquetas].sort(), reparadas };
}

/** Etiquetas de un DOCX sin modificarlo (plantilla base del repositorio). */
export function etiquetasDeDocx(bytes: Uint8Array): string[] {
  return analizarPlantillaDocx(bytes)?.etiquetas ?? [];
}

/** Sufijos con que se nombra a cada participante (1 y 2) en las etiquetas. */
const SUFIJOS_PARTICIPANTE = [
  ["", "01", "_1", " 01"],
  ["02", "_2", " 02"],
] as const;

/**
 * Etiquetas de apellido que le faltan a la plantilla: las de cada <<NOMBRES>>
 * de un participante que no tiene ninguna etiqueta de apellido.
 */
export function apellidosFaltantes(etiquetas: readonly string[]): string[] {
  const usadas = new Set(etiquetas);
  return SUFIJOS_PARTICIPANTE.flatMap((sufijos) =>
    sufijos.some((s) => usadas.has(`APELLIDOP${s}`) || usadas.has(`APELLIDOM${s}`))
      ? []
      : sufijos
          .filter((s) => usadas.has(`NOMBRES${s}`))
          .flatMap((s) => [`APELLIDOP${s}`, `APELLIDOM${s}`]),
  );
}

/** Plantilla con una etiqueta por dato en cada nombre, y lo que hubo que agregar. */
export type PlantillaCompleta = AnalisisPlantilla & {
  readonly apellidos: string[];
  readonly autoridades: string[];
};

/**
 * Deja una etiqueta por dato en los nombres: si la plantilla solo dice
 * <<NOMBRES>>, escribe a continuación <<APELLIDOP>> y <<APELLIDOM>> (mismo sufijo
 * y formato), y separa las autoridades escritas a secas (`separarAutoridades`).
 */
export function completarNombres(analisis: AnalisisPlantilla): PlantillaCompleta {
  const apellidos = apellidosFaltantes(analisis.etiquetas);
  const autoridades = autoridadesUnidas(analisis.etiquetas);
  if (apellidos.length === 0 && autoridades.length === 0) {
    return { ...analisis, apellidos, autoridades };
  }
  const zip = new PizZip(analisis.buffer);
  for (const ruta of ARCHIVOS_XML_DOCX) {
    const archivo = zip.file(ruta);
    if (!archivo) continue;
    const xml = archivo.asText();
    const nuevo = separarAutoridades(xml).replace(
      PATRON_T,
      (nodo, abre: string, texto: string, cierra: string) => {
        const completo = texto.replace(PATRON_TAG, (tag, nombre: string) => {
          const clave = claveEtiqueta(nombre);
          const paterno = clave.replace(/^NOMBRES/, "APELLIDOP");
          if (paterno === clave || !apellidos.includes(paterno)) return tag;
          const materno = clave.replace(/^NOMBRES/, "APELLIDOM");
          return `${tag} &lt;&lt;${paterno}&gt;&gt; &lt;&lt;${materno}&gt;&gt;`;
        });
        return completo === texto ? nodo : `${abre}${completo}${cierra}`;
      },
    );
    if (nuevo !== xml) zip.file(ruta, nuevo);
  }
  return {
    buffer: zip.generate({ type: "nodebuffer", compression: "DEFLATE" }),
    etiquetas: conAutoridadesSeparadas([...analisis.etiquetas, ...apellidos]),
    reparadas: analisis.reparadas,
    apellidos,
    autoridades,
  };
}
