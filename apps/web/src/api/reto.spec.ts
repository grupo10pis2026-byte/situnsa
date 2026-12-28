import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { resolverReto } from "./reto.js";

describe("resolverReto", () => {
  it("encuentra una solución que el servidor (node:crypto) da por buena", async () => {
    const n = await resolverReto({ reto: "abc.def.ghi", dificultad: 10 });
    const resumen = createHash("sha256").update(`abc.def.ghi:${n}`).digest();
    expect(resumen.readUInt32BE(0) >>> 22).toBe(0);
  });
});
