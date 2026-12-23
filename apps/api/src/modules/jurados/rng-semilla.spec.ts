import { describe, expect, it } from "vitest";
import { nuevaSemilla, rngDesdeSemilla } from "./rng-semilla.js";

describe("rngDesdeSemilla", () => {
  const semilla = "ab".repeat(32);

  it("la misma semilla reproduce la misma secuencia", () => {
    const a = rngDesdeSemilla(semilla);
    const b = rngDesdeSemilla(semilla);
    const sa = Array.from({ length: 50 }, (_, i) => a(i + 1));
    const sb = Array.from({ length: 50 }, (_, i) => b(i + 1));
    expect(sa).toEqual(sb);
  });

  it("semillas distintas dan secuencias distintas", () => {
    const a = rngDesdeSemilla(semilla);
    const b = rngDesdeSemilla("cd".repeat(32));
    const sa = Array.from({ length: 20 }, () => a(1000));
    const sb = Array.from({ length: 20 }, () => b(1000));
    expect(sa).not.toEqual(sb);
  });

  it("siempre en [0, max) y aproximadamente uniforme", () => {
    const rng = rngDesdeSemilla(nuevaSemilla());
    const conteo = [0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 7000; i++) {
      const v = rng(7);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(7);
      conteo[v] = (conteo[v] ?? 0) + 1;
    }
    for (const c of conteo) expect(Math.abs(c - 1000)).toBeLessThan(200);
  });

  it("max inválido devuelve -1 (el dominio lo rechaza)", () => {
    expect(rngDesdeSemilla(semilla)(0)).toBe(-1);
  });

  it("la semilla nueva es hex de 64 caracteres", () => {
    expect(nuevaSemilla()).toMatch(/^[0-9a-f]{64}$/);
  });
});
