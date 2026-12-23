import { CrearAutoridadSchema } from "@pis/contracts";
import { describe, expect, it } from "vitest";
import { comprobarTitular, puedeEliminar } from "./autoridades.use-cases.js";

/** Reglas puras; los caminos con BD los cubre `e2e/tests/autoridades.api.spec.ts`. */

const ana = { nombres: "Ana", apellidoPaterno: "Quispe", apellidoMaterno: "Ríos" };

describe("padrón de autoridades (reglas)", () => {
  it("un DNI no puede pertenecer a dos personas, pero sí tener varios cargos", () => {
    expect(comprobarTitular("40000001", ana, []).ok).toBe(true);
    expect(
      comprobarTitular("40000001", ana, [{ ...ana, nombres: "ANA", apellidoMaterno: "Rios" }]).ok,
    ).toBe(true);
    const r = comprobarTitular("40000001", ana, [{ ...ana, nombres: "Rosa" }]);
    expect(!r.ok && r.error.code).toBe("DATOS_DUPLICADOS");
    expect(!r.ok && r.error.message).toContain("Rosa Quispe Ríos");
  });

  it("no elimina a quien figura en expedientes, salvo que conserve otro cargo", () => {
    expect(puedeEliminar(0, 0).ok).toBe(true);
    expect(puedeEliminar(3, 1).ok).toBe(true);
    const r = puedeEliminar(3, 0);
    expect(!r.ok && r.error.code).toBe("REQUISITO_PENDIENTE");
  });

  it("el alta normaliza el correo, explica cada error y no admite asesores", () => {
    const base = { ...ana, tipo: "PRESIDENTE", dni: "40000001", grado: "Dra." };
    const bien = CrearAutoridadSchema.parse({ ...base, email: " Ana@UNSA.edu.pe " });
    expect(bien.email).toBe("ana@unsa.edu.pe");
    const mal = CrearAutoridadSchema.safeParse({
      ...base,
      tipo: "ASESOR",
      dni: "123",
      email: "ana",
    });
    expect(mal.error?.issues.map((i) => i.path[0]).sort()).toEqual(["dni", "email", "tipo"]);
  });
});
