import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ETIQUETAS_AUTORIDAD } from "@pis/domain";
import PizZip from "pizzip";
import { describe, expect, it } from "vitest";
import { etiquetasConocidas } from "../../modules/formatos/etiquetas-formato.js";
import { etiquetasDeDocx } from "./analizar-plantilla.js";

const RAIZ = fileURLToPath(
  new URL("../../../../../packages/domain/plantillas/maestras", import.meta.url),
);
const PLANTILLAS = readdirSync(RAIZ, { recursive: true, encoding: "utf8" })
  .filter((r) => r.endsWith(".docx"))
  .map((ruta) => {
    const bytes = readFileSync(join(RAIZ, ruta));
    const zip = new PizZip(bytes);
    const texto = zip
      .file(/^word\/(document|header\d*|footer\d*)\.xml$/)
      .map((f) =>
        f
          .asText()
          .replace(/<\/w:p>/g, "\n")
          .replace(/<[^>]+>/g, ""),
      )
      .join("\n");
    const xml = zip
      .file(/^word\/(document|header\d*|footer\d*)\.xml$/)
      .map((f) => f.asText())
      .join("");
    return { ruta, xml, texto, etiquetas: etiquetasDeDocx(bytes) };
  });

/** Solo el cuerpo: sin membrete ni pie. */
const documentXml = (ruta: string) =>
  new PizZip(readFileSync(join(RAIZ, ruta))).file("word/document.xml")?.asText() ?? "";

