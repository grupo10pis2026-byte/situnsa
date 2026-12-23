import { Edit2, GraduationCap, Plus, RotateCw, Search, Trash2, Users } from "lucide-react";
import { useState } from "react";
import {
  type Tesista,
  useActualizarTesista,
  useCrearTesista,
  useEliminarTesista,
  useTesistas,
} from "../api/tesistas.js";
import { AppShell } from "../components/layout/app-shell.js";
import { Button } from "../components/ui/button.js";
import { Card, CardEncabezado } from "../components/ui/card.js";
import { ConfirmDialog } from "../components/ui/confirm-dialog.js";
import { DataTable } from "../components/ui/data-table.js";
import { Dialogo } from "../components/ui/dialog.js";
import { controlClase, Field } from "../components/ui/field.js";
import { PageHeader } from "../components/ui/page-header.js";
import { StatCard } from "../components/ui/stat-card.js";
import { StatusBadge } from "../components/ui/status-badge.js";
import { useToast } from "../components/ui/toast.js";
import { cn } from "../utils/cn.js";

export function TesistasPage() {
  const avisar = useToast();
  const [q, setQ] = useState("");
  const query = useTesistas({ q });
  const crear = useCrearTesista();
  const actualizar = useActualizarTesista();
  const eliminar = useEliminarTesista();

  const [modalAbierto, setModalAbierto] = useState(false);
  const [editando, setEditando] = useState<Tesista | null>(null);
  const [eliminando, setEliminando] = useState<Tesista | null>(null);

  const [f, setF] = useState({
    dni: "",
    cui: "",
    nombres: "",
    apellidoPaterno: "",
    apellidoMaterno: "",
    email: "",
    telefono: "",
    nacionalidad: "PERUANA",
    ciudad: "AREQUIPA",
    direccion: "",
    grado: "",
  });

  const items = query.data ?? [];

  function abrirNuevo() {
    setEditando(null);
    setF({
      dni: "",
      cui: "",
      nombres: "",
      apellidoPaterno: "",
      apellidoMaterno: "",
      email: "",
      telefono: "",
      nacionalidad: "PERUANA",
      ciudad: "AREQUIPA",
      direccion: "",
      grado: "",
    });
    setModalAbierto(true);
  }

  function abrirEditar(t: Tesista) {
    setEditando(t);
    setF({
      dni: t.dni,
      cui: t.cui ?? "",
      nombres: t.nombres,
      apellidoPaterno: t.apellidoPaterno,
      apellidoMaterno: t.apellidoMaterno,
      email: t.email,
      telefono: t.telefono ?? "",
      nacionalidad: t.nacionalidad ?? "PERUANA",
      ciudad: t.ciudad ?? "AREQUIPA",
      direccion: t.direccion ?? "",
      grado: t.grado ?? "",
    });
    setModalAbierto(true);
  }

  async function onGuardar(): Promise<void> {
    if (!/^\d{8}$/.test(f.dni)) {
      avisar("El DNI debe tener 8 dígitos numéricos", "aviso");
      return;
    }
    if (!f.nombres.trim() || !f.apellidoPaterno.trim()) {
      avisar("Nombres y apellido paterno son obligatorios", "aviso");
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
          cui: f.cui.trim() || null,
          nombres: f.nombres.trim(),
          apellidoPaterno: f.apellidoPaterno.trim(),
          apellidoMaterno: f.apellidoMaterno.trim(),
          email: f.email.trim().toLowerCase(),
          telefono: f.telefono.trim() || null,
          nacionalidad: f.nacionalidad.trim() || null,
          ciudad: f.ciudad.trim() || null,
          direccion: f.direccion.trim() || null,
          grado: f.grado.trim() || null,
        });
        avisar("Datos del tesista actualizados. Los cambios se sincronizaron en sus expedientes.");
      } else {
        await crear.mutateAsync({
          dni: f.dni,
          cui: f.cui.trim() || undefined,
          nombres: f.nombres.trim(),
          apellidoPaterno: f.apellidoPaterno.trim(),
          apellidoMaterno: f.apellidoMaterno.trim(),
          email: f.email.trim().toLowerCase(),
          telefono: f.telefono.trim() || undefined,
          nacionalidad: f.nacionalidad.trim() || undefined,
          ciudad: f.ciudad.trim() || undefined,
          direccion: f.direccion.trim() || undefined,
          grado: f.grado.trim() || undefined,
        });
        avisar("Tesista registrado correctamente");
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
      avisar(`Tesista ${eliminando.nombres} ${eliminando.apellidos} procesado`);
      setEliminando(null);
    } catch (e) {
      avisar(e instanceof Error ? e.message : "No se pudo eliminar", "error");
    }
  }

  async function onAlternarEstado(t: Tesista): Promise<void> {
    try {
      await actualizar.mutateAsync({
        id: t.id,
        activo: !t.activo,
      });
      avisar(`Estado de ${t.nombres} actualizado a ${!t.activo ? "Activo" : "Inactivo"}`);
    } catch (e) {
      avisar(e instanceof Error ? e.message : "Error al cambiar estado", "error");
    }
  }

  return (
    <AppShell activo="/tesistas">
      <PageHeader
        titulo="Gestión de Tesistas"
        descripcion="Padrón centralizado de estudiantes validados y participantes en programas de titulación."
        acciones={
          <span className="flex gap-2">
            <Button variante="contorno" onClick={() => void query.refetch()} type="button">
              <RotateCw size={15} />
              RECARGAR
            </Button>
            <Button variante="oscuro" onClick={abrirNuevo} type="button">
              <Plus size={16} />
              Nuevo Tesista
            </Button>
          </span>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        <StatCard
          etiqueta="Total Tesistas"
          valor={items.length}
          icono={<Users size={20} />}
          acento="bg-navy-950"
        />
        <StatCard
          etiqueta="Activos"
          valor={items.filter((t) => t.activo).length}
          icono={<Users size={20} />}
          acento="bg-verde-inst-700"
        />
        <StatCard
          etiqueta="Con Expediente"
          valor={items.filter((t) => t.expedienteCodigo).length}
          icono={<GraduationCap size={20} />}
          acento="bg-dorado-500"
        />
      </div>

      <Card>
        <CardEncabezado
          titulo="Padrón de Tesistas"
          descripcion="Los datos modificados aquí se sincronizan automáticamente en los expedientes y formularios de etapas."
        />
        <div className="p-4 md:p-5 space-y-4">
          <div className="relative max-w-md">
            <Search
              size={16}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-grafito-600"
              aria-hidden
            />
            <input
              aria-label="Buscar tesista"
              className={cn(controlClase, "h-10 pl-9")}
              placeholder="Buscar por DNI, CUI, nombres, apellidos o correo…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>

          <DataTable
            cargando={query.isPending}
            vacio="No existen tesistas registrados."
            columnas={[
              {
                encabezado: "Tesista",
                celda: (t) => (
                  <div>
                    <span className="font-semibold text-navy-950">
                      {t.nombres} {t.apellidos}
                    </span>
                    <br />
                    <span className="text-xs tabular-nums text-grafito-600">
                      DNI: {t.dni} {t.cui ? `· CUI: ${t.cui}` : ""}
                    </span>
                  </div>
                ),
              },
              {
                encabezado: "Contacto",
                celda: (t) => (
                  <div className="text-xs">
                    <span className="font-medium text-navy-900">{t.email}</span>
                    <br />
                    <span className="text-grafito-600">{t.telefono ?? "Sin teléfono"}</span>
                  </div>
                ),
              },
              {
                encabezado: "Ubicación",
                celda: (t) => (
                  <div className="text-xs text-grafito-700">
                    <span>{t.ciudad ?? "—"}</span>
                    {t.direccion && (
                      <span className="block text-[11px] text-grafito-500 truncate max-w-[180px]">
                        {t.direccion}
                      </span>
                    )}
                  </div>
                ),
              },
              {
                encabezado: "Expediente / Programa",
                celda: (t) =>
                  t.expedienteCodigo ? (
                    <div className="text-xs">
                      <span className="font-bold text-navy-950">{t.expedienteCodigo}</span>
                      <br />
                      <span
                        className="text-grafito-600 truncate max-w-[160px] block"
                        title={t.programa ?? ""}
                      >
                        {t.programa ?? "—"}
                      </span>
                    </div>
                  ) : (
                    <span className="text-xs text-grafito-400">Sin expediente</span>
                  ),
              },
              {
                encabezado: "Estado",
                celda: (t) => <StatusBadge estado={t.activo ? "ACTIVO" : "CERRADO"} />,
              },
              {
                encabezado: "Acciones",
                clase: "text-right",
                celda: (t) => (
                  <div className="flex items-center justify-end gap-1.5">
                    <Button
                      tamano="sm"
                      variante="contorno"
                      onClick={() => void onAlternarEstado(t)}
                      type="button"
                    >
                      {t.activo ? "Desactivar" : "Activar"}
                    </Button>
                    <Button
                      tamano="sm"
                      variante="contorno"
                      onClick={() => abrirEditar(t)}
                      type="button"
                      aria-label="Editar tesista"
                    >
                      <Edit2 size={14} />
                    </Button>
                    <Button
                      tamano="sm"
                      variante="peligro"
                      onClick={() => setEliminando(t)}
                      type="button"
                      aria-label="Eliminar tesista"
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
        titulo={editando ? "Modificar Datos de Tesista" : "Nuevo Tesista"}
        descripcion="La información actualizada aquí se reflejará de inmediato en los formularios de expedientes y documentos."
        ancho="max-w-2xl"
      >
        <div className="space-y-4 py-2">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
            <Field etiqueta="DNI *">
              <input
                className={cn(controlClase, "h-10")}
                placeholder="DNI (8 dígitos)"
                maxLength={8}
                value={f.dni}
                onChange={(e) => setF({ ...f, dni: e.target.value.replace(/\D/g, "") })}
              />
            </Field>
            <Field etiqueta="CUI">
              <input
                className={cn(controlClase, "h-10")}
                placeholder="Código Universitario"
                value={f.cui}
                onChange={(e) => setF({ ...f, cui: e.target.value })}
              />
            </Field>
            <Field etiqueta="Grado / Título">
              <input
                className={cn(controlClase, "h-10")}
                placeholder="Bachiller, Lic., etc."
                value={f.grado}
                onChange={(e) => setF({ ...f, grado: e.target.value })}
              />
            </Field>
            <Field etiqueta="Nombres *">
              <input
                className={cn(controlClase, "h-10")}
                placeholder="Nombres"
                value={f.nombres}
                onChange={(e) => setF({ ...f, nombres: e.target.value })}
              />
            </Field>
            <Field etiqueta="Apellido paterno *" ayuda="Si es compuesto, escríbelo completo aquí.">
              <input
                className={cn(controlClase, "h-10")}
                placeholder="Apellido paterno"
                value={f.apellidoPaterno}
                onChange={(e) => setF({ ...f, apellidoPaterno: e.target.value })}
              />
            </Field>
            <Field etiqueta="Apellido materno">
              <input
                className={cn(controlClase, "h-10")}
                placeholder="Apellido materno"
                value={f.apellidoMaterno}
                onChange={(e) => setF({ ...f, apellidoMaterno: e.target.value })}
              />
            </Field>
            <Field etiqueta="Correo Electrónico *" className="sm:col-span-2">
              <input
                className={cn(controlClase, "h-10")}
                placeholder="alumno@unsa.edu.pe"
                type="email"
                value={f.email}
                onChange={(e) => setF({ ...f, email: e.target.value })}
              />
            </Field>
            <Field etiqueta="Teléfono">
              <input
                className={cn(controlClase, "h-10")}
                placeholder="999999999"
                value={f.telefono}
                onChange={(e) => setF({ ...f, telefono: e.target.value })}
              />
            </Field>
            <Field etiqueta="Nacionalidad">
              <input
                className={cn(controlClase, "h-10")}
                placeholder="PERUANA"
                value={f.nacionalidad}
                onChange={(e) => setF({ ...f, nacionalidad: e.target.value })}
              />
            </Field>
            <Field etiqueta="Ciudad">
              <input
                className={cn(controlClase, "h-10")}
                placeholder="AREQUIPA"
                value={f.ciudad}
                onChange={(e) => setF({ ...f, ciudad: e.target.value })}
              />
            </Field>
            <Field etiqueta="Dirección" className="sm:col-span-2 md:col-span-3">
              <input
                className={cn(controlClase, "h-10")}
                placeholder="Av. / Calle / Nro / Urbanización"
                value={f.direccion}
                onChange={(e) => setF({ ...f, direccion: e.target.value })}
              />
            </Field>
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
              {editando ? "Guardar y Sincronizar" : "Registrar Tesista"}
            </Button>
          </div>
        </div>
      </Dialogo>

      {eliminando && (
        <ConfirmDialog
          titulo="¿Eliminar o dar de baja a tesista?"
          mensaje={`¿Está seguro de eliminar a ${eliminando.nombres} ${eliminando.apellidos}? Si tiene expedientes asociados, su estado se marcará como Inactivo para preservar el historial.`}
          confirmar="Sí, continuar"
          cancelar="Cancelar"
          peligroso
          onConfirmar={() => void onEliminarConfirmado()}
          onCancelar={() => setEliminando(null)}
        />
      )}
    </AppShell>
  );
}
