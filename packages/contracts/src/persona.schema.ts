import { z } from "zod";

/** Apellido paterno; si es compuesto va entero aquí («Ponce de León»). */
export const ApellidoPaternoSchema = z
  .string()
  .trim()
  .min(2, "Apellido paterno mínimo 2 caracteres")
  .max(160);

/** Apellido materno: vacío si la persona registra un solo apellido. */
export const ApellidoMaternoSchema = z.string().trim().max(160);

/** Grado de una autoridad («Dr.», «Mg.»): obligatorio, se imprime en los documentos. */
export const GradoAutoridadSchema = z.string().trim().min(1, "Seleccione el grado").max(16);

/** Apellidos en las respuestas: por separado y unidos (este último, calculado). */
export const ApellidosDTO = {
  apellidoPaterno: z.string(),
  apellidoMaterno: z.string(),
  apellidos: z.string(),
};
