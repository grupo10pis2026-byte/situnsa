import { describe, expect, it } from "vitest";
import {
  claveNombreGrupo,
  MIEMBROS_GRUPO_MAX,
  NOMBRE_GRUPO_MAX,
  nombresEntradasZip,
  nombreZipGrupo,
  tiposVigentesDeMiembro,
  validarGrupoDocumentos,
} from "../src/documentos/grupos-documentos.js";

describe("validarGrupoDocumentos", () => {
  const doc = { fuente: "CARGADO", tipo: "PLAN_TESIS" } as const;

  it("normaliza el nombre y conserva el orden sin repetidos", () => {
    const r = validarGrupoDocumentos({
      nombre: "  Para   Consejo ",
      documentos: [
        doc,
        { fuente: "GENERADO", tipo: "DECRETO" },
        { fuente: "CARGADO", tipo: " PLAN_TESIS " },
        { fuente: "GENERADO", tipo: "PLAN_TESIS" },
      ],
    });
    expect(r.ok && r.value).toEqual({
      nombre: "Para Consejo",
      documentos: [
        { fuente: "CARGADO", tipo: "PLAN_TESIS" },
        { fuente: "GENERADO", tipo: "DECRETO" },
        { fuente: "GENERADO", tipo: "PLAN_TESIS" },
      ],
    });
  });

  it("exige nombre y al menos un documento", () => {
    const sinNombre = validarGrupoDocumentos({ nombre: "   ", documentos: [doc] });
    expect(sinNombre.ok ? null : sinNombre.error.code).toBe("VALIDACION_FALLIDA");
    const vacio = validarGrupoDocumentos({ nombre: "X", documentos: [{ ...doc, tipo: " " }] });
    expect(vacio.ok ? null : vacio.error.message).toContain("al menos un documento");
  });

  it("limita longitud del nombre y cantidad de documentos", () => {
    const largo = validarGrupoDocumentos({
      nombre: "a".repeat(NOMBRE_GRUPO_MAX + 1),
      documentos: [doc],
    });
    expect(largo.ok).toBe(false);
    const muchos = validarGrupoDocumentos({
      nombre: "X",
      documentos: Array.from({ length: MIEMBROS_GRUPO_MAX + 1 }, (_, i) => ({
        fuente: "CARGADO" as const,
        tipo: `T${i}`,
      })),
    });
    expect(muchos.ok).toBe(false);
  });
});

describe("tipos por participante", () => {
  const en =
    (...t: string[]) =>
    (x: string) =>
      t.includes(x);

  it("guarda el tipo común y no repite P1/P2", () => {
    const r = validarGrupoDocumentos({
      nombre: "X",
      documentos: [
        { fuente: "CARGADO", tipo: "ANEXO_01_DJ_P1" },
        { fuente: "CARGADO", tipo: "ANEXO_01_DJ_P2" },
      ],
    });
    expect(r.ok && r.value.documentos).toEqual([{ fuente: "CARGADO", tipo: "ANEXO_01_DJ" }]);
  });

  it("resuelve 1 o 2 tesistas, la herencia del participante 1 y lo que falta", () => {
    expect(tiposVigentesDeMiembro("A", en("A"))).toEqual(["A"]);
    expect(tiposVigentesDeMiembro("A", en("A", "A_P1", "A_P2"))).toEqual(["A_P1", "A_P2"]);
    expect(tiposVigentesDeMiembro("A", en("A", "A_P2"))).toEqual(["A", "A_P2"]);
    expect(tiposVigentesDeMiembro("A", en("B"))).toEqual([]);
  });
});

describe("nombres de archivo", () => {
  it("la clave ignora mayúsculas, tildes y espacios extra", () => {
    expect(claveNombreGrupo(" Revisión  FINAL")).toBe(claveNombreGrupo("revision final"));
  });

  it("el ZIP lleva el código y un nombre sin caracteres reservados", () => {
    expect(nombreZipGrupo("SET001", "Consejo 15/12: actas")).toBe(
      "SET001 - Consejo 15-12- actas.zip",
    );
    expect(nombreZipGrupo("SET001", "...")).toBe("SET001 - Grupo.zip");
  });

  it("las entradas se numeran en orden y no colisionan", () => {
    expect(nombresEntradasZip(["A.pdf", "A.pdf", "B/C.docx"])).toEqual([
      "01 - A.pdf",
      "02 - A.pdf",
      "03 - B-C.docx",
    ]);
    expect(nombresEntradasZip(Array.from({ length: 120 }, () => "x.pdf"))[0]).toBe("001 - x.pdf");
  });
});
