/**
 * Contrato documental compartido; declara rutas /api/documentos y /api/documentos-generados.
 * El análisis usa analisis-documental.ts; los handlers reales se registran como rutas Fastify nativas.
 */
import { initContract } from "@ts-rest/core";
import { z } from "zod";
import {
  AnalisisDocumentoRequestSchema,
  AnalisisDocumentoResponseSchema,
} from "./analisis-documental.js";
import { ErrorEnvelopeSchema } from "./api-conventions.js";

export const VistoBuenoSchema = z.object({
  aprobado: z.boolean(),
  comentario: z.string().max(2000).optional(),
});

export const VistoBuenoDTOSchema = z.object({
  id: z.string().uuid(),
  estado: z.string(),
  version: z.number(),
});

export const DocumentoMetadataSchema = z.object({
  id: z.string().uuid(),
  expedienteId: z.string().uuid(),
  tipo: z.string(),
  etapa: z.string(),
  version: z.number(),
  sha256: z.string().length(64),
  estado: z.enum(["PENDIENTE", "CARGADO", "OBSERVADO", "APROBADO", "RECHAZADO"]),
});

/** Respuesta del upload multipart (ruta nativa Fastify, ver documentos.routes). */
export const SubirDocumentoResponseSchema = z.object({
  id: z.string().uuid(),
  tipo: z.string(),
  version: z.number(),
  sha256: z.string(),
  estado: z.string(),
});

/** "Insertar datos en documentos" (HU-0017/0018/0020/0030). */
export const GenerarDocumentosSchema = z.object({
  /** E1/E2: formatos del tesista · E6: informe para Secretaría Académica (HU-0045). */
  etapa: z.enum(["E1", "E2", "E6"]),
  /** Si se omite, se generan todas las plantillas de la etapa; si se indica, solo este tipo específico. */
  tipo: z.string().optional(),
  /** Valores personalizados para reemplazar o corregir etiquetas específicas en este documento. */
  overrides: z.record(z.string()).optional(),
});

/** «Editar datos»: formato del expediente cuyos campos se consultan. */
export const CamposDocumentoQuerySchema = z.object({
  etapa: z.enum(["E1", "E2", "E6"]),
  tipo: z.string().min(1).max(80),
});

/**
 * Dónde queda lo que se escribe en un campo: en el EXPEDIENTE, solo en el
 * DOCUMENTO que se genera, o BLOQUEADO (sale del registro de oficios y decretos).
 */
export const DestinoCampoSchema = z.enum(["EXPEDIENTE", "DOCUMENTO", "BLOQUEADO"]);
export type DestinoCampo = z.infer<typeof DestinoCampoSchema>;

/** Todas las etiquetas de la plantilla vigente del formato, con su valor actual. */
export const CamposDocumentoDTOSchema = z.object({
  tipo: z.string(),
  campos: z.array(
    z.object({
      clave: z.string(),
      valor: z.string(),
      /** Sin dato: quedaría resaltada en el documento. */
      pendiente: z.boolean(),
      destino: DestinoCampoSchema,
    }),
  ),
});
export type CamposDocumentoDTO = z.infer<typeof CamposDocumentoDTOSchema>;
export type CampoDocumentoDTO = CamposDocumentoDTO["campos"][number];

export const GenerarDocumentosDTOSchema = z.object({
  generados: z.array(
    z.object({
      id: z.string().uuid(),
      tipo: z.string(),
      nombre: z.string(),
      version: z.number(),
      pendientes: z.array(z.string()),
    }),
  ),
});

export const SeveridadHallazgoSchema = z.enum(["ADVERTENCIA", "INFO", "ERROR"]);
export type SeveridadHallazgo = z.infer<typeof SeveridadHallazgoSchema>;

export const EstadoRevisionDocumentoSchema = z.enum([
  "PENDIENTE",
  "EN_PROCESO",
  "COMPLETADO",
  "FALLIDO",
]);
export type EstadoRevisionDocumento = z.infer<typeof EstadoRevisionDocumentoSchema>;

export const HallazgoRevisionSchema = z.object({
  campo: z.string(),
  mensaje: z.string(),
  severidad: SeveridadHallazgoSchema,
  esperado: z.string().optional(),
  encontrado: z.string().optional(),
});
export type HallazgoRevision = z.infer<typeof HallazgoRevisionSchema>;

