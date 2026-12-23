import { initContract } from "@ts-rest/core";
import { z } from "zod";
import { ErrorEnvelopeSchema } from "./api-conventions.js";

export const ProgramaDTOSchema = z.object({
  codigo: z.string(),
  nombre: z.string(),
});
export type ProgramaDTO = z.infer<typeof ProgramaDTOSchema>;

/** Programa como lo ve la administración: incluye los inactivos y su uso. */
export const ProgramaGestionDTOSchema = ProgramaDTOSchema.extend({
  activo: z.boolean(),
  /** Expedientes, solicitudes y proyectos del Taller con este nombre: con uso no se elimina. */
  usos: z.number().int().nonnegative(),
});
export type ProgramaGestionDTO = z.infer<typeof ProgramaGestionDTOSchema>;

const CodigoProgramaSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9]{2,16}$/, "El código lleva de 2 a 16 letras o números, sin espacios");
// 160 = longitud de la columna `programa` de expedientes, solicitudes y proyectos.
const NombreProgramaSchema = z
  .string()
  .trim()
  .min(5, "El nombre debe tener al menos 5 caracteres")
  .max(160, "El nombre no puede superar los 160 caracteres");

export const CrearProgramaSchema = z.object({
  codigo: CodigoProgramaSchema,
  nombre: NombreProgramaSchema,
});
export type CrearProgramaInput = z.infer<typeof CrearProgramaSchema>;

export const ActualizarProgramaSchema = z
  .object({ nombre: NombreProgramaSchema.optional(), activo: z.boolean().optional() })
  .refine((v) => v.nombre !== undefined || v.activo !== undefined, "Nada que actualizar");
export type ActualizarProgramaInput = z.infer<typeof ActualizarProgramaSchema>;

const c = initContract();

/** Catálogo público: alimenta los formularios (incluida la Mesa de Partes, sin sesión). */
export const programasContract = c.router({
  listar: {
    method: "GET",
    path: "/api/programas",
    responses: { 200: z.object({ items: z.array(ProgramaDTOSchema) }) },
    summary: "Segundas especialidades vigentes (RN-L14)",
  },
});

const pathParams = z.object({ codigo: z.string().min(1).max(16) });
const errores = {
  400: ErrorEnvelopeSchema,
  401: ErrorEnvelopeSchema,
  403: ErrorEnvelopeSchema,
  404: ErrorEnvelopeSchema,
  409: ErrorEnvelopeSchema,
};

/** Gestión del catálogo: solo administración (seguridad.*). */
export const programasGestionContract = c.router({
  listarGestion: {
    method: "GET",
    path: "/api/programas/gestion",
    responses: { 200: z.object({ items: z.array(ProgramaGestionDTOSchema) }), ...errores },
    summary: "Todas las segundas especialidades, con estado y uso",
  },
  crear: {
    method: "POST",
    path: "/api/programas",
    body: CrearProgramaSchema,
    responses: { 201: ProgramaGestionDTOSchema, ...errores },
    summary: "Registrar una segunda especialidad",
  },
  actualizar: {
    method: "PATCH",
    path: "/api/programas/:codigo",
    pathParams,
    body: ActualizarProgramaSchema,
    responses: { 200: ProgramaGestionDTOSchema, ...errores },
    summary: "Cambiar el nombre o activar/desactivar (el código no cambia)",
  },
  eliminar: {
    method: "DELETE",
    path: "/api/programas/:codigo",
    pathParams,
    body: z.object({}).optional(),
    responses: { 200: z.object({ ok: z.literal(true), codigo: z.string() }), ...errores },
    summary: "Eliminar una segunda especialidad sin uso",
  },
});
