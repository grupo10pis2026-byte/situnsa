/**
 * Estado y acciones de un documento del expediente, independientes de cómo se
 * presente (tarjeta, fila o fila de tabla). Extraído de DocumentoCard sin
 * cambiar reglas: la API vuelve a comprobar autorización y reglas.
 */

import type { AnalisisDocumentoDTO } from "@pis/contracts";
import { tienePlantilla } from "@pis/domain/dist/documentos/plantillas.js";
import {
  cargaHabilitadaTesista,
  esDocumentoTesista,
} from "@pis/domain/dist/expediente/checklist-catalogo.js";
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw, UploadCloud } from "lucide-react";
import { type DragEvent, type ReactNode, useRef, useState } from "react";
import { useAnalizarDocumento } from "../../../api/analisis-documental.js";
import {
  descargarArchivoProtegido,
  documentoDescargaUrl,
  formatoDescargaUrl,
  formatoPdfUrl,
  useGenerarDocumentos,
  useObservacionesDocumento,
  useSubirDocumento,
} from "../../../api/expedientes.js";
import { useVistoBueno } from "../../../api/seguimiento.js";
import { useSession } from "../../../api/session.js";
import { cn } from "../../../utils/cn.js";
import { Button } from "../../ui/button.js";
import { ConfirmDialog } from "../../ui/confirm-dialog.js";
import { Dialogo } from "../../ui/dialog.js";
import { useToast } from "../../ui/toast.js";
import { ItemHallazgo } from "../item-hallazgo.js";
import { ModalObservacionesDocumento } from "../modal-observaciones-documento.js";
import { ModalVisorDocumento } from "../modal-visor-documento.js";
import {
  type AccionesDocumento,
  type DocumentoVista,
  NOMBRES_LISTADO_OFICIAL,
  obtenerCamposPendientesUnificados,
  PERSONAL,
  ROLES_OBSERVADORES,
  requiereFirma,
  resolverAvisoDocumento,
} from "./documento-reglas.js";

export interface FormatoGenerado {
  tipo: string;
  nombre: string;
  version: number;
  pendientes: string[];
}

export interface DocumentoProps {
  expedienteId: string;
  tipo: string;
  nombre: string;
  estado: string;
  version: number | null;
  faltantes: string[];
  documentoId: string | null;
  /** Subetapa que exige el documento (RN-06). */
  requeridoEn?: string | null;
  /** Clave de la subetapa en curso del expediente. */
  subetapaActiva?: string | null;
  /** Formato generado por "Insertar datos" (si existe). */
  formato?: { id: string; version: number; pendientes: string[] } | null;
  /** Callback para abrir modal de modificación y corrección */
  onModificar?: (formato: FormatoGenerado) => void;
  /** Callback para abrir modal de vista previa oficial */
  onVistaPrevia?: (formato: FormatoGenerado & { id: string }) => void;
  /** Etapa actual del documento ("E1" | "E2" | "E6") */
  etapa?: "E1" | "E2" | "E6";
  /** Etiqueta visible de etapa (ej. "Etapa 1") */
  etiquetaEtapa?: string;
  /** Permite al tesista subir o reemplazar directamente en su sección de etapa */
  permitirSubir?: boolean;
}

export interface ZonaArrastre {
  arrastrando: boolean;
  onDragOver: (e: DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: DragEvent) => void;
}

export interface EstadoDocumento {
  vista: DocumentoVista;
  acciones: AccionesDocumento;
  zona: ZonaArrastre;
  /** Input de archivo y diálogos: renderizar una vez dentro del componente. */
  modales: ReactNode;
}

