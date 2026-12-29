import { useEffect } from "react";

/** Título del sitio en la pestaña y en los buscadores (igual que en index.html). */
export const TITULO_SITIO = "Segunda Especialidad FIPS – UNSA | Trámites de titulación";

/** Título propio de una página pública; al salir vuelve el del sitio. */
export function useTituloPagina(titulo: string): void {
  useEffect(() => {
    document.title = `${titulo} | Segunda Especialidad FIPS – UNSA`;
    return () => {
      document.title = TITULO_SITIO;
    };
  }, [titulo]);
}
