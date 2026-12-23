import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { expedientes } from "./expedientes.js";
import { columnasApellidos } from "./persona.js";
import { usuarios } from "./usuarios.js";

/**
 * Cierre del trámite (Oleada D, RF-04…RF-07):
 * jurados (catálogo, pueden ser externos), designaciones por expediente con
 * dictamen, sustentación programada + acta, y validaciones institucionales
 * (una fila por instancia: OTI, repositorio, secretaría… SUNEDU).
 */

export const jurados = pgTable("jurados", {
  id: uuid("id").primaryKey().defaultRandom(),
  dni: varchar("dni", { length: 8 }).notNull().unique(),
  nombres: text("nombres").notNull(),
  ...columnasApellidos(),
  grado: varchar("grado", { length: 16 }),
  email: varchar("email", { length: 255 }),
  telefono: varchar("telefono", { length: 20 }),
  /** Línea de investigación / especialidad (informativa, para el padrón). */
  especialidad: text("especialidad"),
  /** Solo los activos entran al sorteo. */
  activo: boolean("activo").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const juradosExpediente = pgTable("jurados_expediente", {
  id: uuid("id").primaryKey().defaultRandom(),
  juradoId: uuid("jurado_id")
    .notNull()
    .references(() => jurados.id),
  expedienteId: uuid("expediente_id")
    .notNull()
    .references(() => expedientes.id),
  /** TERNA = revisión del plan (E1); JURADO = jurado sorteado (E3–E4). */
  instancia: varchar("instancia", { length: 8 }).notNull().default("JURADO"),
  rol: varchar("rol", { length: 16 }).notNull().default("VOCAL"),
  dictamen: varchar("dictamen", { length: 16 }).notNull().default("PENDIENTE"),
  comentario: text("comentario"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/** Persona tal como quedó registrada en el acto (copia, no referencia viva). */
export interface PersonaSorteo {
  juradoId: string;
  dni: string;
  nombre: string;
}

/**
 * Sorteo de jurados (RF-04, RN-04.1). Solo inserción: guarda la copia del
 * padrón elegible (orden canónico por DNI), los excluidos con motivo, la
 * semilla y el resultado, de modo que el sorteo se puede reproducir y
 * verificar. Anular no borra: marca `estado = ANULADO` con motivo.
 */
export const sorteosJurado = pgTable(
  "sorteos_jurado",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    expedienteId: uuid("expediente_id")
      .notNull()
      .references(() => expedientes.id),
    /** COMPLETO (3 titulares + suplente) | REEMPLAZO (una vacante). */
    tipo: varchar("tipo", { length: 16 }).notNull(),
    /** VIGENTE | ANULADO */
    estado: varchar("estado", { length: 16 }).notNull().default("VIGENTE"),
    /** Semilla hex de 32 bytes: con `elegibles` reproduce el resultado. */
    semilla: varchar("semilla", { length: 64 }).notNull(),
    opciones: jsonb("opciones")
      .$type<{ excluirTerna: boolean; topeCarga: number | null; excluir?: string[] }>()
      .notNull(),
    elegibles: jsonb("elegibles").$type<PersonaSorteo[]>().notNull(),
    excluidos: jsonb("excluidos").$type<Array<PersonaSorteo & { motivo: string }>>().notNull(),
    resultado: jsonb("resultado")
      .$type<Array<PersonaSorteo & { rol: string; orden: number }>>()
      .notNull(),
    /** Acto público: PRESENCIAL | VIRTUAL (virtual exige justificación). */
    modalidadActo: varchar("modalidad_acto", { length: 16 }).notNull(),
    asistenciaTesista: boolean("asistencia_tesista").notNull(),
    justificacion: text("justificacion"),
    grabacionUrl: text("grabacion_url"),
    /** Motivo del reemplazo (jurado que se excusa, etc.). */
    motivo: text("motivo"),
    sorteadoPor: uuid("sorteado_por").references(() => usuarios.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    anuladoMotivo: text("anulado_motivo"),
    anuladoPor: uuid("anulado_por").references(() => usuarios.id),
    anuladoAt: timestamp("anulado_at", { withTimezone: true }),
  },
  (t) => [index("sorteos_jurado_expediente_idx").on(t.expedienteId, t.createdAt)],
);

export const sustentaciones = pgTable("sustentaciones", {
  id: uuid("id").primaryKey().defaultRandom(),
  expedienteId: uuid("expediente_id")
    .notNull()
    .references(() => expedientes.id)
    .unique(),
  fecha: varchar("fecha", { length: 32 }).notNull(),
  hora: varchar("hora", { length: 16 }).notNull(),
  lugar: text("lugar").notNull(),
  modalidad: varchar("modalidad", { length: 16 }).notNull().default("PRESENCIAL"),
  actaVeredicto: varchar("acta_veredicto", { length: 16 }),
  actaFecha: timestamp("acta_fecha", { withTimezone: true }),
});

/**
 * Rangos de fechas propuestos por el alumno para sustentar (HU-0038, RN-05.1).
 * Solo inserción: la propuesta vigente es la más reciente; las anteriores
 * quedan como historial de la renegociación (RN-05.2).
 */
export const propuestasSustentacion = pgTable(
  "propuestas_sustentacion",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    expedienteId: uuid("expediente_id")
      .notNull()
      .references(() => expedientes.id),
    desde: date("desde", { mode: "string" }).notNull(),
    hasta: date("hasta", { mode: "string" }).notNull(),
    comentario: text("comentario"),
    propuestaPor: uuid("propuesta_por").references(() => usuarios.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("propuestas_sustentacion_expediente_idx").on(t.expedienteId, t.createdAt),
    check("propuestas_sustentacion_rango", sql`${t.hasta} > ${t.desde}`),
  ],
);

export const validacionesInstitucionales = pgTable("validaciones_institucionales", {
  id: uuid("id").primaryKey().defaultRandom(),
  expedienteId: uuid("expediente_id")
    .notNull()
    .references(() => expedientes.id),
  instancia: varchar("instancia", { length: 32 }).notNull(),
  estado: varchar("estado", { length: 16 }).notNull().default("PENDIENTE"),
  /** % de similitud Turnitin (solo OTI_SIMILITUD, HU-0041/0042). */
  porcentaje: integer("porcentaje"),
  detalle: text("detalle"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type Jurado = typeof jurados.$inferSelect;
export type JuradoExpediente = typeof juradosExpediente.$inferSelect;
export type SorteoJurado = typeof sorteosJurado.$inferSelect;
export type Sustentacion = typeof sustentaciones.$inferSelect;
export type PropuestaSustentacion = typeof propuestasSustentacion.$inferSelect;
export type ValidacionInstitucional = typeof validacionesInstitucionales.$inferSelect;
