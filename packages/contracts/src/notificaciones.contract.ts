import { initContract } from "@ts-rest/core";
import { z } from "zod";
import { ErrorEnvelopeSchema } from "./api-conventions.js";

/**
 * Campana de notificaciones (todas las pantallas). Cada usuario ve solo las
 * suyas; hoy las genera el lanzamiento de encuestas.
 */

export const NotificacionDTOSchema = z.object({
  id: z.string().uuid(),
  tipo: z.string(),
  titulo: z.string(),
  texto: z.string(),
  enlace: z.string().nullable(),
  leida: z.boolean(),
  createdAt: z.string(),
});

export const MisNotificacionesDTOSchema = z.object({
  items: z.array(NotificacionDTOSchema),
  noLeidas: z.number().int(),
});

export type NotificacionDTO = z.infer<typeof NotificacionDTOSchema>;
export type MisNotificacionesDTO = z.infer<typeof MisNotificacionesDTOSchema>;

const c = initContract();

const errores = {
  400: ErrorEnvelopeSchema,
  401: ErrorEnvelopeSchema,
  404: ErrorEnvelopeSchema,
} as const;

export const notificacionesContract = c.router({
  mias: {
    method: "GET",
    path: "/api/notificaciones",
    responses: { 200: MisNotificacionesDTOSchema, ...errores },
    summary: "Últimas notificaciones del usuario y cantidad sin leer",
  },
  marcarLeida: {
    method: "POST",
    path: "/api/notificaciones/:id/leida",
    pathParams: z.object({ id: z.string().uuid() }),
    body: z.object({}).optional(),
    responses: { 200: MisNotificacionesDTOSchema, ...errores },
    summary: "Marcar una notificación como leída",
  },
  leerTodas: {
    method: "POST",
    path: "/api/notificaciones/leer-todas",
    body: z.object({}).optional(),
    responses: { 200: MisNotificacionesDTOSchema, ...errores },
    summary: "Marcar todas como leídas",
  },
});
