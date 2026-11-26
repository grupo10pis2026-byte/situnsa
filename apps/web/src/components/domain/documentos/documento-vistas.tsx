/**
 * Presentaciones puras de un documento (sin hooks de datos): reciben la vista
 * y las acciones de `useDocumento`, o datos de ejemplo en /propuestas/documentos.
 *
 * - DocumentoTarjeta: la tarjeta actual (grilla de 2 columnas).
 * - DocumentoFila: una línea por documento; acción principal + menú «⋯».
 * - DocumentoFilaTabla: fila de tabla densa (~36 px) para etapas largas.
 */

import {
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileText,
  Loader2,
  MessageSquare,
  PenTool,
  Search,
  Stamp,
  UploadCloud,
} from "lucide-react";
import type { DragEvent, ReactNode } from "react";
import { cn } from "../../../utils/cn.js";
import { Aviso, AvisoCompacto } from "../../ui/aviso.js";
import { Button } from "../../ui/button.js";
import { Card } from "../../ui/card.js";
import { type ItemMenuAcciones, MenuAcciones } from "../../ui/menu-acciones.js";
import { StatusBadge } from "../../ui/status-badge.js";
import { CeldaCompacta, FilaCompacta } from "../../ui/tabla-compacta.js";
import { Tooltip } from "../../ui/tooltip.js";
import {
  type AccionesDocumento,
  accionesDisponibles,
  accionPrincipal,
  avisoAbreviado,
  type ClaveAccionDocumento,
  type DocumentoVista,
  etiquetaAccion,
  textoAvisoCompleto,
} from "./documento-reglas.js";

export interface PropsVistaDocumento {
  vista: DocumentoVista;
  acciones: AccionesDocumento;
  /** Arrastrar y soltar un archivo (solo si el rol puede cargar). */
  zona?: {
    arrastrando: boolean;
    onDragOver: (e: DragEvent) => void;
    onDragLeave: () => void;
    onDrop: (e: DragEvent) => void;
  };
  /** Input de archivo y diálogos del documento. */
  children?: ReactNode;
}

export const ICONOS: Record<ClaveAccionDocumento, ReactNode> = {
  ver: <Eye size={14} />,
  editar: <Edit3 size={14} />,
  adjuntar: <UploadCloud size={14} />,
  observaciones: <MessageSquare size={14} />,
  visar: <Stamp size={14} />,
  detalle: <Search size={14} />,
  descargar: <Download size={14} />,
};

export const MENSAJE_CARGA_BLOQUEADA =
  "La carga se habilita cuando el expediente llegue a la subetapa que exige este documento.";

function zonaProps(zona: PropsVistaDocumento["zona"]) {
  return zona
    ? { onDragOver: zona.onDragOver, onDragLeave: zona.onDragLeave, onDrop: zona.onDrop }
    : {};
}

// ── Tarjeta (vista actual) ────────────────────────────────────────────────

