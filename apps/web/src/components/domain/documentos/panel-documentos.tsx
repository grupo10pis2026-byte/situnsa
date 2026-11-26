/**
 * Presentación «Panel»: lista mínima (nombre, aviso y estado) y un panel
 * lateral con el detalle y TODAS las acciones del documento seleccionado.
 *
 * Un solo panel sirve a varias secciones (requisitos + institucionales): la
 * selección vive en <PanelDocumentos> y cada documento, que conserva su propio
 * estado y diálogos, dibuja su detalle en el panel con un portal.
 */

import { MousePointerClick, PenTool, X } from "lucide-react";
import { createContext, type ReactNode, useContext, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "../../../utils/cn.js";
import { Aviso } from "../../ui/aviso.js";
import { Button } from "../../ui/button.js";
import { Card } from "../../ui/card.js";
import { StatusBadge } from "../../ui/status-badge.js";
import {
  type AccionesDocumento,
  accionesOrdenadas,
  accionPrincipal,
  type DocumentoVista,
  etiquetaAccion,
} from "./documento-reglas.js";
import {
  ICONOS,
  IndicadorAviso,
  MENSAJE_CARGA_BLOQUEADA,
  NombreDocumento,
} from "./documento-vistas.js";

interface ContextoPanel {
  seleccionado: string | null;
  seleccionar: (tipo: string | null) => void;
  destino: HTMLElement | null;
}

const Contexto = createContext<ContextoPanel | null>(null);

/**
 * Envuelve las secciones de documentos. Con `activo`, las pone a la izquierda
 * y reserva el panel a la derecha (debajo en pantallas angostas); sin `activo`
 * no altera nada.
 */
export function PanelDocumentos({ activo, children }: { activo: boolean; children: ReactNode }) {
  const [seleccionado, seleccionar] = useState<string | null>(null);
  const [destino, setDestino] = useState<HTMLElement | null>(null);
  if (!activo) return <>{children}</>;
  return (
    <Contexto.Provider value={{ seleccionado, seleccionar, destino }}>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">{children}</div>
        <aside aria-label="Detalle del documento" className="lg:sticky lg:top-20">
          <div ref={setDestino} />
          {!seleccionado && (
            <Card className="flex flex-col items-center gap-2 p-6 text-center text-xs text-grafito-600">
              <MousePointerClick className="text-navy-700" size={20} aria-hidden />
              <p className="font-semibold text-navy-950">Seleccione un documento</p>
              <p>Aquí verá su detalle, lo que falta y todas sus acciones.</p>
            </Card>
          )}
        </aside>
      </div>
    </Contexto.Provider>
  );
}

/** Lista de filas seleccionables (usar dentro de <PanelDocumentos activo>). */
export function ListaPanelDocumentos({ children }: { children: ReactNode }) {
  return (
    <Card className="overflow-hidden p-0">
      <ul className="divide-y divide-slate-200/70">{children}</ul>
    </Card>
  );
}

/**
 * Un documento en modo panel: su fila y, si está seleccionado, su detalle
 * en el panel. `children` = input de archivo y diálogos del documento.
 */
export function ItemPanelDocumento({
  vista: v,
  acciones: a,
  children,
}: {
  vista: DocumentoVista;
  acciones: AccionesDocumento;
  children?: ReactNode;
}) {
  const ctx = useContext(Contexto);
  const activo = ctx?.seleccionado === v.tipo;
  return (
    <li>
      <button
        aria-pressed={activo}
        className={cn(
          "flex w-full items-center gap-3 px-3 py-2 text-left transition-colors outline-none hover:bg-navy-950/[0.025] focus-visible:bg-navy-950/[0.04] md:px-4",
          activo && "bg-navy-950/[0.05] shadow-[inset_3px_0_0] shadow-guinda-800",
        )}
        onClick={() => ctx?.seleccionar(activo ? null : v.tipo)}
        type="button"
      >
        <div className="min-w-0 flex-1">
          <NombreDocumento vista={v} />
        </div>
        <IndicadorAviso vista={v} />
        <StatusBadge compacto estado={v.estado} />
      </button>
      {children}
      {activo &&
        ctx?.destino &&
        createPortal(
          <DetalleDocumento acciones={a} onCerrar={() => ctx.seleccionar(null)} vista={v} />,
          ctx.destino,
        )}
    </li>
  );
}

/** Contenido del panel: datos, lo que falta y las acciones en columna. */
export function DetalleDocumento({
  vista: v,
  acciones: a,
  onCerrar,
}: {
  vista: DocumentoVista;
  acciones: AccionesDocumento;
  onCerrar: () => void;
}) {
  const principal = accionPrincipal(v);
  const ocupado = (k: string) =>
    (k === "adjuntar" && v.ocupado.subiendo) ||
    (k === "visar" && v.ocupado.visando) ||
    (k === "detalle" && v.ocupado.analizando);
  const acciones = accionesOrdenadas(v);
  return (
    <Card className="overflow-hidden">
      <div className="flex items-start justify-between gap-2 border-b border-slate-200/80 p-4">
        <div className="min-w-0 space-y-1">
          <h3 className="text-sm font-bold text-navy-950">{v.nombre}</h3>
          <p className="text-xs text-grafito-600">{v.subtitulo}</p>
          <StatusBadge estado={v.estado} />
        </div>
        <Button
          aria-label="Cerrar detalle"
          className="h-7 w-7 px-0"
          onClick={onCerrar}
          tamano="xs"
          type="button"
          variante="fantasma"
        >
          <X size={15} />
        </Button>
      </div>
      <div className="space-y-2.5 p-4">
        {v.aviso && (
          <Aviso tono={v.aviso.tono} {...(v.aviso.detalle ? { detalle: v.aviso.detalle } : {})}>
            {v.aviso.texto}
          </Aviso>
        )}
        {v.permisos.cargaBloqueada && <Aviso tono="info">{MENSAJE_CARGA_BLOQUEADA}</Aviso>}
        {v.firma && (
          <p className="flex items-center gap-1.5 text-xs text-grafito-600">
            <PenTool className="text-purple-700" size={13} aria-hidden />
            Requiere firma del interesado o del jurado.
          </p>
        )}
        {v.error && (
          <p className="text-xs font-medium text-red-700" role="alert">
            {v.error}
          </p>
        )}
        {acciones.length > 0 ? (
          <div className="grid gap-1.5 pt-1">
            {acciones.map((k) => (
              <Button
                className="justify-start"
                disabled={ocupado(k)}
                key={k}
                onClick={a[k]}
                tamano="sm"
                type="button"
                variante={k !== principal ? "contorno" : k === "visar" ? "exito" : "oscuro"}
              >
                {ICONOS[k]}
                {etiquetaAccion(k, v)}
              </Button>
            ))}
          </div>
        ) : (
          <p className="text-xs text-grafito-600">No hay acciones disponibles para su rol.</p>
        )}
      </div>
    </Card>
  );
}
