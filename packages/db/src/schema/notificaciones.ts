import { index, pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";
import { usuarios } from "./usuarios.js";

/**
 * Notificaciones de la campana (todas las pantallas). Hoy las crea el
 * lanzamiento de encuestas; el correo equivalente sale por `enqueueCorreo`.
 * `clave` evita avisar dos veces lo mismo al mismo usuario.
 */
export const notificaciones = pgTable(
  "notificaciones",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    usuarioId: uuid("usuario_id")
      .notNull()
      .references(() => usuarios.id),
    tipo: varchar("tipo", { length: 40 }).notNull(),
    titulo: varchar("titulo", { length: 160 }).notNull(),
    texto: text("texto").notNull(),
    /** Ruta del portal a la que lleva el aviso (p. ej. `/encuesta`). */
    enlace: varchar("enlace", { length: 255 }),
    clave: varchar("clave", { length: 120 }),
    leidaAt: timestamp("leida_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("notificaciones_usuario_idx").on(t.usuarioId, t.createdAt),
    index("notificaciones_clave_idx").on(t.usuarioId, t.clave),
  ],
);

export type Notificacion = typeof notificaciones.$inferSelect;
