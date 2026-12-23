import type { CampoDocumentoDTO } from "@pis/contracts";
import { describe, expect, it } from "vitest";
import { agruparCampos, cambiosDeCampos, esFechaIncompleta } from "./campos-formato.js";

const campo = (clave: string, valor = "x"): CampoDocumentoDTO => ({
  clave,
  valor,
  pendiente: !valor,
  destino: "EXPEDIENTE",
});

describe("agruparCampos", () => {
  it("muestra todas las etiquetas, también las que ya tienen dato", () => {
    const claves = [
      "APELLIDOM PRESIDENTE",
      "APELLIDOP",
      "APELLIDOP02",
      "APELLIDOP_2",
      "DECRETO",
      "ETIQUETA_NUEVA",
      "FECHA DE DECRETO",
      "GRADO PRESIDENTE",
      "NOMBRES",
      "NOMBRES PRESIDENTE",
      "TESIS",
      "TITULADA",
    ];
    const grupos = agruparCampos(
      "DECRETO_APROBACION",
      claves.map((c) => campo(c)),
    );
    expect(grupos.flatMap((g) => g.campos.map((c) => c.clave)).sort()).toEqual([...claves].sort());
    expect(grupos.map((g) => [g.titulo, g.campos.map((c) => c.rotulo)])).toEqual([
      ["Datos del documento", ["N° de decreto", "Fecha del decreto", "Etiqueta nueva"]],
      ["Trabajo", ["Título"]],
      ["Tesista 1", ["Nombres", "Apellido paterno"]],
      ["Tesista 2", ["Apellido paterno", "Apellido paterno"]],
      ["Presidente", ["Grado", "Nombres", "Apellido materno"]],
      ["Palabras de la redacción", ["titulada / titulado"]],
    ]);
  });

  it("avisa si la autoridad no figura en el padrón y su nombre viene sin separar", () => {
    const partes = (nombres: string, apellido: string) => [
      campo("NOMBRES ASESOR", nombres),
      campo("APELLIDOP ASESOR", apellido),
      campo("APELLIDOM ASESOR", apellido),
    ];
    expect(agruparCampos("ANEXO_17", partes("Luis Soto Vera", ""))[0]?.nota).toContain(
      "no figura en Autoridades",
    );
    expect(agruparCampos("ANEXO_17", partes("Luis", "Soto"))[0]?.nota).toBeUndefined();
    expect(agruparCampos("ANEXO_17", partes("", ""))[0]?.nota).toBeUndefined();
  });

  it("en la copia del participante 2 las etiquetas sin número son suyas", () => {
    expect(agruparCampos("ANEXO_01_DJ_P2", [campo("DNI")])[0]?.titulo).toBe("Tesista 2");
    expect(agruparCampos("ANEXO_01_DJ_P1", [campo("DNI")])[0]?.titulo).toBe("Tesista 1");
  });
});

describe("cambiosDeCampos", () => {
  const campos = [
    campo("DECRETO", "118"),
    campo("FECHA DE DECRETO", "24 de abril de 2026"),
    campo("HORAS DE LA SUSTENTACION", "10:00"),
    campo("PORCENTAJE DE TURNITIN", "12 %"),
  ];

  it("no cuenta lo que quedó igual ni lo vaciado", () => {
    expect(
      cambiosDeCampos(campos, {
        DECRETO: "",
        "FECHA DE DECRETO": "24/04/2026",
        "HORAS DE LA SUSTENTACION": "10:00",
        "PORCENTAJE DE TURNITIN": "12",
      }),
    ).toEqual({});
  });

  it("envía lo corregido con el formato del documento", () => {
    expect(cambiosDeCampos(campos, { DECRETO: " 119 ", "FECHA DE DECRETO": "02/05/2026" })).toEqual(
      { DECRETO: "119", "FECHA DE DECRETO": "2 de mayo de 2026" },
    );
  });

  it("detecta una fecha a medio escribir", () => {
    expect(esFechaIncompleta("FECHA DE DECRETO", "02/0")).toBe(true);
    expect(esFechaIncompleta("FECHA DE DECRETO", "02/05/2026")).toBe(false);
    expect(esFechaIncompleta("DECRETO", "02/0")).toBe(false);
  });
});
