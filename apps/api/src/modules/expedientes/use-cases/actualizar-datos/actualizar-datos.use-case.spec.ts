import { describe, expect, it } from "vitest";
import {
  ActualizarDatosUseCase,
  camposPersonales,
  numeracionBloqueada,
} from "./actualizar-datos.use-case.js";

const actual = { nroOficio: "0007", nroDecreto: "0012" };

describe("numeracionBloqueada", () => {
  it("permite editar a mano si el expediente no tiene vínculo", () => {
    expect(numeracionBloqueada({ nroDecreto: "99" }, actual, new Set())).toBeNull();
  });

  it("rechaza cambiar el número vinculado al registro", () => {
    const msg = numeracionBloqueada({ nroDecreto: "99" }, actual, new Set(["DECRETO"]));
    expect(msg).toContain("decreto");
    expect(numeracionBloqueada({ nroOficio: "" }, actual, new Set(["OFICIO"]))).toContain(
      "oficio circular",
    );
  });

  it("acepta reenviar el mismo valor (formularios que mandan todos los campos)", () => {
    expect(
      numeracionBloqueada(
        { nroDecreto: "0012", nroOficio: "0007" },
        actual,
        new Set(["DECRETO", "OFICIO"]),
      ),
    ).toBeNull();
  });

  it("solo bloquea el tipo vinculado", () => {
    expect(numeracionBloqueada({ nroOficio: "15" }, actual, new Set(["DECRETO"]))).toBeNull();
  });
});

describe("datos personales de los participantes (solo administrador)", () => {
  it("detecta los campos personales del patch", () => {
    expect(
      camposPersonales({
        participante1Nombres: "ANA",
        participante2Dni: "12345678",
        participante1Telefono: "999",
        titulo: "Un título de tesis suficientemente largo",
      }),
    ).toEqual(["participante1Nombres", "participante1Telefono", "participante2Dni"]);
  });

  it("no considera personales los datos del expediente", () => {
    expect(camposPersonales({ presidente: "DR. X", nroOficio: "1" })).toEqual([]);
  });

  it("rechaza al personal que no es administrador antes de tocar la BD", async () => {
    const r = await new ActualizarDatosUseCase().execute(
      "00000000-0000-4000-8000-000000000000",
      { participante1Email: "otro@unsa.edu.pe" },
      { id: "x", dni: "00000002", rol: "SECRETARIA", esAdmin: false },
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe("PERMISO_DENEGADO");
  });
});
