import type { EtiquetaFormatoDTO, FormatoDTO } from "@pis/contracts";
import { Tags } from "lucide-react";
import { useId, useState } from "react";
import { useConfigurarEtiquetas, useEtiquetasFormato } from "../../api/formatos.js";
import { Button } from "../ui/button.js";
import { Dialogo } from "../ui/dialog.js";
import { EmptyState } from "../ui/empty-state.js";
import { StatusBadge } from "../ui/status-badge.js";
import { useToast } from "../ui/toast.js";

/**
 * Etiquetas `<<CAMPO>>` de la plantilla vigente de un formato. La casilla de
 * cada una define cómo se imprime su dato: marcada, «Solo mayúsculas»; sin
 * marcar, «Mayúsculas y minúsculas». Rige para los documentos nuevos.
 */
export function DialogoEtiquetas({
  formato,
  descripcion,
  onCerrar,
}: {
  formato: FormatoDTO;
  descripcion: string;
  onCerrar: () => void;
}) {
  const consulta = useEtiquetasFormato(formato);
  const guardar = useConfigurarEtiquetas(formato);
  const avisar = useToast();
  const idBase = useId();
  // Solo lo que cambió la usuaria; el resto sale de lo guardado.
  const [cambios, setCambios] = useState<Record<string, boolean>>({});

  const etiquetas = consulta.data?.etiquetas ?? [];
  const configurable = consulta.data?.configurable ?? false;
  const marcada = (e: EtiquetaFormatoDTO) => cambios[e.clave] ?? e.mayusculas;
  const modificadas = etiquetas.filter((e) => marcada(e) !== e.mayusculas);

  function marcarTodas(mayusculas: boolean) {
    setCambios(Object.fromEntries(etiquetas.map((e) => [e.clave, mayusculas])));
  }

  async function enviar() {
    try {
      await guardar.mutateAsync({
        etiquetas: modificadas.map((e) => ({ clave: e.clave, mayusculas: marcada(e) })),
      });
      avisar(`Etiquetas de «${formato.nombre}» guardadas`);
      onCerrar();
    } catch (e) {
      avisar(e instanceof Error ? e.message : "No se pudo guardar las etiquetas", "error");
    }
  }

  return (
    <Dialogo
      abierto
      ancho="max-w-2xl"
      descripcion={descripcion}
      onAbierto={(v) => !v && onCerrar()}
      titulo={`Etiquetas: ${formato.nombre}`}
    >
      <div className="space-y-3">
        {consulta.isPending && <p className="text-sm text-grafito-600">Cargando…</p>}
        {consulta.isError && (
          <EmptyState
            descripcion={consulta.error.message}
            titulo="No se pudo cargar las etiquetas"
          />
        )}
        {consulta.data && etiquetas.length === 0 && (
          <EmptyState
            descripcion="La plantilla vigente no contiene campos <<ETIQUETA>>."
            icono={<Tags size={22} />}
            titulo="Sin etiquetas"
          />
        )}
        {etiquetas.length > 0 && (
          <>
            <p className="text-xs text-grafito-600">
              {configurable
                ? "Marque la casilla para que el dato salga solo en mayúsculas; sin marcar, sale en mayúsculas y minúsculas. Se aplica a los documentos que se generen desde ahora."
                : "Los formatos de Mesa de Partes se entregan en blanco: estas etiquetas no se rellenan y el postulante las verá tal cual."}
            </p>
            {configurable && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-grafito-600">
                  {etiquetas.length} etiqueta(s) · {etiquetas.filter(marcada).length} solo en
                  mayúsculas
                </p>
                <div className="flex gap-1.5">
                  <Button onClick={() => marcarTodas(true)} tamano="xs" variante="fantasma">
                    Todas en mayúsculas
                  </Button>
                  <Button onClick={() => marcarTodas(false)} tamano="xs" variante="fantasma">
                    Ninguna
                  </Button>
                </div>
              </div>
            )}
            <ul className="max-h-[50vh] divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
              {etiquetas.map((e, i) => {
                const id = `${idBase}-${i}`;
                const mayus = marcada(e);
                const ejemplo = mayus ? e.ejemploMayusculas : e.ejemplo;
                return (
                  <li key={e.clave}>
                    <label
                      className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-slate-50"
                      htmlFor={id}
                    >
                      <span className="min-w-0 flex-1">
                        <code className="font-semibold break-words text-navy-950">{`<<${e.clave}>>`}</code>
                        {!e.reconocida && (
                          <span className="ml-2">
                            <StatusBadge estado="PENDIENTE" etiqueta="No reconocida" />
                          </span>
                        )}
                        {configurable && ejemplo && (
                          <span className="block truncate text-xs text-grafito-600">
                            Ejemplo: {ejemplo}
                          </span>
                        )}
                      </span>
                      {configurable && (
                        <span className="flex shrink-0 items-center gap-2 text-xs text-grafito-600">
                          {mayus ? "Solo mayúsculas" : "Mayúsculas y minúsculas"}
                          <input
                            aria-label={`<<${e.clave}>> solo en mayúsculas`}
                            checked={mayus}
                            className="rounded border-slate-300 text-navy-800 focus:ring-navy-800"
                            id={id}
                            onChange={(ev) => {
                              const valor = ev.target.checked;
                              setCambios((c) => ({ ...c, [e.clave]: valor }));
                            }}
                            type="checkbox"
                          />
                        </span>
                      )}
                    </label>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <div className="flex justify-end gap-2">
          <Button onClick={onCerrar} variante="contorno">
            {configurable && etiquetas.length > 0 ? "Cancelar" : "Cerrar"}
          </Button>
          {configurable && etiquetas.length > 0 && (
            <Button
              disabled={modificadas.length === 0 || guardar.isPending}
              onClick={() => void enviar()}
            >
              {guardar.isPending ? "Guardando…" : "Guardar"}
            </Button>
          )}
        </div>
      </div>
    </Dialogo>
  );
}
