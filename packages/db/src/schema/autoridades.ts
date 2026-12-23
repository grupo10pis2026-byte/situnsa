import { boolean, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import { columnasApellidos } from "./persona.js";

export const tipoAutoridadEnum = ["PRESIDENTE", "SECRETARIO", "ASESOR", "CO_ASESOR"] as const;
export type TipoAutoridad = (typeof tipoAutoridadEnum)[number];

export const autoridades = pgTable(
  "autoridades",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tipo: varchar("tipo", { length: 32 }).notNull(), // PRESIDENTE | SECRETARIO | ASESOR | CO_ASESOR
    dni: varchar("dni", { length: 8 }).notNull(),
    nombres: text("nombres").notNull(),
    ...columnasApellidos(),
    email: varchar("email", { length: 255 }).notNull(),
    telefono: varchar("telefono", { length: 20 }),
    grado: varchar("grado", { length: 16 }), // Dr., Dra., Mg., MSc., etc.
    activo: boolean("activo").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("autoridades_tipo_dni_idx").on(t.tipo, t.dni)],
);

export type Autoridad = typeof autoridades.$inferSelect;
export type NuevaAutoridad = typeof autoridades.$inferInsert;
