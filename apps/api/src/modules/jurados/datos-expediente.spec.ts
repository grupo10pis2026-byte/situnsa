import { describe, expect, it } from "vitest";
import { datosAlRetirar, datosDeAsignaciones, nombreCompleto } from "./datos-expediente.js";

const vacios = { presidenteE2: null, secretarioE2: null, vocalE2: null, suplenteE2: null };

describe("datos del expediente desde el jurado", () => {
  it("mapea cada rol a su campo de ETAPA 02", () => {
    expect(
      datosDeAsignaciones([
        { rol: "PRESIDENTE", nombre: "Dr. Ana Ruiz" },
        { rol: "SECRETARIO", nombre: "Mg. Luis Paz" },
        { rol: "VOCAL", nombre: "Dra. Eva Sol" },
        { rol: "SUPLENTE", nombre: " Ing. Juan Mar " },
      ]),
    ).toEqual({
      presidenteE2: "Dr. Ana Ruiz",
      secretarioE2: "Mg. Luis Paz",
      vocalE2: "Dra. Eva Sol",
      suplenteE2: "Ing. Juan Mar",
    });
  });

  it("ignora roles sin campo (no toca INTEGRANTE)", () => {
    expect(datosDeAsignaciones([{ rol: "INTEGRANTE", nombre: "X" }])).toEqual({});
  });

  it("al retirar solo vacía los campos que conservan el nombre del sorteo", () => {
    const actuales = {
      ...vacios,
      presidenteE2: "DR. ANA  RUIZ",
      secretarioE2: "Corregido a mano",
    };
    expect(
      datosAlRetirar(actuales, [
        { rol: "PRESIDENTE", nombre: "Dr. Ana Ruiz" },
        { rol: "SECRETARIO", nombre: "Mg. Luis Paz" },
      ]),
    ).toEqual({ presidenteE2: null });
  });

  it("nombre completo con grado opcional", () => {
    expect(nombreCompleto({ grado: "Dr.", nombres: "Ana", apellidos: "Ruiz" })).toBe(
      "Dr. Ana Ruiz",
    );
    expect(nombreCompleto({ grado: null, nombres: "Ana", apellidos: "Ruiz" })).toBe("Ana Ruiz");
  });
});
