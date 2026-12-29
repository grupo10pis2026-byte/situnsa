import { describe, expect, it } from "vitest";
import { estadoCuenta, validarAltaPersonal, validarCambioCuenta } from "../src/index.js";

const ahora = new Date("2026-12-16T12:00:00Z");

describe("estadoCuenta", () => {
  it("desactivada manda sobre todo", () => {
    expect(
      estadoCuenta(
        { activo: false, tieneClave: true, bloqueadoHasta: new Date("2027-01-01") },
        ahora,
      ),
    ).toBe("DESACTIVADA");
  });
  it("bloqueo vigente; vencido ya no cuenta", () => {
    const b = new Date("2026-12-16T12:10:00Z");
    expect(estadoCuenta({ activo: true, tieneClave: true, bloqueadoHasta: b }, ahora)).toBe(
      "BLOQUEADA",
    );
    expect(
      estadoCuenta(
        { activo: true, tieneClave: true, bloqueadoHasta: new Date("2026-12-16T11:00:00Z") },
        ahora,
      ),
    ).toBe("ACTIVA");
  });
  it("sin clave = sin activar", () => {
    expect(estadoCuenta({ activo: true, tieneClave: false, bloqueadoHasta: null }, ahora)).toBe(
      "SIN_ACTIVAR",
    );
  });
});

describe("validarAltaPersonal", () => {
  it("normaliza datos válidos (correo en minúsculas, espacios)", () => {
    const r = validarAltaPersonal({
      dni: " 70000001 ",
      nombres: "  Ana   María ",
      apellidoPaterno: "Pérez",
      apellidoMaterno: "",
      email: " Ana.Perez@UNSA.edu.pe ",
      rol: "SECRETARIA",
    });
    expect(r).toEqual({
      ok: true,
      value: {
        dni: "70000001",
        nombres: "Ana María",
        apellidoPaterno: "Pérez",
        apellidoMaterno: "",
        email: "ana.perez@unsa.edu.pe",
        rol: "SECRETARIA",
      },
    });
  });
  it("devuelve todos los errores con su campo; un tesista no se crea aquí", () => {
    const r = validarAltaPersonal({
      dni: "12",
      nombres: "",
      apellidoPaterno: "P",
      apellidoMaterno: "",
      email: "x",
      rol: "TESISTA",
    });
    expect(r.ok).toBe(false);
    if (!r.ok)
      expect(r.error.errores.map((e) => e.campo)).toEqual([
        "dni",
        "nombres",
        "apellidoPaterno",
        "email",
        "rol",
      ]);
  });
});

describe("validarCambioCuenta", () => {
  const admin = { id: "a", rol: "ADMIN_FIPS", activo: true, email: "a@unsa.edu.pe" };
  const sec = { id: "s", rol: "SECRETARIA", activo: true, email: "s@unsa.edu.pe" };

  it("nadie se desactiva ni se cambia el rol a sí mismo", () => {
    const r1 = validarCambioCuenta({
      actorId: "a",
      objetivo: admin,
      cambio: { activo: false },
      administracionActivas: 3,
    });
    const r2 = validarCambioCuenta({
      actorId: "a",
      objetivo: admin,
      cambio: { rol: "DECANO" },
      administracionActivas: 3,
    });
    expect(!r1.ok && r1.error.code).toBe("SIN_PERMISO");
    expect(!r2.ok && r2.error.code).toBe("SIN_PERMISO");
  });

  it("no deja el sistema sin administración activa", () => {
    const desactivar = validarCambioCuenta({
      actorId: "a",
      objetivo: sec,
      cambio: { activo: false },
      administracionActivas: 1,
    });
    const aDecano = validarCambioCuenta({
      actorId: "a",
      objetivo: sec,
      cambio: { rol: "DECANO" },
      administracionActivas: 1,
    });
    expect(!desactivar.ok && desactivar.error.code).toBe("REQUISITO_PENDIENTE");
    expect(!aDecano.ok && aDecano.error.code).toBe("REQUISITO_PENDIENTE");
    // Con otra cuenta de administración activa, sí.
    expect(
      validarCambioCuenta({
        actorId: "a",
        objetivo: sec,
        cambio: { activo: false },
        administracionActivas: 2,
      }).ok,
    ).toBe(true);
    // Entre roles de administración no se pierde nada.
    expect(
      validarCambioCuenta({
        actorId: "a",
        objetivo: sec,
        cambio: { rol: "ADMIN_FIPS" },
        administracionActivas: 1,
      }).ok,
    ).toBe(true);
  });

  it("el rol solo cambia dentro del personal", () => {
    const tesista = { id: "t", rol: "TESISTA", activo: true, email: "t@unsa.edu.pe" };
    const r1 = validarCambioCuenta({
      actorId: "a",
      objetivo: tesista,
      cambio: { rol: "ADMIN_FIPS" },
      administracionActivas: 2,
    });
    const r2 = validarCambioCuenta({
      actorId: "a",
      objetivo: sec,
      cambio: { rol: "TESISTA" },
      administracionActivas: 2,
    });
    expect(!r1.ok && r1.error.code).toBe("VALIDACION_FALLIDA");
    expect(!r2.ok && r2.error.code).toBe("VALIDACION_FALLIDA");
  });

  it("se puede desactivar y reactivar a cualquier otra cuenta; sin cambios no hay nada que guardar", () => {
    const tesista = { id: "t", rol: "TESISTA", activo: true, email: "t@unsa.edu.pe" };
    expect(
      validarCambioCuenta({
        actorId: "a",
        objetivo: tesista,
        cambio: { activo: false },
        administracionActivas: 1,
      }),
    ).toEqual({ ok: true, value: { activo: false } });
    expect(
      validarCambioCuenta({
        actorId: "a",
        objetivo: { ...tesista, activo: false },
        cambio: { activo: true },
        administracionActivas: 1,
      }).ok,
    ).toBe(true);
    const igual = validarCambioCuenta({
      actorId: "a",
      objetivo: sec,
      cambio: { activo: true, rol: "SECRETARIA" },
      administracionActivas: 2,
    });
    expect(!igual.ok && igual.error.code).toBe("VALIDACION_FALLIDA");
  });

  it("corrige el correo del personal, normalizado, incluido el propio", () => {
    const cambiar = (objetivo: typeof admin, email: string, actorId = "a") =>
      validarCambioCuenta({ actorId, objetivo, cambio: { email }, administracionActivas: 1 });
    expect(cambiar(sec, " Nuevo@UNSA.edu.pe ")).toEqual({
      ok: true,
      value: { email: "nuevo@unsa.edu.pe" },
    });
    expect(cambiar(admin, "otro@unsa.edu.pe").ok).toBe(true);
    // El mismo correo con otras mayúsculas no es un cambio.
    const igual = cambiar(sec, "S@unsa.edu.pe");
    expect(!igual.ok && igual.error.message).toMatch(/No hay cambios/);
    const invalido = cambiar(sec, "sin-arroba");
    expect(!invalido.ok && invalido.error).toMatchObject({
      code: "VALIDACION_FALLIDA",
      errores: [{ campo: "email" }],
    });
    const tesista = { id: "t", rol: "TESISTA", activo: true, email: "t@unsa.edu.pe" };
    const ajeno = cambiar(tesista, "x@unsa.edu.pe");
    expect(!ajeno.ok && ajeno.error.message).toMatch(/personal/);
  });
});
