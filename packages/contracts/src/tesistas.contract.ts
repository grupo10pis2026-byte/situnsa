import { initContract } from "@ts-rest/core";
import { z } from "zod";
import { ErrorEnvelopeSchema } from "./api-conventions.js";
import { ApellidoMaternoSchema, ApellidoPaternoSchema, ApellidosDTO } from "./persona.schema.js";

const c = initContract();

export const TesistaDTOSchema = z.object({
  id: z.string().uuid(),
  dni: z.string(),
  cui: z.string().nullable(),
  nombres: z.string(),
  ...ApellidosDTO,
  email: z.string(),
  telefono: z.string().nullable(),
  nacionalidad: z.string().nullable(),
  ciudad: z.string().nullable(),
  direccion: z.string().nullable(),
  grado: z.string().nullable(),
  activo: z.boolean(),
  expedienteCodigo: z.string().nullable(),
  programa: z.string().nullable(),
  modalidad: z.string().nullable(),
  titulo: z.string().nullable(),
  createdAt: z.string(),
});
export type TesistaDTO = z.infer<typeof TesistaDTOSchema>;

export const CrearTesistaSchema = z.object({
  dni: z.string().regex(/^\d{8}$/, "DNI debe tener 8 dígitos"),
  cui: z.string().max(16).nullable().optional(),
  nombres: z.string().min(2).max(160),
  apellidoPaterno: ApellidoPaternoSchema,
  apellidoMaterno: ApellidoMaternoSchema.default(""),
  email: z.string().email(),
  telefono: z.string().max(20).nullable().optional(),
  nacionalidad: z.string().max(64).nullable().optional(),
  ciudad: z.string().max(64).nullable().optional(),
  direccion: z.string().nullable().optional(),
  grado: z.string().max(16).nullable().optional(),
});
export type CrearTesistaInput = z.infer<typeof CrearTesistaSchema>;

export const ActualizarTesistaSchema = z.object({
  dni: z
    .string()
    .regex(/^\d{8}$/, "DNI debe tener 8 dígitos")
    .optional(),
  cui: z.string().max(16).nullable().optional(),
  nombres: z.string().min(2).max(160).optional(),
  apellidoPaterno: ApellidoPaternoSchema.optional(),
  apellidoMaterno: ApellidoMaternoSchema.optional(),
  email: z.string().email().optional(),
  telefono: z.string().max(20).nullable().optional(),
  nacionalidad: z.string().max(64).nullable().optional(),
  ciudad: z.string().max(64).nullable().optional(),
  direccion: z.string().nullable().optional(),
  grado: z.string().max(16).nullable().optional(),
  activo: z.boolean().optional(),
});
export type ActualizarTesistaInput = z.infer<typeof ActualizarTesistaSchema>;

export const tesistasContract = c.router({
  listar: {
    method: "GET",
    path: "/api/tesistas",
    query: z.object({
      q: z.string().optional(),
      activo: z.string().optional(),
    }),
    responses: {
      200: z.object({ items: z.array(TesistaDTOSchema) }),
      401: ErrorEnvelopeSchema,
      403: ErrorEnvelopeSchema,
    },
    summary: "Gestión centralizada de tesistas",
  },
  crear: {
    method: "POST",
    path: "/api/tesistas",
    body: CrearTesistaSchema,
    responses: {
      201: TesistaDTOSchema,
      400: ErrorEnvelopeSchema,
      401: ErrorEnvelopeSchema,
      403: ErrorEnvelopeSchema,
      409: ErrorEnvelopeSchema,
    },
    summary: "Crear tesista",
  },
  actualizar: {
    method: "PATCH",
    path: "/api/tesistas/:id",
    pathParams: z.object({ id: z.string().uuid() }),
    body: ActualizarTesistaSchema,
    responses: {
      200: TesistaDTOSchema,
      400: ErrorEnvelopeSchema,
      401: ErrorEnvelopeSchema,
      403: ErrorEnvelopeSchema,
      404: ErrorEnvelopeSchema,
      409: ErrorEnvelopeSchema,
    },
    summary: "Modificar datos de tesista (sincroniza en cascada)",
  },
  eliminar: {
    method: "DELETE",
    path: "/api/tesistas/:id",
    pathParams: z.object({ id: z.string().uuid() }),
    body: z.object({}).optional(),
    responses: {
      200: z.object({ ok: z.literal(true), id: z.string().uuid() }),
      400: ErrorEnvelopeSchema,
      401: ErrorEnvelopeSchema,
      403: ErrorEnvelopeSchema,
      404: ErrorEnvelopeSchema,
    },
    summary: "Eliminar tesista",
  },
});
