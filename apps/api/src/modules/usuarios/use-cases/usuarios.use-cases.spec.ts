import { ROLES_PERSONAL } from "@pis/domain";
import { describe, expect, it } from "vitest";
import { CrearUsuarioUseCase, ROLES_RBAC, tipoAccesoPara } from "./usuarios.use-cases.js";

/**
 * Las rutas felices tocan Postgres (UoW con bloqueo de filas); aquí se cubre
 * lo que se decide antes de abrir la transacción. Las reglas de cambio están
 * en `@pis/domain` (cuentas.spec.ts).
 */
const actor = { id: "a1", dni: "00000001" };

describe("CrearUsuarioUseCase", () => {
  it("rechaza datos inválidos antes de tocar la base, con el campo de cada error", async () => {
    const r = await new CrearUsuarioUseCase().execute(
      {
        dni: "123",
        nombres: "A",
        apellidoPaterno: "",
        apellidoMaterno: "",
        email: "no-es-correo",
        rol: "TESISTA",
      },
      actor,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.code).toBe("VALIDACION_FALLIDA");
      const campos = (r.error as { errores?: Array<{ campo: string }> }).errores?.map(
        (e) => e.campo,
      );
      expect(campos).toEqual(
        expect.arrayContaining(["dni", "nombres", "apellidoPaterno", "email", "rol"]),
      );
    }
  });
});

describe("ROLES_RBAC", () => {
  it("cubre todos los roles del personal; Secretaría = Administración", () => {
    expect(Object.keys(ROLES_RBAC).sort()).toEqual([...ROLES_PERSONAL].sort());
    expect(ROLES_RBAC.SECRETARIA).toEqual(ROLES_RBAC.ADMIN_FIPS);
    expect(ROLES_RBAC.ADMIN_FIPS).toContain("ADMIN_SISTEMA");
    expect(ROLES_RBAC.DECANO).toEqual(["AUTORIDAD"]);
  });
});

describe("tipoAccesoPara", () => {
  it("activación si no tiene clave; restablecimiento si ya la tiene", () => {
    expect(tipoAccesoPara(false)).toBe("ACTIVACION");
    expect(tipoAccesoPara(true)).toBe("RESTABLECER");
  });
});
