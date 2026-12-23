/**
 * Padrón de jurados (tabla `jurados`): la lista de la que se sortea el jurado
 * dictaminador (RF-04). Solo los activos entran al sorteo; quien ya fue
 * designado no se elimina, se desactiva (su historial queda en los expedientes).
 */

import { Edit2, Gavel, Plus, RotateCw, Trash2, Users } from "lucide-react";
import { useState } from "react";
import {
  type JuradoPadronDTO,
  useActualizarJurado,
  useCrearJurado,
  useEliminarJurado,
  usePadronJurados,
} from "../api/jurados.js";
import { FiltrosPadron, useFiltroPadron } from "../components/domain/filtros-padron.js";
import { SelectorGrado } from "../components/domain/selector-grado.js";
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

const VACIO = {
  dni: "",
  grado: "",
  nombres: "",
  apellidoPaterno: "",
  apellidoMaterno: "",
  email: "",
  telefono: "",
  especialidad: "",
};

export function JuradosPadronPage() {
  const avisar = useToast();
  const query = usePadronJurados();
  const crear = useCrearJurado();
  const actualizar = useActualizarJurado();
  const eliminar = useEliminarJurado();

  const [modalAbierto, setModalAbierto] = useState(false);
  const [editando, setEditando] = useState<JuradoPadronDTO | null>(null);
  const [eliminando, setEliminando] = useState<JuradoPadronDTO | null>(null);
  const [f, setF] = useState(VACIO);

  const todos = query.data ?? [];
  const filtro = useFiltroPadron(todos, (j) => [
    j.dni,
    j.grado,
    j.nombres,
    j.apellidos,
    j.email,
    j.especialidad,
  ]);

  function abrirNuevo() {
    setEditando(null);
    setF(VACIO);
    setModalAbierto(true);
  }

  function abrirEditar(j: JuradoPadronDTO) {
    setEditando(j);
    setF({
      dni: j.dni,
      grado: j.grado ?? "",
      nombres: j.nombres,
      apellidoPaterno: j.apellidoPaterno,
      apellidoMaterno: j.apellidoMaterno,
      email: j.email ?? "",
      telefono: j.telefono ?? "",
      especialidad: j.especialidad ?? "",
    });
    setModalAbierto(true);
  }

  async function onGuardar(): Promise<void> {
    if (!/^\d{8}$/.test(f.dni)) {
      avisar("El DNI debe tener 8 dígitos numéricos", "aviso");
      return;
    }
    if (f.nombres.trim().length < 2 || f.apellidoPaterno.trim().length < 2) {
      avisar("Nombres y apellido paterno son obligatorios", "aviso");
      return;
    }
    if (f.email.trim() && !f.email.includes("@")) {
      avisar("Ingrese un correo electrónico válido o déjelo vacío", "aviso");
      return;
    }
    const datos = {
      dni: f.dni,
      nombres: f.nombres.trim(),
      apellidoPaterno: f.apellidoPaterno.trim(),
      apellidoMaterno: f.apellidoMaterno.trim(),
      grado: f.grado.trim() || null,
      email: f.email.trim() || null,
      telefono: f.telefono.trim() || null,
      especialidad: f.especialidad.trim() || null,
    };
    try {
      if (editando) {
        await actualizar.mutateAsync({ id: editando.id, ...datos });
        avisar("Jurado actualizado");
      } else {
        await crear.mutateAsync(datos);
        avisar("Jurado registrado en el padrón");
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
      avisar(`${eliminando.nombres} ${eliminando.apellidos} eliminado del padrón`);
    } catch (e) {
      avisar(e instanceof Error ? e.message : "No se pudo eliminar", "error");
    } finally {
      setEliminando(null);
    }
  }

  async function onAlternarEstado(j: JuradoPadronDTO): Promise<void> {
    try {
      await actualizar.mutateAsync({ id: j.id, activo: !j.activo });
      avisar(j.activo ? "Jurado desactivado: no entrará al sorteo" : "Jurado activado");
    } catch (e) {
      avisar(e instanceof Error ? e.message : "Error al cambiar estado", "error");
    }
  }

  return (
    <AppShell activo="/autoridades">
      <PageHeader
        titulo="Padrón de jurados"
        descripcion="Docentes que pueden ser sorteados como jurado dictaminador (E3). Solo los activos entran al sorteo."
        acciones={
          <span className="flex gap-2">
            <Button variante="contorno" onClick={() => void query.refetch()} type="button">
              <RotateCw size={15} />
              RECARGAR
            </Button>
            <Button variante="oscuro" onClick={abrirNuevo} type="button">
              <Plus size={16} />
              Nuevo jurado
            </Button>
          </span>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          etiqueta="En el padrón"
          valor={todos.length}
          icono={<Users size={20} />}
          acento="bg-navy-950"
        />
        <StatCard
          etiqueta="Activos (sorteables)"
          valor={todos.filter((j) => j.activo).length}
          icono={<Users size={20} />}
          acento="bg-verde-inst-700"
        />
        <StatCard
          etiqueta="Inactivos"
          valor={todos.filter((j) => !j.activo).length}
          icono={<Users size={20} />}
          acento="bg-grafito-600"
        />
        <StatCard
          etiqueta="Con expedientes en curso"
          valor={todos.filter((j) => j.cargaActiva > 0).length}
          icono={<Gavel size={20} />}
          acento="bg-guinda-800"
        />
      </div>

      <Card>
        <CardEncabezado
          titulo="Jurados registrados"
          descripcion="La carga cuenta los expedientes en trámite (hasta la sustentación) en los que integra el jurado."
        />
        <div className="space-y-4 p-4 md:p-5">
          <FiltrosPadron
            filtro={filtro}
            etiqueta="Buscar jurado"
            placeholder="Buscar por nombre, DNI, correo o especialidad…"
          />

          <DataTable
            cargando={query.isPending}
            vacio={
              todos.length > 0 ? "Nadie coincide con la búsqueda." : "No hay jurados en el padrón."
            }
            columnas={[
              {
                encabezado: "Jurado",
                celda: (j) => (
                  <div>
                    <span className="font-semibold text-navy-950">
                      {j.grado ? `${j.grado} ` : ""}
                      {j.nombres} {j.apellidos}
                    </span>
                    <br />
                    <span className="text-xs tabular-nums text-grafito-600">
                      DNI {j.dni}
                      {j.email ? ` · ${j.email}` : " · sin correo"}
                      {j.telefono ? ` · ${j.telefono}` : ""}
                    </span>
                  </div>
                ),
              },
              { encabezado: "Especialidad", celda: (j) => j.especialidad ?? "—" },
              {
                encabezado: "Carga",
                clase: "text-center",
                celda: (j) => (
                  <span
                    className="tabular-nums"
                    title="Expedientes en curso / designaciones totales"
                  >
                    <strong>{j.cargaActiva}</strong>
                    <span className="text-grafito-600"> / {j.totalDesignaciones}</span>
                  </span>
                ),
              },
              {
                encabezado: "Estado",
                celda: (j) => <StatusBadge estado={j.activo ? "ACTIVO" : "INACTIVO"} />,
              },
              {
                encabezado: "Acciones",
                clase: "text-right",
                celda: (j) => (
                  <div className="flex items-center justify-end gap-1.5">
                    <Button
                      tamano="sm"
                      variante="contorno"
                      disabled={actualizar.isPending}
                      onClick={() => void onAlternarEstado(j)}
                      type="button"
                    >
                      {j.activo ? "Desactivar" : "Activar"}
                    </Button>
                    <Button
                      tamano="sm"
                      variante="contorno"
                      onClick={() => abrirEditar(j)}
                      type="button"
                      aria-label={`Editar a ${j.nombres} ${j.apellidos}`}
                    >
                      <Edit2 size={14} />
                    </Button>
                    {j.totalDesignaciones === 0 && (
                      <Button
                        tamano="sm"
                        variante="peligro"
                        onClick={() => setEliminando(j)}
                        type="button"
                        aria-label={`Eliminar a ${j.nombres} ${j.apellidos}`}
                      >
                        <Trash2 size={14} />
                      </Button>
                    )}
                  </div>
                ),
              },
            ]}
            filas={filtro.filas}
          />
        </div>
      </Card>

      <Dialogo
        abierto={modalAbierto}
        onAbierto={setModalAbierto}
        titulo={editando ? "Modificar jurado" : "Nuevo jurado"}
        descripcion="Datos del docente tal como deben figurar en la resolución y las constancias."
        ancho="max-w-xl"
      >
        <div className="space-y-4 py-2">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field etiqueta="DNI *">
              <input
                className={cn(controlClase, "h-10")}
                placeholder="DNI (8 dígitos)"
                maxLength={8}
                inputMode="numeric"
                value={f.dni}
                onChange={(e) => setF({ ...f, dni: e.target.value.replace(/\D/g, "") })}
              />
            </Field>
            <SelectorGrado value={f.grado} onChange={(grado) => setF({ ...f, grado })} />
            <Field etiqueta="Nombres *">
              <input
                className={cn(controlClase, "h-10")}
                value={f.nombres}
                onChange={(e) => setF({ ...f, nombres: e.target.value })}
              />
            </Field>
            <Field etiqueta="Apellido paterno *" ayuda="Si es compuesto, escríbelo completo aquí.">
              <input
                className={cn(controlClase, "h-10")}
                value={f.apellidoPaterno}
                onChange={(e) => setF({ ...f, apellidoPaterno: e.target.value })}
              />
            </Field>
            <Field etiqueta="Apellido materno">
              <input
                className={cn(controlClase, "h-10")}
                value={f.apellidoMaterno}
                onChange={(e) => setF({ ...f, apellidoMaterno: e.target.value })}
              />
            </Field>
            <Field etiqueta="Correo" ayuda="Recibe el aviso cuando sale sorteado.">
              <input
                className={cn(controlClase, "h-10")}
                placeholder="correo@unsa.edu.pe"
                type="email"
                value={f.email}
                onChange={(e) => setF({ ...f, email: e.target.value })}
              />
            </Field>
            <Field etiqueta="Teléfono">
              <input
                className={cn(controlClase, "h-10")}
                value={f.telefono}
                onChange={(e) => setF({ ...f, telefono: e.target.value })}
              />
            </Field>
            <Field etiqueta="Especialidad / línea de investigación" className="sm:col-span-2">
              <input
                className={cn(controlClase, "h-10")}
                value={f.especialidad}
                onChange={(e) => setF({ ...f, especialidad: e.target.value })}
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
              {editando ? "Guardar cambios" : "Registrar jurado"}
            </Button>
          </div>
        </div>
      </Dialogo>

      {eliminando && (
        <ConfirmDialog
          titulo="¿Eliminar del padrón?"
          mensaje={`${eliminando.nombres} ${eliminando.apellidos} nunca fue designado, así que se puede eliminar. Esta acción no se puede deshacer.`}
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
