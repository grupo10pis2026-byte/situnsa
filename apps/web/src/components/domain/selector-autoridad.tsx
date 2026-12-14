/**
 * Selección de una autoridad (presidente, asesor, secretario, co-asesor…) en
 * un modal con buscador, en lugar de un combobox: el padrón puede ser largo.
 * Guarda el mismo texto que el combobox anterior («GRADO NOMBRES APELLIDOS»
 * en mayúsculas), de modo que los datos ya registrados siguen coincidiendo.
 */

import { Check, Search, UserRound, X } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { type Autoridad, useAutoridades } from "../../api/autoridades.js";
import { cn } from "../../utils/cn.js";
import { Button } from "../ui/button.js";
import { Dialogo } from "../ui/dialog.js";
import { EmptyState } from "../ui/empty-state.js";
import { controlClase } from "../ui/field.js";

export type TipoAutoridad = "PRESIDENTE" | "SECRETARIO" | "ASESOR" | "CO_ASESOR" | "TODOS";

/** Tope de filas pintadas: con más coincidencias se pide afinar la búsqueda. */
const MAX_FILAS = 200;

/** Texto guardado en el expediente (mismo formato que el combobox anterior). */
export function textoAutoridad(a: Pick<Autoridad, "grado" | "nombres" | "apellidos">): string {
  return `${a.grado ? `${a.grado.trim()} ` : ""}${a.nombres.trim()} ${a.apellidos.trim()}`.toUpperCase();
}

/** Minúsculas sin tildes: «Pérez» coincide con «perez». */
function normalizar(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

export function SelectorAutoridad({
  label,
  tipo,
  opcional = false,
  value,
  onChange,
  id,
}: {
  label: string;
  tipo: TipoAutoridad;
  opcional?: boolean;
  value: string;
  onChange?: ((v: string) => void) | undefined;
  id?: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const [q, setQ] = useState("");
  const busqueda = useDeferredValue(q);
  const query = useAutoridades(tipo === "TODOS" ? { activo: "true" } : { tipo, activo: "true" });

  const opciones = useMemo(
    () =>
      (query.data ?? [])
        .map((a) => ({ a, texto: textoAutoridad(a) }))
        .sort((x, y) => x.texto.localeCompare(y.texto, "es")),
    [query.data],
  );
  const filtradas = useMemo(() => {
    const t = normalizar(busqueda);
    if (!t) return opciones;
    return opciones.filter(({ a, texto }) =>
      normalizar(`${texto} ${a.dni} ${a.email}`).includes(t),
    );
  }, [opciones, busqueda]);

  const actual = value.trim().toUpperCase();
  const registradoAntes =
    !query.isPending && actual !== "" && !opciones.some((o) => o.texto === actual);

  function elegir(texto: string): void {
    onChange?.(texto);
    setAbierto(false);
    setQ("");
  }

  return (
    <>
      <div className="flex items-center gap-1.5">
        <button
          id={id}
          type="button"
          disabled={!onChange}
          aria-haspopup="dialog"
          aria-label={`${label}: ${value || "sin seleccionar"}. Abrir lista`}
          onClick={() => setAbierto(true)}
          className={cn(
            controlClase,
            "flex h-9 min-w-0 flex-1 items-center justify-between gap-2 text-left",
          )}
        >
          <span className={cn("truncate", !value && "text-grafito-600")}>
            {value || `— Seleccionar ${label.toLowerCase()} —`}
          </span>
          <Search size={14} className="shrink-0 text-grafito-600" aria-hidden />
        </button>
        {opcional && value && onChange && (
          <Button
            type="button"
            tamano="sm"
            variante="fantasma"
            aria-label={`Quitar ${label.toLowerCase()}`}
            title="Quitar"
            onClick={() => onChange("")}
          >
            <X size={14} />
          </Button>
        )}
      </div>

      <Dialogo
        abierto={abierto}
        onAbierto={(v) => {
          setAbierto(v);
          if (!v) setQ("");
        }}
        titulo={`Seleccionar ${label.toLowerCase()}`}
        descripcion={
          query.isPending
            ? "Cargando padrón…"
            : `${opciones.length} registrado(s) activo(s). Busca por nombre, grado, DNI o correo.`
        }
        ancho="max-w-xl"
      >
        <div className="space-y-3">
          <div className="relative">
            <Search
              size={16}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-grafito-600"
              aria-hidden
            />
            <input
              // biome-ignore lint/a11y/noAutofocus: el modal existe para buscar; el foco va al buscador.
              autoFocus
              aria-label={`Buscar ${label.toLowerCase()}`}
              className={cn(controlClase, "h-10 pl-9")}
              placeholder="Buscar por nombre, grado, DNI o correo…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>

          {registradoAntes && (
            <p className="text-xs text-grafito-600">
              Valor actual: <strong className="text-navy-950">{value}</strong> (registrado
              anteriormente, no figura en el padrón activo).
            </p>
          )}

          {query.isError ? (
            <EmptyState titulo="No se pudo cargar el padrón" />
          ) : query.isPending ? null : filtradas.length === 0 ? (
            <EmptyState titulo="Sin coincidencias" />
          ) : (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {opcional && (
                <li>
                  <button
                    type="button"
                    onClick={() => elegir("")}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-grafito-600 hover:bg-slate-50"
                  >
                    — Ninguno —
                  </button>
                </li>
              )}
              {filtradas.slice(0, MAX_FILAS).map(({ a, texto }) => {
                const elegido = texto === actual;
                return (
                  <li key={a.id}>
                    <button
                      type="button"
                      aria-pressed={elegido}
                      onClick={() => elegir(texto)}
                      className={cn(
                        "flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-slate-50",
                        elegido && "bg-navy-950/[0.04]",
                      )}
                    >
                      <UserRound size={16} className="shrink-0 text-navy-700" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-navy-950">
                          {texto}
                        </span>
                        <span className="block truncate text-xs text-grafito-600">
                          DNI {a.dni} · {a.email}
                        </span>
                      </span>
                      {elegido && <Check size={16} className="shrink-0 text-emerald-700" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {filtradas.length > MAX_FILAS && (
            <p className="text-xs text-grafito-600">
              Se muestran {MAX_FILAS} de {filtradas.length}. Escribe más para afinar la búsqueda.
            </p>
          )}
        </div>
      </Dialogo>
    </>
  );
}
