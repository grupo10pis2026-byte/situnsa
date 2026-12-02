import { beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({
  ocupado: false,
  insertados: [] as unknown[],
  miembros: [] as unknown[],
}));

vi.mock("../../../../infra/db/unit-of-work.js", () => {
  const tx = {
    insert: () => ({
      values: (v: unknown) => {
        estado.insertados.push(v);
        return { returning: async () => [{ id: "g1" }] };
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
  nombreOcupado: async () => estado.ocupado,
  insertarMiembros: async (_tx: unknown, _id: string, m: unknown[]) => {
    estado.miembros = m;
  },
}));

const { CrearGrupoUseCase } = await import("./crear-grupo.use-case.js");

const base = {
  nombre: " Para  Consejo ",
  documentos: [
    { fuente: "CARGADO" as const, tipo: "PLAN_TESIS" },
    { fuente: "CARGADO" as const, tipo: "PLAN_TESIS" },
    { fuente: "GENERADO" as const, tipo: "DECRETO" },
  ],
  actor: { id: "u1", dni: "00000000" },
};

describe("CrearGrupoUseCase", () => {
  beforeEach(() => {
    estado.ocupado = false;
    estado.insertados = [];
    estado.miembros = [];
  });

  it("crea el grupo con nombre normalizado, sin repetidos", async () => {
    const r = await new CrearGrupoUseCase().execute(base);
    expect(r.ok && r.value).toEqual({ id: "g1" });
    expect(estado.insertados[0]).toMatchObject({
      nombre: "Para Consejo",
      nombreClave: "para consejo",
      creadoPor: "u1",
    });
    expect(estado.miembros).toHaveLength(2);
  });

  it("valida antes de abrir la transacción", async () => {
    const r = await new CrearGrupoUseCase().execute({ ...base, documentos: [] });
    expect(r.ok ? null : r.error.code).toBe("VALIDACION_FALLIDA");
    expect(estado.insertados).toHaveLength(0);
  });

  it("rechaza un nombre ya usado", async () => {
    estado.ocupado = true;
    const r = await new CrearGrupoUseCase().execute(base);
    expect(r.ok ? null : r.error.code).toBe("DATOS_DUPLICADOS");
    expect(estado.insertados).toHaveLength(0);
  });
});
