import type { ConfigEncuestaDTO, LanzamientoEncuestaDTO } from "@pis/contracts";
import {
  ArrowDown,
  ArrowUp,
  ClipboardList,
  Pencil,
  Plus,
  Rocket,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import {
  type OperacionEncuesta,
  useConfigEncuesta,
  useOperarEncuesta,
} from "../../api/encuestas.js";
import { fechaLarga } from "../../api/taller.js";
import { cn } from "../../utils/cn.js";
import { Button } from "../ui/button.js";
import { Card, CardEncabezado } from "../ui/card.js";
import { ConfirmDialog } from "../ui/confirm-dialog.js";
import { DataTable } from "../ui/data-table.js";
import { EmptyState } from "../ui/empty-state.js";
import { controlClase, Field } from "../ui/field.js";
import { Select } from "../ui/select.js";
import { StatusBadge } from "../ui/status-badge.js";
import { useToast } from "../ui/toast.js";

/**
 * Encuesta de satisfacción (pedido del cliente): una sola encuesta para
 * todos los talleres, escala 1 a 5. El Administrador edita las preguntas y
 * programa en qué fecha se lanza a cada taller y cuántos días hay para
 * responder. Ese día los alumnos reciben el aviso en la campana y por correo.
 */

type Operar = ReturnType<typeof useOperarEncuesta>;

function useEjecutar(operar: Operar) {
  const avisar = useToast();
  return async (op: OperacionEncuesta, mensajeOk: string): Promise<boolean> => {
    try {
      await operar.mutateAsync(op);
      avisar(mensajeOk);
      return true;
    } catch (e) {
      avisar(e instanceof Error ? e.message : "No se pudo guardar", "error");
      return false;
    }
  };
}

function Titulo({ icono, texto }: { icono: ReactNode; texto: string }) {
  return (
    <span className="flex items-center gap-2">
      <span className="text-navy-800">{icono}</span>
      {texto}
    </span>
  );
}

export function ConfiguracionEncuestaPanel() {
  const q = useConfigEncuesta();
  const operar = useOperarEncuesta();
  if (q.isPending) return <p className="text-sm text-grafito-600">Cargando encuesta…</p>;
  if (q.isError || !q.data)
    return (
      <EmptyState
        titulo="No se pudo cargar la encuesta"
        descripcion={q.error instanceof Error ? q.error.message : undefined}
      />
    );
  return (
    <div className="space-y-4">
      <PreguntasCard config={q.data} operar={operar} />
      <LanzamientosCard config={q.data} operar={operar} />
    </div>
  );
}

// ── Preguntas ─────────────────────────────────────────────────────────

function PreguntasCard({ config, operar }: { config: ConfigEncuestaDTO; operar: Operar }) {
  const ejecutar = useEjecutar(operar);
  const [nueva, setNueva] = useState("");
  const ids = config.preguntas.map((p) => p.id);
  const mover = (i: number, d: -1 | 1) => {
    const otro = ids[i + d];
    const este = ids[i];
    if (!otro || !este) return;
    const orden = [...ids];
    orden[i] = otro;
    orden[i + d] = este;
    void ejecutar({ tipo: "ordenar", ids: orden }, "Orden actualizado");
  };
  return (
    <Card>
      <CardEncabezado
        titulo={<Titulo icono={<ClipboardList size={15} />} texto="Encuesta de satisfacción" />}
        descripcion="Una sola encuesta para todos los talleres; cada pregunta se responde del 1 (muy en desacuerdo) al 5 (muy de acuerdo). Los cambios valen para las próximas respuestas."
      />
      <div className="space-y-3 p-4 md:p-5">
        <ol className="divide-y divide-slate-200/70 rounded-lg border border-slate-200">
          {config.preguntas.map((p, i) => (
            <PreguntaFila
              key={p.id}
              pregunta={p}
              nro={i + 1}
              primera={i === 0}
              ultima={i === config.preguntas.length - 1}
              unica={config.preguntas.length === 1}
              operar={operar}
              onMover={(d) => mover(i, d)}
            />
          ))}
        </ol>
        <div className="flex flex-col gap-2 md:flex-row">
          <input
            aria-label="Nueva pregunta"
            className={cn(controlClase, "h-9 flex-1")}
            maxLength={300}
            placeholder="Escribe una nueva pregunta"
            value={nueva}
            onChange={(e) => setNueva(e.target.value)}
          />
          <Button
            tamano="sm"
            variante="oscuro"
            disabled={nueva.trim().length < 5 || operar.isPending}
            onClick={() =>
              void ejecutar({ tipo: "crear", texto: nueva }, "Pregunta agregada").then((ok) => {
                if (ok) setNueva("");
              })
            }
            type="button"
          >
            <Plus size={14} />
            Agregar pregunta
          </Button>
        </div>
      </div>
    </Card>
  );
}

function PreguntaFila({
  pregunta,
  nro,
  primera,
  ultima,
  unica,
  operar,
  onMover,
}: {
  pregunta: ConfigEncuestaDTO["preguntas"][number];
  nro: number;
  primera: boolean;
  ultima: boolean;
  unica: boolean;
  operar: Operar;
  onMover: (d: -1 | 1) => void;
}) {
  const ejecutar = useEjecutar(operar);
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(pregunta.texto);
  const [quitar, setQuitar] = useState(false);
  useEffect(() => setTexto(pregunta.texto), [pregunta.texto]);
  return (
    <li className="flex flex-wrap items-center gap-2 px-3 py-2">
      <span className="w-6 text-sm font-bold tabular-nums text-grafito-600">{nro}.</span>
      {editando ? (
        <input
          aria-label={`Texto de la pregunta ${nro}`}
          className={cn(controlClase, "h-9 min-w-0 flex-1")}
          maxLength={300}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
      ) : (
        <span className="min-w-0 flex-1 text-sm">
          {pregunta.texto}
          {pregunta.usos > 0 && (
            <span className="ml-1.5 text-xs text-grafito-600">
              ({pregunta.usos} respuesta{pregunta.usos === 1 ? "" : "s"})
            </span>
          )}
        </span>
      )}
      <span className="flex items-center gap-1">
        {editando ? (
          <>
            <Button
              tamano="xs"
              variante="oscuro"
              disabled={texto.trim().length < 5 || operar.isPending}
              onClick={() =>
                void ejecutar(
                  { tipo: "editar", id: pregunta.id, texto },
                  "Pregunta actualizada",
                ).then((ok) => ok && setEditando(false))
              }
              type="button"
            >
              <Save size={13} />
              Guardar
            </Button>
            <Button
              aria-label="Cancelar edición"
              tamano="xs"
              variante="fantasma"
              onClick={() => {
                setTexto(pregunta.texto);
                setEditando(false);
              }}
              type="button"
            >
              <X size={13} />
            </Button>
          </>
        ) : (
          <>
            <Button
              aria-label={`Subir la pregunta ${nro}`}
              tamano="xs"
              variante="fantasma"
              disabled={primera || operar.isPending}
              onClick={() => onMover(-1)}
              type="button"
            >
              <ArrowUp size={13} />
            </Button>
            <Button
              aria-label={`Bajar la pregunta ${nro}`}
              tamano="xs"
              variante="fantasma"
              disabled={ultima || operar.isPending}
              onClick={() => onMover(1)}
              type="button"
            >
              <ArrowDown size={13} />
            </Button>
            <Button
              aria-label={`Editar la pregunta ${nro}`}
              tamano="xs"
              variante="contorno"
              onClick={() => setEditando(true)}
              type="button"
            >
              <Pencil size={13} />
            </Button>
            <Button
              aria-label={`Quitar la pregunta ${nro}`}
              tamano="xs"
              variante="fantasma"
              disabled={unica || operar.isPending}
              title={unica ? "La encuesta necesita al menos una pregunta" : undefined}
              onClick={() => setQuitar(true)}
              type="button"
            >
              <Trash2 size={13} />
            </Button>
          </>
        )}
      </span>
      {quitar && (
        <ConfirmDialog
          titulo="Quitar la pregunta"
          mensaje={
            pregunta.usos > 0
              ? "Ya tiene respuestas: deja de preguntarse, pero sus resultados anteriores se conservan."
              : "Se quita de la encuesta."
          }
          confirmar="Quitar"
          onConfirmar={() => {
            setQuitar(false);
            void ejecutar({ tipo: "eliminar", id: pregunta.id }, "Pregunta quitada");
          }}
          onCancelar={() => setQuitar(false)}
        />
      )}
    </li>
  );
}

// ── Lanzamientos ──────────────────────────────────────────────────────

const ETIQUETA_ESTADO: Record<LanzamientoEncuestaDTO["estado"], string> = {
  PROGRAMADA: "Programada",
  ABIERTA: "Abierta",
  CERRADA: "Cerrada",
};
/** Colores de StatusBadge por estado conocido. */
const ESTADO_BADGE: Record<LanzamientoEncuestaDTO["estado"], string> = {
  PROGRAMADA: "PENDIENTE",
  ABIERTA: "EN_CURSO",
  CERRADA: "FINALIZADO",
};

function LanzamientosCard({ config, operar }: { config: ConfigEncuestaDTO; operar: Operar }) {
  const ejecutar = useEjecutar(operar);
  const [f, setF] = useState({ tallerId: "", fecha: config.hoy, dias: config.diasPlazoDefecto });
  const [cancelar, setCancelar] = useState<LanzamientoEncuestaDTO | null>(null);
  const valido =
    f.tallerId !== "" && /^\d{4}-\d{2}-\d{2}$/.test(f.fecha) && f.dias >= 1 && f.dias <= 30;
  return (
    <Card>
      <CardEncabezado
        titulo={<Titulo icono={<Rocket size={15} />} texto="Lanzar la encuesta a un taller" />}
        descripcion="Elige el taller, el día en que se abre y cuántos días tienen los alumnos para responder. Ese día reciben el aviso en la campana y por correo. Si un alumno no responde, no pasa nada."
      />
      <div className="space-y-4 p-4 md:p-5">
        <div className="grid grid-cols-1 items-end gap-2 md:grid-cols-[1fr_170px_140px_auto]">
          <Select label="Taller" value={f.tallerId} onChange={(v) => setF({ ...f, tallerId: v })}>
            <option value="">Elige un taller…</option>
            {config.talleres.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nombre}
              </option>
            ))}
          </Select>
          <Field etiqueta="Se abre el">
            <input
              aria-label="Fecha de lanzamiento"
              className={cn(controlClase, "h-9")}
              min={config.hoy}
              type="date"
              value={f.fecha}
              onChange={(e) => setF({ ...f, fecha: e.target.value })}
            />
          </Field>
          <Field etiqueta="Días para responder">
            <input
              aria-label="Días para responder"
              className={cn(controlClase, "h-9")}
              max={30}
              min={1}
              type="number"
              value={f.dias}
              onChange={(e) => setF({ ...f, dias: Number(e.target.value) })}
            />
          </Field>
          <Button
            tamano="sm"
            variante="oscuro"
            disabled={!valido || operar.isPending}
            onClick={() =>
              void ejecutar(
                { tipo: "lanzar", tallerId: f.tallerId, fecha: f.fecha, dias: f.dias },
                f.fecha === config.hoy
                  ? "Encuesta abierta: los alumnos ya recibieron el aviso"
                  : "Encuesta programada",
              ).then((ok) => ok && setF({ ...f, tallerId: "" }))
            }
            type="button"
          >
            <Rocket size={14} />
            {f.fecha === config.hoy ? "Lanzar hoy" : "Programar"}
          </Button>
        </div>
        <DataTable
          vacio="Aún no se lanzó la encuesta a ningún taller."
          filas={config.lanzamientos}
          columnas={[
            { encabezado: "Taller", celda: (l) => <strong>{l.taller}</strong> },
            {
              encabezado: "Plazo",
              celda: (l) => (
                <span>
                  {fechaLarga(l.fechaLanzamiento)} al {fechaLarga(l.fechaLimite)}
                  <span className="block text-xs text-grafito-600">{l.dias} días</span>
                </span>
              ),
            },
            {
              encabezado: "Estado",
              celda: (l) => (
                <StatusBadge estado={ESTADO_BADGE[l.estado]} etiqueta={ETIQUETA_ESTADO[l.estado]} />
              ),
            },
            {
              encabezado: "Respondieron",
              clase: "text-right",
              celda: (l) => (
                <span className="tabular-nums">
                  {l.respondidas} de {l.invitados}
                </span>
              ),
            },
            {
              encabezado: "Acciones",
              clase: "text-right",
              celda: (l) =>
                l.estado === "PROGRAMADA" ? (
                  <Button
                    tamano="xs"
                    variante="fantasma"
                    onClick={() => setCancelar(l)}
                    type="button"
                  >
                    Cancelar
                  </Button>
                ) : (
                  <span className="text-xs text-grafito-600">
                    {l.avisadoAt ? "Aviso enviado" : "—"}
                  </span>
                ),
            },
          ]}
        />
      </div>
      {cancelar && (
        <ConfirmDialog
          titulo="Cancelar el lanzamiento"
          mensaje={`La encuesta de ${cancelar.taller} programada para el ${fechaLarga(cancelar.fechaLanzamiento)} no se abrirá.`}
          confirmar="Cancelar lanzamiento"
          onConfirmar={() => {
            const id = cancelar.id;
            setCancelar(null);
            void ejecutar({ tipo: "cancelar", id }, "Lanzamiento cancelado");
          }}
          onCancelar={() => setCancelar(null)}
        />
      )}
    </Card>
  );
}
