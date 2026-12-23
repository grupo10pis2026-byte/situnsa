/** Minúsculas y sin tildes: «Pérez» coincide con «perez». */
export function normalizarBusqueda(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

/** ¿Están todas las palabras buscadas, en cualquier orden? «perez juan» halla a «Juan Pérez». */
export function coincide(
  busqueda: string,
  ...campos: ReadonlyArray<string | null | undefined>
): boolean {
  const texto = normalizarBusqueda(campos.filter(Boolean).join(" "));
  return normalizarBusqueda(busqueda)
    .split(/\s+/)
    .every((palabra) => texto.includes(palabra));
}
