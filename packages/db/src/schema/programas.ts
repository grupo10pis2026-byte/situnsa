import { boolean, pgTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core";

/**
 * Programas de segunda especialidad (RN-L14). Los gestiona la administración:
 * uno inactivo deja de ofrecerse, pero los trámites que ya lo usan lo conservan
 * (guardan el nombre como texto, no una referencia a esta tabla).
 */
export const programas = pgTable(
  "programas",
  {
    codigo: varchar("codigo", { length: 16 }).primaryKey(),
    nombre: text("nombre").notNull(),
    activo: boolean("activo").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("programas_nombre_unique").on(t.nombre)],
);

export type Programa = typeof programas.$inferSelect;
