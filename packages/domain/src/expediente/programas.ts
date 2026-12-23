/**
 * Programas de segunda especialidad (RN-L04/L14). El catálogo vigente vive en
 * la tabla `programas` y lo gestiona la administración; aquí solo están las
 * reglas puras de escritura y de duplicidad.
 */

/** Nombre tal como se guarda e imprime: sin espacios sobrantes y en MAYÚSCULAS. */
export function normalizarNombrePrograma(nombre: string): string {
  return nombre.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleUpperCase("es");
}

/** Código corto del programa (p. ej. `SIS`): sin espacios y en mayúsculas. */
export function normalizarCodigoPrograma(codigo: string): string {
  return codigo.trim().toUpperCase();
}

/**
 * Clave lógica (RN-L14): dos nombres que solo difieren en tildes, mayúsculas,
 * espacios o puntuación son el mismo programa.
 */
export function clavePrograma(nombre: string): string {
  return nombre
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}
