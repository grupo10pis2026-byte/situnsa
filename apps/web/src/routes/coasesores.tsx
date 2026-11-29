import { Edit2, Plus, RotateCw, Search, Trash2, Users } from "lucide-react";
import { useId, useState } from "react";
import {
  type Autoridad,
  useActualizarAutoridad,
  useAutoridades,
  useCrearAutoridad,
  useEliminarAutoridad,
} from "../api/autoridades.js";
import { AppShell } from "../components/layout/app-shell.js";
import { Button } from "../components/ui/button.js";
import { Card, CardEncabezado } from "../components/ui/card.js";
import { ConfirmDialog } from "../components/ui/confirm-dialog.js";
import { DataTable } from "../components/ui/data-table.js";
import { Dialogo } from "../components/ui/dialog.js";
import { controlClase } from "../components/ui/field.js";
import { PageHeader } from "../components/ui/page-header.js";
import { StatCard } from "../components/ui/stat-card.js";
import { StatusBadge } from "../components/ui/status-badge.js";
import { useToast } from "../components/ui/toast.js";
import { cn } from "../utils/cn.js";

export function CoasesoresPage() {
  const idCampo = useId();
  const avisar = useToast();
  const query = useAutoridades({ tipo: "CO_ASESOR" });
  const crear = useCrearAutoridad();
  const actualizar = useActualizarAutoridad();
  const eliminar = useEliminarAutoridad();

  const [q, setQ] = useState("");
  const [modalAbierto, setModalAbierto] = useState(false);
  const [editando, setEditando] = useState<Autoridad | null>(null);
  const [eliminando, setEliminando] = useState<Autoridad | null>(null);

  const [f, setF] = useState({
    dni: "",
    grado: "Mg.",
    nombres: "",
    apellidos: "",
    email: "",
    telefono: "",
  });

  const items = (query.data ?? []).filter((a) => {
    if (!q.trim()) return true;
    const term = q.toLowerCase();
    return (
      a.dni.toLowerCase().includes(term) ||
      a.nombres.toLowerCase().includes(term) ||
      a.apellidos.toLowerCase().includes(term) ||
      a.email.toLowerCase().includes(term)
    );
  });

  function abrirNuevo() {
    setEditando(null);
    setF({
      dni: "",
      grado: "Mg.",
      nombres: "",
      apellidos: "",
      email: "",
      telefono: "",
    });
    setModalAbierto(true);
  }

  function abrirEditar(a: Autoridad) {
    setEditando(a);
    setF({
      dni: a.dni,
      grado: a.grado ?? "Mg.",
      nombres: a.nombres,
      apellidos: a.apellidos,
      email: a.email,
      telefono: a.telefono ?? "",
    });
    setModalAbierto(true);
  }

  async function onGuardar(): Promise<void> {
    if (!/^\d{8}$/.test(f.dni)) {
      avisar("El DNI debe tener 8 dígitos numéricos", "aviso");
      return;
    }
    if (!f.nombres.trim() || !f.apellidos.trim()) {
      avisar("Nombres y apellidos son obligatorios", "aviso");
      return;
    }
    if (!f.email.includes("@")) {
      avisar("Ingrese un correo electrónico válido", "aviso");
      return;
    }

    try {
      if (editando) {
        await actualizar.mutateAsync({
          id: editando.id,
          dni: f.dni,
          grado: f.grado || null,
          nombres: f.nombres.trim(),
          apellidos: f.apellidos.trim(),
          email: f.email.trim().toLowerCase(),
          telefono: f.telefono.trim() || null,
        });
        avisar("Co-asesor actualizado correctamente");
      } else {
        await crear.mutateAsync({
          tipo: "CO_ASESOR",
          dni: f.dni,
          grado: f.grado || undefined,
          nombres: f.nombres.trim(),
          apellidos: f.apellidos.trim(),
          email: f.email.trim().toLowerCase(),
          telefono: f.telefono.trim() || undefined,
        });
        avisar("Co-asesor registrado correctamente");
      }
      setModalAbierto(false);
      setEditando(null);
    } catch (e) {
      avisar(e instanceof Error ? e.message : "Error al guardar", "error");
    }
  }

  async function onEliminarConfirmado(): Promise<void> {
    if (!eliminando) return;
    try {
      await eliminar.mutateAsync(eliminando.id);
      avisar(`Co-asesor ${eliminando.nombres} ${eliminando.apellidos} eliminado`);
      setEliminando(null);
    } catch (e) {
      avisar(e instanceof Error ? e.message : "No se pudo eliminar", "error");
    }
  }

  async function onAlternarEstado(a: Autoridad): Promise<void> {
    try {
      await actualizar.mutateAsync({
        id: a.id,
        activo: !a.activo,
      });
      avisar(`Estado actualizado a ${!a.activo ? "Activo" : "Inactivo"}`);
    } catch (e) {
      avisar(e instanceof Error ? e.message : "Error al cambiar estado", "error");
    }
  }

  return (
    <AppShell activo="/coasesores">
      <PageHeader
        titulo="Gestión de Co-asesores"
        descripcion="Co-asesores de tesis que se eligen en los datos del expediente (etapas 01 y 02)."
        acciones={
          <span className="flex gap-2">
            <Button variante="contorno" onClick={() => void query.refetch()} type="button">
              <RotateCw size={15} />
              RECARGAR
            </Button>
            <Button variante="oscuro" onClick={abrirNuevo} type="button">
              <Plus size={16} />
              Nuevo Co-asesor
            </Button>
          </span>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        <StatCard
          etiqueta="Total Co-asesores"
          valor={(query.data ?? []).length}
          icono={<Users size={20} />}
          acento="bg-navy-950"
        />
        <StatCard
          etiqueta="Activos"
          valor={(query.data ?? []).filter((a) => a.activo).length}
          icono={<Users size={20} />}
          acento="bg-verde-inst-700"
        />
        <StatCard
          etiqueta="Inactivos"
          valor={(query.data ?? []).filter((a) => !a.activo).length}
          icono={<Users size={20} />}
          acento="bg-grafito-600"
        />
      </div>

      <Card>
        <CardEncabezado
          titulo="Padrón de Co-asesores"
          descripcion="Docentes que acompañan al asesor de tesis como co-asesores."
        />
        <div className="p-4 md:p-5 space-y-4">
          <div className="relative max-w-md">
            <Search
              size={16}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-grafito-600"
              aria-hidden
            />
            <input
              aria-label="Buscar co-asesor"
              className={cn(controlClase, "h-10 pl-9")}
              placeholder="Buscar por DNI, nombres, apellidos o correo…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>

          <DataTable
            cargando={query.isPending}
            vacio="No hay co-asesores registrados."
            columnas={[
              {
                encabezado: "Co-asesor",
                celda: (a) => (
                  <div>
                    <span className="font-semibold text-navy-950">
                      {a.grado ? `${a.grado} ` : ""}
                      {a.nombres} {a.apellidos}
                    </span>
                    <br />
                    <span className="text-xs tabular-nums text-grafito-600">
                      DNI {a.dni} · {a.email}
                    </span>
                  </div>
                ),
              },
              { encabezado: "Grado", celda: (a) => a.grado ?? "—" },
              { encabezado: "Teléfono", celda: (a) => a.telefono ?? "—" },
              {
                encabezado: "Estado",
                celda: (a) => <StatusBadge estado={a.activo ? "ACTIVO" : "CERRADO"} />,
              },
              {
                encabezado: "Acciones",
                clase: "text-right",
                celda: (a) => (
                  <div className="flex items-center justify-end gap-1.5">
                    <Button
                      tamano="sm"
                      variante="contorno"
                      onClick={() => void onAlternarEstado(a)}
                      type="button"
                    >
                      {a.activo ? "Desactivar" : "Activar"}
                    </Button>
                    <Button
                      tamano="sm"
                      variante="contorno"
                      onClick={() => abrirEditar(a)}
                      type="button"
                      aria-label="Editar co-asesor"
                    >
                      <Edit2 size={14} />
                    </Button>
                    <Button
                      tamano="sm"
                      variante="peligro"
                      onClick={() => setEliminando(a)}
                      type="button"
                      aria-label="Eliminar co-asesor"
                    >
                      <Trash2 size={14} />
                    </Button>
                  </div>
                ),
              },
            ]}
            filas={items}
          />
        </div>
      </Card>

      <Dialogo
        abierto={modalAbierto}
        onAbierto={setModalAbierto}
        titulo={editando ? "Modificar Co-asesor" : "Nuevo Co-asesor"}
        descripcion="Ingrese los datos oficiales del docente designado como co-asesor."
        ancho="max-w-xl"
      >
        <div className="space-y-4 py-2">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${idCampo}-1`}
                className="mb-1 block text-xs font-bold text-navy-950 uppercase"
              >
                DNI *
              </label>
              <input
                id={`${idCampo}-1`}
                className={cn(controlClase, "h-10")}
                placeholder="DNI (8 dígitos)"
                maxLength={8}
                value={f.dni}
                onChange={(e) => setF({ ...f, dni: e.target.value.replace(/\D/g, "") })}
              />
            </div>
            <div>
              <label
                htmlFor={`${idCampo}-2`}
                className="mb-1 block text-xs font-bold text-navy-950 uppercase"
              >
                Grado
              </label>
              <input
                id={`${idCampo}-2`}
                className={cn(controlClase, "h-10")}
                placeholder="Dr. / Dra. / Mg. / MSc."
                value={f.grado}
                onChange={(e) => setF({ ...f, grado: e.target.value })}
              />
            </div>
            <div>
              <label
                htmlFor={`${idCampo}-3`}
                className="mb-1 block text-xs font-bold text-navy-950 uppercase"
              >
                Nombres *
              </label>
              <input
                id={`${idCampo}-3`}
                className={cn(controlClase, "h-10")}
                placeholder="Nombres"
                value={f.nombres}
                onChange={(e) => setF({ ...f, nombres: e.target.value })}
              />
            </div>
            <div>
              <label
                htmlFor={`${idCampo}-4`}
                className="mb-1 block text-xs font-bold text-navy-950 uppercase"
              >
                Apellidos *
              </label>
              <input
                id={`${idCampo}-4`}
                className={cn(controlClase, "h-10")}
                placeholder="Apellidos"
                value={f.apellidos}
                onChange={(e) => setF({ ...f, apellidos: e.target.value })}
              />
            </div>
            <div>
              <label
                htmlFor={`${idCampo}-5`}
                className="mb-1 block text-xs font-bold text-navy-950 uppercase"
              >
                Correo *
              </label>
              <input
                id={`${idCampo}-5`}
                className={cn(controlClase, "h-10")}
                placeholder="correo@unsa.edu.pe"
                type="email"
                value={f.email}
                onChange={(e) => setF({ ...f, email: e.target.value })}
              />
            </div>
            <div>
              <label
                htmlFor={`${idCampo}-6`}
                className="mb-1 block text-xs font-bold text-navy-950 uppercase"
              >
                Teléfono
              </label>
              <input
                id={`${idCampo}-6`}
                className={cn(controlClase, "h-10")}
                placeholder="999999999"
                value={f.telefono}
                onChange={(e) => setF({ ...f, telefono: e.target.value })}
              />
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button variante="contorno" onClick={() => setModalAbierto(false)} type="button">
              Cancelar
            </Button>
            <Button
              variante="oscuro"
              disabled={crear.isPending || actualizar.isPending}
              onClick={() => void onGuardar()}
              type="button"
            >
              {editando ? "Guardar Cambios" : "Registrar Co-asesor"}
            </Button>
          </div>
        </div>
      </Dialogo>

      {eliminando && (
        <ConfirmDialog
          titulo="¿Eliminar co-asesor?"
          mensaje={`¿Está seguro de eliminar a ${eliminando.nombres} ${eliminando.apellidos}? Esta acción no se puede deshacer.`}
          confirmar="Sí, eliminar"
          cancelar="Cancelar"
          peligroso
          onConfirmar={() => void onEliminarConfirmado()}
          onCancelar={() => setEliminando(null)}
        />
      )}
    </AppShell>
  );
}
