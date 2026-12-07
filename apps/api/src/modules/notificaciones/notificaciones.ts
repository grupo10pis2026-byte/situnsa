import { type MisNotificacionesDTO, notificacionesContract } from "@pis/contracts";
import { type DbExecutor, db, notificaciones } from "@pis/db";
import { initServer } from "@ts-rest/fastify";
import { and, count, desc, eq, inArray, isNull } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { errorEnvelope } from "../../infra/http/errores.js";
import { OPCIONES_TS_REST } from "../../infra/http/manejador-errores.js";
import { requireAuth } from "../../middleware/require-auth.js";

/**
 * Campana de notificaciones. Cualquier módulo crea avisos con
 * `crearNotificaciones` dentro de su transacción; el correo equivalente se
 * encola después del commit, como el resto del sistema.
 */

export interface NuevaNotificacion {
  usuarioId: string;
  tipo: string;
  titulo: string;
  texto: string;
  enlace?: string | null;
  /** Mismo aviso al mismo usuario = una sola notificación. */
  clave?: string | null;
}

const LIMITE = 20;

/** Inserta las notificaciones que aún no existen (por usuario y clave). Devuelve los usuarios avisados. */
export async function crearNotificaciones(
  tx: DbExecutor,
  filas: readonly NuevaNotificacion[],
): Promise<string[]> {
  if (filas.length === 0) return [];
  const claves = [...new Set(filas.map((f) => f.clave).filter((c): c is string => !!c))];
  const existentes = claves.length
    ? await tx
        .select({ usuarioId: notificaciones.usuarioId, clave: notificaciones.clave })
        .from(notificaciones)
        .where(inArray(notificaciones.clave, claves))
    : [];
  const ya = new Set(existentes.map((e) => `${e.usuarioId}|${e.clave}`));
  const nuevas = filas.filter((f) => !f.clave || !ya.has(`${f.usuarioId}|${f.clave}`));
  if (nuevas.length === 0) return [];
  await tx.insert(notificaciones).values(
    nuevas.map((f) => ({
      usuarioId: f.usuarioId,
      tipo: f.tipo,
      titulo: f.titulo,
      texto: f.texto,
      enlace: f.enlace ?? null,
      clave: f.clave ?? null,
    })),
  );
  return nuevas.map((f) => f.usuarioId);
}

export async function misNotificaciones(
  tx: DbExecutor,
  usuarioId: string,
): Promise<MisNotificacionesDTO> {
  const filas = await tx
    .select()
    .from(notificaciones)
    .where(eq(notificaciones.usuarioId, usuarioId))
    .orderBy(desc(notificaciones.createdAt))
    .limit(LIMITE);
  const [n] = await tx
    .select({ n: count() })
    .from(notificaciones)
    .where(and(eq(notificaciones.usuarioId, usuarioId), isNull(notificaciones.leidaAt)));
  return {
    items: filas.map((f) => ({
      id: f.id,
      tipo: f.tipo,
      titulo: f.titulo,
      texto: f.texto,
      enlace: f.enlace,
      leida: f.leidaAt !== null,
      createdAt: f.createdAt.toISOString(),
    })),
    noLeidas: n?.n ?? 0,
  };
}

const s = initServer();

function usuarioDe(req: FastifyRequest): string {
  return req.actor?.id ?? "";
}

export function registerNotificacionesRoutes(app: FastifyInstance): void {
  const router = s.router(notificacionesContract, {
    mias: async ({ request }) => ({
      status: 200 as const,
      body: await misNotificaciones(db, usuarioDe(request)),
    }),
    marcarLeida: async ({ params, request }) => {
      const usuarioId = usuarioDe(request);
      const r = await db
        .update(notificaciones)
        .set({ leidaAt: new Date() })
        .where(and(eq(notificaciones.id, params.id), eq(notificaciones.usuarioId, usuarioId)))
        .returning({ id: notificaciones.id });
      if (r.length === 0)
        return {
          status: 404 as const,
          body: errorEnvelope("NO_ENCONTRADO", "Notificación no encontrada"),
        };
      return { status: 200 as const, body: await misNotificaciones(db, usuarioId) };
    },
    leerTodas: async ({ request }) => {
      const usuarioId = usuarioDe(request);
      await db
        .update(notificaciones)
        .set({ leidaAt: new Date() })
        .where(and(eq(notificaciones.usuarioId, usuarioId), isNull(notificaciones.leidaAt)));
      return { status: 200 as const, body: await misNotificaciones(db, usuarioId) };
    },
  });
  void app.register(async (scoped) => {
    scoped.addHook("preHandler", requireAuth);
    await scoped.register(s.plugin(router), OPCIONES_TS_REST);
  });
}
