import { describe, expect, it } from "vitest";
import { nombreEspecialidad } from "./nombre-especialidad.js";

describe("nombreEspecialidad", () => {
  it("quita el prefijo y las mayúsculas del catálogo", () => {
    expect(nombreEspecialidad("SEGUNDA ESPECIALIDAD EN INGENIERÍA LOGÍSTICA")).toBe(
      "Ingeniería logística",
    );
    expect(nombreEspecialidad("SEGUNDA ESPECIALIDAD DE INGENIERÍA EN TELECOMUNICACIONES")).toBe(
      "Ingeniería en telecomunicaciones",
    );
  });
  it("respeta un nombre ya escrito con minúsculas", () => {
    expect(nombreEspecialidad("Segunda Especialidad en Gestión de TI")).toBe("Gestión de TI");
  });
});
