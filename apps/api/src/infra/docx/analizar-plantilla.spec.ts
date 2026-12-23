import PizZip from "pizzip";
import { describe, expect, it } from "vitest";
import {
  analizarPlantillaDocx,
  apellidosFaltantes,
  completarNombres,
  etiquetasEnXml,
  unirEtiquetasFragmentadas,
} from "./analizar-plantilla.js";
import { obtenerPlantillaDocx, procesarDocxBuffer } from "./render-docx.js";

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

function docx(cuerpo: string): Buffer {
  const zip = new PizZip();
  zip.file("word/document.xml", `<w:document ${W}><w:body>${cuerpo}</w:body></w:document>`);
  return zip.generate({ type: "nodebuffer" });
}

/** Párrafo como lo deja Word tras una corrección ortográfica: la etiqueta en 3 runs. */
const FRAGMENTADO =
  '<w:p><w:r><w:t xml:space="preserve">DECRETO Nº </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>&lt;&lt;DECR</w:t></w:r><w:proofErr w:type="spellStart"/><w:r><w:t>ETO&gt;</w:t></w:r><w:r><w:t>&gt;-2027-USE-FIPS</w:t></w:r></w:p>';

describe("analizar plantilla DOCX", () => {
  it("une una etiqueta partida en varios runs conservando el primero", () => {
    const r = unirEtiquetasFragmentadas(FRAGMENTADO);
    expect(r.reparadas).toBe(1);
    expect(r.xml).toContain(
      '<w:b/></w:rPr><w:t xml:space="preserve">&lt;&lt;DECRETO&gt;&gt;</w:t>',
    );
    expect(r.xml).toContain("-2027-USE-FIPS</w:t>");
    expect(etiquetasEnXml(r.xml)).toEqual(["DECRETO"]);
  });

  it("no toca párrafos con etiquetas completas", () => {
    const xml = "<w:p><w:r><w:t>&lt;&lt;TESIS&gt;&gt;</w:t></w:r><w:r><w:t>x</w:t></w:r></w:p>";
    expect(unirEtiquetasFragmentadas(xml)).toEqual({ xml, reparadas: 0 });
  });

  it("deja la plantilla lista para el motor de render", () => {
    const a = analizarPlantillaDocx(docx(FRAGMENTADO));
    expect(a?.reparadas).toBe(1);
    expect(a?.etiquetas).toEqual(["DECRETO"]);
    const salida = procesarDocxBuffer(a?.buffer ?? Buffer.alloc(0), { DECRETO: "0012" });
    expect(salida.pendientes).toEqual([]);
    const texto = new PizZip(salida.buffer).file("word/document.xml")?.asText() ?? "";
    expect(texto).toContain("0012");
  });

  it("normaliza claves en minúsculas y con espacios", () => {
    expect(
      etiquetasEnXml("<w:t>&lt;&lt; fecha_circular &gt;&gt; &lt;&lt;FECHA DE  DECRETO>></w:t>"),
    ).toEqual(["FECHA_CIRCULAR", "FECHA DE DECRETO"]);
  });

  it("rechaza archivos que no son DOCX", () => {
    expect(analizarPlantillaDocx(new TextEncoder().encode("hola"))).toBeNull();
  });

  it("lee las etiquetas de una plantilla base real", () => {
    const base = obtenerPlantillaDocx("DECRETO_APROBACION", "E1", 1);
    const a = base ? analizarPlantillaDocx(base) : null;
    expect(a?.etiquetas).toContain("DECRETO");
    expect(a?.etiquetas).toContain("TESIS");
  });

  it("agrega los apellidos junto a cada <<NOMBRES>> que no los tiene", () => {
    const a = analizarPlantillaDocx(
      docx(
        "<w:p><w:r><w:t>Yo &lt;&lt;Nombres&gt;&gt;, y &lt;&lt;NOMBRES02&gt;&gt;</w:t></w:r></w:p>",
      ),
    );
    if (!a) throw new Error("DOCX inválido");
    const r = completarNombres(a);
    expect(r.apellidos).toEqual(["APELLIDOP", "APELLIDOM", "APELLIDOP02", "APELLIDOM02"]);
    const salida = procesarDocxBuffer(r.buffer, {
      NOMBRES: "Juan Carlos",
      APELLIDOP: "Quispe",
      APELLIDOM: "Mamani",
      NOMBRES02: "Ana",
      APELLIDOP02: "Smith",
      APELLIDOM02: "",
    });
    const xml = new PizZip(salida.buffer).file("word/document.xml")?.asText() ?? "";
    expect(xml).toContain("Yo Juan Carlos Quispe Mamani, y Ana Smith<");
    expect(salida.pendientes).toEqual([]);
    // Volver a pasarla no duplica nada.
    expect(completarNombres(r).buffer).toBe(r.buffer);
  });

  it("<<GRADO>> a secas toma el grado de la autoridad que le sigue", () => {
    const a = analizarPlantillaDocx(
      docx(
        "<w:p><w:r><w:t>&lt;&lt;Grado&gt;&gt; &lt;&lt;PRESIDENTE&gt;&gt; y &lt;&lt;GRADO&gt;&gt; &lt;&lt;TESIS&gt;&gt;</w:t></w:r></w:p>",
      ),
    );
    // El segundo no precede a una autoridad: queda como etiqueta no reconocida.
    expect(a?.etiquetas).toEqual(["GRADO", "GRADO PRESIDENTE", "PRESIDENTE", "TESIS"]);
    const b = analizarPlantillaDocx(
      docx("<w:p><w:r><w:t>&lt;&lt;GRADO&gt;&gt; &lt;&lt;NOMBRES ASESOR&gt;&gt;</w:t></w:r></w:p>"),
    );
    expect(b?.etiquetas).toEqual(["GRADO ASESOR", "NOMBRES ASESOR"]);
  });

  it("separa <<PRESIDENTE>> a secas en sus cuatro datos, sin repetir el grado", () => {
    const a = analizarPlantillaDocx(
      docx(
        "<w:p><w:r><w:t>&lt;&lt;Presidente&gt;&gt; / </w:t></w:r><w:r><w:t>&lt;&lt;GRADO ASESOR&gt;&gt;</w:t></w:r><w:r><w:t> &lt;&lt;ASESOR&gt;&gt;</w:t></w:r></w:p>",
      ),
    );
    if (!a) throw new Error("DOCX inválido");
    const r = completarNombres(a);
    expect(r.autoridades).toEqual(["ASESOR", "PRESIDENTE"]);
    const xml = new PizZip(r.buffer).file("word/document.xml")?.asText() ?? "";
    expect(
      xml
        .replace(/<[^>]+>/g, "")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">"),
    ).toBe(
      "<<GRADO PRESIDENTE>> <<NOMBRES PRESIDENTE>> <<APELLIDOP PRESIDENTE>> <<APELLIDOM PRESIDENTE>> / <<GRADO ASESOR>> <<NOMBRES ASESOR>> <<APELLIDOP ASESOR>> <<APELLIDOM ASESOR>>",
    );
    expect(r.etiquetas).toEqual(analizarPlantillaDocx(r.buffer)?.etiquetas);
    expect(completarNombres(r).buffer).toBe(r.buffer);
  });

  it("respeta la plantilla que ya usa algún apellido de esa persona", () => {
    expect(apellidosFaltantes(["NOMBRES", "APELLIDOP"])).toEqual([]);
    expect(apellidosFaltantes(["NOMBRES", "APELLIDOP", "NOMBRES_2"])).toEqual([
      "APELLIDOP_2",
      "APELLIDOM_2",
    ]);
    expect(apellidosFaltantes(["NOMBRES_CONJUNTOS", "TESIS"])).toEqual([]);
  });
});