describe("plantillas base del repositorio", () => {
  it("solo usan etiquetas que el sistema sabe rellenar", () => {
    expect(PLANTILLAS.length).toBeGreaterThan(50);
    for (const p of PLANTILLAS) {
      expect(
        p.etiquetas.filter((e) => !etiquetasConocidas().has(e)),
        p.ruta,
      ).toEqual([]);
      // Etiquetas escapadas dos veces: se imprimirían como texto.
      expect(p.texto, p.ruta).not.toContain("&amp;lt;");
    }
  });

  it("una etiqueta por dato: grado, nombres y apellidos van siempre por separado", () => {
    const unidas = /^(NOM_MIN|ASE_MINU|NOMBRES_CONJUNTOS|JURADO)/;
    for (const p of PLANTILLAS) {
      const usa = new Set(p.etiquetas);
      expect(
        p.etiquetas.filter((e) => ETIQUETAS_AUTORIDAD.some((a) => a === e) || unidas.test(e)),
        p.ruta,
      ).toEqual([]);
      for (const a of ETIQUETAS_AUTORIDAD) {
        const datos = ["GRADO", "NOMBRES", "APELLIDOP", "APELLIDOM"].map((d) => `${d} ${a}`);
        if (datos.some((d) => usa.has(d)))
          expect(
            datos.filter((d) => !usa.has(d)),
            p.ruta,
          ).toEqual([]);
      }
    }
  });

  it("no traen jurados ni datos de un expediente escritos a mano", () => {
    // El Dr. Villavicencio firma como director; como jurado va siempre con etiqueta.
    for (const p of PLANTILLAS.filter((x) => x.ruta.includes("OBSERVACIONES DE PLAN"))) {
      expect(p.texto, p.ruta).not.toContain("Villavicencio");
      expect(p.etiquetas, p.ruta).toContain("APELLIDOP PRESIDENTE");
    }
    for (const p of PLANTILLAS)
      expect(p.texto, p.ruta).not.toMatch(/Gama Quispe|Llamosas|SALAS VALVER|Pinto Puma|45769785/i);
  });

  it("solo el decreto y el oficio circular traen la firma y el sello del director", () => {
    const delDirector = PLANTILLAS.filter((x) =>
      /OFICIO|\/DECRETO|INVITACIÓN/.test(x.ruta.normalize("NFC")),
    );
    expect(delDirector).toHaveLength(10);
    for (const p of delDirector) {
      const firmado = /\/DECRETO|OFICIO CIRCULAR/.test(p.ruta);
      const imagenes = documentXml(p.ruta).match(/<w:drawing>/g) ?? [];
      expect(imagenes, p.ruta).toHaveLength(firmado ? 2 : 0);
    }
  });

  it("los esquemas van sin nombres reales", () => {
    for (const p of PLANTILLAS.filter((x) => /ESQUEMA PLAN/.test(x.ruta)))
      expect(p.texto, p.ruta).toContain("presentado por: Apellidos, Nombres Completos");
  });

  it("el Anexo 17 lo firma un solo tesista, que escribe la fecha a mano", () => {
    const anexos = PLANTILLAS.filter((x) => /\/ANEXO 17/.test(x.ruta));
    expect(anexos).toHaveLength(4);
    for (const p of anexos) {
      expect(p.texto, p.ruta).toMatch(
        /me presento con el debido respeto[\s\S]*acceder a mi solicitud/,
      );
      expect(p.texto.match(/Firma/g), p.ruta).toHaveLength(1);
      expect(p.texto, p.ruta).toContain("_____ de__________de 2026");
      expect(
        p.etiquetas.filter((e) => e.startsWith("FECHA")),
        p.ruta,
      ).toEqual([]);
    }
  });

  it("las actas del jurado llevan una línea de firma por miembro", () => {
    const actas = PLANTILLAS.filter((x) =>
      /ACTA DE (CONFORMIDAD|SUSTENTACIÓN)/.test(x.ruta.normalize("NFC")),
    );
    expect(actas).toHaveLength(4);
    for (const p of actas) expect(documentXml(p.ruta).match(/_{30,}/g), p.ruta).toHaveLength(3);
  });

  it("ningún párrafo justificado termina en salto de línea (estira la última línea)", () => {
    for (const p of PLANTILLAS) {
      const estirados = (documentXml(p.ruta).match(/<w:p[ >](?:(?!<\/w:p>).)*<\/w:p>/gs) ?? [])
        .filter((x) => x.includes('<w:jc w:val="both"'))
        .filter((x) =>
          /<\/w:t>.*<w:br[^>]*>(?!.*<w:t[ >])/s.test(x.replace(/<w:t[^>]*><\/w:t>/g, "")),
        );
      expect(estirados, p.ruta).toEqual([]);
    }
  });

  it("las autorizaciones llevan un solo encabezado de firmas y una línea por miembro", () => {
    const autorizaciones = PLANTILLAS.filter((x) => /AUTORIZACIÓN/.test(x.ruta.normalize("NFC")));
    expect(autorizaciones).toHaveLength(4);
    for (const p of autorizaciones) {
      expect(p.texto.match(/DEL JURADO/g), p.ruta).toHaveLength(1);
      expect(documentXml(p.ruta).match(/_{30,}/g), p.ruta).toHaveLength(3);
    }
  });

  it("no traen resaltados amarillos (el amarillo queda para los campos pendientes)", () => {
    for (const p of PLANTILLAS)
      expect(
        /<w:highlight w:val="yellow"|w:fill="(fff59d|fce5cd|fff2cc)"/i.test(p.xml),
        p.ruta,
      ).toBe(false);
  });

  it("la modalidad sale de etiquetas: nunca «Tesis» fija ni mal concordada", () => {
    // Se generan también para un Trabajo Académico. Fuera: formatos en blanco y listas de opciones.
    const generadas = PLANTILLAS.filter((x) => !/MESA_DE_PARTES|ETIQUETAS|N° 27/.test(x.ruta));
    for (const p of generadas) {
      const texto = p.texto.replace(/&lt;/g, "<").replace(/&gt;/g, ">");
      expect(texto, p.ruta).not.toMatch(
        /la Tesis|Tesis (presentad|titulad)|Plan de Tesis|PLAN DE TESIS|<<(TIPO_TRABAJO|MOD_F|MOD_F_MIN|DEL_MOD_F)>> (presentad|titulad)/,
      );
    }
  });

  it("conservan la redacción de los formatos originales", () => {
    // El género se resuelve con formas dobles, no con frases nuevas.
    for (const p of PLANTILLAS)
      expect(p.texto, p.ruta).not.toMatch(
        /con estudios concluidos|Sustentantes?:|a cargo de:|uien(es)? suscribe|personas? interesada/,
      );
    const decretos = PLANTILLAS.filter((x) => x.ruta.includes("/DECRETO"));
    expect(decretos).toHaveLength(2);
    for (const p of decretos)
      expect(p.texto, p.ruta).toMatch(
        p.ruta.startsWith("1")
          ? /por don\/doña .*alumno\(a\) egresado\(a\) de la/
          : /por los señores\(as\) .*alumnos\(as\) egresados\(as\) de la/,
      );
  });

  it("cada autorización dice lo que autoriza y lleva su propia fecha", () => {
    for (const [cual, verbo] of [
      ["IMPRES", "IMPRESIÓN"],
      ["PUBLIC", "PUBLICACIÓN"],
    ] as const) {
      const autorizaciones = PLANTILLAS.filter((x) => x.ruta.includes(`DE ${cual}`));
      expect(autorizaciones).toHaveLength(2);
      for (const p of autorizaciones) {
        expect(p.texto, p.ruta).toContain(`APROBAR LA ${verbo}`);
        const fechas = p.etiquetas.filter((e) => e.startsWith("FECHA"));
        expect(fechas, p.ruta).toEqual([`FECHA DE ${cual}ION`.replace("PUBLICION", "PUBLICACION")]);
      }
    }
  });

  it("los anexos no se fechan con <<FECHA>>, que es la de sustentación", () => {
    for (const p of PLANTILLAS.filter((x) => /anexo/i.test(x.ruta)))
      expect(p.etiquetas, p.ruta).not.toContain("FECHA");
  });
});
