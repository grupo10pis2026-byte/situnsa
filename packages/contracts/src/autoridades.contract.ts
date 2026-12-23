import { initContract } from "@ts-rest/core";
import { z } from "zod";
import { ErrorEnvelopeSchema } from "./api-conventions.js";
import {
  ApellidoMaternoSchema,
  ApellidoPaternoSchema,
  ApellidosDTO,
  GradoAutoridadSchema,
} from "./persona.schema.js";

const c = initContract();

export const AutoridadTipoSchema = z.enum(["PRESIDENTE", "SECRETARIO", "ASESOR", "CO_ASESOR"]);
export type AutoridadTipo = z.infer<typeof AutoridadTipoSchema>;

/** Cargos que se registran en el padrón. Los asesores tienen su propio módulo (cuenta y taller). */
export const CargoPadronSchema = z.enum(["PRESIDENTE", "SECRETARIO", "CO_ASESOR"]);
export type CargoPadron = z.infer<typeof CargoPadronSchema>;

export const AutoridadDTOSchema = z.object({
  id: z.string().uuid(),
  tipo: AutoridadTipoSchema,
  dni: z.string(),
  nombres: z.string(),
  ...ApellidosDTO,
  email: z.string(),
  telefono: z.string().nullable(),
  grado: z.string().nullable(),
  activo: z.boolean(),
  /** Expedientes en los que figura (con cualquier cargo): si hay, no se puede eliminar. */
  expedientes: z.number().int(),
  createdAt: z.string(),
});
export type AutoridadDTO = z.infer<typeof AutoridadDTOSchema>;

const datosPersona = {
  dni: z.string().regex(/^\d{8}$/, "El DNI tiene 8 dígitos"),
  nombres: z.string().trim().min(2, "Escriba los nombres").max(160, "Es demasiado largo"),
  apellidoPaterno: ApellidoPaternoSchema,
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Escriba un correo válido")
    .max(255, "Es demasiado largo"),
  telefono: z
    .string()
    .trim()
    .regex(/^(\+?[0-9 ]{6,20})?$/, "Escriba solo números (6 a 20)")
    .nullable()
    .optional(),
  grado: GradoAutoridadSchema,
};

export const CrearAutoridadSchema = z.object({
  ...datosPersona,
  tipo: CargoPadronSchema,
  apellidoMaterno: ApellidoMaternoSchema.default(""),
});
export type CrearAutoridadInput = z.infer<typeof CrearAutoridadSchema>;

export const ActualizarAutoridadSchema = z
  .object({
    ...datosPersona,
    apellidoMaterno: ApellidoMaternoSchema,
    activo: z.boolean(),
  })
  .partial();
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
      404: ErrorEnvelopeSchema,
      409: ErrorEnvelopeSchema,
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
      409: ErrorEnvelopeSchema,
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
      409: ErrorEnvelopeSchema,
    },
    summary: "Eliminar autoridad",
  },
});
