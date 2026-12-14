import { boolean, integer, pgTable, text, uuid, varchar } from "drizzle-orm/pg-core";

/**
 * Proceso configurable como datos (port S-FIPS ADR-0004, Oleada B3).
 * Siembra inicial = FLUJO_TITULACION actual (38 subetapas); el dominio lee
 * de aquí con fallback al catálogo en código; la UI admin (HU-0052) lo edita.
 */

export const catalogoEtapas = pgTable("catalogo_etapas", {
  id: uuid("id").primaryKey().defaultRandom(),
  numero: integer("numero").notNull().unique(),
  nombre: text("nombre").notNull(),
  responsable: varchar("responsable", { length: 255 }).notNull(),
  activa: boolean("activa").notNull().default(true),
});

export const catalogoSubetapas = pgTable("catalogo_subetapas", {
  id: uuid("id").primaryKey().defaultRandom(),
  etapaNumero: integer("etapa_numero")
    .notNull()
    .references(() => catalogoEtapas.numero),
  orden: integer("orden").notNull(),
  /** Clave estable de reglas-avance; null = subetapa agregada por el admin (sin guardas). */
  clave: varchar("clave", { length: 40 }),
  nombre: text("nombre").notNull(),
  plazo: varchar("plazo", { length: 120 }),
  obligatoria: boolean("obligatoria").notNull().default(true),
  /** Oficina o actor que atiende la subetapa (se muestra al tesista); null = sin definir. */
  dependencia: text("dependencia"),
  /**
   * El sistema la cierra solo cuando el evento cumple su guarda (dictamen,
   * validación, documento…). Solo aplica a claves de `CLAVES_CIERRE_AUTOMATICO`.
   */
  cierreAutomatico: boolean("cierre_automatico").notNull().default(false),
});

export const catalogoDocsRequeridos = pgTable("catalogo_docs_requeridos", {
  id: uuid("id").primaryKey().defaultRandom(),
  etapa: varchar("etapa", { length: 8 }).notNull(),
  tipo: varchar("tipo", { length: 64 }).notNull().unique(),
  nombre: text("nombre").notNull(),
  obligatorio: boolean("obligatorio").notNull().default(true),
  /** Clave de la subetapa que exige el documento (guarda + carga del tesista, RN-06). */
  requeridoEn: varchar("requerido_en", { length: 40 }),
});

export type CatalogoEtapa = typeof catalogoEtapas.$inferSelect;
export type CatalogoSubetapa = typeof catalogoSubetapas.$inferSelect;
export type CatalogoDocRequerido = typeof catalogoDocsRequeridos.$inferSelect;
