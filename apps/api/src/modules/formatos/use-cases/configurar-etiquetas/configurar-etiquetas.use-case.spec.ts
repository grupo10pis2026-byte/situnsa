import { beforeEach, describe, expect, it, vi } from "vitest";

const repo = vi.hoisted(() => ({
  buscarFormatoVigente: vi.fn(),
  etiquetasVigentes: vi.fn(async () => ["NOMBRES", "APELLIDOP", "APELLIDOM", "RARA"]),
  mayusculasPorFormato: vi.fn(async () => new Map([["ANEXO_27", { VIEJA: true }]])),
}));
const tx = vi.hoisted(() => {
  const onConflictDoUpdate = vi.fn(async () => undefined);
  const values = vi.fn(() => ({ onConflictDoUpdate }));
  return { execute: vi.fn(async () => undefined), insert: vi.fn(() => ({ values })), values };
});

vi.mock("../../formatos.repository.js", () => repo);
vi.mock("../../../../infra/db/unit-of-work.js", () => ({
  DrizzleUnitOfWork: class {
    run<T>(fn: (t: unknown) => Promise<T>): Promise<T> {
      return fn(tx);
    }
  },
}));

const { ConfigurarEtiquetasUseCase } = await import("./configurar-etiquetas.use-case.js");

const base = { tipo: "ANEXO_27", variante: 1, actor: { id: "u1", dni: "00000000" } };
const formato = { tipo: "ANEXO_27", variante: 1, etapa: "E2", etapaBase: "E2" };

describe("ConfigurarEtiquetasUseCase", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    repo.buscarFormatoVigente.mockResolvedValue(formato);
  });

  it("guarda la elección, conserva la de etiquetas de otras versiones y devuelve ejemplos", async () => {
    const r = await new ConfigurarEtiquetasUseCase().execute({
      ...base,
      etiquetas: [{ clave: "NOMBRES", mayusculas: true }],
    });
    expect(tx.values).toHaveBeenCalledWith(
      expect.objectContaining({ mayusculas: { VIEJA: true, NOMBRES: true }, actualizadoPor: "u1" }),
    );
    if (!r.ok) throw r.error;
    expect(r.value.etiquetas[0]).toEqual({
      clave: "NOMBRES",
      mayusculas: true,
      reconocida: true,
      ejemplo: "Juan Carlos",
      ejemploMayusculas: "JUAN CARLOS",
    });
    expect(r.value.etiquetas[1]).toMatchObject({ ejemplo: "Quispe", mayusculas: false });
    expect(r.value.etiquetas[3]).toMatchObject({ reconocida: false, ejemplo: "" });
  });

  it("rechaza etiquetas ajenas, Mesa de Partes y formatos inexistentes", async () => {
    const uc = new ConfigurarEtiquetasUseCase();
    const etiquetas = [{ clave: "OTRA", mayusculas: true }];
    const ajena = await uc.execute({ ...base, etiquetas });
    expect(ajena.ok ? null : ajena.error.code).toBe("VALIDACION_FALLIDA");
    repo.buscarFormatoVigente.mockResolvedValue({ ...formato, etapa: "MP" });
    const mp = await uc.execute({ ...base, etiquetas });
    expect(mp.ok ? null : mp.error.code).toBe("VALIDACION_FALLIDA");
    repo.buscarFormatoVigente.mockResolvedValue(null);
    const nada = await uc.execute({ ...base, etiquetas });
    expect(nada.ok ? null : nada.error.code).toBe("NO_ENCONTRADO");
    expect(tx.insert).not.toHaveBeenCalled();
  });
});
