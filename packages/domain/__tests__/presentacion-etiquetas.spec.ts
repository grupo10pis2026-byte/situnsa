import { describe, expect, it } from "vitest";
import {
  aplicarMayusculas,
  construirDatosDocumento,
  type ExpedienteDocumento,
  normalizarGrado,
  resolverEtiquetasNombre,
  separarAutoridad,
  separarGrado,
  separarNombreCompleto,
  unirApellidos,
} from "../src/index.js";

const EXP: ExpedienteDocumento = {
  codigo: "SET001",
  titulo: "Sistema de Gestión para la FIPS",
  programa: "SEGUNDA ESPECIALIDAD EN INGENIERÍA DE SISTEMAS",
  modalidad: "TESIS",
  participante1: {
    nombres: "JUAN CARLOS",
    apellidoPaterno: "DE LA CRUZ",
    apellidoMaterno: "QUISPE",
    dni: "1",
  },
  participante2: {
    nombres: "MARÍA DEL PILAR",
    apellidoPaterno: "NÚÑEZ",
    apellidoMaterno: "",
    dni: "2",
  },
  asesor: null,
  datosAdmin: {},
};
const datos = construirDatosDocumento(EXP, new Date("2026-10-05T15:00:00Z"));

describe("nombres y apellidos por separado", () => {
  it("reparte según los campos registrados: un apellido compuesto queda en el paterno", () => {
    const casos: Array<[string, string, string]> = [
      ["Salas", "Cornejo", "Salas Cornejo"],
      ["San Martín Pérez", "López", "San Martín Pérez López"],
      ["Quispe", "de la Cruz", "Quispe de la Cruz"],
      ["Smith", "", "Smith"],
    ];
    for (const [paterno, materno, unidos] of casos) {
      const persona = { nombres: "Ana María", apellidoPaterno: paterno, apellidoMaterno: materno };
      expect(unirApellidos(persona)).toBe(unidos);
      expect(separarNombreCompleto(`Ana María ${unidos}`, persona)).toEqual({
        nombres: "Ana María",
        paterno,
        materno,
      });
    }
  });

  it("<<NOMBRES>> trae ambos nombres y, con los apellidos, forma el nombre completo", () => {
    const d = resolverEtiquetasNombre(datos, ["NOMBRES", "APELLIDOP", "APELLIDOM", "APELLIDOP02"]);
    expect([d.NOMBRES, d.APELLIDOP, d.APELLIDOM]).toEqual(["Juan Carlos", "de la Cruz", "Quispe"]);
    expect(`${d.NOMBRES} ${d.APELLIDOP} ${d.APELLIDOM}`).toBe(datos.NOMBRES);
    expect([d.NOMBRES02, d.APELLIDOP02, d.APELLIDOM02]).toEqual(["María del Pilar", "Núñez", ""]);
  });

  it("sin etiquetas de apellido conserva el nombre completo; lo escrito a mano manda", () => {
    expect(resolverEtiquetasNombre(datos, ["NOMBRES"]).NOMBRES).toBe(
      "Juan Carlos de la Cruz Quispe",
    );
    const fijo = resolverEtiquetasNombre(
      { ...datos, NOMBRES: "Otro" },
      ["APELLIDOP"],
      new Set(["NOMBRES"]),
    );
    expect(fijo.NOMBRES).toBe("Otro");
  });
});

describe("grado de las autoridades", () => {
  const conGrado = construirDatosDocumento(
    { ...EXP, datosAdmin: { presidente: "DR. LUIS SOTO VERA", secretario: "ROSA DÍAZ PAZ" } },
    new Date("2026-10-05T15:00:00Z"),
  );

  it("separa el grado solo si la plantilla usa <<GRADO …>>: nunca sale repetido", () => {
    expect(resolverEtiquetasNombre(conGrado, ["PRESIDENTE"]).PRESIDENTE).toBe("Dr. Luis Soto Vera");
    const d = resolverEtiquetasNombre(conGrado, ["GRADO PRESIDENTE", "PRESIDENTE"]);
    expect([d["GRADO PRESIDENTE"], d.PRESIDENTE]).toEqual(["Dr.", "Luis Soto Vera"]);
  });

  it("sin grado registrado queda vacío; lo escrito a mano manda", () => {
    const d = resolverEtiquetasNombre(conGrado, ["GRADO SECRETARIO"]);
    expect([d["GRADO SECRETARIO"], d.SECRETARIO]).toEqual(["", "Rosa Díaz Paz"]);
    const aMano = resolverEtiquetasNombre(
      { ...conGrado, PRESIDENTE: "Dra. Ana Ruiz" },
      ["GRADO PRESIDENTE"],
      new Set(["PRESIDENTE"]),
    );
    expect(`${aMano["GRADO PRESIDENTE"]} ${aMano.PRESIDENTE}`).toBe("Dra. Ana Ruiz");
  });

  it("el grado sigue las mayúsculas de su autoridad salvo elección propia", () => {
    expect(aplicarMayusculas(conGrado, { PRESIDENTE: true })["GRADO PRESIDENTE"]).toBe("DR.");
    expect(
      aplicarMayusculas(conGrado, { PRESIDENTE: true, "GRADO PRESIDENTE": false })[
        "GRADO PRESIDENTE"
      ],
    ).toBe("Dr.");
  });

  it("reconoce las formas de escribir un grado", () => {
    expect(["DR.", "dra", "M.Sc.", "PhD", "Dr"].map(normalizarGrado)).toEqual([
      "Dr.",
      "Dra.",
      "MSc.",
      "Ph.D.",
      "Dr.",
    ]);
    expect(normalizarGrado("  ")).toBeNull();
    expect(separarGrado("Dr. Ing. Luis Soto")).toEqual({ grado: "Dr. Ing.", nombre: "Luis Soto" });
    expect(separarGrado("Ángel Bach")).toEqual({ grado: "", nombre: "Ángel Bach" });
  });
});

