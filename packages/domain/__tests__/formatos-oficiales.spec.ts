import { describe, expect, it } from "vitest";
import {
  construirDatosDocumento,
  type ExpedienteDocumento,
} from "../src/documentos/datos-documento.js";
import { partesFecha } from "../src/documentos/etiquetas.js";
import { plantillasDeModalidad } from "../src/documentos/plantillas.js";
import { mayusculasDeFormato, vaEnMayusculas } from "../src/documentos/presentacion-etiquetas.js";
import { esPorParticipante } from "../src/expediente/checklist-catalogo.js";

const EXP: ExpedienteDocumento = {
  codigo: "SET010",
  titulo: "gestión de expedientes",
  programa: "SEGUNDA ESPECIALIDAD EN INGENIERÍA DE SISTEMAS",
  modalidad: "TRABAJO_ACADEMICO",
  participante1: {
    nombres: "María",
    apellidoPaterno: "Pérez",
    apellidoMaterno: "Quispe",
    dni: "70112233",
    cui: "20240001",
  },
  participante2: null,
  asesor: null,
  datosAdmin: {},
};

describe("formatos tomados de los modelos oficiales", () => {
  it("cada modalidad tiene su propio informe de Secretaría a la Comisión", () => {
    const sa = (m: "TESIS" | "ARTICULO" | "TRABAJO_ACADEMICO") =>
      plantillasDeModalidad(m)
        .map((p) => p.tipo)
        .filter((t) => t.startsWith("INFORME_SA_"));
    expect(sa("TESIS")).toEqual(["INFORME_SA_TESIS"]);
    expect(sa("ARTICULO")).toEqual(["INFORME_SA_TESIS"]);
    expect(sa("TRABAJO_ACADEMICO")).toEqual(["INFORME_SA_TRABAJO_ACADEMICO"]);
  });

  it("parte la fecha de emisión y no inventa nada si no es reconocible", () => {
    expect(partesFecha("2026-06-05")).toEqual({
      DIA_EMISION: "5",
      MES_EMISION: "junio",
      ANIO_EMISION: "2026",
    });
    expect(partesFecha("sin fecha")).toEqual({});
    expect(partesFecha(null)).toEqual({});
  });

  it("los números de constancia e informe quedan pendientes hasta que se registran", () => {
    const datos = construirDatosDocumento(EXP, new Date("2026-06-05T15:00:00Z"));
    expect(datos.TIPO_TRABAJO).toBe("Trabajo Académico");
    expect(datos.CONSTANCIA_NUM).toBe("");
    expect(datos.INFORME_SA_NUM).toBe("");
    expect(datos.INFORME_SIMILITUD_NUM).toBe("");
    expect(datos.RESULTADO_SUSTENTACION).toBe("");
  });

  it("los nombres salen en mayúsculas como en el modelo, salvo que el área elija otra cosa", () => {
    expect(vaEnMayusculas("APELLIDOP", mayusculasDeFormato("ACTA_LEVANTAMIENTO"))).toBe(true);
    expect(
      vaEnMayusculas("APELLIDOP", mayusculasDeFormato("ACTA_LEVANTAMIENTO", { APELLIDOP: false })),
    ).toBe(false);
    expect(mayusculasDeFormato("ANEXO_17")).toEqual({});
  });

  it("la DJ de datos personales es individual", () => {
    expect(esPorParticipante("DJ_DATOS_PERSONALES")).toBe(true);
    expect(esPorParticipante("ACTA_LEVANTAMIENTO")).toBe(false);
  });
});
