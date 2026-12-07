import type { HTMLAttributes, ReactNode, TdHTMLAttributes } from "react";
import { cn } from "../../utils/cn.js";

/**
 * Tabla densa (filas de ~36 px, texto xs) para listados largos donde cada fila
 * es un componente con estado propio. A diferencia de DataTable, el cuerpo se
 * compone con <FilaCompacta>/<CeldaCompacta> en vez de columnas declarativas.
 */
export function TablaCompacta({
  encabezados,
  children,
  className,
}: {
  encabezados: ReadonlyArray<{ texto: string; clase?: string }>;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "overflow-x-auto rounded-xl border border-slate-200/80 bg-white shadow-card",
        className,
      )}
    >
      <table className="w-full min-w-[640px] border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-grafito-600">
            {encabezados.map((e) => (
              <th
                className={cn(
                  "px-3 py-2 text-[10.5px] font-bold tracking-wider whitespace-nowrap uppercase",
                  e.clase,
                )}
                key={e.texto}
                scope="col"
              >
                {e.texto}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function FilaCompacta({ className, ...rest }: HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={cn(
        "border-t border-slate-200/70 transition-colors first:border-t-0 hover:bg-navy-950/[0.025]",
        className,
      )}
      {...rest}
    />
  );
}

export function CeldaCompacta({ className, ...rest }: TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn("px-3 py-1 align-middle", className)} {...rest} />;
}
