import { Link } from "@tanstack/react-router";
import { Edit2, GraduationCap, Plus, RotateCw, Search, Trash2, Users } from "lucide-react";
import { useState } from "react";
import {
  type Autoridad,
  useActualizarAutoridad,
  useAutoridades,
  useCrearAutoridad,
  useEliminarAutoridad,
} from "../api/autoridades.js";
import { useAsesores, useCrearAsesor, useToggleAsesor } from "../api/catalogos.js";
import { diasHora, useTalleres } from "../api/taller.js";
import { AppShell } from "../components/layout/app-shell.js";
import { Button } from "../components/ui/button.js";
import { Card, CardEncabezado } from "../components/ui/card.js";
import { ConfirmDialog } from "../components/ui/confirm-dialog.js";
import { DataTable } from "../components/ui/data-table.js";
import { Dialogo } from "../components/ui/dialog.js";
import { EmptyState } from "../components/ui/empty-state.js";
import { controlClase } from "../components/ui/field.js";
import { PageHeader } from "../components/ui/page-header.js";
import { Select } from "../components/ui/select.js";
import { StatCard } from "../components/ui/stat-card.js";
import { StatusBadge } from "../components/ui/status-badge.js";
import { useToast } from "../components/ui/toast.js";
import { cn } from "../utils/cn.js";

