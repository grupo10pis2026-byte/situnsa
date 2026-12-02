import { ok } from "@pis/domain";
import { beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({
  grupo: null as unknown,
  ocupado: false,
  operaciones: [] as string[],
  miembros: [] as unknown[],
  auditoria: [] as string[],
}));

vi.mock("../../../../infra/db/unit-of-work.js", () => {
  const tx = {
    update: () => ({
      set: (v: { nombre: string }) => ({
        where: async () => {
          estado.operaciones.push(`update:${v.nombre}`);
        },
      }),
    }),
    delete: () => ({
      where: async () => {
        estado.operaciones.push("delete-items");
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
  expedienteEditable: async () => ok({ estado: "EN_PLAN", codigo: "SET001" }),
  grupoDeExpediente: async () => estado.grupo,
  nombreOcupado: async () => estado.ocupado,
  insertarMiembros: async (_tx: unknown, _id: string, m: unknown[]) => {
    estado.operaciones.push("insert-items");
    estado.miembros = m;
  },
}));
vi.mock("../../../expedientes/expedientes.auditoria.js", () => ({
  appendAuditoria: async (_tx: unknown, a: { detalle: string }) => {
    estado.auditoria.push(a.detalle);
  },
}));

const { ActualizarGrupoUseCase } = await import("./actualizar-grupo.use-case.js");

const base = {
  expedienteId: "e1",
  grupoId: "g1",
  nombre: "Para Secretaría",
  documentos: [{ fuente: "GENERADO" as const, tipo: "DECRETO" }],
  actor: { id: "u1", dni: "00000000" },
};

describe("ActualizarGrupoUseCase", () => {
  beforeEach(() => {
    estado.grupo = { id: "g1", nombre: "Para Consejo" };
    estado.ocupado = false;
    estado.operaciones = [];
    estado.miembros = [];
    estado.auditoria = [];
  });

  it("renombra y reemplaza los documentos, dejando constancia del nombre anterior", async () => {
    const r = await new ActualizarGrupoUseCase().execute(base);
    expect(r.ok).toBe(true);
    expect(estado.operaciones).toEqual(["update:Para Secretaría", "delete-items", "insert-items"]);
    expect(estado.miembros).toEqual(base.documentos);
    expect(estado.auditoria[0]).toContain("(antes «Para Consejo»)");
  });

  it("responde 404 si el grupo no es del expediente", async () => {
    estado.grupo = null;
    const r = await new ActualizarGrupoUseCase().execute(base);
    expect(r.ok ? null : r.error.code).toBe("NO_ENCONTRADO");
    expect(estado.operaciones).toHaveLength(0);
  });

  it("no permite tomar el nombre de otro grupo", async () => {
    estado.ocupado = true;
    const r = await new ActualizarGrupoUseCase().execute(base);
    expect(r.ok ? null : r.error.code).toBe("DATOS_DUPLICADOS");
    expect(estado.operaciones).toHaveLength(0);
  });
});
