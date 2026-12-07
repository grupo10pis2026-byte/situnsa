import * as Menu from "@radix-ui/react-dropdown-menu";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { type BotonProps, Button } from "./button.js";

/**
 * Botón dividido: acción principal + flecha que despliega alternativas
 * (Radix: teclado, foco y ARIA).
 */
export function BotonDividido({
  children,
  etiqueta,
  etiquetaMenu,
  items,
  onClick,
  deshabilitado = false,
  variante,
}: {
  children: ReactNode;
  /** Nombre accesible de la acción principal (si el contenido es solo un icono). */
  etiqueta?: string;
  /** Nombre accesible de la flecha. */
  etiquetaMenu: string;
  items: Array<{ clave: string; etiqueta: string; icono?: ReactNode; onSelect: () => void }>;
  onClick: () => void;
  deshabilitado?: boolean;
  variante?: BotonProps["variante"];
}) {
  return (
    <span className="inline-flex">
      <Button
        aria-label={etiqueta}
        className="rounded-r-none"
        disabled={deshabilitado}
        onClick={onClick}
        tamano="sm"
        type="button"
        variante={variante}
      >
        {children}
      </Button>
      <Menu.Root modal={false}>
        <Menu.Trigger asChild>
          <Button
            aria-label={etiquetaMenu}
            className="-ml-px rounded-l-none border-l border-l-white/30 px-1.5"
            disabled={deshabilitado}
            tamano="sm"
            type="button"
            variante={variante}
          >
            <ChevronDown size={14} aria-hidden />
          </Button>
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content
            align="end"
            className="z-50 max-h-72 min-w-52 max-w-80 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-elevado"
            sideOffset={4}
          >
            {items.map((it) => (
              <Menu.Item
                className="flex cursor-pointer select-none items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-semibold text-grafito-900 outline-none data-[highlighted]:bg-navy-950/5 [&_svg]:shrink-0 [&_svg]:text-navy-700"
                key={it.clave}
                onSelect={it.onSelect}
              >
                {it.icono}
                <span className="min-w-0 truncate" title={it.etiqueta}>
                  {it.etiqueta}
                </span>
              </Menu.Item>
            ))}
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
    </span>
  );
}