export function DocumentoTarjeta({ vista: v, acciones: a, zona, children }: PropsVistaDocumento) {
  const p = v.permisos;
  const accionAviso =
    p.detalle && v.aviso?.tono === "aviso" ? (
      <Button
        tamano="xs"
        variante="contorno"
        type="button"
        disabled={v.ocupado.analizando}
        onClick={a.detalle}
        className="mt-1 border-amber-300 bg-white/90 text-amber-950 hover:bg-white hover:text-amber-900 text-xs font-semibold gap-1.5 shadow-2xs"
        title="Ver cotejo y análisis detallado de datos"
      >
        {v.ocupado.analizando ? (
          <>
            <Loader2 size={12} className="animate-spin" />
            Analizando datos…
          </>
        ) : (
          <>
            <Search size={12} />
            Ver más a detalle
          </>
        )}
      </Button>
    ) : null;

  return (
    <Card
      className={cn(
        "p-4 transition-colors",
        zona?.arrastrando && "border-dashed border-navy-800 bg-navy-950/[0.03]",
      )}
      {...zonaProps(zona)}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-navy-950/[0.06] text-navy-800">
            <FileText size={18} aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h3 className="truncate text-sm font-bold text-navy-950">{v.nombre}</h3>
              {v.version !== null ? (
                <span className="inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 text-xs font-bold text-blue-700 border border-blue-200">
                  v{v.version}
                </span>
              ) : v.versionFormato !== null ? (
                <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700 border border-emerald-200">
                  v{v.versionFormato}
                </span>
              ) : null}
              {v.firma && (
                <Tooltip texto="Requiere firma del interesado o del jurado">
                  <span className="inline-flex shrink-0 text-purple-700">
                    <PenTool size={13} aria-label="Requiere firma" />
                  </span>
                </Tooltip>
              )}
            </div>
            <p className="truncate text-xs text-grafito-600">{v.subtitulo}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {v.etiquetaEtapa && (
            <span className="inline-flex items-center gap-1 rounded-full border border-navy-200 bg-navy-50 px-2.5 py-0.5 text-[11px] font-bold text-navy-800">
              {v.etiquetaEtapa}
            </span>
          )}
          <StatusBadge estado={v.estado} />
        </div>
      </div>
      {v.aviso && (
        <Aviso
          tono={v.aviso.tono}
          className="mt-2.5"
          accion={accionAviso}
          {...(v.aviso.detalle ? { detalle: v.aviso.detalle } : {})}
        >
          {v.aviso.texto}
        </Aviso>
      )}
      {v.error && (
        <p className="mt-2 text-xs font-medium text-red-700" role="alert">
          {v.error}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-3 empty:hidden">
        <Button
          tamano="sm"
          variante="oscuro"
          disabled={!p.ver}
          onClick={a.ver}
          title={
            p.ver
              ? "Ver documento oficial y acceder a descargas (PDF / Word)"
              : "Documento aún no disponible para visualización"
          }
          type="button"
        >
          <Eye size={14} />
          VER
        </Button>

        {p.editar && (
          <Button
            tamano="sm"
            variante="contorno"
            onClick={a.editar}
            title="Editar y corregir datos de este formato"
            type="button"
          >
            <Edit3 size={14} />
            EDITAR
          </Button>
        )}

        {p.cargar && (
          <Button
            tamano="sm"
            variante="contorno"
            disabled={v.ocupado.subiendo}
            onClick={a.adjuntar}
            type="button"
            title="Cargar o reemplazar archivo en la plataforma"
          >
            <UploadCloud size={14} />
            {v.ocupado.subiendo ? "SUBIENDO…" : v.version === null ? "ADJUNTAR" : "VOLVER A SUBIR"}
          </Button>
        )}
        {p.cargaBloqueada && (
          <Tooltip texto={MENSAJE_CARGA_BLOQUEADA}>
            {/* El span recibe el hover: un botón deshabilitado no emite eventos de puntero. */}
            <span className="inline-flex">
              <Button
                tamano="sm"
                variante="contorno"
                disabled
                type="button"
                aria-label="Adjuntar (aún no habilitado en esta subetapa)"
              >
                <UploadCloud size={14} />
                ADJUNTAR
              </Button>
            </span>
          </Tooltip>
        )}

        {p.observaciones && (
          <Button
            tamano="sm"
            variante="contorno"
            onClick={a.observaciones}
            type="button"
            title="Ver historial o registrar observaciones de este documento"
          >
            <MessageSquare size={14} />
            OBSERVACIONES
            {v.observacionesPendientes > 0 && (
              <span className="rounded-full bg-red-700 px-1.5 text-[10px] font-black text-white">
                {v.observacionesPendientes}
              </span>
            )}
          </Button>
        )}

        {p.visar && (
          <Button
            tamano="sm"
            variante="exito"
            disabled={v.ocupado.visando}
            onClick={a.visar}
            type="button"
            title="Otorgar Visto Bueno institucional"
          >
            <Stamp size={14} />
            V°B°
          </Button>
        )}
      </div>
      {children}
    </Card>
  );
}

// ── Piezas compartidas por fila y tabla ───────────────────────────────────

/**
 * Aviso abreviado: solo lo que exige acción; «conforme» queda como un check.
 * Sin `acciones` no es clicable (p. ej. dentro de una fila que ya es un botón).
 */
export function IndicadorAviso({
  vista: v,
  acciones: a,
}: {
  vista: DocumentoVista;
  acciones?: AccionesDocumento;
}) {
  const aviso = v.aviso;
  if (!aviso) {
    // Sin aviso pero con carga aún no habilitada: decirlo en corto (el detalle en el tooltip).
    if (!v.permisos.cargaBloqueada) return null;
    return (
      <Tooltip texto={MENSAJE_CARGA_BLOQUEADA}>
        <span className="inline-flex max-w-full">
          <AvisoCompacto etiquetaAccesible={MENSAJE_CARGA_BLOQUEADA} tono="info">
            Más adelante
          </AvisoCompacto>
        </span>
      </Tooltip>
    );
  }
  const texto = textoAvisoCompleto(aviso);
  if (aviso.tono === "exito") {
    return (
      <Tooltip texto={texto}>
        <span className="inline-flex text-emerald-600">
          <CheckCircle2 size={15} aria-label={texto} />
        </span>
      </Tooltip>
    );
  }
  const onClick = !a
    ? undefined
    : aviso.tono === "peligro" && v.permisos.observaciones
      ? a.observaciones
      : aviso.tono === "aviso" && v.permisos.detalle
        ? a.detalle
        : undefined;
  return (
    <Tooltip texto={texto}>
      <span className="inline-flex max-w-full">
        <AvisoCompacto
          etiquetaAccesible={texto}
          tono={aviso.tono}
          {...(onClick ? { onClick } : {})}
        >
          {avisoAbreviado(aviso)}
        </AvisoCompacto>
      </span>
    </Tooltip>
  );
}

/** Nombre + firma + versión en una línea; el nombre oficial va al tooltip. */
export function NombreDocumento({ vista: v, denso }: { vista: DocumentoVista; denso?: boolean }) {
  const version = v.version ?? v.versionFormato;
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <Tooltip texto={v.subtitulo}>
        <span className={cn("truncate font-semibold text-navy-950", denso ? "text-xs" : "text-sm")}>
          {v.nombre}
        </span>
      </Tooltip>
      {v.firma && (
        <Tooltip texto="Requiere firma del interesado o del jurado">
          <span className="inline-flex shrink-0 text-purple-700">
            <PenTool size={12} aria-label="Requiere firma" />
          </span>
        </Tooltip>
      )}
      {version !== null && (
        <span className="shrink-0 text-[11px] font-semibold tabular-nums text-grafito-500">
          v{version}
        </span>
      )}
    </div>
  );
}

function itemsMenu(v: DocumentoVista, a: AccionesDocumento, excluir: ClaveAccionDocumento | null) {
  const items: ItemMenuAcciones[] = accionesDisponibles(v)
    .filter((k) => k !== excluir)
    .map((k) => ({
      clave: k,
      etiqueta: etiquetaAccion(k, v),
      icono: ICONOS[k],
      onSelect: a[k],
      deshabilitado:
        (k === "adjuntar" && v.ocupado.subiendo) ||
        (k === "visar" && v.ocupado.visando) ||
        (k === "detalle" && v.ocupado.analizando),
    }));
  if (v.permisos.cargaBloqueada) {
    items.push({
      clave: "adjuntar-bloqueado",
      etiqueta: "Adjuntar",
      ayuda: "Se habilita en la subetapa que lo exige",
      icono: ICONOS.adjuntar,
      onSelect: () => {},
      deshabilitado: true,
    });
  }
  return items;
}

/** Acción principal visible + el resto en el menú «⋯». */
function AccionesCompactas({
  vista: v,
  acciones: a,
  soloIcono,
}: {
  vista: DocumentoVista;
  acciones: AccionesDocumento;
  soloIcono?: boolean;
}) {
  const principal = accionPrincipal(v);
  const ocupado =
    (principal === "adjuntar" && v.ocupado.subiendo) ||
    (principal === "visar" && v.ocupado.visando);
  const etiqueta = principal ? etiquetaAccion(principal, v) : "";
  const menu = itemsMenu(v, a, principal);
  return (
    <div className="flex shrink-0 items-center justify-end gap-1">
      {principal &&
        (soloIcono ? (
          <Tooltip texto={etiqueta}>
            <Button
              aria-label={`${etiqueta}: ${v.nombre}`}
              className="h-7 w-7 px-0"
              disabled={ocupado}
              onClick={a[principal]}
              tamano="xs"
              type="button"
              variante={principal === "visar" ? "exito" : "contorno"}
            >
              {ocupado ? <Loader2 size={14} className="animate-spin" /> : ICONOS[principal]}
            </Button>
          </Tooltip>
        ) : (
          <Button
            disabled={ocupado}
            onClick={a[principal]}
            tamano="xs"
            type="button"
            variante={principal === "visar" ? "exito" : principal === "ver" ? "contorno" : "oscuro"}
          >
            {ocupado ? <Loader2 size={13} className="animate-spin" /> : ICONOS[principal]}
            {etiqueta}
          </Button>
        ))}
      {menu.length > 0 ? (
        <MenuAcciones etiqueta={`Más acciones: ${v.nombre}`} items={menu} />
      ) : (
        // Reserva el hueco del «⋯» para que la acción principal quede alineada entre filas.
        <span aria-hidden className="inline-block w-7 shrink-0" />
      )}
    </div>
  );
}

// ── Fila ──────────────────────────────────────────────────────────────────

/** Una línea por documento. Usar dentro de <ListaFilasDocumentos>. */
export function DocumentoFila({ vista: v, acciones: a, zona, children }: PropsVistaDocumento) {
  return (
    <li
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2 transition-colors hover:bg-navy-950/[0.025] md:flex-nowrap md:px-4",
        zona?.arrastrando && "bg-navy-950/[0.04] outline-1 outline-dashed outline-navy-800",
      )}
      {...zonaProps(zona)}
    >
      <div className="min-w-0 flex-1 basis-full md:basis-auto">
        <NombreDocumento vista={v} />
        {v.error && (
          <p className="text-[11px] font-medium text-red-700" role="alert">
            {v.error}
          </p>
        )}
      </div>
      <div className="flex min-w-0 items-center gap-2">
        <IndicadorAviso acciones={a} vista={v} />
        <StatusBadge compacto estado={v.estado} />
      </div>
      <div className="ml-auto md:ml-0 md:w-44 md:flex md:justify-end">
        <AccionesCompactas acciones={a} vista={v} />
      </div>
      {children}
    </li>
  );
}

