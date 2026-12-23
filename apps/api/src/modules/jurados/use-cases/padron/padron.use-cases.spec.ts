import { describe, expect, it } from "vitest";
import { normalizarAlta } from "./padron.use-cases.js";

describe("padrón de jurados (normalización pura)", () => {
  it("recorta, baja el correo a minúsculas y convierte vacíos en null", () => {
    expect(
      normalizarAlta({
        dni: "40000001",
        nombres: "  Ana  ",
        apellidoPaterno: " Quispe ",
        apellidoMaterno: "",
        grado: " ",
        email: " Ana@UNSA.edu.pe ",
        telefono: "",
        especialidad: null,
      }),
    ).toEqual({
      dni: "40000001",
      nombres: "Ana",
      apellidoPaterno: "Quispe",
      apellidoMaterno: "",
      grado: null,
      email: "ana@unsa.edu.pe",
      telefono: null,
      especialidad: null,
    });
  });
});
