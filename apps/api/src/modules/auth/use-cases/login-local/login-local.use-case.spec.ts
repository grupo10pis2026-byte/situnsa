import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hashearClaveTest } from "../../hash.js";
import { ACCESO_MINUTOS } from "../../sesiones.js";
import type {
  CuentaAuth,
  IntentoFallido,
  RepositorioCuentas,
  RepositorioSesiones,
} from "../repositorios.js";
import { LoginLocalUseCase } from "./login-local.use-case.js";

function cuentasFake(
  cuenta: CuentaAuth,
): RepositorioCuentas & { guardados: Array<[string, number, Date | null]> } {
  const guardados: Array<[string, number, Date | null]> = [];
  return {
    guardados,
    buscarPorIdentificador: async (id) =>
      id === cuenta.dni || id === cuenta.email ? { ...cuenta } : null,
    buscarPorId: async (id) => (id === cuenta.id ? { ...cuenta } : null),
    buscarPorGoogle: async () => null,
    guardarIntento: async (uid, f, h) => {
      guardados.push([uid, f, h]);
    },
    vincularGoogle: async () => {},
  };
}

const sesionesFake = (): RepositorioSesiones => ({
  crear: async () => {},
  buscarVigentePorHash: async () => null,
  revocar: async () => {},
});

const base: CuentaAuth = {
  id: "u1",
  dni: "00000001",
  nombres: "Angela",
  apellidos: "Adm",
  email: "angela@unsa.edu.pe",
  rol: "ADMIN_FIPS",
  activo: true,
  passwordHash: hashearClaveTest("x"),
  googleSub: null,
  intentosFallidos: 0,
  bloqueadoHasta: null,
};

const ctx = { ip: null, agente: null };

const intentosFake = () => {
  const registrados: IntentoFallido[] = [];
  return {
    registrados,
    registrar: async (i: IntentoFallido) => {
      registrados.push(i);
    },
  };
};
const ahoraFijo = () => new Date("2026-01-01T00:05Z");

