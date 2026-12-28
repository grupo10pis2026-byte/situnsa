import type { CrearSolicitudPayload } from "@pis/contracts";
import { describe, expect, it } from "vitest";
import { CrearSolicitudUseCase } from "./crear-solicitud.use-case.js";

const basePayload: CrearSolicitudPayload = {
  modalidad: "TESIS",
  programa: "SEGUNDA ESPECIALIDAD EN INGENIERÍA DE SISTEMAS",
  titulo: "Diseño e Implementación de un Sistema de Gestión Documentaria",
  cantidadTesistas: 1,
  declaracionJurada: true,
  participante1: {
    nombres: "Juan Carlos",
    apellidoPaterno: "Pérez",
    apellidoMaterno: "Gómez",
    dni: "76543210",
    cui: "20180456",
    email: "jperez@unsa.edu.pe",
    nacionalidad: "Peruana",
  },
};

const archivoInvalido = new Uint8Array([0x00, 0x01, 0x02, 0x03]);

// Magic bytes válidos de PDF (%PDF-)
const pdfValido = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
// Magic bytes válidos de JPG (FF D8 FF)
const jpgValido = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

/** Catálogo sin base de datos: solo Sistemas está vigente. */
const programas = {
  esVigente: async (n: string) => n === "SEGUNDA ESPECIALIDAD EN INGENIERÍA DE SISTEMAS",
  existe: async (n: string) => n === "SEGUNDA ESPECIALIDAD EN INGENIERÍA DE SISTEMAS",
};

describe("CrearSolicitudUseCase (validaciones de dominio)", () => {
  const uc = new CrearSolicitudUseCase(programas);

  it("rechaza si el programa no está vigente en el catálogo", async () => {
    const payloadInvalido = { ...basePayload, programa: "Programa Inexistente XYZ" };
    const r = await uc.execute(payloadInvalido, [], {});
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.code).toBe("VALIDACION_FALLIDA");
      expect(r.error.message).toContain("segundas especialidades vigentes");
    }
  });

  it("rechaza archivos que no sean PDF válidos (Magic Bytes)", async () => {
    const archivos = [
      {
        tipo: "ANEXO_17",
        participanteOrden: 1,
        filename: "malicioso.exe",
        bytes: archivoInvalido,
        mimeType: "application/pdf",
      },
    ];
    const r = await uc.execute(basePayload, archivos, {});
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.code).toBe("VALIDACION_FALLIDA");
      expect(r.error.message).toContain("no es un PDF válido");
    }
  });

  it.each([
    ["un PNG", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a])],
    ["un PDF", pdfValido],
  ])("rechaza la fotografía si es %s (el reglamento exige JPG)", async (_, bytes) => {
    const r = await uc.execute(
      basePayload,
      [
        {
          tipo: "FOTO_ESTUDIANTE",
          participanteOrden: 1,
          filename: "foto.png",
          bytes,
          mimeType: "image/jpeg",
        },
      ],
      {},
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.message).toContain("debe ser una imagen JPG");
  });

  it("rechaza fotos que no sean JPG válidos", async () => {
    const archivos = [
      {
        tipo: "FOTO_ESTUDIANTE",
        participanteOrden: 1,
        filename: "foto_falsa.txt",
        bytes: archivoInvalido,
        mimeType: "image/jpeg",
      },
    ];
    const r = await uc.execute(basePayload, archivos, {});
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.code).toBe("VALIDACION_FALLIDA");
      expect(r.error.message).toContain("debe ser una imagen JPG");
    }
  });

  it("rechaza si faltan documentos obligatorios en modalidad ARTICULO", async () => {
    const payloadArticulo: CrearSolicitudPayload = {
      ...basePayload,
      modalidad: "ARTICULO",
    };
    const archivos = [
      {
        tipo: "ANEXO_17",
        participanteOrden: 1,
        filename: "anexo17.pdf",
        bytes: pdfValido,
        mimeType: "application/pdf",
      },
      {
        tipo: "ANEXO_18",
        participanteOrden: 1,
        filename: "anexo18.pdf",
        bytes: pdfValido,
        mimeType: "application/pdf",
      },
      {
        tipo: "PAGO_TRAMITE",
        participanteOrden: 1,
        filename: "recibo.pdf",
        bytes: pdfValido,
        mimeType: "application/pdf",
      },
      {
        tipo: "FOTO_ESTUDIANTE",
        participanteOrden: 1,
        filename: "foto.jpg",
        bytes: jpgValido,
        mimeType: "image/jpeg",
      },
      // Falta ARTICULO_INDEXADO
    ];
    const r = await uc.execute(payloadArticulo, archivos, {});
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.code).toBe("VALIDACION_FALLIDA");
      expect(r.error.message).toContain("ARTICULO_INDEXADO");
    }
  });

  it("rechaza documentos ajenos al trámite y repetidos; admite los que agregó el área", async () => {
    const conArea = new CrearSolicitudUseCase(programas, async () => new Set(["AREA_CONSTANCIA"]));
    const pdf = (tipo: string) => ({
      tipo,
      participanteOrden: 1,
      filename: "a.pdf",
      bytes: pdfValido,
      mimeType: "application/pdf",
    });
    const mensaje = async (...tipos: string[]) => {
      const r = await conArea.execute(basePayload, tipos.map(pdf), {});
      return r.ok ? "" : r.error.message;
    };
    expect(await mensaje("CUALQUIER_COSA")).toContain("no corresponde al trámite");
    // FUT es el nombre antiguo del ANEXO_17.
    expect(await mensaje("FUT", "ANEXO_17")).toContain("solo puede adjuntarse una vez");
    // Con tipos admitidos la validación continúa hasta los obligatorios que faltan.
    expect(await mensaje("AREA_CONSTANCIA", "ANEXO_17")).toContain("Faltan documentos");
  });
});
