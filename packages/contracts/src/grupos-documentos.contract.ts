import { initContract } from "@ts-rest/core";
import { z } from "zod";
import { ErrorEnvelopeSchema } from "./api-conventions.js";

/**
 * Grupos de documentos de un expediente: el área junta documentos cargados y
 * formatos generados bajo un nombre y los descarga juntos.
 *
 * Ruta nativa Fastify (ZIP en streaming):
 *   GET /api/expedientes/:id/grupos-documentos/:grupoId/descargar → application/zip
 */

export const FuenteDocumentoGrupoSchema = z.enum(["CARGADO", "GENERADO"]);
export type FuenteDocumentoGrupoDTO = z.infer<typeof FuenteDocumentoGrupoSchema>;

export const MiembroGrupoSchema = z.object({
  fuente: FuenteDocumentoGrupoSchema,
  tipo: z.string().trim().min(1).max(64),
});

export const GuardarGrupoDocumentosSchema = z.object({
  nombre: z.string().trim().min(1, "Indique el nombre del grupo").max(120),
  documentos: z.array(MiembroGrupoSchema).min(1, "Seleccione al menos un documento").max(100),
});
export type GuardarGrupoDocumentosInput = z.infer<typeof GuardarGrupoDocumentosSchema>;

export const MiembroGrupoDTOSchema = MiembroGrupoSchema.extend({
  /** false si el documento ya no existe en el expediente (no entra al ZIP). */
  disponible: z.boolean(),
  /** Versión vigente que se descargará. */
  version: z.number().int().nullable(),
});

export const GrupoDocumentosDTOSchema = z.object({
  id: z.string().uuid(),
  nombre: z.string(),
  documentos: z.array(MiembroGrupoDTOSchema),
  creadoPor: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const ListaGruposDocumentosDTOSchema = z.object({
  items: z.array(GrupoDocumentosDTOSchema),
});

export type MiembroGrupoDTO = z.infer<typeof MiembroGrupoDTOSchema>;
export type GrupoDocumentosDTO = z.infer<typeof GrupoDocumentosDTOSchema>;
export type ListaGruposDocumentosDTO = z.infer<typeof ListaGruposDocumentosDTOSchema>;

const c = initContract();

const errores = {
  400: ErrorEnvelopeSchema,
  401: ErrorEnvelopeSchema,
  403: ErrorEnvelopeSchema,
  404: ErrorEnvelopeSchema,
  409: ErrorEnvelopeSchema,
} as const;

const paramsExpediente = z.object({ id: z.string().uuid() });
const paramsGrupo = z.object({ id: z.string().uuid(), grupoId: z.string().uuid() });

export const gruposDocumentosContract = c.router({
  listarGrupos: {
    method: "GET",
    path: "/api/expedientes/:id/grupos-documentos",
    pathParams: paramsExpediente,
    responses: { 200: ListaGruposDocumentosDTOSchema, ...errores },
    summary: "Grupos de documentos del expediente",
  },
  crearGrupo: {
    method: "POST",
    path: "/api/expedientes/:id/grupos-documentos",
    pathParams: paramsExpediente,
    body: GuardarGrupoDocumentosSchema,
    responses: { 201: GrupoDocumentosDTOSchema, ...errores },
    summary: "Crea un grupo con nombre y documentos (nombre único por expediente)",
  },
  actualizarGrupo: {
    method: "PUT",
    path: "/api/expedientes/:id/grupos-documentos/:grupoId",
    pathParams: paramsGrupo,
    body: GuardarGrupoDocumentosSchema,
    responses: { 200: GrupoDocumentosDTOSchema, ...errores },
    summary: "Renombra el grupo y reemplaza sus documentos",
  },
  eliminarGrupo: {
    method: "DELETE",
    path: "/api/expedientes/:id/grupos-documentos/:grupoId",
    pathParams: paramsGrupo,
    body: z.object({}).optional(),
    responses: { 200: z.object({ id: z.string().uuid() }), ...errores },
    summary: "Elimina el grupo (los documentos no se tocan)",
  },
});
