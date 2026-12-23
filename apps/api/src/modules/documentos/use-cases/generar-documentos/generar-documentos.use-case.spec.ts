import { PLANTILLAS, plantillasDeModalidad } from "@pis/domain";
import { describe, expect, it } from "vitest";
import { obtenerPlantillaDocx } from "../../../../infra/docx/render-docx.js";
import { aplicarAjustes, CATALOGO_FORMATOS } from "../../../formatos/catalogo-formatos.js";
import {
  descartarOverridesNumeracion,
  extraerCambiosExpedienteYUsuarios,
  fechaDelFormato,
  itemsDeEtapa,
} from "../../preparar-generacion.js";

describe("extraerCambiosExpedienteYUsuarios", () => {
  it("mapea campos de participante 1 y 2 correctamente", () => {
    const overrides = {
      DIRECCION: "Calle Los Pinos 123",
      TELEFONO: "987654321",
      CIUDAD: "Arequipa",
      NACIONALIDAD: "Peruana",
      CUI: "20180001",
      CORREO: "tesista1@unsa.edu.pe",
      DIRECCION02: "Av. Independencia 456",
      TELEFONO02: "912345678",
      CIUDAD02: "Cayma",
      NACIONALIDAD02: "Peruana",
      CUI02: "20180002",
      EMAIL02: "tesista2@unsa.edu.pe",
    };

    const res = extraerCambiosExpedienteYUsuarios(overrides);

    expect(res.participante1).toEqual({
      direccion: "Calle Los Pinos 123",
      telefono: "987654321",
      ciudad: "Arequipa",
      nacionalidad: "Peruana",
      cui: "20180001",
      email: "tesista1@unsa.edu.pe",
    });

    expect(res.participante2).toEqual({
      direccion: "Av. Independencia 456",
      telefono: "912345678",
      ciudad: "Cayma",
      nacionalidad: "Peruana",
      cui: "20180002",
      email: "tesista2@unsa.edu.pe",
    });
  });

  it("los números escritos en el modal se guardan en el expediente", () => {
    const r = extraerCambiosExpedienteYUsuarios({
      NUMERO_ACTA: "047",
      "N° DE ACTA": "047",
      CONSTANCIA_NUM: "075",
      INFORME_SA_NUM: "130",
      INFORME_SIMILITUD_NUM: " 166 ",
      OFICIO_OTI: "217",
      OFICIO_UGI: "",
    });
    expect(r.numeros).toEqual({
      numeroActa: "047",
      constanciaNum: "075",
      informeSaNum: "130",
      informeSimilitudNum: "166",
      oficioOti: "217",
    });
    expect(r.expediente).toEqual({});
  });

  it("mapea campos de expediente con normalización y formato de autoridad", () => {
    const overrides = {
      DECRETO: "DEC-2026-042",
      OFICIO: "OF-100-2026",
      RECOMENDACION: "Aprobado sin observaciones",
      COASESOR: "dr. cecilio mauro villavicencio melgarejo",
      ASESOR: "mg. alvaro hugo mamani ali",
      PRESIDENTE: "ing. juan perez",
      SECRETARIO: "dr. carlos ruiz",
      INTEGRANTE: "dra. maria salas",
      SUPLENTE: "mgtr. ana gomez",
      FECHA_SUSTENTACION: "25/11/2026",
      HORA: "10:30:00",
      LUGAR_SUSTENTACION: "Sala de Grados 1",
    };

    const res = extraerCambiosExpedienteYUsuarios(overrides);

    expect(res.expediente).toEqual({
      nroDecreto: "DEC-2026-042",
      nroOficio: "OF-100-2026",
      recomendacion: "Aprobado sin observaciones",
      coAsesor: "Dr. Cecilio Mauro Villavicencio Melgarejo",
      asesorNombre: "Mg. Alvaro Hugo Mamani Ali",
      presidente: "Ing. Juan Perez",
      secretario: "Dr. Carlos Ruiz",
      integrante: "Dra. Maria Salas",
      suplenteE2: "Mgtr. Ana Gomez",
      fechaSustentacion: "2026-11-25",
      horaSustentacion: "10:30",
      lugarSustentacion: "Sala de Grados 1",
    });
  });

  it("ignora claves vacías o no reconocidas", () => {
    const overrides = {
      DIRECCION: "",
      CLAVE_DESCONOCIDA: "algún valor",
    };

    const res = extraerCambiosExpedienteYUsuarios(overrides);

    expect(res.expediente).toEqual({});
    expect(res.participante1).toEqual({});
    expect(res.participante2).toEqual({});
  });
});

