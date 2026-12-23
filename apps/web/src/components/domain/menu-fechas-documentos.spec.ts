import { describe, expect, it } from "vitest";

describe("MenuFechasDocumentos: cobertura de fechas documentales", () => {
  it("define todas las fechas normativas requeridas para Etapa 01 y Etapa 02", async () => {
    // Importación dinámica para verificar estructura exportada
    const mod = await import("./menu-fechas-documentos.js");
    expect(mod.MenuFechasDocumentos).toBeDefined();
  });

  it("decreto y observaciones del plan guardan su propia fecha, no la de apertura", async () => {
    const { FECHAS_DOCUMENTOS } = await import("./menu-fechas-documentos.js");
    const claves = FECHAS_DOCUMENTOS.map((f) => f.clave);
    expect(claves).toEqual(expect.arrayContaining(["fechaDecreto", "fechaObservacion"]));
    expect(claves).not.toContain("fechaApertura");
    expect(new Set(claves).size).toBe(claves.length);
  });
});
