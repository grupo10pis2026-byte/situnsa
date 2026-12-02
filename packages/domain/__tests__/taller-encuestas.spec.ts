import { describe, expect, it } from "vitest";
import {
  estadoLanzamiento,
  fechaLimiteEncuesta,
  PARAMETROS_TALLER_DEFECTO,
  porcentajeSatisfaccion,
  validarLanzamiento,
  validarTextoPregunta,
} from "../src/index.js";

describe("encuestas: lanzamientos con plazo", () => {
  it("el plazo cuenta el día del lanzamiento", () => {
    expect(fechaLimiteEncuesta("2026-12-07", 5)).toBe("2026-12-11");
    expect(fechaLimiteEncuesta("2026-12-30", 3)).toBe("2027-01-01");
    expect(fechaLimiteEncuesta("2026-12-07", 1)).toBe("2026-12-07");
  });

  it("programada, abierta y cerrada según la fecha", () => {
    const l = { fechaLanzamiento: "2026-12-07", fechaLimite: "2026-12-11" };
    expect(estadoLanzamiento(l, "2026-12-06")).toBe("PROGRAMADA");
    expect(estadoLanzamiento(l, "2026-12-07")).toBe("ABIERTA");
    expect(estadoLanzamiento(l, "2026-12-11")).toBe("ABIERTA");
    expect(estadoLanzamiento(l, "2026-12-12")).toBe("CERRADA");
  });

  it("valida fecha, plazo y cruces con otros lanzamientos del taller", () => {
    const hoy = "2026-12-01";
    expect(validarLanzamiento({ fecha: "2026-11-30", dias: 5 }, hoy, []).ok).toBe(false);
    expect(validarLanzamiento({ fecha: "2026-12-01", dias: 0 }, hoy, []).ok).toBe(false);
    expect(validarLanzamiento({ fecha: "2026-12-01", dias: 31 }, hoy, []).ok).toBe(false);
    const ok = validarLanzamiento({ fecha: "2026-12-01", dias: 6 }, hoy, []);
    expect(ok.ok && ok.value.fechaLimite).toBe("2026-12-06");
    const existente = [{ fechaLanzamiento: "2026-12-05", fechaLimite: "2026-12-09" }];
    expect(validarLanzamiento({ fecha: "2026-12-03", dias: 3 }, hoy, existente).ok).toBe(false);
    expect(validarLanzamiento({ fecha: "2026-12-10", dias: 3 }, hoy, existente).ok).toBe(true);
  });

  it("plazo por defecto de 5 días en los parámetros", () => {
    expect(PARAMETROS_TALLER_DEFECTO.diasPlazoEncuesta).toBe(5);
  });
});

describe("encuestas: preguntas y satisfacción", () => {
  it("normaliza el texto de la pregunta y exige un largo razonable", () => {
    const r = validarTextoPregunta("  El asesor   explica con claridad ");
    expect(r.ok && r.value).toBe("El asesor explica con claridad");
    expect(validarTextoPregunta("abc").ok).toBe(false);
    expect(validarTextoPregunta("x".repeat(301)).ok).toBe(false);
  });

  it("el promedio 1–5 se expresa como porcentaje", () => {
    expect(porcentajeSatisfaccion(5)).toBe(100);
    expect(porcentajeSatisfaccion(4.2)).toBe(84);
    expect(porcentajeSatisfaccion(null)).toBeNull();
  });
});
