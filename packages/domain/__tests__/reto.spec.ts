import { describe, expect, it } from "vitest";
import { cumpleDificultad } from "../src/seguridad/reto.js";

describe("cumpleDificultad", () => {
  it("cuenta los bits en cero del principio", () => {
    const r = new Uint8Array([0, 0, 0b0010_0000, 255]); // 18 bits
    expect(cumpleDificultad(r, 0)).toBe(true);
    expect(cumpleDificultad(r, 16)).toBe(true);
    expect(cumpleDificultad(r, 18)).toBe(true);
    expect(cumpleDificultad(r, 19)).toBe(false);
    expect(cumpleDificultad(new Uint8Array([1]), 8)).toBe(false);
  });
});
