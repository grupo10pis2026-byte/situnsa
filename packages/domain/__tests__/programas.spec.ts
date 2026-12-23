import { describe, expect, it } from "vitest";
import {
  clavePrograma,
  normalizarCodigoPrograma,
  normalizarNombrePrograma,
} from "../src/expediente/programas.js";
import { PROGRAMAS_OFICIALES } from "../src/expediente/seguimiento-catalogo.js";

describe("programas de segunda especialidad", () => {
  it("normaliza nombre y código como se guardan", () => {
    expect(normalizarNombrePrograma("  Segunda  especialidad en ingeniería ambiental ")).toBe(
      "SEGUNDA ESPECIALIDAD EN INGENIERÍA AMBIENTAL",
    );
    expect(normalizarCodigoPrograma(" amb ")).toBe("AMB");
  });

  it("RN-L14: la clave ignora tildes, mayúsculas y puntuación", () => {
    expect(clavePrograma("Segunda Especialidad en Ingenieria de Sistemas.")).toBe(
      clavePrograma("SEGUNDA ESPECIALIDAD EN INGENIERÍA DE SISTEMAS"),
    );
    expect(clavePrograma("INGENIERÍA DE SISTEMAS")).not.toBe(clavePrograma("INGENIERÍA AMBIENTAL"));
  });

  it("los programas iniciales ya están normalizados y no se repiten", () => {
    for (const p of PROGRAMAS_OFICIALES) {
      expect(normalizarNombrePrograma(p.nombre)).toBe(p.nombre);
      expect(normalizarCodigoPrograma(p.codigo)).toBe(p.codigo);
    }
    expect(new Set(PROGRAMAS_OFICIALES.map((p) => clavePrograma(p.nombre))).size).toBe(
      PROGRAMAS_OFICIALES.length,
    );
  });
});
