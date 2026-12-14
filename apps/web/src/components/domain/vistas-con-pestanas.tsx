/**
 * Página que reúne varias páginas completas como pestañas (p. ej. Autoridades).
 * Cada página conserva su propio encabezado y acciones: el AppShell interno no
 * se duplica (ver `DentroDeShell`). La pestaña elegida vive en `?vista=`, así
 * los enlaces y el botón «atrás» abren la misma pestaña.
 */

import { type ReactNode, useState } from "react";
import { parametroInicial } from "../../utils/parametro-url.js";
import { AppShell } from "../layout/app-shell.js";
import { Tab, TabPanel, Tabs, TabsLista } from "../ui/tabs.js";

export interface VistaPestana {
  valor: string;
  etiqueta: string;
  contenido: () => ReactNode;
}

export function VistasConPestanas({
  activo,
  vistas,
}: {
  /** Ruta del menú que queda resaltada. */
  activo: string;
  vistas: readonly VistaPestana[];
}) {
  const [vista, setVista] = useState(() => {
    const v = parametroInicial("vista");
    return vistas.some((x) => x.valor === v) ? v : (vistas[0]?.valor ?? "");
  });

  function cambiar(v: string): void {
    setVista(v);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("vista", v);
      window.history.replaceState(window.history.state, "", url);
    } catch {
      // Sin History API: la pestaña igual cambia.
    }
  }

  return (
    <AppShell activo={activo}>
      <Tabs value={vista} onValueChange={cambiar}>
        <TabsLista>
          {vistas.map((x) => (
            <Tab key={x.valor} value={x.valor}>
              {x.etiqueta}
            </Tab>
          ))}
        </TabsLista>
        {/* Radix monta solo la pestaña visible: cada página trae sus propias consultas. */}
        {vistas.map((x) => (
          <TabPanel key={x.valor} value={x.valor} className="space-y-4">
            {x.contenido()}
          </TabPanel>
        ))}
      </Tabs>
    </AppShell>
  );
}