describe("LoginLocalUseCase", () => {
  // El bloqueo depende de BLOQUEO_CUENTA: se fija para no heredar el del shell.
  beforeEach(() => vi.stubEnv("BLOQUEO_CUENTA", "1"));
  afterEach(() => vi.unstubAllEnvs());

  it("emite par de tokens con credenciales válidas y resetea intentos", async () => {
    const repo = cuentasFake(base);
    const uc = new LoginLocalUseCase(
      repo,
      sesionesFake(),
      () => new Date("2026-01-01T00:00Z"),
      intentosFake(),
    );
    const r = await uc.execute({ identificador: "00000001", password: "x", ...ctx });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.usuario.dni).toBe("00000001");
      expect(r.value.accessToken.length).toBeGreaterThan(20);
      expect(r.value.refreshToken.length).toBeGreaterThan(32);
      expect(r.value.expiraEn).toBe(ACCESO_MINUTOS * 60);
    }
    expect(repo.guardados).toEqual([["u1", 0, null]]);
  });

  it("no distingue inexistente de clave errónea", async () => {
    const uc = new LoginLocalUseCase(cuentasFake(base), sesionesFake(), ahoraFijo, intentosFake());
    const r1 = await uc.execute({ identificador: "00000001", password: "mal", ...ctx });
    const r2 = await uc.execute({ identificador: "99999999", password: "x", ...ctx });
    expect(!r1.ok && r1.error.code).toBe("CREDENCIALES_INVALIDAS");
    expect(!r2.ok && r2.error.code).toBe("CREDENCIALES_INVALIDAS");
  });

  it("bloquea al 5º fallo y rechaza mientras dure", async () => {
    const repo = cuentasFake({ ...base, intentosFallidos: 4 });
    const uc = new LoginLocalUseCase(
      repo,
      sesionesFake(),
      () => new Date("2026-01-01T00:00Z"),
      intentosFake(),
    );
    const r = await uc.execute({ identificador: "00000001", password: "mal", ...ctx });
    expect(!r.ok && r.error.code).toBe("CREDENCIALES_INVALIDAS");
    expect(repo.guardados[0]?.[2]?.toISOString()).toBe("2026-01-01T00:15:00.000Z");

    const bloqueada = cuentasFake({ ...base, bloqueadoHasta: new Date("2026-01-01T00:15:00Z") });
    const uc2 = new LoginLocalUseCase(bloqueada, sesionesFake(), ahoraFijo, intentosFake());
    const r2 = await uc2.execute({ identificador: "00000001", password: "x", ...ctx });
    expect(!r2.ok && r2.error.code).toBe("CREDENCIALES_INVALIDAS");
  });

  it("con BLOQUEO_CUENTA=0 el 5º fallo no bloquea y un bloqueo previo no impide entrar", async () => {
    vi.stubEnv("BLOQUEO_CUENTA", "0");
    const repo = cuentasFake({ ...base, intentosFallidos: 4 });
    const uc = new LoginLocalUseCase(
      repo,
      sesionesFake(),
      () => new Date("2026-01-01T00:00Z"),
      intentosFake(),
    );
    const r = await uc.execute({ identificador: "00000001", password: "mal", ...ctx });
    expect(!r.ok && r.error.code).toBe("CREDENCIALES_INVALIDAS");
    expect(repo.guardados).toEqual([["u1", 0, null]]);

    const bloqueada = cuentasFake({ ...base, bloqueadoHasta: new Date("2026-01-01T00:15:00Z") });
    const uc2 = new LoginLocalUseCase(bloqueada, sesionesFake(), ahoraFijo, intentosFake());
    const r2 = await uc2.execute({ identificador: "00000001", password: "x", ...ctx });
    expect(r2.ok).toBe(true);
  });

  it("todo rechazo responde lo mismo y el motivo real solo queda en el registro", async () => {
    const intentos = intentosFake();
    const intentar = async (cuenta: CuentaAuth, identificador: string, password: string) => {
      const uc = new LoginLocalUseCase(cuentasFake(cuenta), sesionesFake(), ahoraFijo, intentos);
      const r = await uc.execute({ identificador, password, ip: "10.0.0.9", agente: "UA" });
      return r.ok ? "ENTRÓ" : `${r.error.code}: ${r.error.message}`;
    };
    const dni = base.dni;
    const respuestas = [
      await intentar(base, "99999999", "x"),
      await intentar(base, dni, "mal"),
      await intentar({ ...base, activo: false }, dni, "x"),
      await intentar({ ...base, passwordHash: null }, dni, "x"),
      await intentar({ ...base, bloqueadoHasta: new Date("2026-01-01T00:15Z") }, dni, "x"),
    ];
    expect(new Set(respuestas).size).toBe(1);
    expect(respuestas[0]).toContain("CREDENCIALES_INVALIDAS");
    expect(intentos.registrados.map((i) => [i.motivo, i.usuarioId])).toEqual([
      ["SIN_CUENTA", null],
      ["CLAVE_INCORRECTA", "u1"],
      ["CUENTA_INACTIVA", "u1"],
      ["SIN_CLAVE", "u1"],
      ["CUENTA_BLOQUEADA", "u1"],
    ]);
    // Ni el identificador ni la clave tecleados llegan al registro.
    expect(JSON.stringify(intentos.registrados)).not.toMatch(/99999999|mal/);
  });

  it("un ingreso correcto no se registra como fallido", async () => {
    const intentos = intentosFake();
    const uc = new LoginLocalUseCase(cuentasFake(base), sesionesFake(), ahoraFijo, intentos);
    expect((await uc.execute({ identificador: base.dni, password: "x", ...ctx })).ok).toBe(true);
    expect(intentos.registrados).toEqual([]);
  });
});
