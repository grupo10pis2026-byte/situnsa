import { describe, expect, it } from "vitest";
import { ReemplazarJuradoUseCase, validarMotivo } from "./reemplazar-jurado.use-case.js";

const actor = { id: "", dni: "00000001" };
const acto = {
  modalidadActo: "PRESENCIAL" as const,
  asistenciaTesista: true,
  excluirTerna: false,
  topeCarga: null,
};

describe("ReemplazarJuradoUseCase (validaciones puras, sin DB)", () => {
  it("exige motivo", async () => {
    const r = await new ReemplazarJuradoUseCase().execute(
      "e",
      { ...acto, vinculoId: "v", motivo: "  " },
      actor,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.message).toContain("motivo");
  });

  it("el motivo se guarda recortado", () => {
    const r = validarMotivo("  Se excusó por salud  ");
    expect(r.ok && r.value).toBe("Se excusó por salud");
  });
});
