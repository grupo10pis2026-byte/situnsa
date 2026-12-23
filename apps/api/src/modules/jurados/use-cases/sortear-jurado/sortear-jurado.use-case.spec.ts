import { describe, expect, it } from "vitest";
import { validarEtapaJurado } from "../acto-sorteo.js";
import { resumenResultado, SortearJuradoUseCase } from "./sortear-jurado.use-case.js";

const actor = { id: "", dni: "00000001" };

describe("SortearJuradoUseCase (validaciones puras, sin DB)", () => {
  it("el acto virtual sin justificación se rechaza sin tocar DB (RN-04.1)", async () => {
    const r = await new SortearJuradoUseCase().execute(
      "e",
      { modalidadActo: "VIRTUAL", asistenciaTesista: true, excluirTerna: false, topeCarga: null },
      actor,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.message).toContain("justificación");
  });

  it("solo se sortea el jurado en E2–E4", () => {
    expect(validarEtapaJurado({ estado: "EN_BORRADOR", metadata: {} }).ok).toBe(true);
    expect(validarEtapaJurado({ estado: "EN_PLAN", metadata: {} }).ok).toBe(false);
    expect(validarEtapaJurado({ estado: "SUSTENTADO", metadata: {} }).ok).toBe(false);
  });

  it("resume el resultado por rol", () => {
    expect(
      resumenResultado([
        { rol: "PRESIDENTE", nombre: "Dr. A" },
        { rol: "SECRETARIO", nombre: "Mg. B" },
      ]),
    ).toBe("PRESIDENTE: Dr. A; SECRETARIO: Mg. B");
  });
});
