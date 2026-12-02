import { integer, pgEnum, pgTable, timestamp, unique, uuid, varchar } from "drizzle-orm/pg-core";
import { expedientes } from "./expedientes.js";
import { usuarios } from "./usuarios.js";

/** Origen del miembro: documento cargado (`documentos`) o formato generado (`documentos_generados`). */
export const fuenteDocumentoGrupoEnum = pgEnum("fuente_documento_grupo", ["CARGADO", "GENERADO"]);

/**
 * Grupos de documentos de un expediente (nombre libre, único por expediente
 * sin distinguir mayúsculas ni tildes vía `nombre_clave`). Se descargan como ZIP.
 */
export const gruposDocumentos = pgTable(
  "grupos_documentos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    expedienteId: uuid("expediente_id")
      .notNull()
      .references(() => expedientes.id, { onDelete: "cascade" }),
    nombre: varchar("nombre", { length: 120 }).notNull(),
    nombreClave: varchar("nombre_clave", { length: 120 }).notNull(),
    creadoPor: uuid("creado_por").references(() => usuarios.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [unique("grupos_documentos_expediente_nombre").on(t.expedienteId, t.nombreClave)],
);

/**
 * Miembros del grupo por fuente + tipo (no por versión): la descarga resuelve
 * la versión vigente del documento en ese momento.
 */
export const gruposDocumentosItems = pgTable(
  "grupos_documentos_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    grupoId: uuid("grupo_id")
      .notNull()
      .references(() => gruposDocumentos.id, { onDelete: "cascade" }),
    fuente: fuenteDocumentoGrupoEnum("fuente").notNull(),
    tipo: varchar("tipo", { length: 64 }).notNull(),
    orden: integer("orden").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  // La restricción única empieza por grupo_id: también sirve de índice de búsqueda.
  (t) => [unique("grupos_documentos_items_grupo_fuente_tipo").on(t.grupoId, t.fuente, t.tipo)],
);

export type GrupoDocumentos = typeof gruposDocumentos.$inferSelect;
export type GrupoDocumentosItem = typeof gruposDocumentosItems.$inferSelect;
