import { beforeEach, describe, expect, it, vi } from "vitest";

const repo = vi.hoisted(() => ({ programaGestion: vi.fn() }));
const tx = vi.hoisted(() => ({ delete: vi.fn(() => ({ where: vi.fn() })) }));
vi.mock("../../programas.repository.js", () => repo);
vi.mock("../../../../infra/db/unit-of-work.js", () => ({
  DrizzleUnitOfWork: class {
    run<T>(fn: (t: unknown) => Promise<T>): Promise<T> {
      return fn(tx);
    }
  },
}));

import {
  ActualizarProgramaUseCase,
  EliminarProgramaUseCase,
  motivoDuplicado,
} from "./programas.use-cases.js";

const SIS = { codigo: "SIS", nombre: "SEGUNDA ESPECIALIDAD EN INGENIERÍA DE SISTEMAS" };
const actor = { id: "x", dni: "00000001" };

describe("motivoDuplicado", () => {
  it("rechaza un alta con código repetido", () => {
    expect(motivoDuplicado([SIS], { codigo: "SIS", nombre: "OTRA ESPECIALIDAD" }, true)).toContain(
      "código SIS",
    );
  });

  it("rechaza el mismo nombre aunque cambien las tildes (RN-L14)", () => {
    const nombre = "SEGUNDA ESPECIALIDAD EN INGENIERIA DE SISTEMAS";
    expect(motivoDuplicado([SIS], { codigo: "SIS2", nombre }, true)).toContain("(SIS)");
  });

  it("permite corregir las tildes del propio programa", () => {
    const nombre = "SEGUNDA ESPECIALIDAD EN INGENIERIA DE SISTEMAS";
    expect(motivoDuplicado([SIS], { codigo: "SIS", nombre }, false)).toBeNull();
  });
});

describe("EliminarProgramaUseCase", () => {
  beforeEach(() => vi.clearAllMocks());

  it("no elimina un programa en uso: indica desactivarlo", async () => {
    repo.programaGestion.mockResolvedValue({ ...SIS, activo: true, usos: 3 });
    const r = await new EliminarProgramaUseCase().execute("SIS", actor);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.message).toContain("desactívela");
    expect(tx.delete).not.toHaveBeenCalled();
  });

  it("elimina uno sin uso", async () => {
    repo.programaGestion.mockResolvedValue({ ...SIS, activo: true, usos: 0 });
    const r = await new EliminarProgramaUseCase().execute("SIS", actor);
    expect(r.ok).toBe(true);
    expect(tx.delete).toHaveBeenCalledOnce();
  });
});

describe("programa inexistente", () => {
  it("devuelve NO_ENCONTRADO", async () => {
    repo.programaGestion.mockResolvedValue(null);
    const r = await new ActualizarProgramaUseCase().execute("NADA", { activo: false }, actor);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe("NO_ENCONTRADO");
  });
});
