/**
 * Sorteo del jurado dictaminador (RF-04, RN-04.1).
 * - El resultado se registra en cuanto se ejecuta (sin "volver a tirar").
 * - Roles por orden de extracción; el asesor siempre queda excluido.
 * - "Excluir terna" y "tope de carga" están pendientes de definir con el
 *   cliente: van en "Más opciones" y quedan registrados con cada sorteo.
 * - Participa todo el padrón activo; el operador puede desmarcar docentes
 *   concretos (motivo MANUAL, queda registrado en el sorteo).
 */
import { CheckCircle2, Dices, ShieldCheck } from "lucide-react";
import { useState } from "react";
import {
  type SorteoDTO,
  useAnularSorteo,
  useElegiblesSorteo,
  useReemplazarJurado,
  useSortearJurado,
  useSorteos,
} from "../../api/jurados.js";
import { cn } from "../../utils/cn.js";
import { Acordeon, AcordeonItem } from "../ui/accordion.js";
import { Aviso } from "../ui/aviso.js";
import { Button } from "../ui/button.js";
import { Dialogo } from "../ui/dialog.js";
import { controlClase, Field } from "../ui/field.js";
import { Select } from "../ui/select.js";
import { StatusBadge } from "../ui/status-badge.js";
import { useToast } from "../ui/toast.js";

export type ModoSorteo =
  | { modo: "COMPLETO" }
  | { modo: "REEMPLAZO"; vinculoId: string; nombre: string; rol: string };

const fechaHora = (iso: string) =>
  new Date(iso).toLocaleString("es-PE", {
    timeZone: "America/Lima",
    dateStyle: "medium",
    timeStyle: "short",
  });

const MOTIVOS: Record<string, string> = {
  ASESOR: "asesor",
  TERNA: "terna de E1",
  TOPE_CARGA: "tope de carga",
  YA_DESIGNADO: "ya integra el jurado",
  MANUAL: "excluido en el acto",
};