describe("descartarOverridesNumeracion", () => {
  it("conserva todo si el expediente no tiene vínculos", () => {
    const o = { DECRETO: "99", TESIS: "x" };
    expect(descartarOverridesNumeracion(o, new Set())).toEqual(o);
  });

  it("descarta solo las etiquetas del número vinculado", () => {
    const o = { DECRETO: "99", "n° decreto": "99", OFICIO: "5", FECHA_DECRETO: "2026-01-01" };
    expect(descartarOverridesNumeracion(o, new Set(["DECRETO"]))).toEqual({
      OFICIO: "5",
      FECHA_DECRETO: "2026-01-01",
    });
  });
});

describe("itemsDeEtapa (formatos agrupados por etapa en «Gestión de formatos»)", () => {
  const tipos = (xs: Array<{ tipo: string }>) => xs.map((x) => x.tipo);

  it("sin ajustes genera las plantillas del sistema en su etapa original", () => {
    const e1 = itemsDeEtapa(PLANTILLAS, CATALOGO_FORMATOS, 1, "E1");
    expect(tipos(e1)).toContain("DECRETO_APROBACION");
    expect(tipos(e1)).not.toContain("ACTA_DICTAMEN");
    const e2 = itemsDeEtapa(PLANTILLAS, CATALOGO_FORMATOS, 2, "E2");
    expect(tipos(e2)).toContain("ANEXO_01_DJ_P2");
    expect(tipos(e2)).not.toContain("ANEXO_01_DJ");
  });

  it("un formato movido se genera en su nueva etapa y solo en su variante", () => {
    const catalogo = aplicarAjustes(CATALOGO_FORMATOS, [
      {
        tipo: "ACTA_DICTAMEN",
        variante: 2,
        etapa: "E1",
        nombre: null,
        agregado: false,
        archivado: false,
      },
    ]);
    const e1de2 = itemsDeEtapa(PLANTILLAS, catalogo, 2, "E1");
    const movido = e1de2.find((i) => i.tipo === "ACTA_DICTAMEN");
    expect(movido).toMatchObject({ etapa: "E1", etapaBase: "E2" });
    expect(tipos(itemsDeEtapa(PLANTILLAS, catalogo, 2, "E2"))).not.toContain("ACTA_DICTAMEN");
    expect(tipos(itemsDeEtapa(PLANTILLAS, catalogo, 1, "E2"))).toContain("ACTA_DICTAMEN");
  });

  it("incluye los formatos agregados por el área (sin plantilla de texto)", () => {
    const catalogo = aplicarAjustes(CATALOGO_FORMATOS, [
      {
        tipo: "AREA_CONSTANCIA",
        variante: 1,
        etapa: "E2",
        nombre: "Constancia",
        agregado: true,
        archivado: false,
      },
    ]);
    const e2 = itemsDeEtapa(PLANTILLAS, catalogo, 1, "E2");
    expect(e2.find((i) => i.tipo === "AREA_CONSTANCIA")).toMatchObject({
      nombre: "Constancia",
      plantilla: null,
    });
    expect(tipos(itemsDeEtapa(PLANTILLAS, catalogo, 2, "E2"))).not.toContain("AREA_CONSTANCIA");
    expect(tipos(itemsDeEtapa(PLANTILLAS, catalogo, 1, "E1"))).not.toContain("AREA_CONSTANCIA");
  });

  it("nunca genera los formatos de Mesa de Partes (del sistema ni agregados)", () => {
    const catalogo = aplicarAjustes(CATALOGO_FORMATOS, [
      {
        tipo: "AREA_REQUISITO",
        variante: 1,
        etapa: "MP",
        nombre: "Requisito extra",
        agregado: true,
        archivado: false,
      },
    ]);
    for (const etapa of ["E1", "E2", "E6"] as const) {
      const ts = tipos(itemsDeEtapa(PLANTILLAS, catalogo, 1, etapa));
      expect(ts.some((t) => t.startsWith("MP_"))).toBe(false);
      expect(ts).not.toContain("AREA_REQUISITO");
    }
  });

  it("no genera los formatos que el área eliminó", () => {
    const catalogo = aplicarAjustes(
      CATALOGO_FORMATOS,
      [
        {
          tipo: "ANEXO_17",
          variante: 1,
          etapa: "E1",
          nombre: null,
          agregado: false,
          archivado: true,
        },
        {
          tipo: "AREA_VIEJO",
          variante: 1,
          etapa: "E1",
          nombre: "Viejo",
          agregado: true,
          archivado: true,
        },
      ],
      { incluirArchivados: true },
    );
    const e1 = tipos(itemsDeEtapa(PLANTILLAS, catalogo, 1, "E1"));
    // SOLICITUD_INSCRIPCION se edita como ANEXO_17: al eliminarlo deja de generarse.
    expect(e1).not.toContain("SOLICITUD_INSCRIPCION");
    expect(e1).not.toContain("AREA_VIEJO");
    expect(e1).toContain("DECRETO_APROBACION");
    expect(tipos(itemsDeEtapa(PLANTILLAS, catalogo, 2, "E1"))).toContain("SOLICITUD_INSCRIPCION");
  });

  it("los informes de E6 no dependen del catálogo y siguen la modalidad del expediente", () => {
    const e6 = (modalidad: "TESIS" | "ARTICULO" | "TRABAJO_ACADEMICO") =>
      tipos(itemsDeEtapa(plantillasDeModalidad(modalidad), CATALOGO_FORMATOS, 1, "E6"));
    expect(e6("TESIS")).toEqual(["INFORME_SECRETARIA", "INFORME_SA_TESIS"]);
    expect(e6("ARTICULO")).toEqual(["INFORME_SECRETARIA", "INFORME_SA_TESIS"]);
    expect(e6("TRABAJO_ACADEMICO")).toEqual(["INFORME_SECRETARIA", "INFORME_SA_TRABAJO_ACADEMICO"]);
  });

  it("la DJ de datos personales se genera una por tesista", () => {
    const e2 = (v: 1 | 2) => tipos(itemsDeEtapa(PLANTILLAS, CATALOGO_FORMATOS, v, "E2"));
    expect(e2(1)).toContain("DJ_DATOS_PERSONALES");
    expect(e2(1)).not.toContain("DJ_DATOS_PERSONALES_P1");
    expect(e2(2)).toEqual(
      expect.arrayContaining(["DJ_DATOS_PERSONALES_P1", "DJ_DATOS_PERSONALES_P2"]),
    );
    expect(e2(2)).not.toContain("DJ_DATOS_PERSONALES");
  });

  it("incluye ANEXO_18, ANEXO_33 y todos los requisitos autogenerables del tesista en E1 y E2", () => {
    const e1 = tipos(itemsDeEtapa(PLANTILLAS, CATALOGO_FORMATOS, 1, "E1"));
    expect(e1).toContain("SOLICITUD_INSCRIPCION");
    expect(e1).toContain("ACEPTACION_ASESORIA");
    expect(e1).toContain("DJ_CONFIDENCIALIDAD");
    expect(e1).toContain("ANEXO_18");
    expect(e1).toContain("ANEXO_33");
    expect(e1).not.toContain("PLAN_ESTRUCTURADO");

    const e2v1 = tipos(itemsDeEtapa(PLANTILLAS, CATALOGO_FORMATOS, 1, "E2"));
    expect(e2v1).toContain("ANEXO_27");
    expect(e2v1).toContain("ANEXO_01_DJ");
    expect(e2v1).toContain("ANEXO_02_DJ");
    expect(e2v1).toContain("ANEXO_32_VERACIDAD");

    const e2v2 = tipos(itemsDeEtapa(PLANTILLAS, CATALOGO_FORMATOS, 2, "E2"));
    expect(e2v2).toContain("ANEXO_01_DJ_P1");
    expect(e2v2).toContain("ANEXO_01_DJ_P2");
    expect(e2v2).toContain("ANEXO_02_DJ_P1");
    expect(e2v2).toContain("ANEXO_02_DJ_P2");

    expect(obtenerPlantillaDocx("ANEXO_18", "E1", 1)).not.toBeNull();
    expect(obtenerPlantillaDocx("ANEXO_18", "E1", 2)).not.toBeNull();
    expect(obtenerPlantillaDocx("ANEXO_33", "E1", 1)).not.toBeNull();
    expect(obtenerPlantillaDocx("ANEXO_33", "E1", 2)).not.toBeNull();
  });
});

describe("fechaDelFormato", () => {
  const datos = { FECHA: "20 de noviembre de 2026", FECHA_EMISION: "1 de diciembre de 2026" };

  it("los Anexos 1, 2 y 17 usan la fecha de emisión, no la de sustentación", () => {
    for (const tipo of ["ANEXO_01_DJ", "ANEXO_02_DJ_P2", "SOLICITUD_INSCRIPCION"]) {
      expect(fechaDelFormato(tipo, datos)).toBe(datos.FECHA_EMISION);
    }
    expect(fechaDelFormato("ANEXO_01_DJ", datos, "5 de enero de 2027")).toBe("5 de enero de 2027");
  });

  it("el acta de sustentación conserva la suya y no la inventa", () => {
    expect(fechaDelFormato("ACTA_SUSTENTACION", datos)).toBe(datos.FECHA);
    expect(fechaDelFormato("ACTA_SUSTENTACION", { ...datos, FECHA: "" })).toBe("");
  });
});
