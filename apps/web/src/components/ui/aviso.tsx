import { cva, type VariantProps } from "class-variance-authority";
import { AlertTriangle, CheckCircle2, ChevronDown, Info } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { cn } from "../../utils/cn.js";

const aviso = cva("flex items-start gap-2 rounded-lg border px-3 py-2 text-xs", {
  variants: {
    tono: {
      peligro: "border-red-200 bg-red-50 text-red-900 [&_svg]:text-red-600",
      aviso: "border-amber-300 bg-amber-50 text-amber-900 [&_svg]:text-amber-600",
      info: "border-indigo-200 bg-indigo-50/70 text-indigo-950 [&_svg]:text-indigo-600",
      exito: "border-emerald-300 bg-emerald-50 text-emerald-950 [&_svg]:text-emerald-600",
    },
  },
  defaultVariants: { tono: "info" },
});

type Props = VariantProps<typeof aviso> & {
  children: ReactNode;
  /** Lista opcional que se despliega bajo el texto (p. ej. campos pendientes). */
  detalle?: string[];
  icono?: ReactNode;
  className?: string;
  /** Acción o elemento adicional renderizado dentro de la sección colapsable */
  accion?: ReactNode;
  /** Si debe iniciar expandido cuando hay detalle (por defecto true) */
  abiertoPorDefecto?: boolean;
};

/**
 * Aviso de una línea dentro de tarjetas. Con `detalle`, la lista queda plegada
 * tras un disclosure accesible para no inflar la tarjeta.
 */
export function Aviso({
  tono,
  children,
  detalle,
  icono,
  className,
  accion,
  abiertoPorDefecto,
}: Props) {
  const tieneDetalle = !!detalle && detalle.length > 0;
  const [abierto, setAbierto] = useState(abiertoPorDefecto ?? tieneDetalle);
  const idDetalle = useId();
  const Icono = tono === "exito" ? CheckCircle2 : tono === "info" ? Info : AlertTriangle;

  return (
    <div className={cn(aviso({ tono }), className)}>
      <span className="mt-0.5 shrink-0">{icono ?? <Icono size={14} aria-hidden />}</span>
      <div className="min-w-0 flex-1">
        {tieneDetalle ? (
          <button
            type="button"
            className="flex w-full items-center justify-between gap-2 text-left font-semibold cursor-pointer"
            aria-expanded={abierto}
            aria-controls={idDetalle}
            onClick={() => setAbierto((v) => !v)}
          >
            <span>{children}</span>
            <ChevronDown
              size={14}
              aria-hidden
              className={cn("shrink-0 transition-transform", abierto && "rotate-180")}
            />
          </button>
        ) : (
          <span className="font-semibold">{children}</span>
        )}
        {tieneDetalle && abierto && (
          <div className="mt-1.5 space-y-2">
            <ul id={idDetalle} className="list-disc space-y-0.5 pl-4 font-normal">
              {detalle.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
            {accion && <div className="pt-1">{accion}</div>}
          </div>
        )}
      </div>
    </div>
  );
}

const avisoCompacto = cva(
  "inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap [&_svg]:shrink-0",
  {
    variants: {
      tono: {
        peligro: "border-red-200 bg-red-50 text-red-800 [&_svg]:text-red-600",
        aviso: "border-amber-300 bg-amber-50 text-amber-900 [&_svg]:text-amber-600",
        info: "border-indigo-200 bg-indigo-50/70 text-indigo-900 [&_svg]:text-indigo-600",
        exito: "border-emerald-300 bg-emerald-50 text-emerald-800 [&_svg]:text-emerald-600",
      },
      interactivo: { true: "cursor-pointer hover:brightness-95", false: "" },
    },
    defaultVariants: { tono: "info", interactivo: false },
  },
);

/**
 * Aviso de una palabra o dos («2 obs.», «3 campos») para filas y tablas densas.
 * El detalle completo va en `title`/Tooltip o en la acción que abre.
 */
export function AvisoCompacto({
  tono,
  children,
  onClick,
  className,
  etiquetaAccesible,
}: VariantProps<typeof avisoCompacto> & {
  children: ReactNode;
  onClick?: () => void;
  className?: string;
  /** Texto completo para lectores de pantalla cuando el visible es abreviado. */
  etiquetaAccesible?: string;
}) {
  const Icono = tono === "exito" ? CheckCircle2 : tono === "info" ? Info : AlertTriangle;
  const contenido = (
    <>
      <Icono size={12} aria-hidden />
      <span className="truncate">{children}</span>
    </>
  );
  return onClick ? (
    <button
      aria-label={etiquetaAccesible}
      className={cn(avisoCompacto({ tono, interactivo: true }), className)}
      onClick={onClick}
      type="button"
    >
      {contenido}
    </button>
  ) : (
    <span className={cn(avisoCompacto({ tono }), className)}>
      <Icono size={12} aria-hidden />
      <span aria-hidden={etiquetaAccesible ? true : undefined} className="truncate">
        {children}
      </span>
      {etiquetaAccesible && <span className="sr-only">{etiquetaAccesible}</span>}
    </span>
  );
}
