import { DomainError, fail, ok } from "@pis/domain";
import { beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({
  exp: null as unknown,
  grupo: null as unknown,
  borrados: 0,
  auditoria: [] as string[],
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
  expedienteEditable: async () => estado.exp,
  grupoDeExpediente: async () => estado.grupo,
}));
vi.mock("../../../expedientes/expedientes.auditoria.js", () => ({
  appendAuditoria: async (_tx: unknown, a: { detalle: string }) => {
    estado.auditoria.push(a.detalle);
  },
}));

const { EliminarGrupoUseCase } = await import("./eliminar-grupo.use-case.js");

const base = { expedienteId: "e1", grupoId: "g1", actor: { id: "u1", dni: "00000000" } };

describe("EliminarGrupoUseCase", () => {
  beforeEach(() => {
    estado.exp = ok({ estado: "EN_PLAN", codigo: "SET001" });
    estado.grupo = { id: "g1", nombre: "Para Consejo" };
    estado.borrados = 0;
    estado.auditoria = [];
  });

  it("elimina el grupo y lo audita", async () => {
    const r = await new EliminarGrupoUseCase().execute(base);
    expect(r.ok && r.value).toEqual({ id: "g1" });
    expect(estado.borrados).toBe(1);
    expect(estado.auditoria).toEqual(["Grupo de documentos «Para Consejo» eliminado"]);
  });

  it("no elimina grupos ajenos ni en expedientes anulados", async () => {
    estado.grupo = null;
    const ajeno = await new EliminarGrupoUseCase().execute(base);
    expect(ajeno.ok ? null : ajeno.error.code).toBe("NO_ENCONTRADO");
    estado.exp = fail(new DomainError("TRANSICION_INVALIDA", "anulado"));
    const anulado = await new EliminarGrupoUseCase().execute(base);
    expect(anulado.ok ? null : anulado.error.code).toBe("TRANSICION_INVALIDA");
    expect(estado.borrados).toBe(0);
  });
});
