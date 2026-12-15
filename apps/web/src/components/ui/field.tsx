import { HelpCircle } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { cn } from "../../utils/cn.js";

const claseEtiqueta = "text-[11px] font-bold tracking-wider text-grafito-600 uppercase";

/**
 * Field: etiqueta + control + ayuda/error con espaciado coherente.
 * Estandariza los formularios (antes cada vista inventaba su label).
 *
 * `guia` agrega el icono de ayuda (como en `Dropzone`) que despliega una
 * consulta con enlaces o correos. Con guía la raíz deja de ser `<label>`
 * (un botón dentro capturaría el clic de la etiqueta): pasar `htmlFor` y el
 * mismo `id` en el control para conservar la asociación accesible.
 */
export function Field({
  etiqueta,
  htmlFor,
  ayuda,
  error,
  guia,
  children,
  className,
}: {
  etiqueta: string;
  htmlFor?: string;
  ayuda?: string | undefined;
  error?: string | undefined;
  guia?: ReactNode | undefined;
  children: ReactNode;
  className?: string;
}) {
  const idGuia = useId();
  const [guiaAbierta, setGuiaAbierta] = useState(false);

  const pie = error ? (
    <span className="mt-1 block text-xs font-medium text-red-700">{error}</span>
  ) : ayuda ? (
    <span className="mt-1 block text-xs text-grafito-600">{ayuda}</span>
  ) : null;

  if (!guia) {
    return (
      <label className={cn("block", className)} htmlFor={htmlFor}>
        <span className={cn("mb-1 block", claseEtiqueta)}>{etiqueta}</span>
        {children}
        {pie}
      </label>
    );
  }

  return (
    <div className={cn("block", className)}>
      <div className="mb-1 flex items-center gap-1.5">
        <label className={claseEtiqueta} htmlFor={htmlFor}>
          {etiqueta}
        </label>
        <button
          aria-controls={idGuia}
          aria-expanded={guiaAbierta}
          aria-label={`Ayuda: ${etiqueta}`}
          className="rounded p-0.5 text-slate-400 transition-colors hover:text-navy-950"
          onClick={() => setGuiaAbierta((v) => !v)}
          title="Ver ayuda"
          type="button"
        >
          <HelpCircle size={14} />
        </button>
      </div>
      {guiaAbierta ? (
        <div
          className="mb-1.5 space-y-1.5 rounded-lg bg-slate-50 p-3 text-xs text-slate-700"
          id={idGuia}
        >
          {guia}
        </div>
      ) : null}
      {children}
      {pie}
    </div>
  );
}

/**
 * ReadonlyField: dato de solo lectura con apariencia de dato (no de input).
 * Corrige la confusión lectura/edición del formulario de Datos.
 */
export function ReadonlyField({
  etiqueta,
  valor,
  className,
}: {
  etiqueta: string;
  valor: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <p className="mb-1 text-[11px] font-bold tracking-wider text-grafito-600 uppercase">
        {etiqueta}
      </p>
      <p className="rounded-lg bg-slate-100/70 px-3 py-2 text-sm text-grafito-900">{valor}</p>
    </div>
  );
}

/** Estilo compartido de controles editables (input/select/textarea). */
export const controlClase =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-card transition-colors placeholder:text-slate-400 hover:border-slate-400 focus:border-navy-800 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-grafito-600";
