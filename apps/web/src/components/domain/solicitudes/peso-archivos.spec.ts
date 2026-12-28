import { describe, expect, it } from "vitest";
import { errorPesoArchivo, errorPesoEnvio } from "./peso-archivos.js";

const mb = (n: number) => ({ name: "plan.pdf", size: n * 1024 * 1024 });

describe("peso de los archivos de Mesa de Partes", () => {
  it("admite hasta 40 MB por archivo", () => {
    expect(errorPesoArchivo(mb(40))).toBeNull();
    expect(errorPesoArchivo(mb(40.1))).toContain("40 MB");
  });

  it("admite hasta 60 MB por envío", () => {
    expect(errorPesoEnvio([mb(40), mb(20)])).toBeNull();
    expect(errorPesoEnvio([mb(40), mb(21)])).toContain("suman 61 MB");
  });
});
