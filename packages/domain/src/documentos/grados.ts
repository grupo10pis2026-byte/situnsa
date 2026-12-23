/**
 * Grados y títulos académicos de las autoridades: cómo se escriben y cómo se
 * separan del nombre para las etiquetas <<GRADO …>>. El expediente guarda la
 * autoridad como texto («DR. LUIS SOTO VERA»), con el grado delante. Puro.
 */

/** Grados que se ofrecen en la gestión de autoridades. */
export const GRADOS_ACADEMICOS = [
  "Dr.",
  "Dra.",
  "Mg.",
  "MSc.",
  "Ph.D.",
  "Ing.",
  "Lic.",
  "Abg.",
  "Arq.",
  "Bach.",
] as const;

/** Escrituras reconocidas (en minúsculas y sin punto final) → forma canónica. */
const CANONICOS: ReadonlyMap<string, string> = new Map([
  ...GRADOS_ACADEMICOS.map((g) => [g.toLowerCase().replace(/\.$/, ""), g] as const),
  ["phd", "Ph.D."],
  ["m.sc", "MSc."],
  ["mgtr", "Mgtr."],
  ["prof", "Prof."],
]);

/** «DR.», «dr» → «Dr.»; `null` si el texto no es un grado conocido. */
export function gradoCanonico(texto: string): string | null {
  return CANONICOS.get(texto.trim().toLowerCase().replace(/\.$/, "")) ?? null;
}

/** Grado tal como se guarda: canónico si se reconoce, si no el texto escrito. */
export function normalizarGrado(texto: string | null | undefined): string | null {
  const limpio = (texto ?? "").trim().replace(/\s+/g, " ");
  return limpio ? (gradoCanonico(limpio) ?? limpio) : null;
}

/** «Dr. Luis Soto» → grado «Dr.» y nombre «Luis Soto» (admite varios grados seguidos). */
export function separarGrado(texto: string): { readonly grado: string; readonly nombre: string } {
  const palabras = texto.trim().split(/\s+/).filter(Boolean);
  const grados: string[] = [];
  for (const p of palabras) {
    const g = gradoCanonico(p);
    if (!g || grados.length === palabras.length - 1) break;
    grados.push(g);
  }
  return { grado: grados.join(" "), nombre: palabras.slice(grados.length).join(" ") };
}
