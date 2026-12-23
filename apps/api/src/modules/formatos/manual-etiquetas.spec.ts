import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { etiquetasConocidas } from "./etiquetas-formato.js";

/** Al crear una etiqueta nueva hay que documentarla en el Anexo A del manual. */
describe("Anexo A del manual de administración", () => {
  it("lista exactamente las etiquetas que el sistema sabe rellenar", () => {
    const manual = readFileSync(
      new URL("../../../../../docs/manuales/04-manual-administracion.md", import.meta.url),
      "utf8",
    );
    const anexo = manual.slice(manual.indexOf("## Anexo A."));
    // Solo la primera columna de las tablas (la descripción puede citar otras etiquetas).
    const primeraColumna = anexo
      .split("\n")
      .filter((l) => l.startsWith("| `<<"))
      .map((l) => l.split(" | ")[0] ?? "")
      .join("\n");
    const documentadas = [...primeraColumna.matchAll(/<<([^>]+)>>/g)].map((m) => m[1] ?? "");
    expect([...documentadas].sort()).toEqual([...etiquetasConocidas()].sort());
  });
});
