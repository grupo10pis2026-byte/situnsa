/**
 * Si el tutorial ya se vio: preferencia de interfaz en este navegador, por
 * usuario (DNI). Subir VERSION_TUTORIAL vuelve a mostrarlo a todos tras un
 * cambio importante del menú.
 */
export const VERSION_TUTORIAL = 1;

export type Almacen = Pick<Storage, "getItem" | "setItem">;

export function claveTutorial(dni: string): string {
  return `pis-tutorial-visto:v${VERSION_TUTORIAL}:${dni}`;
}

/** Sin almacenamiento disponible se da por visto: mejor no verlo que verlo siempre. */
export function tutorialVisto(dni: string, almacen: Almacen | null): boolean {
  try {
    return !almacen || almacen.getItem(claveTutorial(dni)) === "1";
  } catch {
    return true;
  }
}

export function marcarTutorialVisto(dni: string, almacen: Almacen | null): void {
  try {
    almacen?.setItem(claveTutorial(dni), "1");
  } catch {
    // Sin almacenamiento: volverá a ofrecerse en el próximo acceso.
  }
}

/**
 * Apertura automática en el primer acceso: solo la administración, solo si no
 * lo vio y nunca en navegadores automatizados (Playwright: el tour taparía la
 * página en las pruebas E2E).
 */
export function abrirAlEntrar(o: { esAdmin: boolean; visto: boolean; automatizado: boolean }) {
  return o.esAdmin && !o.visto && !o.automatizado;
}

export function almacenNavegador(): Almacen | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
