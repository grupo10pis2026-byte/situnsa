import { compareSync, hashSync } from "bcryptjs";

/** Coste bcrypt 12 (S-FIPS SEGURIDAD.md). */
const COSTE = 12;

export function hashearClave(clave: string): string {
  return hashSync(clave, COSTE);
}

/** Solo para specs (rápido); producción siempre usa `hashearClave`. */
export function hashearClaveTest(clave: string): string {
  return hashSync(clave, 4);
}

/**
 * Resumen de una clave aleatoria descartada. Se compara contra él cuando no hay
 * cuenta o no tiene clave, para que la respuesta tarde lo mismo.
 */
export const HASH_SENUELO = "$2b$12$xcnVWeV7eRtKky57IpjXYeULdjxMkVvdIzr5SS3jjMOqPj1NFSBoW";

export function verificarClave(clave: string, hash: string): boolean {
  try {
    return compareSync(clave, hash);
  } catch {
    return false;
  }
}
