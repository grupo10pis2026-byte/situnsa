/**
 * Propuestas exploratorias de lectura fácil (por ahora solo en
 * /propuestas/documentos): reciben vista + acciones ya resueltas.
 *
 * - VistaPorAtender: agrupa por lo que hay que hacer y lo dice en una frase.
 * - VistaTablero: columnas por estado, para ver la etapa de un vistazo.
 */

import { AlertTriangle, CheckCircle2, Clock, Info } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../../../utils/cn.js";
import { Acordeon, AcordeonItem } from "../../ui/accordion.js";
import { Button } from "../../ui/button.js";
import { Card } from "../../ui/card.js";
import {
  type AccionesDocumento,
  accionPrincipal,
  COLUMNAS_TABLERO,
  columnaTablero,
  type DocumentoVista,
  etiquetaAccion,
  grupoAtencion,
  motivoEspera,
  type PasoSiguiente,
  pasoSiguiente,
} from "./documento-reglas.js";
import { ICONOS, IndicadorAviso, NombreDocumento } from "./documento-vistas.js";

export interface ItemDocumentoResuelto {
  vista: DocumentoVista;
  acciones: AccionesDocumento;
}

// ── Por atender ───────────────────────────────────────────────────────────

const ICONO_TONO: Record<PasoSiguiente["tono"], ReactNode> = {
  peligro: <AlertTriangle className="text-red-600" size={18} aria-hidden />,
  aviso: <AlertTriangle className="text-amber-600" size={18} aria-hidden />,
  info: <Info className="text-indigo-600" size={18} aria-hidden />,
  exito: <CheckCircle2 className="text-verde-inst-700" size={18} aria-hidden />,
};

function Contador({ n }: { n: number }) {
  return (
    <span className="rounded-full bg-navy-950/[0.07] px-2 py-0.5 text-xs font-bold tabular-nums text-navy-900">
      {n}
    </span>
  );
}

const PRIORIDAD_TONO: Record<PasoSiguiente["tono"], number> = {
  peligro: 0,
  aviso: 1,
  exito: 2,
  info: 3,
};

function urgencia(v: DocumentoVista): number {
  const paso = pasoSiguiente(v);
  return paso ? PRIORIDAD_TONO[paso.tono] : 9;
}

