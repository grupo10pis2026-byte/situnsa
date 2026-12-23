import { initContract } from "@ts-rest/core";
import { z } from "zod";
import { ErrorEnvelopeSchema } from "./api-conventions.js";
import { ApellidoMaternoSchema, ApellidoPaternoSchema, ApellidosDTO } from "./persona.schema.js";

const c = initContract();

const DniSchema = z.string().regex(/^\d{8}$/, "DNI debe tener 8 dígitos");

/* ───────────────────────────── Padrón ───────────────────────────── */

export const JuradoPadronDTOSchema = z.object({
  id: z.string().uuid(),
  dni: z.string(),
  nombres: z.string(),
  ...ApellidosDTO,
  grado: z.string().nullable(),
  email: z.string().nullable(),
  telefono: z.string().nullable(),
  especialidad: z.string().nullable(),
  activo: z.boolean(),
  /** Designaciones como jurado (E3–E4) en expedientes aún en trámite. */
  cargaActiva: z.number().int(),
  /** Designaciones históricas (terna + jurado, todas las etapas). */
  totalDesignaciones: z.number().int(),
});
export type JuradoPadronDTO = z.infer<typeof JuradoPadronDTOSchema>;

export const CrearJuradoPadronSchema = z.object({
  dni: DniSchema,
  nombres: z.string().trim().min(2).max(160),
  apellidoPaterno: ApellidoPaternoSchema,
  apellidoMaterno: ApellidoMaternoSchema.default(""),
  grado: z.string().trim().max(16).nullable().optional(),
  email: z.string().trim().email().max(255).nullable().optional(),
  telefono: z.string().trim().max(20).nullable().optional(),
  especialidad: z.string().trim().max(200).nullable().optional(),
});
export type CrearJuradoPadronInput = z.infer<typeof CrearJuradoPadronSchema>;

export const ActualizarJuradoPadronSchema = CrearJuradoPadronSchema.partial().extend({
  activo: z.boolean().optional(),
});
export type ActualizarJuradoPadronInput = z.infer<typeof ActualizarJuradoPadronSchema>;

/* ───────────────────────────── Sorteo ───────────────────────────── */

export const RolSorteoSchema = z.enum(["PRESIDENTE", "SECRETARIO", "VOCAL", "SUPLENTE"]);
export const MotivoExclusionSchema = z.enum([
  "ASESOR",
  "TERNA",
  "TOPE_CARGA",
  "YA_DESIGNADO",
  "MANUAL",
]);

/** Opciones pendientes de definición con el cliente: viajan y se registran en cada sorteo. */
export const OpcionesSorteoSchema = z.object({
  excluirTerna: z.boolean().default(false),
  topeCarga: z.number().int().min(1).max(50).nullable().default(null),
  /** Jurados del padrón excluidos a mano en el acto (quedan registrados). */
  excluir: z.array(z.string().uuid()).max(500).default([]),
});

export const PersonaSorteoSchema = z.object({
  juradoId: z.string().uuid(),
  dni: z.string(),
  nombre: z.string(),
});

export const ElegiblesSorteoDTOSchema = z.object({
  elegibles: z.array(PersonaSorteoSchema.extend({ carga: z.number().int() })),
  excluidos: z.array(
    PersonaSorteoSchema.extend({ carga: z.number().int(), motivo: MotivoExclusionSchema }),
  ),
  /** Jurados del padrón inactivos (no participan). */
  inactivos: z.number().int(),
  /** Personas que el sorteo necesita extraer. */
  requeridos: z.number().int(),
});
export type ElegiblesSorteoDTO = z.infer<typeof ElegiblesSorteoDTOSchema>;

/** Datos del acto público (RN-04.1). */
const ActoSorteoSchema = z.object({
  modalidadActo: z.enum(["PRESENCIAL", "VIRTUAL"]),
  asistenciaTesista: z.boolean(),
  /** Obligatoria si el acto es virtual. */
  justificacion: z.string().trim().max(1000).optional(),
  grabacionUrl: z.string().trim().url().max(2000).optional(),
});

export const SortearJuradoSchema = ActoSorteoSchema.merge(OpcionesSorteoSchema);
export type SortearJuradoInput = z.infer<typeof SortearJuradoSchema>;

export const ReemplazarJuradoSchema = ActoSorteoSchema.merge(OpcionesSorteoSchema).extend({
  /** Id de la designación (jurados_expediente) que queda vacante. */
  vinculoId: z.string().uuid(),
  motivo: z.string().trim().min(5).max(1000),
});
export type ReemplazarJuradoInput = z.infer<typeof ReemplazarJuradoSchema>;

export const AnularSorteoSchema = z.object({
  motivo: z.string().trim().min(5).max(1000),
});

export const SorteoDTOSchema = z.object({
  id: z.string().uuid(),
  tipo: z.enum(["COMPLETO", "REEMPLAZO"]),
  estado: z.enum(["VIGENTE", "ANULADO"]),
  createdAt: z.string(),
  sorteadoPor: z.string().nullable(),
  modalidadActo: z.string(),
  asistenciaTesista: z.boolean(),
  justificacion: z.string().nullable(),
  grabacionUrl: z.string().nullable(),
  motivo: z.string().nullable(),
  opciones: z.object({
    excluirTerna: z.boolean(),
    topeCarga: z.number().nullable(),
    excluir: z.array(z.string()).optional(),
  }),
  elegibles: z.array(PersonaSorteoSchema),
  excluidos: z.array(PersonaSorteoSchema.extend({ motivo: z.string() })),
  resultado: z.array(PersonaSorteoSchema.extend({ rol: z.string(), orden: z.number().int() })),
  semilla: z.string(),
  /** true si recalcular desde la semilla y los elegibles da el mismo resultado. */
  verificado: z.boolean(),
  anuladoMotivo: z.string().nullable(),
  anuladoAt: z.string().nullable(),
});
export type SorteoDTO = z.infer<typeof SorteoDTOSchema>;

