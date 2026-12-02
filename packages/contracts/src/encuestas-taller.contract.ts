import { initContract } from "@ts-rest/core";
import { z } from "zod";
import { ErrorEnvelopeSchema } from "./api-conventions.js";

/**
 * Encuesta de satisfacción con el asesor (spec v1.0 §9 P14, P14b, §15).
 * Anónima: la respuesta no guarda alumno ni hora; la marca "ya respondió"
 * va aparte. Los resultados se muestran con un mínimo de respuestas.
 */

export const EncuestaAlumnoDTOSchema = z.object({
  disponible: z.boolean(),
  motivo: z.string().nullable(),
  yaRespondio: z.boolean(),
  taller: z.object({ id: z.string().uuid(), nombre: z.string() }).nullable(),
  asesor: z.string().nullable(),
  periodo: z.string().nullable(),
  /** Lanzamiento abierto (pedido del cliente): plazo para responder. */
  lanzamientoId: z.string().uuid().nullable(),
  fechaLimite: z.string().nullable(),
  preguntas: z.array(z.object({ id: z.string().uuid(), texto: z.string() })),
});

export const ResponderEncuestaSchema = z.object({
  puntajes: z
    .array(z.object({ preguntaId: z.string().uuid(), puntaje: z.number().int().min(1).max(5) }))
    .min(1),
  comentario: z.string().max(2000).nullable().optional(),
});

export const ResultadoAsesorDTOSchema = z.object({
  asesorId: z.string().uuid(),
  asesor: z.string(),
  periodo: z.string(),
  respuestas: z.number().int(),
  visibles: z.boolean(),
  minimo: z.number().int(),
  promedioGeneral: z.number().nullable(),
  preguntas: z.array(z.object({ texto: z.string(), promedio: z.number().nullable() })),
  comentarios: z.array(z.string()),
});

export const ResultadosEncuestaDTOSchema = z.object({
  items: z.array(ResultadoAsesorDTOSchema),
  periodos: z.array(z.string()),
});

// ── Configuración y lanzamientos (Administrador) ─────────────────────────

export const PreguntaEncuestaDTOSchema = z.object({
  id: z.string().uuid(),
  texto: z.string(),
  orden: z.number().int(),
  /** Respuestas que ya la usan: una pregunta respondida se retira, no se borra. */
  usos: z.number().int(),
});

export const EstadoLanzamientoSchema = z.enum(["PROGRAMADA", "ABIERTA", "CERRADA"]);

export const LanzamientoEncuestaDTOSchema = z.object({
  id: z.string().uuid(),
  tallerId: z.string().uuid(),
  taller: z.string(),
  fechaLanzamiento: z.string(),
  dias: z.number().int(),
  fechaLimite: z.string(),
  estado: EstadoLanzamientoSchema,
  /** Alumnos del taller sin retiro. */
  invitados: z.number().int(),
  respondidas: z.number().int(),
  avisadoAt: z.string().nullable(),
});

export const ConfigEncuestaDTOSchema = z.object({
  preguntas: z.array(PreguntaEncuestaDTOSchema),
  lanzamientos: z.array(LanzamientoEncuestaDTOSchema),
  talleres: z.array(z.object({ id: z.string().uuid(), nombre: z.string(), estado: z.string() })),
  diasPlazoDefecto: z.number().int(),
  hoy: z.string(),
});

export const PreguntaInputSchema = z.object({ texto: z.string().max(300) });
export const OrdenPreguntasSchema = z.object({ ids: z.array(z.string().uuid()).min(1) });
export const NuevoLanzamientoSchema = z.object({
  tallerId: z.string().uuid(),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elige la fecha"),
  dias: z.number().int(),
});

export type PreguntaEncuestaDTO = z.infer<typeof PreguntaEncuestaDTOSchema>;
export type LanzamientoEncuestaDTO = z.infer<typeof LanzamientoEncuestaDTOSchema>;
export type ConfigEncuestaDTO = z.infer<typeof ConfigEncuestaDTOSchema>;
export type NuevoLanzamientoInput = z.infer<typeof NuevoLanzamientoSchema>;