describe("asesor y autoridades: una etiqueta por dato", () => {
  const asesor = {
    nombres: "ANA MARÍA",
    apellidoPaterno: "DE LA CRUZ",
    apellidoMaterno: "SOTO",
    dni: "3",
    grado: "Dra.",
  };
  const PARTES = ["GRADO ASESOR", "NOMBRES ASESOR", "APELLIDOP ASESOR", "APELLIDOM ASESOR"];
  const valores = (d: Record<string, string>) => PARTES.map((e) => d[e]);
  const hoy = new Date("2026-10-05T15:00:00Z");

  it("separa al asesor registrado", () => {
    const d = construirDatosDocumento({ ...EXP, asesor }, hoy);
    expect(valores(d)).toEqual(["Dra.", "Ana María", "de la Cruz", "Soto"]);
    expect(d.ASESOR).toBe("Dra. Ana María de la Cruz Soto");
  });

  it("si el expediente nombra a otra persona, la busca en el padrón (sin contar tildes)", () => {
    const luis = { nombres: "Luis", apellidoPaterno: "Pérez", apellidoMaterno: "", grado: "Esp." };
    const d = construirDatosDocumento(
      { ...EXP, asesor, padron: [luis], datosAdmin: { asesorNombre: "MG. LUIS PEREZ" } },
      hoy,
    );
    expect(valores(d)).toEqual(["Mg.", "Luis", "Perez", ""]);
    // Grado que no está entre las abreviaturas conocidas.
    expect(separarAutoridad("Esp. Luis Pérez", [luis])).toMatchObject({
      grado: "Esp.",
      nombres: "Luis",
      paterno: "Pérez",
    });
  });

  it("si no figura en el padrón no adivina: <<NOMBRES ASESOR>> lleva el nombre completo", () => {
    const d = construirDatosDocumento(
      { ...EXP, datosAdmin: { asesorNombre: "DR. ROSA DÍAZ PAZ" } },
      hoy,
    );
    expect(valores(resolverEtiquetasNombre(d, PARTES))).toEqual(["Dr.", "Rosa Díaz Paz", "", ""]);
  });

  it("si se corrige el asesor a mano, sus etiquetas cambian con él", () => {
    const d = construirDatosDocumento({ ...EXP, asesor }, hoy);
    const aMano = { ...d, ASESOR: "Mg. Ana Ruiz" };
    expect(valores(resolverEtiquetasNombre(aMano, PARTES, new Set(["ASESOR"]), [asesor]))).toEqual([
      "Mg.",
      "Ana Ruiz",
      "",
      "",
    ]);
  });

  it("sin etiquetas de apellido, <<NOMBRES ASESOR>> conserva el nombre completo", () => {
    const d = construirDatosDocumento({ ...EXP, asesor }, hoy);
    const r = resolverEtiquetasNombre(d, ["GRADO ASESOR", "NOMBRES ASESOR"], new Set(), [asesor]);
    expect(r["NOMBRES ASESOR"]).toBe("Ana María de la Cruz Soto");
    // Versiones anteriores: <<ASESOR>> sigue escribiendo todo.
    expect(resolverEtiquetasNombre(d, ["ASESOR"], new Set(), [asesor]).ASESOR).toBe(d.ASESOR);
  });

  it("nombres y apellidos siguen las mayúsculas elegidas para la autoridad", () => {
    const d = aplicarMayusculas(construirDatosDocumento({ ...EXP, asesor }, hoy), { ASESOR: true });
    expect(valores(d)).toEqual(["DRA.", "ANA MARÍA", "DE LA CRUZ", "SOTO"]);
  });
});

describe("mayúsculas por etiqueta", () => {
  it("sin elección no cambia ningún dato", () => {
    expect(aplicarMayusculas(datos, {})).toEqual(datos);
  });

  it("aplica solo mayúsculas o mayúsculas y minúsculas según la elección", () => {
    const d = aplicarMayusculas(datos, { NOMBRES02: true, PROGRAMAS: false });
    expect(d.NOMBRES02).toBe("MARÍA DEL PILAR NÚÑEZ");
    expect(d.PROGRAMAS).toBe("Segunda Especialidad en Ingeniería de Sistemas");
    expect(d.NOMBRES).toBe(datos.NOMBRES);
  });
});