/** Contenedor de filas: una tarjeta con separadores, sin bordes por documento. */
export function ListaFilasDocumentos({ children }: { children: ReactNode }) {
  return (
    <Card className="overflow-hidden p-0">
      <ul className="divide-y divide-slate-200/70">{children}</ul>
    </Card>
  );
}

// ── Tabla compacta ────────────────────────────────────────────────────────

export const ENCABEZADOS_TABLA_DOCUMENTOS = [
  { texto: "Documento" },
  { texto: "Estado", clase: "w-32" },
  { texto: "Pendiente", clase: "w-36" },
  { texto: "Acciones", clase: "w-24 text-right" },
] as const;

/** Fila densa. Usar dentro de <TablaCompacta encabezados={ENCABEZADOS_TABLA_DOCUMENTOS}>. */
export function DocumentoFilaTabla({ vista: v, acciones: a, zona, children }: PropsVistaDocumento) {
  return (
    <FilaCompacta
      className={cn(
        zona?.arrastrando && "bg-navy-950/[0.04] outline-1 outline-dashed outline-navy-800",
      )}
      {...zonaProps(zona)}
    >
      <CeldaCompacta className="max-w-0">
        <NombreDocumento denso vista={v} />
        {v.error && (
          <p className="text-[11px] font-medium text-red-700" role="alert">
            {v.error}
          </p>
        )}
      </CeldaCompacta>
      <CeldaCompacta>
        <StatusBadge compacto estado={v.estado} />
      </CeldaCompacta>
      <CeldaCompacta>
        <IndicadorAviso acciones={a} vista={v} />
      </CeldaCompacta>
      <CeldaCompacta className="text-right">
        <AccionesCompactas acciones={a} soloIcono vista={v} />
        {children}
      </CeldaCompacta>
    </FilaCompacta>
  );
}
