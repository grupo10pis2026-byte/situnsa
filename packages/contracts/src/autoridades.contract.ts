import { initContract } from "@ts-rest/core";
import { z } from "zod";
import { ErrorEnvelopeSchema } from "./api-conventions.js";

const c = initContract();

export const AutoridadTipoSchema = z.enum(["PRESIDENTE", "SECRETARIO", "ASESOR", "CO_ASESOR"]);
export type AutoridadTipo = z.infer<typeof AutoridadTipoSchema>;

export const AutoridadDTOSchema = z.object({
  id: z.string().uuid(),
  tipo: AutoridadTipoSchema,
  dni: z.string(),
  nombres: z.string(),
  apellidos: z.string(),
  email: z.string(),
  telefono: z.string().nullable(),
  grado: z.string().nullable(),
  activo: z.boolean(),
  createdAt: z.string(),
});
export type AutoridadDTO = z.infer<typeof AutoridadDTOSchema>;

export const CrearAutoridadSchema = z.object({
  tipo: AutoridadTipoSchema,
  dni: z.string().regex(/^\d{8}$/, "DNI debe tener 8 dígitos"),
  nombres: z.string().min(2).max(160),
  apellidos: z.string().min(2).max(160),
  email: z.string().email(),
  telefono: z.string().max(20).nullable().optional(),
  grado: z.string().max(16).nullable().optional(),
});
export type CrearAutoridadInput = z.infer<typeof CrearAutoridadSchema>;

export const ActualizarAutoridadSchema = z.object({
  tipo: AutoridadTipoSchema.optional(),
  dni: z
    .string()
    .regex(/^\d{8}$/, "DNI debe tener 8 dígitos")
    .optional(),
  nombres: z.string().min(2).max(160).optional(),
  apellidos: z.string().min(2).max(160).optional(),
  email: z.string().email().optional(),
  telefono: z.string().max(20).nullable().optional(),
  grado: z.string().max(16).nullable().optional(),
  activo: z.boolean().optional(),
});
export type ActualizarAutoridadInput = z.infer<typeof ActualizarAutoridadSchema>;

export const autoridadesContract = c.router({
  listar: {
    method: "GET",
    path: "/api/autoridades",
    query: z.object({
      tipo: AutoridadTipoSchema.optional(),
      activo: z.string().optional(),
    }),
    responses: {
      200: z.object({ items: z.array(AutoridadDTOSchema) }),
      401: ErrorEnvelopeSchema,
      403: ErrorEnvelopeSchema,
    },
    summary: "Catálogo de autoridades (Presidente, Secretario, Asesor, Co-asesor)",
  },
  crear: {
    method: "POST",
    path: "/api/autoridades",
    body: CrearAutoridadSchema,
    responses: {
      201: AutoridadDTOSchema,
      400: ErrorEnvelopeSchema,
      401: ErrorEnvelopeSchema,
      403: ErrorEnvelopeSchema,
    },
    summary: "Crear autoridad",
  },
  actualizar: {
    method: "PATCH",
    path: "/api/autoridades/:id",
    pathParams: z.object({ id: z.string().uuid() }),
    body: ActualizarAutoridadSchema,
    responses: {
      200: AutoridadDTOSchema,
      400: ErrorEnvelopeSchema,
      401: ErrorEnvelopeSchema,
      403: ErrorEnvelopeSchema,
      404: ErrorEnvelopeSchema,
    },
    summary: "Modificar autoridad",
  },
  eliminar: {
    method: "DELETE",
    path: "/api/autoridades/:id",
    pathParams: z.object({ id: z.string().uuid() }),
    body: z.object({}).optional(),
    responses: {
      200: z.object({ ok: z.literal(true), id: z.string().uuid() }),
      400: ErrorEnvelopeSchema,
      401: ErrorEnvelopeSchema,
      403: ErrorEnvelopeSchema,
      404: ErrorEnvelopeSchema,
    },
    summary: "Eliminar autoridad",
  },
});
