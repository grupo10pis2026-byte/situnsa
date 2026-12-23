import { describe, expect, it } from "vitest";
import { coincide } from "./buscar-texto.js";

describe("coincide", () => {
  it("ignora tildes, mayúsculas y el orden de las palabras", () => {
    expect(coincide("perez juan", "Juan Carlos", "Pérez Gómez", null)).toBe(true);
    expect(coincide("PÉREZ 1234", "Juan", "Perez", "12345678")).toBe(true);
    expect(coincide("perez rosa", "Juan", "Pérez")).toBe(false);
  });
  it("una búsqueda vacía muestra todo", () => {
    expect(coincide("  ", "Juan")).toBe(true);
  });
});
