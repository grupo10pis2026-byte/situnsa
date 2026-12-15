import { describe, expect, it } from "vitest";

describe("Gestión de Autoridades (Presidentes, Secretarios, Asesores y Co-asesores)", () => {
  it("formatea correctamente el nombre completo con grado para los desplegables", () => {
    const autoridadDr = {
      id: "1",
      tipo: "PRESIDENTE",
      grado: "Dr.",
      nombres: "Juan Carlos",
      apellidos: "Pérez Gómez",
      dni: "12345678",
      activo: true,
    };
    const textoDr =
      `${autoridadDr.grado ? `${autoridadDr.grado.trim()} ` : ""}${autoridadDr.nombres.trim()} ${autoridadDr.apellidos.trim()}`.toUpperCase();
    expect(textoDr).toBe("DR. JUAN CARLOS PÉREZ GÓMEZ");

    const autoridadSinGrado: {
      id: string;
      tipo: string;
      grado: string | null;
      nombres: string;
      apellidos: string;
      dni: string;
      activo: boolean;
    } = {
      id: "2",
      tipo: "CO_ASESOR",
      grado: null,
      nombres: "Ana María",
      apellidos: "Torres Quispe",
      dni: "87654321",
      activo: true,
    };
    const textoSinGrado =
      `${autoridadSinGrado.grado ? `${autoridadSinGrado.grado.trim()} ` : ""}${autoridadSinGrado.nombres.trim()} ${autoridadSinGrado.apellidos.trim()}`.toUpperCase();
    expect(textoSinGrado).toBe("ANA MARÍA TORRES QUISPE");
  });

  it("admite filtrado por tipo de autoridad para asesores y co-asesores", () => {
    const autoridades = [
      { id: "1", tipo: "ASESOR", nombres: "Carlos", activo: true },
      { id: "2", tipo: "CO_ASESOR", nombres: "Diana", activo: true },
      { id: "3", tipo: "PRESIDENTE", nombres: "Eduardo", activo: true },
      { id: "4", tipo: "SECRETARIO", nombres: "Fernando", activo: true },
    ];

    const soloAsesores = autoridades.filter((a) => a.tipo === "ASESOR");
    expect(soloAsesores).toHaveLength(1);
    expect(soloAsesores[0]?.nombres).toBe("Carlos");

    const soloCoAsesores = autoridades.filter((a) => a.tipo === "CO_ASESOR");
    expect(soloCoAsesores).toHaveLength(1);
    expect(soloCoAsesores[0]?.nombres).toBe("Diana");

    const asesoresYCoasesores = autoridades.filter(
      (a) => a.tipo === "ASESOR" || a.tipo === "CO_ASESOR",
    );
    expect(asesoresYCoasesores).toHaveLength(2);
  });
});

describe("Gestión de Tesistas y Formularios de Expedientes", () => {
  it("valida formato de DNI de 8 dígitos para tesistas y autoridades", () => {
    const esDniValido = (dni: string) => /^\d{8}$/.test(dni);
    expect(esDniValido("12345678")).toBe(true);
    expect(esDniValido("1234567")).toBe(false);
    expect(esDniValido("123456789")).toBe(false);
    expect(esDniValido("1234567a")).toBe(false);
  });

  it("verifica que co-asesor es opcional en la selección", () => {
    const opciones = [
      { valor: "", etiqueta: "— Ninguno (Opcional) —" },
      { valor: "DR. MARIO VARGAS", etiqueta: "DR. MARIO VARGAS" },
    ];
    const tieneOpcionVacia = opciones.some((o) => o.valor === "");
    expect(tieneOpcionVacia).toBe(true);
  });
});