export type EncuestaAlumnoDTO = z.infer<typeof EncuestaAlumnoDTOSchema>;
export type ResponderEncuestaInput = z.infer<typeof ResponderEncuestaSchema>;
export type ResultadoAsesorDTO = z.infer<typeof ResultadoAsesorDTOSchema>;
export type ResultadosEncuestaDTO = z.infer<typeof ResultadosEncuestaDTOSchema>;

const c = initContract();

const errores = {
  400: ErrorEnvelopeSchema,
  401: ErrorEnvelopeSchema,
  403: ErrorEnvelopeSchema,
  404: ErrorEnvelopeSchema,
  409: ErrorEnvelopeSchema,
} as const;

export const encuestasTallerContract = c.router({
  miEncuesta: {
    method: "GET",
    path: "/api/encuesta",
    responses: { 200: EncuestaAlumnoDTOSchema, ...errores },
    summary: "P14 Encuesta del alumno sobre su asesor",
  },
  responder: {
    method: "POST",
    path: "/api/encuesta",
    body: ResponderEncuestaSchema,
    responses: { 201: EncuestaAlumnoDTOSchema, ...errores },
    summary: "P14 Responder (anónimo; una vez por taller y período)",
  },
  resultados: {
    method: "GET",
    path: "/api/encuestas/resultados",
    query: z.object({ periodo: z.string().max(32).optional() }),
    responses: { 200: ResultadosEncuestaDTOSchema, ...errores },
    summary: "P14b Resultados por asesor (personal: todos; asesor: los suyos)",
  },
  configuracion: {
    method: "GET",
    path: "/api/encuestas/configuracion",
    responses: { 200: ConfigEncuestaDTOSchema, ...errores },
    summary: "Administrador: preguntas de la encuesta y lanzamientos por taller",
  },
  crearPregunta: {
    method: "POST",
    path: "/api/encuestas/preguntas",
    body: PreguntaInputSchema,
    responses: { 201: ConfigEncuestaDTOSchema, ...errores },
    summary: "Agregar una pregunta (vale para todos los talleres)",
  },
  editarPregunta: {
    method: "PATCH",
    path: "/api/encuestas/preguntas/:id",
    pathParams: z.object({ id: z.string().uuid() }),
    body: PreguntaInputSchema,
    responses: { 200: ConfigEncuestaDTOSchema, ...errores },
    summary: "Editar el texto de una pregunta",
  },
  eliminarPregunta: {
    method: "DELETE",
    path: "/api/encuestas/preguntas/:id",
    pathParams: z.object({ id: z.string().uuid() }),
    body: z.object({}).optional(),
    responses: { 200: ConfigEncuestaDTOSchema, ...errores },
    summary: "Quitar una pregunta (si ya tiene respuestas, se retira y se conservan)",
  },
  ordenarPreguntas: {
    method: "POST",
    path: "/api/encuestas/preguntas/orden",
    body: OrdenPreguntasSchema,
    responses: { 200: ConfigEncuestaDTOSchema, ...errores },
    summary: "Cambiar el orden de las preguntas",
  },
  lanzar: {
    method: "POST",
    path: "/api/encuestas/lanzamientos",
    body: NuevoLanzamientoSchema,
    responses: { 201: ConfigEncuestaDTOSchema, ...errores },
    summary: "Programar el lanzamiento de la encuesta a un taller (fecha y plazo en días)",
  },
  cancelarLanzamiento: {
    method: "DELETE",
    path: "/api/encuestas/lanzamientos/:id",
    pathParams: z.object({ id: z.string().uuid() }),
    body: z.object({}).optional(),
    responses: { 200: ConfigEncuestaDTOSchema, ...errores },
    summary: "Cancelar un lanzamiento que aún no se abre",
  },
});
