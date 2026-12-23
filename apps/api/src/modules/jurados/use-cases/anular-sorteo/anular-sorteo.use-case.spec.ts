import { describe, expect, it } from "vitest";
import { AnularSorteoUseCase, puedeAnular } from "./anular-sorteo.use-case.js";

describe("AnularSorteoUseCase", () => {
  it("exige motivo sin tocar DB", async () => {
    const r = await new AnularSorteoUseCase().execute("e", "s", "no", { id: "", dni: "1" });
    expect(r.ok).toBe(false);
  });

  it("solo antes del dictamen y sin pronunciamientos", () => {
    expect(puedeAnular("EN_BORRADOR", ["PENDIENTE", "PENDIENTE"])).toBeNull();
    expect(puedeAnular("EN_DICTAMEN", ["PENDIENTE"])).toContain("Reemplazar");
    expect(puedeAnular("EN_BORRADOR", ["PENDIENTE", "OBSERVADO"])).toContain("dictamen");
  });
});
