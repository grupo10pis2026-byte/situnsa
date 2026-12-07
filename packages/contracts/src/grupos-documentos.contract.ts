import { initContract } from "@ts-rest/core";
import { z } from "zod";
import { ErrorEnvelopeSchema } from "./api-conventions.js";

/**
 * Grupos de documentos comunes a todos los expedientes: el área define el
 * nombre y los tipos; cada expediente descarga sus propios archivos.
 *
 * Rutas nativas Fastify (ZIP en streaming):
 *   GET /api/expedientes/:id/grupos-documentos/descargar          (todos)
 *   GET /api/expedientes/:id/grupos-documentos/:grupoId/descargar (uno)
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

export const MiembroGrupoDTOSchema = MiembroGrupoSchema.extend({ nombre: z.string() });

/** Tipo de documento que se puede agregar a un grupo. */
export const ElegibleGrupoDTOSchema = MiembroGrupoDTOSchema.extend({ etapa: z.string() });
export const CatalogoGruposDTOSchema = z.object({ items: z.array(ElegibleGrupoDTOSchema) });
export type ElegibleGrupoDTO = z.infer<typeof ElegibleGrupoDTOSchema>;
export type CatalogoGruposDTO = z.infer<typeof CatalogoGruposDTOSchema>;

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

const paramsGrupo = z.object({ grupoId: z.string().uuid() });

export const gruposDocumentosContract = c.router({
  listarGrupos: {
    method: "GET",
    path: "/api/grupos-documentos",
    responses: { 200: ListaGruposDocumentosDTOSchema, ...errores },
    summary: "Grupos de documentos (comunes a todos los expedientes)",
  },
  catalogoGrupos: {
    method: "GET",
    path: "/api/grupos-documentos/catalogo",
    responses: { 200: CatalogoGruposDTOSchema, ...errores },
    summary: "Tipos de documento que se pueden agrupar",
  },
  crearGrupo: {
    method: "POST",
    path: "/api/grupos-documentos",
    body: GuardarGrupoDocumentosSchema,
    responses: { 201: GrupoDocumentosDTOSchema, ...errores },
    summary: "Crea un grupo (nombre único)",
  },
  actualizarGrupo: {
    method: "PUT",
    path: "/api/grupos-documentos/:grupoId",
    pathParams: paramsGrupo,
    body: GuardarGrupoDocumentosSchema,
    responses: { 200: GrupoDocumentosDTOSchema, ...errores },
    summary: "Renombra el grupo y reemplaza sus documentos",
  },
  eliminarGrupo: {
    method: "DELETE",
    path: "/api/grupos-documentos/:grupoId",
    pathParams: paramsGrupo,
    body: z.object({}).optional(),
    responses: { 200: z.object({ id: z.string().uuid() }), ...errores },
    summary: "Elimina el grupo (los documentos no se tocan)",
  },
});
