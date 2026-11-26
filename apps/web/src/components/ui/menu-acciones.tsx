import * as Menu from "@radix-ui/react-dropdown-menu";
import { MoreHorizontal } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../../utils/cn.js";

export interface ItemMenuAcciones {
  clave: string;
  etiqueta: string;
  icono?: ReactNode;
  onSelect: () => void;
  deshabilitado?: boolean;
  /** Texto breve bajo la etiqueta (p. ej. por qué está deshabilitado). */
  ayuda?: string;
}

/**
 * Menú «⋯» de acciones secundarias (Radix: teclado, foco y ARIA).
 * Para filas y tablas densas: la acción principal queda visible y el resto aquí.
 */
export function MenuAcciones({
  etiqueta,
  items,
  className,
}: {
  /** Nombre accesible del disparador (p. ej. "Más acciones de Anexo 17"). */
  etiqueta: string;
  items: ItemMenuAcciones[];
  className?: string;
}) {
  if (items.length === 0) return null;
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger asChild>
        <button
          aria-label={etiqueta}
          className={cn(
            "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-navy-800 outline-none transition-colors hover:bg-navy-950/5 focus-visible:ring-2 focus-visible:ring-navy-800 data-[state=open]:bg-navy-950/10",
            className,
          )}
          title="Más acciones"
          type="button"
        >
          <MoreHorizontal size={16} aria-hidden />
        </button>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align="end"
          className="z-50 min-w-52 rounded-lg border border-slate-200 bg-white p-1 shadow-elevado"
          sideOffset={4}
        >
          {items.map((it) => (
            <Menu.Item
              className="flex cursor-pointer select-none items-start gap-2 rounded-md px-2.5 py-1.5 text-xs font-semibold text-grafito-900 outline-none data-[disabled]:cursor-not-allowed data-[highlighted]:bg-navy-950/5 data-[disabled]:opacity-50 [&_svg]:mt-0.5 [&_svg]:shrink-0 [&_svg]:text-navy-700"
              disabled={it.deshabilitado ?? false}
              key={it.clave}
              onSelect={it.onSelect}
            >
              {it.icono}
              <span className="min-w-0">
                <span className="block">{it.etiqueta}</span>
                {it.ayuda && <span className="block font-normal text-grafito-600">{it.ayuda}</span>}
              </span>
            </Menu.Item>
          ))}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
