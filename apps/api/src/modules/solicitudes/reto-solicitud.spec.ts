import { createHash } from "node:crypto";
import type { RetoSolicitud } from "@pis/contracts";
import { cumpleDificultad, textoReto } from "@pis/domain";
import { describe, expect, it } from "vitest";
import { RetosSolicitud } from "./reto-solicitud.js";

const DIFICULTAD = 8;
const T0 = Date.parse("2026-12-27T12:00:00Z");

/** Primera solución (o primer fallo, con `valida = false`). */
function resolver({ reto, dificultad }: RetoSolicitud, valida = true): string {
  for (let n = 0; ; n++) {
    const h = createHash("sha256").update(textoReto(reto, n)).digest();
    if (cumpleDificultad(h, dificultad) === valida) return String(n);
  }
}

function crear(secreto = "s1") {
  const reloj = { t: T0 };
  return {
    reloj,
    retos: new RetosSolicitud(
      () => secreto,
      () => reloj.t,
      DIFICULTAD,
    ),
  };
}

describe("RetosSolicitud", () => {
  it("acepta la solución una sola vez", () => {
    const { retos } = crear();
    const r = retos.emitir();
    const n = resolver(r);
    expect(retos.consumir(r.reto, n)).toBe("VALIDO");
    expect(retos.consumir(r.reto, n)).toBe("USADO");
    // "007" y "7" son el mismo número: tampoco reabren el reto.
    expect(retos.consumir(r.reto, `00${n}`)).toBe("USADO");
  });

  it("rechaza lo que falta, lo no resuelto y lo mal formado", () => {
    const { retos } = crear();
    const r = retos.emitir();
    expect(retos.consumir(undefined, undefined)).toBe("FALTA");
    expect(retos.consumir(r.reto, resolver(r, false))).toBe("INVALIDO");
    expect(retos.consumir(r.reto, "1e3")).toBe("INVALIDO");
    expect(retos.consumir("a.b", "1")).toBe("INVALIDO");
  });

  it("rechaza un reto caducado aunque se le alargue la fecha", () => {
    const { retos, reloj } = crear();
    const r = retos.emitir();
    const n = resolver(r);
    reloj.t += 10 * 60_000;
    expect(retos.consumir(r.reto, n)).toBe("CADUCADO");
    const [, id, firma] = r.reto.split(".");
    const alargado = `${(reloj.t + 60_000).toString(36)}.${id}.${firma}`;
    const falso = { reto: alargado, dificultad: DIFICULTAD };
    expect(retos.consumir(alargado, resolver(falso))).toBe("INVALIDO");
  });

  it("rechaza un reto firmado con otro secreto", () => {
    const r = crear("otro").retos.emitir();
    expect(crear().retos.consumir(r.reto, resolver(r))).toBe("INVALIDO");
  });
});