/** P1 Lista de talleres: filtros combinables y tabla (RF-0200). */
export function TalleresPage() {
  const [periodo, setPeriodo] = useState("");
  const [estado, setEstado] = useState("");
  const [asesorDni, setAsesorDni] = useState("");
  const query = useTalleres({
    ...(periodo ? { periodo } : {}),
    ...(estado ? { estado } : {}),
    ...(asesorDni ? { asesorDni } : {}),
  });
  const opciones = useTalleres({
    ...(estado ? { estado } : {}),
    ...(asesorDni ? { asesorDni } : {}),
  });
  const asesores = useAsesores();
  const items = query.data?.items ?? [];
  const periodos: string[] = [
    ...new Set(
      (opciones.data?.items ?? []).map((t) => t.periodo).filter((p): p is string => p !== null),
    ),
  ].sort();
  const conFiltros = periodo !== "" || estado !== "" || asesorDni !== "";

  return (
    <AppShell activo="/talleres">
      <PageHeader
        titulo="Talleres de Tesis"
        descripcion="Administración de inscripciones, talleres, asesores, avance y asistencia."
        acciones={
          <Link className={cn("inline-flex")} to="/talleres/nuevo">
            <Button variante="exito" type="button">
              <Plus size={16} />
              NUEVO TALLER
            </Button>
          </Link>
        }
      />
      <Card>
        <div className="grid grid-cols-1 gap-2 p-4 md:grid-cols-3 md:p-5">
          <Select label="PERÍODO" value={periodo} onChange={setPeriodo}>
            <option value="">Todos</option>
            {periodos.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </Select>
          <Select label="ESTADO" value={estado} onChange={setEstado}>
            <option value="">Todos</option>
            <option value="ACTIVO">ACTIVO</option>
            <option value="CERRADO">CERRADO</option>
            <option value="CANCELADO">CANCELADO</option>
          </Select>
          <Select label="ASESOR" value={asesorDni} onChange={setAsesorDni}>
            <option value="">Todos</option>
            {(asesores.data ?? []).map((a) => (
              <option key={a.id} value={a.dni}>
                {a.nombres} {a.apellidos}
              </option>
            ))}
          </Select>
        </div>
      </Card>
      {items.length === 0 && !query.isPending ? (
        conFiltros ? (
          <EmptyState
            titulo="Sin resultados"
            descripcion="Ajusta los filtros para ver más talleres."
          />
        ) : (
          <EmptyState
            titulo="Aún no hay talleres. Crea el primero"
            accion={
              <Link to="/talleres/nuevo">
                <Button variante="oscuro" type="button">
                  <Plus size={16} />
                  Nuevo taller
                </Button>
              </Link>
            }
          />
        )
      ) : (
        <DataTable
          cargando={query.isPending}
          vacio="No existen talleres registrados."
          columnas={[
            { encabezado: "Taller", celda: (f) => <strong>{f.nombre}</strong> },
            { encabezado: "Asesor", celda: (f) => f.asesorNombre ?? "—" },
            { encabezado: "Período", celda: (f) => f.periodo ?? "—" },
            { encabezado: "Días y hora", celda: (f) => diasHora(f) },
            {
              encabezado: "Cupo",
              celda: (f) => (f.cupoMax !== null ? `${f.inscritos}/${f.cupoMax}` : `${f.inscritos}`),
            },
            {
              encabezado: "Sesiones",
              celda: (f) => `${f.sesiones.realizadas}/${f.sesiones.total}`,
            },
            { encabezado: "Estado", celda: (f) => <StatusBadge estado={f.estado} /> },
            {
              encabezado: "Acciones",
              celda: (f) => (
                <Link to="/taller/$id" params={{ id: f.id }}>
                  <Button tamano="sm" variante="contorno" type="button">
                    Ver
                  </Button>
                </Link>
              ),
            },
          ]}
          filas={items}
        />
      )}
    </AppShell>
  );
}

/** §13 Gestión de Asesores y Co-asesores: catálogo, agregar, modificar y eliminar. */
export function AsesoresPage() {
  const avisar = useToast();
  const query = useAutoridades();
  const crear = useCrearAutoridad();
  const actualizar = useActualizarAutoridad();
  const eliminar = useEliminarAutoridad();

  const [tipoFiltro, setTipoFiltro] = useState<"TODOS" | "ASESOR" | "CO_ASESOR">("TODOS");
  const [q, setQ] = useState("");
  const [modalAbierto, setModalAbierto] = useState(false);
  const [editando, setEditando] = useState<Autoridad | null>(null);
  const [eliminando, setEliminando] = useState<Autoridad | null>(null);

  const [f, setF] = useState({
    tipo: "ASESOR" as "ASESOR" | "CO_ASESOR",
    dni: "",
    grado: "Dr.",
    nombres: "",
    apellidos: "",
    email: "",
    telefono: "",
  });

  // Filtrar solo autoridades de tipo asesor o co-asesor
  const listaBase = (query.data ?? []).filter(
    (a) => a.tipo === "ASESOR" || a.tipo === "CO_ASESOR",
  );

  const items = listaBase.filter((a) => {
    if (tipoFiltro !== "TODOS" && a.tipo !== tipoFiltro) return false;
    if (!q.trim()) return true;
    const term = q.toLowerCase();
    return (
      a.dni.toLowerCase().includes(term) ||
      a.nombres.toLowerCase().includes(term) ||
      a.apellidos.toLowerCase().includes(term) ||
      a.email.toLowerCase().includes(term)
    );
  });

  function abrirNuevo(tipoPreseleccionado?: "ASESOR" | "CO_ASESOR") {
    setEditando(null);
    setF({
      tipo: tipoPreseleccionado ?? (tipoFiltro === "CO_ASESOR" ? "CO_ASESOR" : "ASESOR"),
      dni: "",
      grado: "Dr.",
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
      tipo: (a.tipo === "CO_ASESOR" ? "CO_ASESOR" : "ASESOR") as "ASESOR" | "CO_ASESOR",
      dni: a.dni,
      grado: a.grado ?? "Dr.",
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
          tipo: f.tipo,
          dni: f.dni,
          grado: f.grado || null,
          nombres: f.nombres.trim(),
          apellidos: f.apellidos.trim(),
          email: f.email.trim().toLowerCase(),
          telefono: f.telefono.trim() || null,
        });
        avisar(`${f.tipo === "CO_ASESOR" ? "Co-asesor" : "Asesor"} actualizado correctamente`);
      } else {
        await crear.mutateAsync({
          tipo: f.tipo,
          dni: f.dni,
          grado: f.grado || undefined,
          nombres: f.nombres.trim(),
          apellidos: f.apellidos.trim(),
          email: f.email.trim().toLowerCase(),
          telefono: f.telefono.trim() || undefined,
        });
        avisar(`${f.tipo === "CO_ASESOR" ? "Co-asesor" : "Asesor"} registrado correctamente`);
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
      avisar(`${eliminando.tipo === "CO_ASESOR" ? "Co-asesor" : "Asesor"} eliminado correctamente`);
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

  const conteoAsesores = listaBase.filter((a) => a.tipo === "ASESOR").length;
  const conteoCoAsesores = listaBase.filter((a) => a.tipo === "CO_ASESOR").length;

  return (
    <AppShell activo="/asesores">
      <PageHeader
        titulo="Gestión de Asesores y Co-asesores"
        descripcion="Catálogo oficial y administración de docentes asesores y co-asesores de tesis."
        acciones={
          <span className="flex gap-2">
            <Button variante="contorno" onClick={() => void query.refetch()} type="button">
              <RotateCw size={15} />
              RECARGAR
            </Button>
            <Button variante="oscuro" onClick={() => abrirNuevo("ASESOR")} type="button">
              <Plus size={16} />
              Nuevo Asesor / Co-asesor
            </Button>
          </span>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        <StatCard
          etiqueta="Total Registrados"
          valor={listaBase.length}
          icono={<Users size={20} />}
          acento="bg-navy-950"
        />
        <StatCard
          etiqueta="Asesores Principales"
          valor={conteoAsesores}
          icono={<GraduationCap size={20} />}
          acento="bg-verde-inst-700"
        />
        <StatCard
          etiqueta="Co-asesores"
          valor={conteoCoAsesores}
          icono={<Users size={20} />}
          acento="bg-dorado-500"
        />
      </div>

      <Card>
        <CardEncabezado
          titulo="Padrón de Asesores y Co-asesores"
          descripcion="Seleccione una pestaña o filtre para ver y gestionar a los docentes."
          accion={
            <div className="flex gap-1 bg-white/20 p-1 rounded-lg">
              <button
                type="button"
                className={cn(
                  "px-3 py-1 text-xs font-semibold rounded transition-colors",
                  tipoFiltro === "TODOS" ? "bg-white text-navy-950 shadow-sm" : "text-white hover:bg-white/10",
                )}
                onClick={() => setTipoFiltro("TODOS")}
              >
                Todos ({listaBase.length})
              </button>
              <button
                type="button"
                className={cn(
                  "px-3 py-1 text-xs font-semibold rounded transition-colors",
                  tipoFiltro === "ASESOR" ? "bg-white text-navy-950 shadow-sm" : "text-white hover:bg-white/10",
                )}
                onClick={() => setTipoFiltro("ASESOR")}
              >
                Asesores ({conteoAsesores})
              </button>
              <button
                type="button"
                className={cn(
                  "px-3 py-1 text-xs font-semibold rounded transition-colors",
                  tipoFiltro === "CO_ASESOR" ? "bg-white text-navy-950 shadow-sm" : "text-white hover:bg-white/10",
                )}
                onClick={() => setTipoFiltro("CO_ASESOR")}
              >
                Co-asesores ({conteoCoAsesores})
              </button>
            </div>
          }
        />
        <div className="p-4 md:p-5 space-y-4">
          <div className="relative max-w-md">
            <Search
              size={16}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-grafito-600"
              aria-hidden
            />
            <input
              aria-label="Buscar asesor o co-asesor"
              className={cn(controlClase, "h-10 pl-9")}
              placeholder="Buscar por DNI, nombres, apellidos o correo…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>

          <DataTable
            cargando={query.isPending}
            vacio="No existen registros bajo los filtros seleccionados."
            columnas={[
              {
                encabezado: "Docente",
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
              {
                encabezado: "Rol / Tipo",
                celda: (a) => (
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
                      a.tipo === "CO_ASESOR"
                        ? "bg-amber-100 text-amber-900 border border-amber-200"
                        : "bg-blue-100 text-blue-900 border border-blue-200",
                    )}
                  >
                    {a.tipo === "CO_ASESOR" ? "CO-ASESOR" : "ASESOR"}
                  </span>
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
                      aria-label="Editar"
                    >
                      <Edit2 size={14} />
                    </Button>
                    <Button
                      tamano="sm"
                      variante="peligro"
                      onClick={() => setEliminando(a)}
                      type="button"
                      aria-label="Eliminar"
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
        titulo={editando ? `Modificar ${f.tipo === "CO_ASESOR" ? "Co-asesor" : "Asesor"}` : "Nuevo Asesor o Co-asesor"}
        descripcion="Complete los datos del docente. Se sincronizará en los módulos de talleres y expedientes."
        ancho="max-w-xl"
      >
        <div className="space-y-4 py-2">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-navy-950 uppercase">Tipo de Rol *</label>
              <div className="flex gap-4">
                <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
                  <input
                    type="radio"
                    name="tipoAsesor"
                    checked={f.tipo === "ASESOR"}
                    onChange={() => setF({ ...f, tipo: "ASESOR" })}
                  />
                  <span>Asesor Principal</span>
                </label>
                <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
                  <input
                    type="radio"
                    name="tipoAsesor"
                    checked={f.tipo === "CO_ASESOR"}
                    onChange={() => setF({ ...f, tipo: "CO_ASESOR" })}
                  />
                  <span>Co-asesor</span>
                </label>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-navy-950 uppercase">DNI *</label>
              <input
                className={cn(controlClase, "h-10")}
                placeholder="DNI (8 dígitos)"
                maxLength={8}
                value={f.dni}
                onChange={(e) => setF({ ...f, dni: e.target.value.replace(/\D/g, "") })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-navy-950 uppercase">Grado</label>
              <input
                className={cn(controlClase, "h-10")}
                placeholder="Dr. / Dra. / Mg. / MSc."
                value={f.grado}
                onChange={(e) => setF({ ...f, grado: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-navy-950 uppercase">Nombres *</label>
              <input
                className={cn(controlClase, "h-10")}
                placeholder="Nombres"
                value={f.nombres}
                onChange={(e) => setF({ ...f, nombres: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-navy-950 uppercase">Apellidos *</label>
              <input
                className={cn(controlClase, "h-10")}
                placeholder="Apellidos"
                value={f.apellidos}
                onChange={(e) => setF({ ...f, apellidos: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-navy-950 uppercase">Correo *</label>
              <input
                className={cn(controlClase, "h-10")}
                placeholder="docente@unsa.edu.pe"
                type="email"
                value={f.email}
                onChange={(e) => setF({ ...f, email: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-navy-950 uppercase">Teléfono</label>
              <input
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
              {editando ? "Guardar Cambios" : "Registrar"}
            </Button>
          </div>
        </div>
      </Dialogo>

      {eliminando && (
        <ConfirmDialog
          titulo={`¿Eliminar ${eliminando.tipo === "CO_ASESOR" ? "co-asesor" : "asesor"}?`}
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
