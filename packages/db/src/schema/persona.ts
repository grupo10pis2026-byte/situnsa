import { sql } from "drizzle-orm";
import { text } from "drizzle-orm/pg-core";

/**
 * Apellidos de una persona, guardados por separado. Un apellido compuesto va
 * entero en el paterno («Ponce de León»). `apellidos` lo calcula Postgres a
 * partir de ambos: sirve para listar, buscar y ordenar, y no se puede escribir.
 */
export const columnasApellidos = () => ({
  apellidoPaterno: text("apellido_paterno").notNull(),
  /** Vacío si la persona registra un solo apellido. */
  apellidoMaterno: text("apellido_materno").notNull().default(""),
  apellidos: text("apellidos")
    .notNull()
    .generatedAlwaysAs(sql`btrim(apellido_paterno || ' ' || apellido_materno)`),
});
