import { beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({
  grupo: null as unknown,
  borrados: 0,
}));

vi.mock("../../../../infra/db/unit-of-work.js", () => {
  const tx = {
    delete: () => ({
      where: async () => {
        estado.borrados++;
      },
    }),
  };
  return {
    DrizzleUnitOfWork: class {
      run<T>(fn: (t: unknown) => Promise<T>): Promise<T> {
        return fn(tx);
      }
    },
  };
});
vi.mock("../../grupos-documentos.repository.js", () => ({
  grupoPorId: async () => estado.grupo,
}));

const { EliminarGrupoUseCase } = await import("./eliminar-grupo.use-case.js");

const base = { grupoId: "g1" };

describe("EliminarGrupoUseCase", () => {
  beforeEach(() => {
    estado.grupo = { id: "g1", nombre: "Para Consejo" };
    estado.borrados = 0;
  });

  it("elimina el grupo", async () => {
    const r = await new EliminarGrupoUseCase().execute(base);
    expect(r.ok && r.value).toEqual({ id: "g1" });
    expect(estado.borrados).toBe(1);
  });

  it("responde 404 si no existe", async () => {
    estado.grupo = null;
    const ajeno = await new EliminarGrupoUseCase().execute(base);
    expect(ajeno.ok ? null : ajeno.error.code).toBe("NO_ENCONTRADO");
    expect(estado.borrados).toBe(0);
  });
});