export function VistaPorAtender({ items }: { items: ReadonlyArray<ItemDocumentoResuelto> }) {
  // Lo más urgente primero: observaciones, datos faltantes, V°B° y por último adjuntar.
  const atencion = items
    .filter((i) => grupoAtencion(i.vista) === "atencion")
    .sort((x, y) => urgencia(x.vista) - urgencia(y.vista));
  const espera = items.filter((i) => grupoAtencion(i.vista) === "espera");
  const listos = items.filter((i) => grupoAtencion(i.vista) === "listo");
  return (
    <div className="space-y-3">
      <p className="text-sm text-grafito-700">
        {atencion.length > 0 ? (
          <>
            Tienes <strong className="text-navy-950">{atencion.length}</strong>{" "}
            {atencion.length === 1 ? "documento por atender" : "documentos por atender"}.{" "}
            {listos.length} de {items.length} ya están completos.
          </>
        ) : (
          <>
            No tienes nada pendiente en esta etapa. {listos.length} de {items.length} completos.
          </>
        )}
      </p>
      <Acordeon abiertos={["atencion"]}>
        <AcordeonItem
          meta={<Contador n={atencion.length} />}
          titulo="Requieren tu atención"
          value="atencion"
        >
          {atencion.length === 0 ? (
            <p className="text-sm text-grafito-600">Nada por ahora.</p>
          ) : (
            <ul className="divide-y divide-slate-200/70">
              {atencion.map(({ vista: v, acciones: a }) => {
                const paso = pasoSiguiente(v);
                if (!paso) return null;
                return (
                  <li
                    className="flex flex-wrap items-center gap-3 py-3 first:pt-1 last:pb-1"
                    key={v.tipo}
                  >
                    <span className="shrink-0">{ICONO_TONO[paso.tono]}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-navy-950">{v.nombre}</p>
                      <p className="text-sm text-grafito-700">{paso.texto}</p>
                    </div>
                    {paso.accion && (
                      <Button
                        onClick={a[paso.accion]}
                        tamano="sm"
                        type="button"
                        variante={paso.accion === "visar" ? "exito" : "oscuro"}
                      >
                        {ICONOS[paso.accion]}
                        {etiquetaAccion(paso.accion, v)}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </AcordeonItem>
        <AcordeonItem
          meta={<Contador n={espera.length} />}
          titulo="Esperando a otros"
          value="espera"
        >
          <ul className="space-y-2">
            {espera.map(({ vista: v }) => (
              <li className="flex items-start gap-2.5 text-sm" key={v.tipo}>
                <Clock className="mt-0.5 shrink-0 text-grafito-500" size={16} aria-hidden />
                <span>
                  <span className="font-semibold text-navy-950">{v.nombre}</span>
                  <span className="text-grafito-600"> — {motivoEspera(v)}</span>
                </span>
              </li>
            ))}
            {espera.length === 0 && <li className="text-sm text-grafito-600">Ninguno.</li>}
          </ul>
        </AcordeonItem>
        <AcordeonItem meta={<Contador n={listos.length} />} titulo="Completos" value="listos">
          <ul className="flex flex-wrap gap-2">
            {listos.map(({ vista: v }) => (
              <li
                className="inline-flex items-center gap-1.5 rounded-full border border-green-300 bg-verde-inst-100 px-2.5 py-1 text-xs font-semibold text-verde-inst-700"
                key={v.tipo}
              >
                <CheckCircle2 size={13} aria-hidden />
                {v.nombre}
              </li>
            ))}
            {listos.length === 0 && <li className="text-sm text-grafito-600">Ninguno todavía.</li>}
          </ul>
        </AcordeonItem>
      </Acordeon>
    </div>
  );
}

// ── Tablero ───────────────────────────────────────────────────────────────

const BORDE_COLUMNA: Record<string, string> = {
  PENDIENTE: "border-t-amber-400",
  CARGADO: "border-t-blue-400",
  OBSERVADO: "border-t-orange-500",
  APROBADO: "border-t-green-500",
};

export function VistaTablero({ items }: { items: ReadonlyArray<ItemDocumentoResuelto> }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {COLUMNAS_TABLERO.map((col) => {
        const enColumna = items.filter((i) => columnaTablero(i.vista) === col.estado);
        return (
          <section
            aria-label={`${col.titulo}: ${enColumna.length}`}
            className={cn(
              "flex flex-col gap-2 rounded-xl border border-t-4 border-slate-200/80 bg-slate-50/70 p-2.5",
              BORDE_COLUMNA[col.estado],
            )}
            key={col.estado}
          >
            <header className="flex items-center justify-between px-1">
              <h4 className="text-xs font-bold uppercase tracking-wider text-navy-950">
                {col.titulo}
              </h4>
              <Contador n={enColumna.length} />
            </header>
            {enColumna.length === 0 && (
              <p className="px-1 py-3 text-center text-xs text-grafito-500">Sin documentos</p>
            )}
            {enColumna.map(({ vista: v, acciones: a }) => {
              const principal = accionPrincipal(v);
              return (
                <Card className="space-y-2 p-3" key={v.tipo}>
                  <NombreDocumento vista={v} />
                  <div className="flex items-center justify-between gap-2">
                    <IndicadorAviso acciones={a} vista={v} />
                    {principal && (
                      <Button
                        className="ml-auto"
                        onClick={a[principal]}
                        tamano="xs"
                        type="button"
                        variante={principal === "visar" ? "exito" : "contorno"}
                      >
                        {ICONOS[principal]}
                        {etiquetaAccion(principal, v)}
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
