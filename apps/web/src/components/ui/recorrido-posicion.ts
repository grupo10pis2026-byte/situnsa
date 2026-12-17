/** Rectángulo en coordenadas de la ventana (como `getBoundingClientRect`). */
export interface Caja {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface Tamano {
  ancho: number;
  alto: number;
}

export type Lado = "derecha" | "abajo" | "arriba" | "centro";

/** Separación mínima con los bordes de la ventana. */
const BORDE = 8;

function acotar(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(v, Math.max(min, max)));
}

/**
 * Dónde colocar la tarjeta de un paso del recorrido respecto del elemento
 * resaltado: a la derecha (menú lateral), si no cabe debajo, si no encima y,
 * en último caso (o sin elemento), centrada. Siempre dentro de la ventana.
 */
export function posicionTarjeta(
  ancla: Caja | null,
  vista: Tamano,
  tarjeta: Tamano,
  margen = 12,
): { top: number; left: number; lado: Lado } {
  const centro = {
    top: acotar((vista.alto - tarjeta.alto) / 2, BORDE, vista.alto - tarjeta.alto - BORDE),
    left: acotar((vista.ancho - tarjeta.ancho) / 2, BORDE, vista.ancho - tarjeta.ancho - BORDE),
    lado: "centro" as const,
  };
  if (!ancla) return centro;

  const derecha = ancla.left + ancla.width + margen;
  if (derecha + tarjeta.ancho <= vista.ancho - BORDE) {
    return {
      top: acotar(ancla.top, BORDE, vista.alto - tarjeta.alto - BORDE),
      left: derecha,
      lado: "derecha",
    };
  }
  const left = acotar(ancla.left, BORDE, vista.ancho - tarjeta.ancho - BORDE);
  const abajo = ancla.top + ancla.height + margen;
  if (abajo + tarjeta.alto <= vista.alto - BORDE) return { top: abajo, left, lado: "abajo" };
  const arriba = ancla.top - margen - tarjeta.alto;
  if (arriba >= BORDE) return { top: arriba, left, lado: "arriba" };
  return centro;
}