export const DocumentoRevisionDTOSchema = z.object({
  id: z.string().uuid(),
  documentoId: z.string().uuid(),
  expedienteId: z.string().uuid(),
  estado: EstadoRevisionDocumentoSchema,
  hallazgos: z.array(HallazgoRevisionSchema),
  paginasAnalizadas: z.number().int().nonnegative(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type DocumentoRevisionDTO = z.infer<typeof DocumentoRevisionDTOSchema>;

export const ObservacionDocumentoDTOSchema = z.object({
  id: z.string().uuid(),
  expedienteId: z.string().uuid(),
  tipoDocumento: z.string(),
  documentoId: z.string().uuid().nullable(),
  texto: z.string(),
  autorId: z.string().uuid().nullable(),
  autorNombre: z.string().nullable(),
  autorRol: z.string().nullable(),
  estado: z.enum(["PENDIENTE", "RESUELTO"]),
  resueltoAt: z.string().nullable(),
  resueltoPorId: z.string().uuid().nullable(),
  resueltoPorNombre: z.string().nullable(),
  createdAt: z.string(),
});
export type ObservacionDocumentoDTO = z.infer<typeof ObservacionDocumentoDTOSchema>;

export const CrearObservacionDocumentoSchema = z.object({
  texto: z.string().min(1, "La observación no puede estar vacía").max(2000),
  documentoId: z.string().uuid().optional(),
});

const c = initContract();

export const documentosContract = c.router({
  analisis: {
    method: "POST",
    path: "/api/documentos/:id/analisis",
    pathParams: z.object({ id: z.string().uuid() }),
    body: AnalisisDocumentoRequestSchema,
    responses: {
      200: AnalisisDocumentoResponseSchema,
      400: ErrorEnvelopeSchema,
      401: ErrorEnvelopeSchema,
      403: ErrorEnvelopeSchema,
      404: ErrorEnvelopeSchema,
      429: ErrorEnvelopeSchema,
      503: ErrorEnvelopeSchema,
    },
    summary: "Análisis orientativo de carátula y resumen (páginas 1–3)",
  },
  metadata: {
    method: "GET",
    path: "/api/documentos/:id",
    pathParams: z.object({ id: z.string().uuid() }),
    responses: {
      200: DocumentoMetadataSchema,
      401: ErrorEnvelopeSchema,
      403: ErrorEnvelopeSchema,
      404: ErrorEnvelopeSchema,
    },
    summary: "Metadatos de documento",
  },
  descargar: {
    method: "GET",
    path: "/api/documentos/:id/descargar",
    pathParams: z.object({ id: z.string().uuid() }),
    responses: {
      302: z.void(),
      401: ErrorEnvelopeSchema,
      403: ErrorEnvelopeSchema,
      404: ErrorEnvelopeSchema,
    },
    summary: "Descarga protegida vía X-Accel-Redirect (Nginx)",
  },
  generar: {
    method: "POST",
    path: "/api/expedientes/:id/documentos/generar",
    pathParams: z.object({ id: z.string().uuid() }),
    body: GenerarDocumentosSchema,
    responses: {
      200: GenerarDocumentosDTOSchema,
      400: ErrorEnvelopeSchema,
      401: ErrorEnvelopeSchema,
      403: ErrorEnvelopeSchema,
      404: ErrorEnvelopeSchema,
    },
    summary: "Genera los formatos de la etapa con los datos del expediente (PDF)",
  },
  campos: {
    method: "GET",
    path: "/api/expedientes/:id/documentos/campos",
    pathParams: z.object({ id: z.string().uuid() }),
    query: CamposDocumentoQuerySchema,
    responses: {
      200: CamposDocumentoDTOSchema,
      400: ErrorEnvelopeSchema,
      401: ErrorEnvelopeSchema,
      403: ErrorEnvelopeSchema,
      404: ErrorEnvelopeSchema,
    },
    summary: "Etiquetas de un formato con su valor actual, para «Editar datos»",
  },
  descargarGenerado: {
    method: "GET",
    path: "/api/documentos-generados/:id/descargar",
    pathParams: z.object({ id: z.string().uuid() }),
    responses: {
      200: z.unknown(),
      401: ErrorEnvelopeSchema,
      403: ErrorEnvelopeSchema,
      404: ErrorEnvelopeSchema,
    },
    summary: "Descarga del formato generado (PDF)",
  },
  vistoBueno: {
    method: "POST",
    path: "/api/documentos/:id/visto-bueno",
    pathParams: z.object({ id: z.string().uuid() }),
    body: VistoBuenoSchema,
    responses: {
      200: VistoBuenoDTOSchema,
      400: ErrorEnvelopeSchema,
      401: ErrorEnvelopeSchema,
      403: ErrorEnvelopeSchema,
      404: ErrorEnvelopeSchema,
    },
    summary: "V°B° académico del documento (RN-08: no cierra subetapa)",
  },
  revision: {
    method: "GET",
    path: "/api/documentos/:id/revision",
    pathParams: z.object({ id: z.string().uuid() }),
    responses: {
      200: DocumentoRevisionDTOSchema.nullable(),
      401: ErrorEnvelopeSchema,
      403: ErrorEnvelopeSchema,
      404: ErrorEnvelopeSchema,
    },
    summary: "Informe de revisión automática de documento",
  },
  listarObservaciones: {
    method: "GET",
    path: "/api/expedientes/:expedienteId/documentos/:tipo/observaciones",
    pathParams: z.object({
      expedienteId: z.string().uuid(),
      tipo: z.string(),
    }),
    responses: {
      200: z.array(ObservacionDocumentoDTOSchema),
      401: ErrorEnvelopeSchema,
      403: ErrorEnvelopeSchema,
      404: ErrorEnvelopeSchema,
    },
    summary: "Historial de observaciones de un tipo de documento en el expediente",
  },
  crearObservacion: {
    method: "POST",
    path: "/api/expedientes/:expedienteId/documentos/:tipo/observaciones",
    pathParams: z.object({
      expedienteId: z.string().uuid(),
      tipo: z.string(),
    }),
    body: CrearObservacionDocumentoSchema,
    responses: {
      201: ObservacionDocumentoDTOSchema,
      400: ErrorEnvelopeSchema,
      401: ErrorEnvelopeSchema,
      403: ErrorEnvelopeSchema,
      404: ErrorEnvelopeSchema,
    },
    summary: "Registra una observación para un tipo de documento (marca OBSERVADO)",
  },
  resolverObservacion: {
    method: "PATCH",
    path: "/api/expedientes/:expedienteId/documentos/:tipo/observaciones/:observacionId/resolver",
    pathParams: z.object({
      expedienteId: z.string().uuid(),
      tipo: z.string(),
      observacionId: z.string().uuid(),
    }),
    body: z.object({}).optional(),
    responses: {
      200: ObservacionDocumentoDTOSchema,
      400: ErrorEnvelopeSchema,
      401: ErrorEnvelopeSchema,
      403: ErrorEnvelopeSchema,
      404: ErrorEnvelopeSchema,
    },
    summary: "Personal o revisor marca una observación como resuelta",
  },
});
