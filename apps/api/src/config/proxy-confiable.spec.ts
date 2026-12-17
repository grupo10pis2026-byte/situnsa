import Fastify from "fastify";
import { describe, expect, it } from "vitest";
import { proxiesConfiables } from "./proxy-confiable.js";

describe("proxiesConfiables (TRUST_PROXY)", () => {
  it("vacío o ausente = sin proxies de confianza", () => {
    expect(proxiesConfiables(undefined)).toBe(false);
    expect(proxiesConfiables("")).toBe(false);
    expect(proxiesConfiables(" , ")).toBe(false);
  });

  it("normaliza la lista separada por comas", () => {
    expect(proxiesConfiables(" loopback , 10.100.100.93 ")).toBe("loopback,10.100.100.93");
  });

  it("rechaza true y conteos de saltos (falsificables o ignorados)", () => {
    expect(() => proxiesConfiables("true")).toThrow(/TRUST_PROXY/);
    expect(() => proxiesConfiables("2")).toThrow(/TRUST_PROXY/);
  });

  it("con la cadena .93 → Nginx interno toma la IP real y no la falsificada", async () => {
    const app = Fastify({ trustProxy: proxiesConfiables("loopback,10.100.100.93") });
    app.get("/ip", async (req) => ({ ip: req.ip }));
    // El cliente intenta falsificar 1.2.3.4; .93 añade la IP real y el Nginx interno la de .93.
    const r = await app.inject({
      url: "/ip",
      remoteAddress: "127.0.0.1",
      headers: { "x-forwarded-for": "1.2.3.4, 10.20.30.40, 10.100.100.93" },
    });
    expect(r.json()).toEqual({ ip: "10.20.30.40" });
  });

  it("acceso directo saltándose .93: la IP es la del cliente, no la cabecera", async () => {
    const app = Fastify({ trustProxy: proxiesConfiables("loopback,10.100.100.93") });
    app.get("/ip", async (req) => ({ ip: req.ip }));
    const r = await app.inject({
      url: "/ip",
      remoteAddress: "127.0.0.1",
      headers: { "x-forwarded-for": "1.2.3.4, 10.20.30.50" },
    });
    expect(r.json()).toEqual({ ip: "10.20.30.50" });
  });
});
