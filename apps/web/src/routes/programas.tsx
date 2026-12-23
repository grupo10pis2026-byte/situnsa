/**
 * Segundas especialidades: catálogo de programas que se ofrecen en la Mesa de
 * Partes y en los expedientes. Una en uso no se elimina: se desactiva.
 */
import {
  CheckCircle2,
  Edit2,
  GraduationCap,
  PauseCircle,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import {
  type ProgramaGestionDTO,
  useActualizarPrograma,
  useCrearPrograma,
  useEliminarPrograma,
  useProgramasGestion,
} from "../api/catalogos.js";
import { AppShell } from "../components/layout/app-shell.js";
import { Button } from "../components/ui/button.js";
import { Card, CardEncabezado } from "../components/ui/card.js";
import { ConfirmDialog } from "../components/ui/confirm-dialog.js";
import { DataTable } from "../components/ui/data-table.js";
import { Dialogo } from "../components/ui/dialog.js";
import { EmptyState } from "../components/ui/empty-state.js";
import { controlClase, Field } from "../components/ui/field.js";
import { PageHeader } from "../components/ui/page-header.js";
import { StatCard } from "../components/ui/stat-card.js";
import { StatusBadge } from "../components/ui/status-badge.js";
import { useToast } from "../components/ui/toast.js";
import { cn } from "../utils/cn.js";

const PREFIJO = "SEGUNDA ESPECIALIDAD EN ";

const mensaje = (e: unknown) => (e instanceof Error ? e.message : "Operación fallida");

/** Para buscar sin depender de tildes ni mayúsculas. */
const plano = (v: string) => v.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function ProgramaDialogo({
  programa,
  onCerrar,
}: {
  /** null = registrar una nueva. */
  programa: ProgramaGestionDTO | null;
  onCerrar: () => void;
}) {
  const avisar = useToast();
  const crear = useCrearPrograma();
  const actualizar = useActualizarPrograma();
  const [codigo, setCodigo] = useState(programa?.codigo ?? "");
  const [nombre, setNombre] = useState(programa?.nombre ?? PREFIJO);
  const [error, setError] = useState<string | null>(null);
  const guardando = crear.isPending || actualizar.isPending;

  async function onGuardar(e: FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    if (!programa && !/^[A-Z0-9]{2,16}$/.test(codigo)) {
      setError("El código lleva de 2 a 16 letras o números, sin espacios");
      return;
    }
    if (nombre.trim().length < 5 || nombre.trim() === PREFIJO.trim()) {
      setError("Escriba el nombre completo de la segunda especialidad");
      return;
    }
    try {
      if (programa) await actualizar.mutateAsync({ codigo: programa.codigo, nombre });
      else await crear.mutateAsync({ codigo, nombre });
      avisar(programa ? "Segunda especialidad actualizada" : "Segunda especialidad registrada");
      onCerrar();
    } catch (err) {
      setError(mensaje(err));
    }
  }

  return (
    <Dialogo
      abierto
      onAbierto={(v) => !v && onCerrar()}
      titulo={programa ? "Editar segunda especialidad" : "Nueva segunda especialidad"}
      descripcion="El nombre aparece en los formularios y en los documentos del trámite."
      ancho="max-w-xl"
    >
      <form className="space-y-4 py-2" onSubmit={(e) => void onGuardar(e)}>
        <Field
          etiqueta="Código *"
          ayuda={programa ? "El código no se puede cambiar." : "Abreviatura corta, p. ej. SIS."}
        >
          <input
            className={cn(controlClase, "h-10")}
            disabled={programa !== null}
            maxLength={16}
            value={codigo}
            onChange={(e) => setCodigo(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
          />
        </Field>
        <Field etiqueta="Nombre *" ayuda="Nombre oficial completo. Se guarda en mayúsculas.">
          <textarea
            className={cn(controlClase, "min-h-20 uppercase")}
            maxLength={160}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
          />
        </Field>
        {programa && programa.usos > 0 && (
          <p className="rounded-lg bg-aviso-100 p-3 text-sm text-aviso-800">
            Los {programa.usos} registro(s) que ya usan esta especialidad conservan el nombre
            anterior. El cambio rige para los nuevos.
          </p>
        )}
        {error && (
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800" role="alert">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
          <Button variante="contorno" onClick={onCerrar} type="button">
            Cancelar
          </Button>
          <Button variante="oscuro" disabled={guardando} type="submit">
            {programa ? "Guardar cambios" : "Registrar"}
          </Button>
        </div>
      </form>
    </Dialogo>
  );
}

export function ProgramasPage() {
  const avisar = useToast();
  const query = useProgramasGestion();
  const actualizar = useActualizarPrograma();
  const eliminar = useEliminarPrograma();
  const [q, setQ] = useState("");
  const [editando, setEditando] = useState<ProgramaGestionDTO | "nueva" | null>(null);
  const [eliminando, setEliminando] = useState<ProgramaGestionDTO | null>(null);

  const todos = query.data ?? [];
  const activos = todos.filter((p) => p.activo).length;
  const filas = todos
    .filter((p) => plano(`${p.codigo} ${p.nombre}`).includes(plano(q.trim())))
    .map((p) => ({ ...p, id: p.codigo }));

  async function onAlternar(p: ProgramaGestionDTO): Promise<void> {
    try {
      await actualizar.mutateAsync({ codigo: p.codigo, activo: !p.activo });
      avisar(p.activo ? "Ya no se ofrece en los registros nuevos" : "Disponible de nuevo");
    } catch (e) {
      avisar(mensaje(e), "error");
    }
  }

  async function onEliminar(p: ProgramaGestionDTO): Promise<void> {
    setEliminando(null);
    try {
      await eliminar.mutateAsync(p.codigo);
      avisar("Segunda especialidad eliminada");
    } catch (e) {
      avisar(mensaje(e), "error");
    }
  }

  return (
    <AppShell activo="/programas">
      <PageHeader
        titulo="Segundas especialidades"
        descripcion="Programas que se pueden elegir en la Mesa de Partes, los expedientes y el Taller."
        acciones={
          <Button variante="oscuro" onClick={() => setEditando("nueva")} type="button">
            <Plus size={16} />
            Nueva especialidad
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        <StatCard
          etiqueta="Total"
          valor={todos.length}
          icono={<GraduationCap size={20} />}
          acento="bg-navy-950"
        />
        <StatCard
          etiqueta="Activas"
          valor={activos}
          icono={<CheckCircle2 size={20} />}
          acento="bg-verde-inst-700"
        />
        <StatCard
          etiqueta="Inactivas"
          valor={todos.length - activos}
          icono={<PauseCircle size={20} />}
          acento="bg-grafito-600"
        />
      </div>

      <Card>
        <CardEncabezado
          titulo="Catálogo"
          descripcion="Las inactivas no se ofrecen en registros nuevos; los trámites en curso las conservan."
        />
        <div className="space-y-4 p-4 md:p-5">
          <div className="relative max-w-md">
            <Search
              size={16}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-grafito-600"
              aria-hidden
            />
            <input
              aria-label="Buscar segunda especialidad"
              className={cn(controlClase, "h-10 pl-9")}
              placeholder="Buscar por código o nombre…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>

          {query.isError ? (
            <EmptyState titulo={mensaje(query.error)} />
          ) : (
            <DataTable
              cargando={query.isPending}
              vacio={
                q.trim()
                  ? "Ninguna segunda especialidad coincide con la búsqueda."
                  : "No hay segundas especialidades registradas."
              }
              columnas={[
                {
                  encabezado: "Código",
                  celda: (p) => <span className="font-semibold tabular-nums">{p.codigo}</span>,
                },
                {
                  encabezado: "Nombre",
                  celda: (p) => <span className="font-semibold text-navy-950">{p.nombre}</span>,
                },
                {
                  encabezado: "Registros",
                  celda: (p) => <span className="tabular-nums">{p.usos}</span>,
                },
                {
                  encabezado: "Estado",
                  celda: (p) => <StatusBadge estado={p.activo ? "ACTIVA" : "INACTIVA"} />,
                },
                {
                  encabezado: "Acciones",
                  clase: "text-right",
                  celda: (p) => (
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        tamano="sm"
                        variante="contorno"
                        disabled={actualizar.isPending}
                        onClick={() => void onAlternar(p)}
                        type="button"
                      >
                        {p.activo ? "Desactivar" : "Activar"}
                      </Button>
                      <Button
                        tamano="sm"
                        variante="contorno"
                        onClick={() => setEditando(p)}
                        type="button"
                        aria-label={`Editar ${p.nombre}`}
                      >
                        <Edit2 size={14} />
                      </Button>
                      <Button
                        tamano="sm"
                        variante="peligro"
                        disabled={p.usos > 0}
                        title={p.usos > 0 ? "En uso: solo se puede desactivar" : undefined}
                        onClick={() => setEliminando(p)}
                        type="button"
                        aria-label={`Eliminar ${p.nombre}`}
                      >
                        <Trash2 size={14} />
                      </Button>
                    </div>
                  ),
                },
              ]}
              filas={filas}
            />
          )}
        </div>
      </Card>

      {editando && (
        <ProgramaDialogo
          programa={editando === "nueva" ? null : editando}
          onCerrar={() => setEditando(null)}
        />
      )}
      {eliminando && (
        <ConfirmDialog
          titulo="¿Eliminar segunda especialidad?"
          mensaje={`Se eliminará «${eliminando.nombre}» del catálogo. Esta acción no se puede deshacer.`}
          confirmar="Sí, eliminar"
          peligroso
          onConfirmar={() => void onEliminar(eliminando)}
          onCancelar={() => setEliminando(null)}
        />
      )}
    </AppShell>
  );
}
