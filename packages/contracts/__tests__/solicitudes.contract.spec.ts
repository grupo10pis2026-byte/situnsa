import { describe, expect, it } from "vitest";
import {
  AceptarSolicitudSchema,
  appContract,
  CrearSolicitudPayloadSchema,
  ObservarSolicitudSchema,
  RechazarSolicitudSchema,
  solicitudesContract,
} from "../src/index.js";

describe("Contratos y Validación Zod de Solicitudes", () => {
  it("valida exitosamente un payload de solicitud de 1 participante", () => {
    const valid = {
      modalidad: "TESIS",
      programa: "Segunda Especialidad en Ingeniería de Sistemas",
      titulo: "Diseño e implementación de arquitectura serverless para expedientes",
      anioEgreso: 2024,
      cantidadTesistas: 1,
      participante1: {
        nombres: "Juan Carlos",
        apellidoPaterno: "Pérez",
        apellidoMaterno: "Quispe",
        dni: "71234567",
        cui: "20180456",
        email: "jperez@unsa.edu.pe",
        telefono: "987654321",
        ciudad: "Arequipa",
        direccion: "Av. Independencia 123",
      },
      declaracionJurada: true,
    };

    const parsed = CrearSolicitudPayloadSchema.safeParse(valid);
    expect(parsed.success).toBe(true);
  });

  it("valida teléfono de 9 dígitos y rechaza longitudes diferentes", () => {
    const base = {
      modalidad: "TESIS",
      programa: "Segunda Especialidad en Ingeniería de Sistemas",
      titulo: "Diseño e implementación de arquitectura serverless para expedientes",
      cantidadTesistas: 1,
      declaracionJurada: true,
      participante1: {
        nombres: "Juan Carlos",
        apellidoPaterno: "Pérez",
        apellidoMaterno: "Quispe",
        dni: "71234567",
        cui: "20180456",
        email: "jperez@unsa.edu.pe",
        telefono: "987654321", // 9 dígitos
      },
    };
    expect(CrearSolicitudPayloadSchema.safeParse(base).success).toBe(true);

    const telefonoInvalido = {
      ...base,
      participante1: {
        ...base.participante1,
        telefono: "12345678", // 8 dígitos
      },
    };
    expect(CrearSolicitudPayloadSchema.safeParse(telefonoInvalido).success).toBe(false);
  });

  it("valida CUI de 8 dígitos y rechaza CUI con longitud inválida", () => {
    const base = {
      modalidad: "TESIS",
      programa: "Segunda Especialidad en Ingeniería de Sistemas",
      titulo: "Diseño e implementación de arquitectura serverless para expedientes",
      cantidadTesistas: 1,
      declaracionJurada: true,
      participante1: {
        nombres: "Juan Carlos",
        apellidoPaterno: "Pérez",
        apellidoMaterno: "Quispe",
        dni: "71234567",
        email: "jperez@unsa.edu.pe",
        cui: "20180456",
      },
    };

    expect(CrearSolicitudPayloadSchema.safeParse(base).success).toBe(true);

    const invalidCui = {
      ...base,
      participante1: {
        ...base.participante1,
        cui: "2018", // menos de 8
      },
    };
    expect(CrearSolicitudPayloadSchema.safeParse(invalidCui).success).toBe(false);

    const invalidCuiLetras = {
      ...base,
      participante1: {
        ...base.participante1,
        cui: "2018ABCD", // letras
      },
    };
    expect(CrearSolicitudPayloadSchema.safeParse(invalidCuiLetras).success).toBe(false);
  });

  it("exige el CUI: rechaza el payload sin CUI o con CUI vacío", () => {
    const base = {
      modalidad: "TESIS",
      programa: "Segunda Especialidad en Ingeniería de Sistemas",
      titulo: "Diseño e implementación de arquitectura serverless para expedientes",
      cantidadTesistas: 1,
      declaracionJurada: true,
      participante1: {
        nombres: "Juan Carlos",
        apellidoPaterno: "Pérez",
        apellidoMaterno: "Quispe",
        dni: "71234567",
        email: "jperez@unsa.edu.pe",
      },
    };
    expect(CrearSolicitudPayloadSchema.safeParse(base).success).toBe(false);

    const cuiVacio = { ...base, participante1: { ...base.participante1, cui: "  " } };
    expect(CrearSolicitudPayloadSchema.safeParse(cuiVacio).success).toBe(false);
  });

  it("valida exitosamente un payload de 2 participantes con DNIs y correos distintos", () => {
    const valid = {
      modalidad: "ARTICULO",
      programa: "Segunda Especialidad en Ingeniería de Sistemas",
      titulo: "Evaluación de modelos de lenguaje en análisis forense digital",
      cantidadTesistas: 2,
      participante1: {
        nombres: "Juan Carlos",
        apellidoPaterno: "Pérez",
        apellidoMaterno: "Quispe",
        dni: "71234567",
        cui: "20180456",
        email: "jperez@unsa.edu.pe",
      },
      participante2: {
        nombres: "María Elena",
        apellidoPaterno: "Torres",
        apellidoMaterno: "Flores",
        dni: "79876543",
        cui: "20190789",
        email: "mtorres@unsa.edu.pe",
      },
      declaracionJurada: true,
    };

    const parsed = CrearSolicitudPayloadSchema.safeParse(valid);
    expect(parsed.success).toBe(true);
  });

  it("rechaza correo no institucional en participante1", () => {
    const invalidEmail = {
      modalidad: "TESIS",
      programa: "Segunda Especialidad en Ingeniería de Sistemas",
      titulo: "Diseño e implementación de arquitectura serverless para expedientes",
      cantidadTesistas: 1,
      declaracionJurada: true,
      participante1: {
        nombres: "Juan Carlos",
        apellidoPaterno: "Pérez",
        apellidoMaterno: "Quispe",
        dni: "71234567",
        cui: "20180456",
        email: "jperez@gmail.com",
      },
    };
    const parsed = CrearSolicitudPayloadSchema.safeParse(invalidEmail);
    expect(parsed.success).toBe(false);
  });

  it("rechaza solicitud si cantidadTesistas es 2 pero no se envía participante2", () => {
    const invalid = {
      modalidad: "TESIS",
      programa: "Segunda Especialidad en Ingeniería de Sistemas",
      titulo: "Título de prueba válido de más de diez caracteres",
      cantidadTesistas: 2,
      participante1: {
        nombres: "Juan Carlos",
        apellidoPaterno: "Pérez",
        apellidoMaterno: "Quispe",
        dni: "71234567",
        cui: "20180456",
        email: "jperez@unsa.edu.pe",
      },
      declaracionJurada: true,
    };

    const parsed = CrearSolicitudPayloadSchema.safeParse(invalid);
    expect(parsed.success).toBe(false);
  });

  it("rechaza solicitud si ambos participantes tienen el mismo DNI", () => {
    const invalid = {
      modalidad: "TESIS",
      programa: "Segunda Especialidad en Ingeniería de Sistemas",
      titulo: "Título de prueba válido de más de diez caracteres",
      cantidadTesistas: 2,
      participante1: {
        nombres: "Juan Carlos",
        apellidoPaterno: "Pérez",
        apellidoMaterno: "Quispe",
        dni: "71234567",
        cui: "20180456",
        email: "jperez@unsa.edu.pe",
      },
      participante2: {
        nombres: "María Elena",
        apellidoPaterno: "Torres",
        apellidoMaterno: "Flores",
        dni: "71234567",
        cui: "20180456",
        email: "mtorres@unsa.edu.pe",
      },
      declaracionJurada: true,
    };

    const parsed = CrearSolicitudPayloadSchema.safeParse(invalid);
    expect(parsed.success).toBe(false);
  });

  it("rechaza solicitud sin declaración jurada", () => {
    const invalid = {
      modalidad: "TESIS",
      programa: "Segunda Especialidad en Ingeniería de Sistemas",
      titulo: "Título de prueba válido de más de diez caracteres",
      cantidadTesistas: 1,
      participante1: {
        nombres: "Juan Carlos",
        apellidoPaterno: "Pérez",
        apellidoMaterno: "Quispe",
        dni: "71234567",
        cui: "20180456",
        email: "jperez@unsa.edu.pe",
      },
      declaracionJurada: false,
    };

    const parsed = CrearSolicitudPayloadSchema.safeParse(invalid);
    expect(parsed.success).toBe(false);
  });

  it("valida ObservarSolicitudSchema con detalle de observación", () => {
    const valid = {
      detalleObservacion: "Por favor cargar nuevamente el documento firmado en formato PDF",
    };

    const parsed = ObservarSolicitudSchema.safeParse(valid);
    expect(parsed.success).toBe(true);
  });

  it("valida RechazarSolicitudSchema exigiendo fundamento normativo mínimo", () => {
    const valid = {
      fundamentoReglamentario:
        "No cumple con los requisitos del Reglamento de Grados y Títulos FIPS Art. 12",
    };
    expect(RechazarSolicitudSchema.safeParse(valid).success).toBe(true);

    const invalid = {
      fundamentoReglamentario: "Corto",
    };
    expect(RechazarSolicitudSchema.safeParse(invalid).success).toBe(false);
  });

  it("valida AceptarSolicitudSchema exigiendo formato SETNNN", () => {
    const valid = {
      codigoSetConfirmado: "SET012",
      tituloConfirmado: "Título oficial confirmado del proyecto de tesis",
      programaConfirmado: "Segunda Especialidad en Ingeniería de Sistemas",
      crearCuentasUsuarios: true,
      participantesConfig: [
        {
          orden: 1,
          dni: "71234567",
          usuarioAsignado: "jperez_71234567",
          enviarActivacionCorreo: true,
        },
      ],
    };
    expect(AceptarSolicitudSchema.safeParse(valid).success).toBe(true);

    const invalidCodigo = { ...valid, codigoSetConfirmado: "EXPEDIENTE-12" };
    expect(AceptarSolicitudSchema.safeParse(invalidCodigo).success).toBe(false);
  });

  it("expone el contrato ts-rest en appContract y solicitudesContract", () => {
    expect(solicitudesContract.listar).toBeDefined();
    expect(solicitudesContract.obtenerPorId).toBeDefined();
    expect(solicitudesContract.aceptar).toBeDefined();
    expect(solicitudesContract.observar).toBeDefined();
    expect(solicitudesContract.rechazar).toBeDefined();
    expect(appContract.solicitudes).toBeDefined();
  });
});
