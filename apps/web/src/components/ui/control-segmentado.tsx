import type { ReactNode } from "react";
import { cn } from "../../utils/cn.js";

export interface OpcionSegmentada<T extends string> {
  valor: T;
  etiqueta: string;
  icono?: ReactNode;
}

/**
 * Control segmentado (grupo de botones con `aria-pressed`) para alternar
 * vistas de una misma información: tarjetas, filas, tabla…
 */
export function ControlSegmentado<T extends string>({
  etiqueta,
  opciones,
  valor,
  onCambio,
  className,
}: {
  /** Nombre accesible del grupo. */
  etiqueta: string;
  opciones: ReadonlyArray<OpcionSegmentada<T>>;
  valor: T;
  onCambio: (v: T) => void;
  className?: string;
}) {
  return (
    <fieldset
      aria-label={etiqueta}
      className={cn(
        "inline-flex items-center gap-0.5 rounded-lg border border-slate-300 bg-slate-100 p-0.5",
        className,
      )}
    >
      {opciones.map((o) => {
        const activo = o.valor === valor;
        return (
          <button
            aria-pressed={activo}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-navy-800 [&_svg]:shrink-0",
              activo
                ? "bg-white text-navy-950 shadow-card"
                : "text-grafito-600 hover:text-navy-950",
            )}
            key={o.valor}
            onClick={() => onCambio(o.valor)}
            type="button"
          >
            {o.icono}
            {o.etiqueta}
          </button>
        );
      })}
    </fieldset>
  );
}