export function DialogoSorteoJurado({
  expedienteId,
  codigo,
  modo,
  onCerrar,
}: {
  expedienteId: string;
  /** Código del expediente para el título (opcional). */
  codigo?: string;
  modo: ModoSorteo;
  onCerrar: () => void;
}) {
  const avisar = useToast();
  const sortear = useSortearJurado(expedienteId);
  const reemplazar = useReemplazarJurado(expedienteId);
  const [modalidad, setModalidad] = useState<"PRESENCIAL" | "VIRTUAL">("PRESENCIAL");
  const [tesistaPresente, setTesistaPresente] = useState(true);
  const [justificacion, setJustificacion] = useState("");
  const [motivo, setMotivo] = useState("");
  const [grabacionUrl, setGrabacionUrl] = useState("");
  const [excluirTerna, setExcluirTerna] = useState(false);
  const [tope, setTope] = useState("");
  const [resultado, setResultado] = useState<SorteoDTO | null>(null);
  /** Ids del padrón desmarcados a mano en este acto. */
  const [desmarcados, setDesmarcados] = useState<ReadonlySet<string>>(new Set());

  const topeCarga = /^\d+$/.test(tope) && Number(tope) >= 1 ? Number(tope) : null;
  const esReemplazo = modo.modo === "REEMPLAZO";
  const elegibles = useElegiblesSorteo(
    expedienteId,
    { excluirTerna, topeCarga },
    esReemplazo ? modo.vinculoId : null,
    resultado === null,
  );
  const vista = elegibles.data;
  // Solo cuentan los desmarcados que siguen siendo elegibles con las opciones actuales.
  const excluir = (vista?.elegibles ?? [])
    .filter((x) => desmarcados.has(x.juradoId))
    .map((x) => x.juradoId);
  const participan = (vista?.elegibles.length ?? 0) - excluir.length;
  const suficientes = !!vista && participan >= vista.requeridos;

  function alternar(id: string, participa: boolean): void {
    setDesmarcados((prev) => {
      const sig = new Set(prev);
      if (participa) sig.delete(id);
      else sig.add(id);
      return sig;
    });
  }
  const enCurso = sortear.isPending || reemplazar.isPending;

  async function onSortear(): Promise<void> {
    if (modalidad === "VIRTUAL" && !justificacion.trim()) {
      avisar("Indica por qué el sorteo es virtual", "aviso");
      return;
    }
    if (esReemplazo && motivo.trim().length < 5) {
      avisar("Indica el motivo del reemplazo", "aviso");
      return;
    }
    const base = {
      modalidadActo: modalidad,
      asistenciaTesista: tesistaPresente,
      ...(modalidad === "VIRTUAL" ? { justificacion: justificacion.trim() } : {}),
      ...(grabacionUrl.trim() ? { grabacionUrl: grabacionUrl.trim() } : {}),
      excluirTerna,
      topeCarga,
      excluir,
    };
    try {
      const out = esReemplazo
        ? await reemplazar.mutateAsync({
            ...base,
            vinculoId: modo.vinculoId,
            motivo: motivo.trim(),
          })
        : await sortear.mutateAsync(base);
      setResultado(out);
    } catch (e) {
      avisar(e instanceof Error ? e.message : "No se pudo sortear", "error");
    }
  }

  const titulo = esReemplazo
    ? `Reemplazar ${modo.rol.toLowerCase()}`
    : `Sortear jurado${codigo ? ` · ${codigo}` : ""}`;

  return (
    <Dialogo
      abierto
      onAbierto={(v) => {
        if (!v) onCerrar();
      }}
      titulo={titulo}
      descripcion={
        esReemplazo
          ? `Sale ${modo.nombre}. Se sortea un docente que toma su rol.`
          : "Se sortean 4 docentes. El orden decide el rol: presidente, secretario, vocal y suplente."
      }
      ancho="max-w-lg"
    >
      {resultado ? (
        <div className="space-y-3 py-2">
          <p className="flex items-center gap-2 text-sm font-semibold text-verde-inst-700">
            <CheckCircle2 size={16} aria-hidden />
            Sorteo registrado
          </p>
          <ResultadoSorteo s={resultado} />
          <div className="flex justify-end pt-1">
            <Button variante="oscuro" onClick={onCerrar} type="button">
              Listo
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4 py-2">
          {/* Quiénes participan */}
          {elegibles.isPending ? (
            <p className="text-sm text-grafito-600">Revisando el padrón…</p>
          ) : elegibles.isError ? (
            <Aviso tono="peligro">{elegibles.error.message}</Aviso>
          ) : vista ? (
            <div className="space-y-2">
              <Aviso tono={suficientes ? "info" : "peligro"}>
                {suficientes ? (
                  <>
                    Participan <strong>{participan}</strong> de {vista.elegibles.length} docentes
                    disponibles del padrón
                    {excluir.length > 0 && ` · ${excluir.length} excluido(s) en el acto`}
                  </>
                ) : (
                  <>
                    Participan {participan} docente(s) y se necesitan {vista.requeridos}.{" "}
                    {excluir.length > 0 ? "Vuelve a marcar a alguno." : "Agrega jurados al padrón."}
                  </>
                )}
              </Aviso>
              <Acordeon>
                <AcordeonItem
                  value="participantes"
                  titulo="Elegir participantes"
                  meta={
                    <span className="text-xs font-normal text-grafito-600">
                      {participan}/{vista.elegibles.length}
                    </span>
                  }
                >
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <p className="text-xs text-grafito-600">
                      Desmarca a quien no deba participar. Queda registrado como "excluido en el
                      acto".
                    </p>
                    {excluir.length > 0 && (
                      <Button
                        tamano="xs"
                        variante="fantasma"
                        type="button"
                        onClick={() => setDesmarcados(new Set())}
                      >
                        Incluir a todos
                      </Button>
                    )}
                  </div>
                  <ul className="max-h-56 space-y-1 overflow-y-auto pr-1">
                    {vista.elegibles.map((x) => (
                      <li key={x.juradoId}>
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={!desmarcados.has(x.juradoId)}
                            onChange={(e) => alternar(x.juradoId, e.target.checked)}
                          />
                          {x.nombre}
                        </label>
                      </li>
                    ))}
                    {vista.excluidos.map((x) => (
                      <li key={x.juradoId}>
                        <label className="flex items-center gap-2 text-sm text-grafito-600">
                          <input type="checkbox" checked={false} disabled />
                          <span className="line-through">{x.nombre}</span>
                          <span className="text-xs no-underline">({MOTIVOS[x.motivo]})</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </AcordeonItem>
              </Acordeon>
            </div>
          ) : null}

          {esReemplazo && (
            <Field etiqueta="Motivo del reemplazo">
              <input
                className={cn(controlClase, "h-10")}
                placeholder="Ej.: se excusó por licencia"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
              />
            </Field>
          )}

          <div className="grid grid-cols-2 items-end gap-3">
            <Select
              label="Modalidad"
              value={modalidad}
              onChange={(v) => setModalidad(v === "VIRTUAL" ? "VIRTUAL" : "PRESENCIAL")}
            >
              <option value="PRESENCIAL">Presencial</option>
              <option value="VIRTUAL">Virtual</option>
            </Select>
            <label className="flex h-10 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={tesistaPresente}
                onChange={(e) => setTesistaPresente(e.target.checked)}
              />
              Tesista presente
            </label>
          </div>
          {modalidad === "VIRTUAL" && (
            <Field etiqueta="¿Por qué es virtual?">
              <input
                className={cn(controlClase, "h-10")}
                value={justificacion}
                onChange={(e) => setJustificacion(e.target.value)}
              />
            </Field>
          )}

          <Acordeon>
            <AcordeonItem value="mas" titulo="Más opciones">
              <div className="space-y-3">
                <Field etiqueta="Enlace a la grabación">
                  <input
                    className={cn(controlClase, "h-10")}
                    placeholder="https://…"
                    value={grabacionUrl}
                    onChange={(e) => setGrabacionUrl(e.target.value)}
                  />
                </Field>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={excluirTerna}
                    onChange={(e) => setExcluirTerna(e.target.checked)}
                  />
                  No incluir a quienes revisaron el plan (terna)
                </label>
                <label className="flex flex-wrap items-center gap-2 text-sm">
                  Máximo de expedientes por jurado
                  <input
                    aria-label="Máximo de expedientes por jurado"
                    className={cn(controlClase, "h-8 w-20")}
                    inputMode="numeric"
                    placeholder="Sin límite"
                    value={tope}
                    onChange={(e) => setTope(e.target.value.replace(/\D/g, ""))}
                  />
                </label>
              </div>
            </AcordeonItem>
          </Acordeon>

          <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <p className="text-xs text-grafito-600">El resultado queda registrado al instante.</p>
            <span className="flex gap-2">
              <Button variante="contorno" onClick={onCerrar} type="button">
                Cancelar
              </Button>
              <Button
                variante="primario"
                disabled={!suficientes || enCurso}
                onClick={() => void onSortear()}
                type="button"
              >
                <Dices size={16} />
                {enCurso ? "Sorteando…" : "Sortear"}
              </Button>
            </span>
          </div>
        </div>
      )}
    </Dialogo>
  );
}

function ResultadoSorteo({ s }: { s: SorteoDTO }) {
  return (
    <ol className="divide-y divide-slate-100 rounded-lg border border-slate-200">
      {s.resultado.map((r) => (
        <li key={`${r.juradoId}-${r.rol}`} className="flex items-center gap-3 px-3 py-2 text-sm">
          <span className="w-24 shrink-0 text-xs font-bold tracking-wider text-grafito-600 uppercase">
            {r.rol}
          </span>
          <span className="font-medium text-navy-950">{r.nombre}</span>
        </li>
      ))}
    </ol>
  );
}

/** Historial de sorteos del expediente: vigentes a la vista, anulados a pedido. */
export function HistorialSorteos({
  expedienteId,
  esStaff,
}: {
  expedienteId: string;
  esStaff: boolean;
}) {
  const avisar = useToast();
  const sorteos = useSorteos(expedienteId);
  const anular = useAnularSorteo(expedienteId);
  const [verAnulados, setVerAnulados] = useState(false);
  const [anulando, setAnulando] = useState<SorteoDTO | null>(null);
  const [motivo, setMotivo] = useState("");

  const todos = sorteos.data ?? [];
  if (sorteos.isPending || todos.length === 0) return null;
  const anulados = todos.filter((s) => s.estado === "ANULADO");
  const visibles = verAnulados ? todos : todos.filter((s) => s.estado === "VIGENTE");

  async function onAnular(): Promise<void> {
    if (!anulando) return;
    if (motivo.trim().length < 5) {
      avisar("Indica el motivo", "aviso");
      return;
    }
    try {
      await anular.mutateAsync({ sorteoId: anulando.id, motivo: motivo.trim() });
      avisar("Sorteo anulado: ya puedes sortear de nuevo");
      setAnulando(null);
      setMotivo("");
    } catch (e) {
      avisar(e instanceof Error ? e.message : "No se pudo anular", "error");
    }
  }

  return (
    <div className="mt-3">
      <div className="mb-1.5 flex items-center justify-between">
        <h4 className="text-xs font-bold tracking-wider text-grafito-600 uppercase">Sorteos</h4>
        {anulados.length > 0 && (
          <Button tamano="xs" variante="fantasma" onClick={() => setVerAnulados((v) => !v)}>
            {verAnulados ? "Ocultar anulados" : `Ver anulados (${anulados.length})`}
          </Button>
        )}
      </div>
      <Acordeon>
        {visibles.map((s) => (
          <AcordeonItem
            key={s.id}
            value={s.id}
            titulo={`${s.tipo === "COMPLETO" ? "Sorteo" : "Reemplazo"} · ${fechaHora(s.createdAt)}`}
            meta={<StatusBadge estado={s.estado} compacto />}
          >
            <div className="space-y-2 text-sm">
              <ResultadoSorteo s={s} />
              <p className="text-xs text-grafito-600">
                {s.modalidadActo === "VIRTUAL" ? "Virtual" : "Presencial"}
                {s.justificacion ? ` (${s.justificacion})` : ""} · tesista{" "}
                {s.asistenciaTesista ? "presente" : "ausente"}
                {s.sorteadoPor ? ` · por ${s.sorteadoPor}` : ""}
                {s.grabacionUrl && (
                  <>
                    {" · "}
                    <a
                      className="text-navy-800 underline"
                      href={s.grabacionUrl}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      grabación
                    </a>
                  </>
                )}
              </p>
              {s.motivo && <p className="text-xs">Motivo: {s.motivo}</p>}
              {s.excluidos.some((x) => x.motivo === "MANUAL") && (
                <p className="text-xs text-grafito-600">
                  Excluidos en el acto:{" "}
                  {s.excluidos
                    .filter((x) => x.motivo === "MANUAL")
                    .map((x) => x.nombre)
                    .join(", ")}
                </p>
              )}
              {s.anuladoMotivo && (
                <p className="text-xs text-red-800">Anulado: {s.anuladoMotivo}</p>
              )}
              <p
                className="flex items-center gap-1 text-[11px] text-grafito-600"
                title={`Semilla: ${s.semilla}`}
              >
                {s.verificado && (
                  <ShieldCheck size={12} className="text-verde-inst-700" aria-hidden />
                )}
                {s.verificado ? "Verificado" : "No verifica"} · {s.elegibles.length} participantes
              </p>
              {esStaff && s.tipo === "COMPLETO" && s.estado === "VIGENTE" && (
                <div className="flex justify-end">
                  <Button
                    tamano="xs"
                    variante="contorno"
                    onClick={() => setAnulando(s)}
                    type="button"
                  >
                    Anular sorteo
                  </Button>
                </div>
              )}
            </div>
          </AcordeonItem>
        ))}
      </Acordeon>

      {anulando && (
        <Dialogo
          abierto
          onAbierto={(v) => {
            if (!v) setAnulando(null);
          }}
          titulo="Anular sorteo"
          descripcion="El jurado queda libre para sortear de nuevo. Solo es posible antes del dictamen."
          ancho="max-w-md"
        >
          <div className="space-y-3 py-2">
            <Field etiqueta="Motivo">
              <input
                className={cn(controlClase, "h-10")}
                placeholder="Ej.: error en el acto"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
              />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variante="contorno" onClick={() => setAnulando(null)} type="button">
                Cancelar
              </Button>
              <Button
                variante="peligro"
                disabled={anular.isPending}
                onClick={() => void onAnular()}
                type="button"
              >
                Anular
              </Button>
            </div>
          </div>
        </Dialogo>
      )}
    </div>
  );
}
