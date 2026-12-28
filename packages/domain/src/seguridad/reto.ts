/**
 * Prueba de trabajo del formulario público. Puro e isomórfico: lo usan el
 * navegador (que busca la solución) y la API (que la comprueba).
 */

/** ¿El resumen empieza por al menos `dificultad` bits en cero? */
export function cumpleDificultad(resumen: Uint8Array, dificultad: number): boolean {
  let restantes = dificultad;
  for (const byte of resumen) {
    if (restantes <= 0) return true;
    if (restantes < 8) return byte >> (8 - restantes) === 0;
    if (byte !== 0) return false;
    restantes -= 8;
  }
  return restantes <= 0;
}

/** Texto que se resume en cada intento. */
export function textoReto(reto: string, solucion: number): string {
  return `${reto}:${solucion}`;
}
