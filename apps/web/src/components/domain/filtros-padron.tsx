/** Buscador y filtro por estado, iguales en todos los padrones de Autoridades. */
import { Search } from "lucide-react";
import { useState } from "react";
import { coincide } from "../../utils/buscar-texto.js";
import { cn } from "../../utils/cn.js";
import { ControlSegmentado } from "../ui/control-segmentado.js";
import { controlClase } from "../ui/field.js";

type Estado = "TODOS" | "ACTIVOS" | "INACTIVOS";

export function useFiltroPadron<T extends { activo: boolean }>(
  todos: readonly T[],
  campos: (fila: T) => ReadonlyArray<string | null | undefined>,
) {
  const [q, setQ] = useState("");
  const [estado, setEstado] = useState<Estado>("TODOS");
  const filas = todos.filter(
    (f) => (estado === "TODOS" || f.activo === (estado === "ACTIVOS")) && coincide(q, ...campos(f)),
  );
  return { filas, total: todos.length, q, setQ, estado, setEstado };
}

export function FiltrosPadron({
  filtro,
  etiqueta,
  placeholder,
}: {
  filtro: ReturnType<typeof useFiltroPadron>;
  /** Nombre accesible del buscador («Buscar presidente»). */
  etiqueta: string;
  placeholder: string;
}) {
  const { filas, total, q, setQ, estado, setEstado } = filtro;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="relative w-full max-w-md">
        <Search
          size={16}
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-grafito-600"
          aria-hidden
        />
        <input
          aria-label={etiqueta}
          className={cn(controlClase, "h-10 pl-9")}
          placeholder={placeholder}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <ControlSegmentado
        etiqueta="Filtrar por estado"
        valor={estado}
        onCambio={setEstado}
        opciones={[
          { valor: "TODOS", etiqueta: "Todos" },
          { valor: "ACTIVOS", etiqueta: "Activos" },
          { valor: "INACTIVOS", etiqueta: "Inactivos" },
        ]}
      />
      {filas.length !== total && (
        <output className="text-xs text-grafito-600">
          {filas.length} de {total}
        </output>
      )}
    </div>
  );
}
