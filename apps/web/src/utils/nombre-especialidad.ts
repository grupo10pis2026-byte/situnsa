/**
 * Nombre corto de una segunda especialidad para leerlo en una lista. El
 * catálogo lo guarda en mayúsculas y con el prefijo, como va en los documentos.
 */
export function nombreEspecialidad(nombre: string): string {
  const corto = nombre.trim().replace(/^segunda especialidad (de|en) /i, "");
  // Si la administración ya lo escribió con minúsculas, se respeta.
  const texto = corto === corto.toUpperCase() ? corto.toLowerCase() : corto;
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
