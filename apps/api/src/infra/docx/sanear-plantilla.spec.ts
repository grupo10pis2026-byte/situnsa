import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import PizZip from "pizzip";
import { describe, expect, it } from "vitest";
import { sanearPlantilla } from "./sanear-plantilla.js";

const esc = (t: string) => t.replace(/</g, "&lt;").replace(/>/g, "&gt;");
const p = (...runs: string[]) =>
  `<w:p>${runs.map((t) => `<w:r><w:t>${esc(t)}</w:t></w:r>`).join("")}</w:p>`;
const fila = (...celdas: string[]) =>
  `<w:tr>${celdas.map((c) => `<w:tc>${p(c)}</w:tc>`).join("")}</w:tr>`;
function docx(cuerpo: string): Buffer {
  const zip = new PizZip();
  zip.file("word/document.xml", `<w:document><w:body>${cuerpo}</w:body></w:document>`);
  return zip.generate({ type: "nodebuffer" });
}
const xmlDe = (b: Buffer) => new PizZip(b).file("word/document.xml")?.asText() ?? "";
const texto = (b: Buffer) =>
  xmlDe(b)
    .replace(/<\/w:p>/g, "|")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
const sanear = (cuerpo: string, o: { tipo?: string; variante?: number; mp?: boolean } = {}) => {
  const r = sanearPlantilla(docx(cuerpo), {
    tipo: o.tipo ?? "AREA_X",
    variante: o.variante ?? 1,
    mesaDePartes: o.mp ?? false,
  });
  if (!r) throw new Error("DOCX inválido");
  return r;
};

describe("sanearPlantilla", () => {
  it("quita resaltados y sombreados amarillos, y conserva los grises", () => {
    const r = sanear(
      '<w:p><w:pPr><w:shd w:val="clear" w:fill="D9D9D9"/></w:pPr><w:r><w:rPr><w:highlight w:val="yellow"/><w:shd w:val="clear" w:fill="FFF59D"/></w:rPr><w:t>Hola</w:t></w:r></w:p>',
    );
    expect(xmlDe(r.buffer)).not.toMatch(/yellow|FFF59D/i);
    expect(xmlDe(r.buffer)).toContain("D9D9D9");
  });

  it("corrige la ortografía aunque Word parta la frase en fragmentos", () => {
    const r = sanear(p("al amparo de la dis", "puesto por los artículos"));
    expect(texto(r.buffer)).toBe("al amparo de lo dispuesto por los artículos|");
  });

  it("corrige «Tesis presentado», pero no «Plan de Tesis presentado»", () => {
    const r = sanear(p("La Tesis presentado por") + p("Plan de Tesis presentado por"));
    expect(texto(r.buffer)).toBe("La Tesis presentada por|Plan de Tesis presentado por|");
  });

  it("no reescribe la redacción oficial", () => {
    const oficial = [
      "presentada por don <<NOMBRES>> <<APELLIDOP>> <<APELLIDOM>>, alumno egresado de la <<PROGRAMAS>>, por el que solicita Inscripción del",
      "por los señores <<NOMBRES>> <<APELLIDOP>> <<APELLIDOM>>, alumnos egresados, por el que solicitan Inscripción del",
      "Co Asesor",
      "En fe de lo cual firmamos a los <<FECHA DE DICTAMEN>>.",
      "Regístrese, comuníquese,",
    ];
    const r = sanear(oficial.map((t) => p(t)).join(""));
    expect(texto(r.buffer)).toBe(`${oficial.join("|")}|`);
  });

  it("sustituye los datos de una persona por sus etiquetas", () => {
    const r = sanear(
      fila("Apellidos y Nombres", "PEREZ LOPEZ JUAN") +
        fila("DNI/C.E./Pasaporte", "00000009") +
        fila("CUI", "") +
        fila("Facultad", "FACULTAD DE INGENIERÍA"),
    );
    expect(texto(r.buffer)).toBe(
      "Apellidos y Nombres|<<APELLIDOP>> <<APELLIDOM>> <<NOMBRES>>|DNI/C.E./Pasaporte|<<DNI>>|CUI||Facultad|FACULTAD DE INGENIERÍA|",
    );
    expect(r.revisar).toEqual([]);
  });

  it("la segunda ficha de un formato de 2 tesistas es del participante 2", () => {
    const r = sanear(fila("CUI", "20200001") + fila("CUI", "20200002"), { variante: 2 });
    expect(texto(r.buffer)).toContain("<<CUI>>|CUI|<<CUI02>>");
  });

  it("pone el grado, los apellidos primero y la fecha de emisión", () => {
    const r = sanear(
      fila("Apellidos y Nombres", "<<NOMBRES>> <<APELLIDOP>> <<APELLIDOM>>") +
        p("Presidente: <<PRESIDENTE>>") +
        p("Arequipa, <<FECHA>>."),
      { tipo: "ANEXO_02_DJ" },
    );
    expect(texto(r.buffer)).toBe(
      "Apellidos y Nombres|<<APELLIDOP>> <<APELLIDOM>> <<NOMBRES>>|Presidente: <<GRADO PRESIDENTE>> <<NOMBRES PRESIDENTE>> <<APELLIDOP PRESIDENTE>> <<APELLIDOM PRESIDENTE>>|Arequipa, <<FECHA_EMISION>>.|",
    );
  });

  it("una casilla vacía no toca la celda siguiente ni los encabezados de firma", () => {
    const cuerpo =
      fila("Apellidos y Nombres:", "", "Huella Digital") + fila("APELLIDOS Y NOMBRES", "FIRMA");
    expect(sanear(cuerpo).cambios).toEqual([]);
  });

  it("en Mesa de Partes no escribe etiquetas", () => {
    const r = sanear(fila("CUI", "20200001") + p("con un X"), { mp: true });
    expect(texto(r.buffer)).toBe("CUI|20200001|con una X|");
    expect(r.etiquetas).toEqual([]);
  });

  it("avisa de lo que no puede decidir solo", () => {
    const r = sanear(p("Presidente: Dr. Juan Pérez López, DNI 00000009"));
    expect(r.revisar).toHaveLength(2);
  });

  it("devuelve null si no es un DOCX", () => {
    const r = sanearPlantilla(Buffer.from("x"), { tipo: "A", variante: 1, mesaDePartes: false });
    expect(r).toBeNull();
  });

  it("las plantillas base ya cumplen las normas: sanearlas no cambia nada", () => {
    const raiz = fileURLToPath(
      new URL("../../../../../packages/domain/plantillas/maestras", import.meta.url),
    );
    for (const ruta of readdirSync(raiz, { recursive: true, encoding: "utf8" })) {
      if (!ruta.endsWith(".docx") || ruta.includes("ETIQUETAS")) continue;
      const r = sanearPlantilla(readFileSync(join(raiz, ruta)), {
        tipo: "AREA_X",
        variante: ruta.startsWith("2") ? 2 : 1,
        mesaDePartes: ruta.includes("MESA_DE_PARTES"),
      });
      expect(r?.cambios, ruta).toEqual([]);
    }
  });
});
