import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hashearClaveTest } from "../../hash.js";
import { hashRefresh } from "../../sesiones.js";
import type { CuentaAuth, RepositorioCuentas } from "../repositorios.js";
import { CambiarClaveUseCase, type GuardarClave } from "./cambiar-clave.use-case.js";

function cuentasFake(
  cuenta: CuentaAuth,
): RepositorioCuentas & { intentos: Array<[string, number, Date | null]> } {
  const intentos: Array<[string, number, Date | null]> = [];
  return {
    intentos,
    buscarPorIdentificador: async () => null,
    buscarPorId: async (id) => (id === cuenta.id ? { ...cuenta } : null),
    buscarPorGoogle: async () => null,
    guardarIntento: async (uid, f, h) => {
      intentos.push([uid, f, h]);
    },
    vincularGoogle: async () => {},
  };
}

function guardarFake(): GuardarClave & { llamadas: Array<[string, string, string | null]> } {
  const llamadas: Array<[string, string, string | null]> = [];
  const fn = async (id: string, hash: string, refresh: string | null) => {
    llamadas.push([id, hash, refresh]);
  };
  return Object.assign(fn, { llamadas });
}

const base: CuentaAuth = {
  id: "u1",
  dni: "00000001",
  nombres: "Angela",
  apellidos: "Adm",
  email: "angela@unsa.edu.pe",
  rol: "ADMIN_FIPS",
  activo: true,
  passwordHash: hashearClaveTest("clave-actual1"),
  googleSub: null,
  intentosFallidos: 0,
  bloqueadoHasta: null,
};

const ahora = new Date("2026-12-01T12:00Z");

function caso(cuenta: CuentaAuth = base) {
  const cuentas = cuentasFake(cuenta);
  const guardar = guardarFake();
  const uc = new CambiarClaveUseCase(
    cuentas,
    guardar,
    (c) => `hash:${c}`,
    () => ahora,
  );
  return { uc, cuentas, guardar };
}

describe("CambiarClaveUseCase", () => {
  // El bloqueo depende de BLOQUEO_CUENTA: se fija para no heredar el del shell.
  beforeEach(() => vi.stubEnv("BLOQUEO_CUENTA", "1"));
  afterEach(() => vi.unstubAllEnvs());

  it("guarda la clave nueva y conserva la sesión actual (por su hash)", async () => {
    const { uc, guardar } = caso();
    const r = await uc.execute("u1", "clave-actual1", "nueva-clave2", "refresh-actual");
    expect(r.ok).toBe(true);
    expect(guardar.llamadas).toEqual([["u1", "hash:nueva-clave2", hashRefresh("refresh-actual")]]);
  });

  it("sin cookie de refresh revoca todas las sesiones", async () => {
    const { uc, guardar } = caso();
    await uc.execute("u1", "clave-actual1", "nueva-clave2", null);
    expect(guardar.llamadas[0]?.[2]).toBeNull();
  });

  it("rechaza la clave actual incorrecta y la cuenta como intento fallido", async () => {
    const { uc, cuentas, guardar } = caso();
    const r = await uc.execute("u1", "otra-clave9", "nueva-clave2", null);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe("CREDENCIALES_INVALIDAS");
    expect(cuentas.intentos).toEqual([["u1", 1, null]]);
    expect(guardar.llamadas).toEqual([]);
  });

  it("no acepta repetir la misma clave", async () => {
    const { uc } = caso();
    const r = await uc.execute("u1", "clave-actual1", "clave-actual1", null);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe("VALIDACION_FALLIDA");
  });

  it("cuenta bloqueada: no verifica la clave", async () => {
    const { uc, cuentas } = caso({ ...base, bloqueadoHasta: new Date("2026-12-01T12:10Z") });
    const r = await uc.execute("u1", "clave-actual1", "nueva-clave2", null);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe("CUENTA_BLOQUEADA");
    expect(cuentas.intentos).toEqual([]);
  });

  it("cuenta desactivada o inexistente: sesión inválida", async () => {
    const r1 = await caso({ ...base, activo: false }).uc.execute(
      "u1",
      "clave-actual1",
      "nueva-clave2",
      null,
    );
    const r2 = await caso().uc.execute("u9", "clave-actual1", "nueva-clave2", null);
    for (const r of [r1, r2]) {
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.code).toBe("SESION_INVALIDA");
    }
  });
});
