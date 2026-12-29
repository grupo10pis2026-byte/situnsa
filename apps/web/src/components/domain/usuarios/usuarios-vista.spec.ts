import type { UsuarioDTO } from "@pis/contracts";
import { describe, expect, it } from "vitest";
import { accionesCuenta, filtrarUsuarios, textoUltimoAcceso } from "./usuarios-vista.js";

function u(p: Partial<UsuarioDTO>): UsuarioDTO {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    dni: "12345678",
    nombres: "María José",
    apellidoPaterno: "Pérez",
    apellidoMaterno: "Ríos",
    apellidos: "Pérez Ríos",
    email: "mperez@unsa.edu.pe",
    rol: "SECRETARIA",
    activo: true,
    tieneClave: true,
    bloqueadoHasta: null,
    estado: "ACTIVA",
    ultimoAcceso: null,
    creadoEn: "2026-12-01T00:00:00.000Z",
    ...p,
  };
}

describe("filtrarUsuarios", () => {
  const items = [
    u({}),
    u({
      id: "2",
      nombres: "Luis",
      apellidos: "Quispe",
      dni: "87654321",
      rol: "TESISTA",
      email: "lq@x.pe",
    }),
    u({
      id: "3",
      nombres: "Ana",
      apellidos: "Díaz",
      email: "adiaz@unsa.edu.pe",
      rol: "DECANO",
      estado: "SIN_ACTIVAR",
    }),
  ];
  it("busca sin tildes por nombre, DNI o correo", () => {
    expect(filtrarUsuarios(items, { texto: "perez", rol: "", estado: "" })).toHaveLength(1);
    expect(filtrarUsuarios(items, { texto: "8765", rol: "", estado: "" })[0]?.nombres).toBe("Luis");
  });
  it("PERSONAL agrupa Administración, Secretaría y Decanato", () => {
    expect(
      filtrarUsuarios(items, { texto: "", rol: "PERSONAL", estado: "" }).map((x) => x.id),
    ).toEqual([items[0]?.id, "3"]);
  });
  it("filtra por estado", () => {
    expect(filtrarUsuarios(items, { texto: "", rol: "", estado: "SIN_ACTIVAR" })).toHaveLength(1);
  });
});

describe("accionesCuenta", () => {
  it("la cuenta propia no se desactiva ni cambia de rol", () => {
    const a = accionesCuenta(u({}), "00000000-0000-4000-8000-000000000001");
    expect(a.alternarActivo.motivo).not.toBeNull();
    expect(a.cambiarRol.motivo).not.toBeNull();
  });
  it("activación si no tiene clave; restablecimiento si la tiene", () => {
    expect(accionesCuenta(u({ tieneClave: false }), "x").enviarAcceso.etiqueta).toMatch(
      /activación/,
    );
    expect(accionesCuenta(u({}), "x").enviarAcceso.etiqueta).toMatch(/restablecer/);
  });
  it("desactivada: no se envían enlaces; bloqueada: se puede desbloquear", () => {
    expect(
      accionesCuenta(u({ activo: false, estado: "DESACTIVADA" }), "x").enviarAcceso.motivo,
    ).not.toBeNull();
    expect(accionesCuenta(u({ estado: "BLOQUEADA" }), "x").desbloquear).toBe(true);
  });
  it("el rol solo cambia en el personal; el asesor se desactiva en Asesores", () => {
    expect(accionesCuenta(u({ rol: "TESISTA" }), "x").cambiarRol.visible).toBe(false);
    expect(accionesCuenta(u({ rol: "ASESOR" }), "x").alternarActivo.motivo).toMatch(/Asesores/);
  });
});

describe("accionesCuenta: correo", () => {
  it("se corrige en el personal, incluida la cuenta propia; no en tesistas ni asesores", () => {
    const propia = u({});
    expect(accionesCuenta(propia, propia.id).cambiarCorreo).toBe(true);
    expect(accionesCuenta(u({ rol: "DECANO" }), "x").cambiarCorreo).toBe(true);
    expect(accionesCuenta(u({ rol: "TESISTA" }), "x").cambiarCorreo).toBe(false);
    expect(accionesCuenta(u({ rol: "ASESOR" }), "x").cambiarCorreo).toBe(false);
  });
});

describe("textoUltimoAcceso", () => {
  const ahora = new Date("2026-12-10T12:00:00Z");
  it("relativo y nunca", () => {
    expect(textoUltimoAcceso(null, ahora)).toBe("Nunca");
    expect(textoUltimoAcceso("2026-12-10T08:00:00Z", ahora)).toBe("Hoy");
    expect(textoUltimoAcceso("2026-12-07T08:00:00Z", ahora)).toBe("Hace 3 días");
  });
});
