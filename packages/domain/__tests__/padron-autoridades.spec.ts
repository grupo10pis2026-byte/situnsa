import { describe, expect, it } from "vitest";
import { contarExpedientes, mismaPersona } from "../src/index.js";

const soto = {
  nombres: "Luis",
  apellidoPaterno: "Soto",
  apellidoMaterno: "Vera",
  grado: "Dr.",
};
const leon = {
  nombres: "Ana María",
  apellidoPaterno: "Ponce de León",
  apellidoMaterno: "",
  grado: "Esp.",
};

describe("padrón de autoridades", () => {
  it("reconoce a la misma persona sin distinguir mayúsculas, tildes ni espacios", () => {
    expect(
      mismaPersona(leon, {
        nombres: " ANA  MARIA",
        apellidoPaterno: "Ponce de Leon",
        apellidoMaterno: "",
      }),
    ).toBe(true);
    expect(mismaPersona(soto, { ...soto, apellidoMaterno: "Vela" })).toBe(false);
  });

  it("cuenta expedientes, no menciones, con o sin grado y aunque el grado haya cambiado", () => {
    const usos = contarExpedientes(
      [soto, leon],
      [
        ["DR. LUIS SOTO VERA", null, "Luis Soto Vera"],
        ["MG. LUIS SOTO VERA", ""],
        ["ESP. ANA MARIA PONCE DE LEON"],
        ["LUIS SOTO VERASTEGUI"],
      ],
    );
    expect(usos.get(soto)).toBe(2);
    expect(usos.get(leon)).toBe(1);
  });
});