export function useDocumento(p: DocumentoProps): EstadoDocumento {
  const camposPendientes = obtenerCamposPendientesUnificados(p.formato?.pendientes, p.faltantes);
  const inputRef = useRef<HTMLInputElement>(null);
  const subir = useSubirDocumento(p.expedienteId);
  const vistoBueno = useVistoBueno(p.expedienteId);
  const generar = useGenerarDocumentos(p.expedienteId);
  const [analisisResultado, setAnalisisResultado] = useState<AnalisisDocumentoDTO | null>(null);
  const analizar = useAnalizarDocumento(p.documentoId ?? "");
  const { sesion } = useSession();
  const avisar = useToast();
  const [error, setError] = useState<string | null>(null);
  const [arrastrando, setArrastrando] = useState(false);
  const [pendiente, setPendiente] = useState<File | null>(null);
  const [revisionAbierta, setRevisionAbierta] = useState(false);
  const [visorAbierto, setVisorAbierto] = useState(false);
  const [observacionesAbiertas, setObservacionesAbiertas] = useState(false);

  const { data: observaciones = [] } = useObservacionesDocumento(p.expedienteId, p.tipo);
  const observacionesPendientes = observaciones.filter((o) => o.estado === "PENDIENTE").length;

  const esPersonal = !!sesion && PERSONAL.includes(sesion.rol);
  const esTesista = sesion?.rol === "TESISTA";
  const esDeTesista = esDocumentoTesista(p.tipo);
  // RN-06: el tesista solo carga documentos de su autoría (no autogenerados/actas institucionales),
  // y solo en su subetapa activa o si está observado, sin reemplazar documentos aprobados.
  const puedeCargar = esPersonal
    ? true
    : esTesista &&
      esDeTesista &&
      p.estado !== "APROBADO" &&
      (p.permitirSubir ||
        p.version !== null ||
        cargaHabilitadaTesista(
          { tipo: p.tipo, requeridoEn: p.requeridoEn ?? null, estado: p.estado },
          p.subetapaActiva ?? null,
        ));
  // V°B°: asesor asignado o personal; solo sobre documento cargado u observado.
  const puedeVisar =
    !!p.documentoId &&
    (p.estado === "CARGADO" || p.estado === "OBSERVADO") &&
    !!sesion &&
    ["ASESOR", ...PERSONAL].includes(sesion.rol);

  const tieneFormatoGenerable = tienePlantilla(p.tipo);
  // Regla "ocultar en vez de deshabilitar": solo se muestran las acciones que este rol
  // puede ejecutar. Se deshabilita (con tooltip) únicamente lo bloqueado temporalmente.
  const puedeVer = (!!p.formato && !!p.onVistaPrevia) || !!p.documentoId;
  const puedeEditar = esPersonal && !!p.onModificar && (tieneFormatoGenerable || !!p.formato);
  // Tesista con documento propio aún no aprobado: la carga llegará en su subetapa.
  const cargaBloqueada = !puedeCargar && esTesista && esDeTesista && p.estado !== "APROBADO";
  const puedeObservar = !!sesion && ROLES_OBSERVADORES.includes(sesion.rol);
  const muestraObservaciones = observaciones.length > 0 || puedeObservar;
  const puedeVerDetalle = !!p.documentoId || (!!p.formato && !!p.onModificar);
  const puedeDescargar = !!p.formato || !!p.documentoId || (esPersonal && tieneFormatoGenerable);

  const firma = requiereFirma(p.tipo);
  const aviso = resolverAvisoDocumento({
    observacionesPendientes,
    camposPendientes,
    requiereFirma: firma,
    tieneArchivo: !!p.documentoId,
    tieneFormato: !!p.formato,
    faltaAdjuntar: p.faltantes.includes("Falta adjuntar el archivo"),
    puedeCargar,
  });
  const nombreOficial = NOMBRES_LISTADO_OFICIAL[p.tipo];
  const versionVisible = p.formato ? p.formato.version : p.version;
  // El código técnico (ANEXO_17…) solo orienta al personal; al tesista le basta el nombre oficial.
  const subtitulo = [
    nombreOficial ?? p.tipo,
    esPersonal && nombreOficial ? p.tipo : null,
    versionVisible !== null ? `v${versionVisible}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  function formatoActual(): FormatoGenerado {
    return {
      tipo: p.tipo,
      nombre: p.nombre,
      version: p.formato?.version ?? 1,
      pendientes: p.formato?.pendientes ?? [],
    };
  }

  async function verDetalle(): Promise<void> {
    if (analisisResultado) {
      setRevisionAbierta(true);
      return;
    }
    if (p.documentoId) {
      try {
        const res = await analizar.mutateAsync(false);
        setAnalisisResultado(res);
        setRevisionAbierta(true);
      } catch (e) {
        avisar(e instanceof Error ? e.message : "Error al analizar el documento", "error");
      }
      return;
    }
    if (p.formato && p.onModificar) p.onModificar(formatoActual());
  }

  async function descargar(): Promise<void> {
    try {
      if (p.documentoId) {
        await descargarArchivoProtegido(documentoDescargaUrl(p.documentoId), p.nombre);
        avisar("Archivo descargado");
        return;
      }
      if (p.formato) {
        await descargarArchivoProtegido(formatoDescargaUrl(p.formato.id), `${p.nombre}.docx`);
        avisar("Documento Word (.docx) descargado con éxito");
        return;
      }
      if (tieneFormatoGenerable) {
        const etapaCalc = p.etapa ?? (p.tipo.startsWith("E1") ? "E1" : "E2");
        const r = await generar.mutateAsync({ etapa: etapaCalc, tipo: p.tipo });
        const gen = r.generados.find((g) => g.tipo === p.tipo) ?? r.generados[0];
        if (gen) {
          await descargarArchivoProtegido(formatoDescargaUrl(gen.id), `${p.nombre}.docx`);
          avisar("Plantilla oficial generada y descargada para firma");
          return;
        }
      }
      avisar("No hay plantilla o archivo disponible para descarga", "aviso");
    } catch (e) {
      avisar(e instanceof Error ? e.message : "Error al descargar el documento", "error");
    }
  }

  /**
   * Registra el V°B° en POST /api/documentos/:id/visto-bueno.
   * Observar se hace desde ModalObservacionesDocumento (botón Observaciones).
   */
  async function aprobar(): Promise<void> {
    if (!p.documentoId) return;
    try {
      await vistoBueno.mutateAsync({ documentoId: p.documentoId, aprobado: true });
      avisar("V°B° registrado");
    } catch (e) {
      avisar(e instanceof Error ? e.message : "No se pudo visar", "error");
    }
  }

  /** Sube por multipart a POST /api/documentos/upload y notifica la nueva versión. */
  async function ejecutar(file: File): Promise<void> {
    setError(null);
    try {
      const r = await subir.mutateAsync({ tipo: p.tipo, file });
      avisar(`${p.nombre}: versión ${r.version} cargada`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al subir");
    }
  }

  /** Reemplazar requiere confirmación; una primera carga puede iniciarse inmediatamente. */
  function onFile(file: File | undefined): void {
    if (!file || !puedeCargar) return;
    if (p.version !== null) {
      setPendiente(file);
      return;
    }
    void ejecutar(file);
  }

  const vista: DocumentoVista = {
    tipo: p.tipo,
    nombre: p.nombre,
    subtitulo,
    estado: p.estado,
    version: p.version,
    versionFormato: p.formato?.version ?? null,
    firma,
    aviso,
    observacionesPendientes,
    etiquetaEtapa: p.etiquetaEtapa ?? null,
    error,
    permisos: {
      ver: puedeVer,
      editar: puedeEditar,
      cargar: puedeCargar,
      cargaBloqueada,
      observaciones: muestraObservaciones,
      visar: puedeVisar,
      detalle: puedeVerDetalle,
      descargar: puedeDescargar,
    },
    ocupado: {
      subiendo: subir.isPending,
      visando: vistoBueno.isPending,
      analizando: analizar.isPending,
    },
  };

  const acciones: AccionesDocumento = {
    ver: () => {
      if (p.formato && p.onVistaPrevia) {
        p.onVistaPrevia({ id: p.formato.id, ...formatoActual() });
        return;
      }
      setVisorAbierto(true);
    },
    editar: () => p.onModificar?.(formatoActual()),
    adjuntar: () => inputRef.current?.click(),
    observaciones: () => setObservacionesAbiertas(true),
    visar: () => void aprobar(),
    detalle: () => void verDetalle(),
    descargar: () => void descargar(),
  };

  const zona: ZonaArrastre = {
    arrastrando,
    onDragOver: (e) => {
      if (!puedeCargar) return;
      e.preventDefault();
      setArrastrando(true);
    },
    onDragLeave: () => setArrastrando(false),
    onDrop: (e) => {
      e.preventDefault();
      setArrastrando(false);
      onFile(e.dataTransfer.files?.[0]);
    },
  };

  const modales = (
    <>
      <input
        accept="application/pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="hidden"
        ref={inputRef}
        type="file"
        onChange={(e) => {
          onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {p.documentoId && (
        <Dialogo
          abierto={revisionAbierta}
          onAbierto={setRevisionAbierta}
          titulo={
            analisisResultado && analisisResultado.hallazgos.length > 0
              ? "Alertas y observaciones detectadas"
              : "Revisión del documento"
          }
          descripcion={
            analisisResultado && analisisResultado.hallazgos.length > 0
              ? "Se encontraron inconsistencias en la carátula o el contenido del documento."
              : "La revisión no detectó observaciones en la carátula ni en los datos."
          }
          ancho="max-w-2xl"
        >
          {analisisResultado ? (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900">{p.nombre}</span>
                  {p.version !== null && (
                    <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[11px] font-semibold text-slate-800">
                      v{p.version}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "font-semibold px-2 py-0.5 rounded text-[11px]",
                      analisisResultado.estado === "COMPLETADO"
                        ? "bg-green-100 text-green-800"
                        : "bg-amber-100 text-amber-800",
                    )}
                  >
                    {analisisResultado.estado === "COMPLETADO"
                      ? "Análisis completado"
                      : "Análisis parcial"}
                  </span>
                  <span>·</span>
                  <span>
                    Páginas:{" "}
                    <strong>{analisisResultado.paginasAnalizadas.join(", ") || "1–6"}</strong>
                  </span>
                </div>
              </div>

              {analisisResultado.hallazgos.length === 0 ? (
                <div className="rounded-xl border border-green-200 bg-verde-inst-100/50 p-4 text-center flex items-center justify-center gap-2">
                  <CheckCircle2 size={16} className="text-verde-inst-700 shrink-0" />
                  <p className="text-sm font-semibold text-verde-inst-700">
                    El documento cumple con todas las especificaciones y normativas evaluadas.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 text-xs text-amber-900 flex items-start gap-2">
                    <AlertTriangle size={15} className="text-amber-700 shrink-0 mt-0.5" />
                    <span>
                      Se detectaron {analisisResultado.hallazgos.length} observaciones en la
                      carátula o estructura. Haga clic en cada observación para desplegar el
                      fragmento detectado y la redacción esperada.
                    </span>
                  </div>
                  <ul className="space-y-2.5 max-h-[60vh] overflow-y-auto pr-1">
                    {analisisResultado.hallazgos.map((hallazgo, index) => (
                      <ItemHallazgo
                        key={`${hallazgo.tipo}-${index}`}
                        campo={hallazgo.tipo}
                        mensaje={hallazgo.mensaje}
                        severidad={hallazgo.severidad}
                        esperado={hallazgo.esperado ?? hallazgo.sugerencia}
                        encontrado={hallazgo.encontrado ?? hallazgo.evidencia}
                      />
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : analizar.isPending ? (
            <div className="flex items-center justify-center gap-2 p-8 text-sm text-slate-600">
              <Loader2 size={18} className="animate-spin text-navy-700" />
              <span>Verificando y analizando datos del documento…</span>
            </div>
          ) : (
            <p className="text-sm text-grafito-600">
              Todavía no hay revisión disponible para este documento. Haga clic en «Volver a
              analizar».
            </p>
          )}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
            <Button
              tamano="sm"
              variante="contorno"
              disabled={analizar.isPending}
              onClick={async () => {
                try {
                  const res = await analizar.mutateAsync(false);
                  setAnalisisResultado(res);
                  avisar("Análisis actualizado con éxito");
                } catch (e) {
                  avisar(e instanceof Error ? e.message : "Error al re-analizar", "error");
                }
              }}
              type="button"
              className="gap-1.5"
            >
              <RefreshCw size={13} className={analizar.isPending ? "animate-spin" : ""} />
              Volver a analizar
            </Button>
            <div className="flex items-center gap-2 ml-auto">
              <Button
                tamano="sm"
                variante="contorno"
                type="button"
                onClick={() => setRevisionAbierta(false)}
              >
                Cerrar
              </Button>
              <Button
                tamano="sm"
                variante="oscuro"
                type="button"
                onClick={() => {
                  setRevisionAbierta(false);
                  inputRef.current?.click();
                }}
              >
                <UploadCloud size={14} />
                Volver a subir documento corregido
              </Button>
            </div>
          </div>
        </Dialogo>
      )}
      {pendiente && (
        <ConfirmDialog
          titulo="Reemplazar documento"
          mensaje={`Reemplazar ${p.nombre} (v${p.version}) por ${pendiente.name}? Se creará la v${(p.version ?? 0) + 1}.`}
          confirmar="Reemplazar"
          onConfirmar={() => {
            const f = pendiente;
            setPendiente(null);
            void ejecutar(f);
          }}
          onCancelar={() => setPendiente(null)}
        />
      )}
      {(p.documentoId || p.formato) && (
        <ModalVisorDocumento
          abierto={visorAbierto}
          onCerrar={() => setVisorAbierto(false)}
          titulo={p.nombre}
          subtitulo={NOMBRES_LISTADO_OFICIAL[p.tipo]}
          documentoUrl={
            p.documentoId
              ? documentoDescargaUrl(p.documentoId)
              : p.formato
                ? formatoPdfUrl(p.formato.id)
                : ""
          }
          nombrePdf={`${p.tipo}_v${p.version ?? p.formato?.version ?? 1}.pdf`}
          formatoUrl={p.formato && tieneFormatoGenerable ? formatoDescargaUrl(p.formato.id) : null}
          nombreDocx={`${p.tipo}_v${p.formato?.version ?? 1}.docx`}
          version={p.version ?? p.formato?.version ?? 1}
          estado={p.estado}
        />
      )}
      <ModalObservacionesDocumento
        abierto={observacionesAbiertas}
        onCerrar={() => setObservacionesAbiertas(false)}
        expedienteId={p.expedienteId}
        tipoDocumento={p.tipo}
        nombreDocumento={p.nombre}
        documentoId={p.documentoId}
      />
    </>
  );

  return { vista, acciones, zona, modales };
}