/** Expediente en etapa de sorteo (E2–E4) con la situación de su jurado. */
export const ExpedienteSorteoDTOSchema = z.object({
  expedienteId: z.string().uuid(),
  codigo: z.string(),
  titulo: z.string(),
  estado: z.string(),
  tesista: z.string().nullable(),
  asesor: z.string().nullable(),
  /** Miembros del jurado (E3) designados hoy: 0 = falta sortear. */
  miembros: z.number().int(),
  /** Fecha del último sorteo vigente (completo o reemplazo), si hay. */
  ultimoSorteo: z.string().nullable(),
});
export type ExpedienteSorteoDTO = z.infer<typeof ExpedienteSorteoDTOSchema>;

const errores = {
  400: ErrorEnvelopeSchema,
  401: ErrorEnvelopeSchema,
  403: ErrorEnvelopeSchema,
  404: ErrorEnvelopeSchema,
  409: ErrorEnvelopeSchema,
};

const ExpedienteParams = z.object({ id: z.string().uuid() });

/** Padrón de jurados y sorteo por expediente (RF-04, RN-04.1). */
export const juradosContract = c.router({
  listarPadron: {
    method: "GET",
    path: "/api/jurados",
    query: z.object({ activo: z.enum(["true", "false"]).optional() }),
    responses: { 200: z.object({ items: z.array(JuradoPadronDTOSchema) }), ...errores },
    summary: "Padrón de jurados con su carga activa",
  },
  crearJurado: {
    method: "POST",
    path: "/api/jurados",
    body: CrearJuradoPadronSchema,
    responses: { 201: JuradoPadronDTOSchema, ...errores },
    summary: "Alta en el padrón",
  },
  actualizarJurado: {
    method: "PATCH",
    path: "/api/jurados/:juradoId",
    pathParams: z.object({ juradoId: z.string().uuid() }),
    body: ActualizarJuradoPadronSchema,
    responses: { 200: JuradoPadronDTOSchema, ...errores },
    summary: "Modificar o activar/desactivar un jurado",
  },
  eliminarJurado: {
    method: "DELETE",
    path: "/api/jurados/:juradoId",
    pathParams: z.object({ juradoId: z.string().uuid() }),
    body: z.object({}).optional(),
    responses: { 200: z.object({ ok: z.literal(true), id: z.string().uuid() }), ...errores },
    summary: "Eliminar (solo si nunca fue designado; si no, desactivar)",
  },
  expedientesSorteo: {
    method: "GET",
    path: "/api/sorteos-jurado/expedientes",
    responses: { 200: z.object({ items: z.array(ExpedienteSorteoDTOSchema) }), ...errores },
    summary: "Expedientes en E2–E4 con la situación de su jurado (bandeja del sorteo)",
  },
  elegibles: {
    method: "GET",
    path: "/api/expedientes/:id/sorteos/elegibles",
    pathParams: ExpedienteParams,
    query: z.object({
      excluirTerna: z.enum(["true", "false"]).optional(),
      topeCarga: z.coerce.number().int().min(1).max(50).optional(),
      /** Si se calcula para un reemplazo: designación que queda vacante. */
      vinculoId: z.string().uuid().optional(),
    }),
    responses: { 200: ElegiblesSorteoDTOSchema, ...errores },
    summary: "Vista previa de elegibles y excluidos (no sortea)",
  },
  listarSorteos: {
    method: "GET",
    path: "/api/expedientes/:id/sorteos",
    pathParams: ExpedienteParams,
    responses: { 200: z.object({ items: z.array(SorteoDTOSchema) }), ...errores },
    summary: "Historial de sorteos del expediente (vigentes y anulados)",
  },
  sortear: {
    method: "POST",
    path: "/api/expedientes/:id/sorteos",
    pathParams: ExpedienteParams,
    body: SortearJuradoSchema,
    responses: { 201: SorteoDTOSchema, ...errores },
    summary: "Sorteo completo: 3 titulares + suplente, roles por orden de extracción",
  },
  reemplazar: {
    method: "POST",
    path: "/api/expedientes/:id/sorteos/reemplazos",
    pathParams: ExpedienteParams,
    body: ReemplazarJuradoSchema,
    responses: { 201: SorteoDTOSchema, ...errores },
    summary: "Sortea un reemplazo para una vacante (hereda el rol)",
  },
  anular: {
    method: "POST",
    path: "/api/expedientes/:id/sorteos/:sorteoId/anulacion",
    pathParams: z.object({ id: z.string().uuid(), sorteoId: z.string().uuid() }),
    body: AnularSorteoSchema,
    responses: { 200: SorteoDTOSchema, ...errores },
    summary: "Anula un sorteo completo sin dictámenes (libera la designación)",
  },
});
