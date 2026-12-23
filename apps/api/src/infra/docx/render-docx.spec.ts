import PizZip from "pizzip";
import { describe, expect, it } from "vitest";
import { obtenerPlantillaDocx, procesarDocxBuffer } from "./render-docx.js";

describe("Motor DOCX OpenXML (render-docx)", () => {
  it("carga plantillas maestras para 1 y 2 tesistas", () => {
    const t1 = obtenerPlantillaDocx("DECRETO_APROBACION", "E1", 1);
    expect(t1).not.toBeNull();
    expect(t1?.length).toBeGreaterThan(1000);

    const t2 = obtenerPlantillaDocx("DECRETO_APROBACION", "E1", 2);
    expect(t2).not.toBeNull();
    expect(t2?.length).toBeGreaterThan(1000);
  });

  it("reemplaza etiquetas canónicas y resalta pendientes en amarillo", () => {
    const plantilla = obtenerPlantillaDocx("DECRETO_APROBACION", "E1", 1);
    expect(plantilla).not.toBeNull();

    const datos: Record<string, string> = {
      DECRETO: "100-2026",
      "FECHA DE DECRETO": "16 de octubre de 2026",
      NOMBRES: "CARLOS RAMIREZ",
      PROGRAMAS: "INGENIERIA INDUSTRIAL",
      // TESIS se omite a propósito para verificar el pendiente
      PRESIDENTE: "DR. JORGE VALDEZ",
      SECRETARIO: "MG. ROSA DIAZ",
      ASESOR: "DR. ALBERTO FLORES",
    };

    if (!plantilla) throw new Error("Plantilla no encontrada");
    const resultado = procesarDocxBuffer(plantilla, datos);
    expect(resultado.buffer).toBeInstanceOf(Buffer);
    expect(resultado.buffer.length).toBeGreaterThan(1000);

    // Debe contener TESIS en la lista de pendientes
    expect(resultado.pendientes).toContain("TESIS");

    // Convertir buffer generado a texto para inspeccionar el XML interno
    const zip = new PizZip(resultado.buffer);
    const xml = zip.file("word/document.xml")?.asText() ?? "";

    // Debe contener los datos insertados
    expect(xml).toContain("CARLOS RAMIREZ");
    expect(xml).toContain("100-2026");

    // Debe contener el highlight amarillo para TESIS
    expect(xml).toContain('<w:highlight w:val="yellow"/>');
    expect(xml).toContain("&lt;&lt;TESIS&gt;&gt;");
  });

  it("el coasesor solo aparece si existe", () => {
    const asesor = {
      "GRADO ASESOR": "Dra.",
      "NOMBRES ASESOR": "Patricia",
      "APELLIDOP ASESOR": "Núñez",
    };
    const coasesor = {
      COASESOR: "Mg. Diego Salas",
      "NOMBRES COASESOR": "Diego",
      "APELLIDOP COASESOR": "Salas",
    };
    for (const tesistas of [1, 2] as const) {
      for (const [tipo, etapa] of [
        ["SOLICITUD_INSCRIPCION", "E1"],
        ["CARATULA_PLAN", "E1"],
        ["CARATULA_FINAL", "E2"],
      ] as const) {
        const plantilla = obtenerPlantillaDocx(tipo, etapa, tesistas);
        if (!plantilla) throw new Error("Plantilla no encontrada");
        const generar = (datos: Record<string, string>) => {
          const r = procesarDocxBuffer(plantilla, datos);
          return {
            pendientes: r.pendientes.join(),
            xml: new PizZip(r.buffer).file("word/document.xml")?.asText() ?? "",
          };
        };
        const sin = generar(asesor);
        expect(sin.xml, tipo).toContain("Patricia");
        expect(sin.xml, tipo).not.toMatch(/(COASESOR|CO ASESOR)&gt;/);
        expect(sin.pendientes, tipo).not.toMatch(/CO ?ASESOR/);
        if (tipo !== "SOLICITUD_INSCRIPCION") expect(sin.xml, tipo).not.toContain("Coasesor");
        expect(generar({ ...asesor, ...coasesor }).xml, tipo).toContain("Diego");
      }
    }
  });

  it("imprime nombres y apellidos por separado y omite el materno si no existe", () => {
    const plantilla = obtenerPlantillaDocx("DECRETO_APROBACION", "E1", 1);
    if (!plantilla) throw new Error("Plantilla no encontrada");
    const xmlDe = (datos: Record<string, string>) => {
      const r = procesarDocxBuffer(plantilla, datos);
      const xml = new PizZip(r.buffer).file("word/document.xml")?.asText() ?? "";
      return { pendientes: r.pendientes, texto: xml.replace(/<[^>]+>/g, "") };
    };
    const dos = xmlDe({ NOMBRES: "Juan Carlos", APELLIDOP: "Quispe", APELLIDOM: "Mamani" });
    expect(dos.texto).toContain("por don/doña Juan Carlos Quispe Mamani, alumno(a) egresado(a)");
    const uno = xmlDe({ NOMBRES: "John", APELLIDOP: "Smith", APELLIDOM: "" });
    expect(uno.texto).toContain("por don/doña John Smith, alumno(a) egresado(a)");
    expect(uno.pendientes).not.toContain("APELLIDOM");
  });

  it("el apellido con partícula lleva mayúscula inicial solo si encabeza", () => {
    const textoDe = (tipo: string) => {
      const plantilla = obtenerPlantillaDocx(tipo, "E1", 1);
      if (!plantilla) throw new Error("Plantilla no encontrada");
      const r = procesarDocxBuffer(plantilla, {
        NOMBRES: "Lucero",
        APELLIDOP: "del Campo",
        APELLIDOM: "Paz",
      });
      return (new PizZip(r.buffer).file("word/document.xml")?.asText() ?? "").replace(
        /<[^>]+>/g,
        "",
      );
    };
    expect(textoDe("SOLICITUD_INSCRIPCION")).toContain("Del Campo Paz Lucero");
    expect(textoDe("DECRETO_APROBACION")).toContain("por don/doña Lucero del Campo Paz");
  });

  it("imprime el grado delante de la autoridad y lo omite si no está registrado", () => {
    const plantilla = obtenerPlantillaDocx("DECRETO_APROBACION", "E1", 1);
    if (!plantilla) throw new Error("Plantilla no encontrada");
    const r = procesarDocxBuffer(plantilla, {
      PRESIDENTE: "Dr. Luis Soto Vera",
      "GRADO PRESIDENTE": "Dr.",
      "NOMBRES PRESIDENTE": "Luis",
      "APELLIDOP PRESIDENTE": "Soto",
      "APELLIDOM PRESIDENTE": "Vera",
      // No figura en el padrón: <<NOMBRES X>> lleva el nombre completo.
      SECRETARIO: "Rosa Díaz Paz",
      "NOMBRES SECRETARIO": "Rosa Díaz Paz",
    });
    const texto = (new PizZip(r.buffer).file("word/document.xml")?.asText() ?? "").replace(
      /<[^>]+>/g,
      "",
    );
    expect(texto).toContain("Presidente: Dr. Luis Soto Vera");
    expect(texto).toContain("Secretario: Rosa Díaz Paz");
    // Falta el asesor entero: se pide una sola vez, no cada una de sus etiquetas.
    expect(texto).toContain(
      "Asesor:   <<NOMBRES ASESOR>>".replace(/</g, "&lt;").replace(/>/g, "&gt;"),
    );
    expect(r.pendientes.filter((p) => /PRESIDENTE|SECRETARIO|ASESOR/.test(p))).toEqual(["ASESOR"]);
  });
});
