import { construirDatosDocumento } from "@pis/domain";
import { describe, expect, it } from "vitest";
import {
  autoridadesCompletas,
  cambiosAGuardar,
  datosDelFormato,
  destinoDeEtiqueta,
  normalizarOverrides,
} from "./preparar-generacion.js";

const persona = (
  nombres: string,
  apellidoPaterno: string,
  apellidoMaterno: string,
  dni: string,
) => ({
  nombres,
  apellidoPaterno,
  apellidoMaterno,
  dni,
  cui: null,
  email: `${dni}@example.com`,
  telefono: dni,
});

const datosBase = construirDatosDocumento(
  {
    codigo: "SET000",
    titulo: "Título de prueba",
    programa: "SEGUNDA ESPECIALIDAD",
    modalidad: "TESIS",
    participante1: persona("Ana", "Ruiz", "Soto", "00000001"),
    participante2: persona("Luis", "Vera", "Paz", "00000002"),
    asesor: null,
    datosAdmin: { presidente: "Dr. Pedro Luna Ríos" },
    sustentacion: null,
  },
  new Date("2026-12-01T15:00:00Z"),
);
const PARTES = ["GRADO", "NOMBRES", "APELLIDOP", "APELLIDOM"].map((p) => `${p} PRESIDENTE`);
const sinVinculos = new Set<string>();

describe("autoridadesCompletas", () => {
  it("arma el nombre con lo corregido y lo que ya tenía el expediente", () => {
    const base = {
      "GRADO PRESIDENTE": "Dr.",
      "NOMBRES PRESIDENTE": "Pedro",
      "APELLIDOP PRESIDENTE": "Luna",
      "APELLIDOM PRESIDENTE": "Ríos",
    };
    const r = autoridadesCompletas({ "APELLIDOP PRESIDENTE": "Lunar" }, base, new Set(PARTES));
    expect(r.PRESIDENTE).toBe("Dr. Pedro Lunar Ríos");
    expect(r["NOMBRES PRESIDENTE"]).toBe("Pedro");
    expect(autoridadesCompletas({ DECRETO: "1" }, base, new Set(PARTES))).toEqual({});
  });

  it("sin etiquetas de apellidos, <<NOMBRES X>> ya es el nombre entero", () => {
    const r = autoridadesCompletas(
      { "NOMBRES PRESIDENTE": "Rosa Díaz Paz" },
      { "GRADO PRESIDENTE": "Dra.", "APELLIDOP PRESIDENTE": "Luna" },
      new Set(["GRADO PRESIDENTE", "NOMBRES PRESIDENTE"]),
    );
    expect(r).toEqual({ PRESIDENTE: "Dra. Rosa Díaz Paz" });
  });

  it("los apellidos corregidos salen impresos una sola vez", () => {
    // El presidente no figura en el padrón: sus nombres llegan sin separar.
    const escritos = normalizarOverrides(
      { "NOMBRES PRESIDENTE": "Pedro", "APELLIDOP PRESIDENTE": "Luna" },
      "2026",
    );
    Object.assign(escritos, autoridadesCompletas(escritos, datosBase, new Set(PARTES)));
    const d = datosDelFormato("DECRETO_APROBACION", PARTES, datosBase, [], escritos);
    expect(PARTES.map((p) => d[p])).toEqual(["Dr.", "Pedro", "Luna", ""]);
    expect(escritos.PRESIDENTE).toBe("Dr. Pedro Luna");
  });
});

describe("copia del participante 2", () => {
  const etiquetas = ["NOMBRES", "APELLIDOP", "APELLIDOM", "DNI", "TELEFONO"];

  it("toma sus datos y respeta lo corregido a mano", () => {
    const base = datosDelFormato("ANEXO_01_DJ_P2", etiquetas, datosBase, []);
    expect(etiquetas.map((e) => base[e])).toEqual(["Luis", "Vera", "Paz", "00000002", "00000002"]);
    const escritos = { NOMBRES: "Luis Alberto", TELEFONO: "999" };
    const d = datosDelFormato(
      "ANEXO_01_DJ_P2",
      etiquetas,
      datosBase,
      [],
      escritos,
      "ANEXO_01_DJ_P2",
    );
    expect(etiquetas.map((e) => d[e])).toEqual(["Luis Alberto", "Vera", "Paz", "00000002", "999"]);
  });

  it("guarda el cambio en el participante 2, nunca en el 1", () => {
    const c = cambiosAGuardar(
      { TELEFONO: "999" },
      { tipo: "ANEXO_01_DJ_P2", esAdmin: true, vinculados: sinVinculos },
    );
    expect(c.participante1).toEqual({});
    expect(c.participante2).toEqual({ telefono: "999" });
  });
});

describe("cambiosAGuardar", () => {
  it("los datos personales solo los cambia un administrador", () => {
    const o = { TELEFONO: "999", DECRETO: "12" };
    const c = cambiosAGuardar(o, { vinculados: sinVinculos });
    expect(c.participante1).toEqual({});
    expect(c.expediente).toEqual({ nroDecreto: "12" });
  });

  it("guarda las fechas de los documentos, salvo las que salen del registro", () => {
    const o = { "FECHA DE DECRETO": "2 de mayo de 2026", "FECHA DE DICTAMEN": "03/05/2026" };
    expect(cambiosAGuardar(o, { vinculados: sinVinculos }).fechas).toEqual({
      fechaDecreto: "2026-05-02",
      fechaDictamen: "2026-05-03",
    });
    expect(cambiosAGuardar(o, { vinculados: new Set(["DECRETO"]) }).fechas).toEqual({
      fechaDictamen: "2026-05-03",
    });
  });

  it("<<FECHA>> solo cambia la sustentación en las actas", () => {
    const o = { FECHA: "2026-05-02" };
    const vinculados = sinVinculos;
    expect(cambiosAGuardar(o, { tipo: "ANEXO_08", vinculados }).expediente).toEqual({});
    expect(cambiosAGuardar(o, { tipo: "ACTA_SUSTENTACION", vinculados }).expediente).toEqual({
      fechaSustentacion: "2026-05-02",
    });
  });
});

describe("destinoDeEtiqueta", () => {
  const contexto = {
    tipo: "DECRETO_APROBACION",
    esAdmin: false,
    vinculados: new Set(["DECRETO"]),
    sustentacionProgramada: true,
  };
  it.each([
    ["DECRETO", "BLOQUEADO"],
    ["OFICIO", "EXPEDIENTE"],
    ["FECHA DE DECRETO", "DOCUMENTO"],
    ["FECHA DE DICTAMEN", "EXPEDIENTE"],
    ["APELLIDOP PRESIDENTE", "EXPEDIENTE"],
    ["TESIS", "DOCUMENTO"],
    ["TELEFONO", "DOCUMENTO"],
    ["LUGAR SUSTENTACION", "DOCUMENTO"],
  ])("%s → %s", (clave, destino) => {
    expect(destinoDeEtiqueta(clave, contexto)).toBe(destino);
  });

  it("sin sustentación programada ni vínculos, el lugar y el decreto se guardan", () => {
    const libre = { ...contexto, vinculados: sinVinculos, sustentacionProgramada: false };
    expect(destinoDeEtiqueta("LUGAR SUSTENTACION", libre)).toBe("EXPEDIENTE");
    expect(destinoDeEtiqueta("DECRETO", libre)).toBe("EXPEDIENTE");
    expect(destinoDeEtiqueta("TELEFONO", { ...libre, esAdmin: true })).toBe("EXPEDIENTE");
  });
});
