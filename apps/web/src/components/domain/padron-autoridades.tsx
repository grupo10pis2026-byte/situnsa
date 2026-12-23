/**
 * Padrón de un cargo (presidentes, secretarios o co-asesores). Las tres
 * pestañas comparten esta vista; los asesores y los jurados tienen la suya
 * porque manejan cuentas, talleres y sorteos.
 */
import { CrearAutoridadSchema } from "@pis/contracts";
import { Edit2, FolderOpen, Plus, RotateCw, Trash2, UserCheck, Users } from "lucide-react";
import { useState } from "react";
import {
  type Autoridad,
  type AutoridadTipo,
  type CargoPadron,
  useActualizarAutoridad,
  useAutoridades,
  useCrearAutoridad,
  useEliminarAutoridad,
} from "../../api/autoridades.js";
import { ApiError } from "../../api/errores.js";
import { cn } from "../../utils/cn.js";
import { AppShell } from "../layout/app-shell.js";
import { Aviso } from "../ui/aviso.js";
import { Button } from "../ui/button.js";
import { Card, CardEncabezado } from "../ui/card.js";
import { ConfirmDialog } from "../ui/confirm-dialog.js";
import { DataTable } from "../ui/data-table.js";
import { Dialogo } from "../ui/dialog.js";
import { EmptyState } from "../ui/empty-state.js";
import { controlClase, Field } from "../ui/field.js";
import { PageHeader } from "../ui/page-header.js";
import { StatCard } from "../ui/stat-card.js";
import { StatusBadge } from "../ui/status-badge.js";
import { useToast } from "../ui/toast.js";
import { Tooltip } from "../ui/tooltip.js";
import { FiltrosPadron, useFiltroPadron } from "./filtros-padron.js";
import { textoAutoridad } from "./selector-autoridad.js";
import { SelectorGrado } from "./selector-grado.js";

const CARGO: Readonly<Record<AutoridadTipo, string>> = {
  PRESIDENTE: "presidente",
  SECRETARIO: "secretario",
  ASESOR: "asesor",
  CO_ASESOR: "co-asesor",
};

const TEXTOS: Readonly<Record<CargoPadron, { plural: string; descripcion: string }>> = {
  PRESIDENTE: {
    plural: "Presidentes",
    descripcion: "Docentes que pueden presidir el jurado evaluador en las etapas 01 y 02.",
  },
  SECRETARIO: {
    plural: "Secretarios",
    descripcion: "Docentes que pueden ser secretarios del jurado evaluador en las etapas 01 y 02.",
  },
  CO_ASESOR: {
    plural: "Co-asesores",
    descripcion: "Docentes que pueden acompañar al asesor de tesis como co-asesores.",
  },
};

const VACIO = {
  dni: "",
  grado: "",
  nombres: "",
  apellidoPaterno: "",
  apellidoMaterno: "",
  email: "",
  telefono: "",
};
type Datos = typeof VACIO;
type Errores = Partial<Record<keyof Datos, string>>;

function datosDe(a: Autoridad): Datos {
  return {
    dni: a.dni,
    grado: a.grado ?? "",
    nombres: a.nombres,
    apellidoPaterno: a.apellidoPaterno,
    apellidoMaterno: a.apellidoMaterno,
    email: a.email,
    telefono: a.telefono ?? "",
  };
}

const mensajeDe = (e: unknown, respaldo: string) => (e instanceof Error ? e.message : respaldo);

export function PadronAutoridades({ tipo }: { tipo: CargoPadron }) {
  const { plural, descripcion } = TEXTOS[tipo];
  const cargo = CARGO[tipo];
  const avisar = useToast();
  // Todo el padrón: hace falta para saber qué otros cargos tiene cada persona.
  const query = useAutoridades();
  const actualizar = useActualizarAutoridad();
  const eliminar = useEliminarAutoridad();
  const [ficha, setFicha] = useState<Autoridad | "nueva" | null>(null);
  const [eliminando, setEliminando] = useState<Autoridad | null>(null);

  const padron = query.data ?? [];
  const delCargo = padron.filter((a) => a.tipo === tipo);
  const filtro = useFiltroPadron(delCargo, (a) => [
    a.dni,
    a.grado,
    a.nombres,
    a.apellidos,
    a.email,
    a.telefono,
  ]);
  const otrosCargos = (a: Autoridad) =>
    padron.filter((o) => o.dni === a.dni && o.id !== a.id).map((o) => CARGO[o.tipo]);

  async function alternarEstado(a: Autoridad): Promise<void> {
    try {
      await actualizar.mutateAsync({ id: a.id, activo: !a.activo });
      avisar(
        a.activo
          ? `${a.nombres} ${a.apellidos} ya no aparecerá al elegir ${cargo}`
          : `${a.nombres} ${a.apellidos} vuelve a estar disponible`,
      );
    } catch (e) {
      avisar(mensajeDe(e, "No se pudo cambiar el estado"), "error");
    }
  }

  async function confirmarEliminar(): Promise<void> {
    if (!eliminando) return;
    try {
      await eliminar.mutateAsync(eliminando.id);
      avisar(`${eliminando.nombres} ${eliminando.apellidos} eliminado(a) del padrón`);
    } catch (e) {
      avisar(mensajeDe(e, "No se pudo eliminar"), "error");
    } finally {
      setEliminando(null);
    }
  }

  return (
    <AppShell activo="/autoridades">
      <PageHeader
        titulo={plural}
        descripcion={descripcion}
        acciones={
          <span className="flex gap-2">
            <Button
              variante="contorno"
              disabled={query.isFetching}
              onClick={() => void query.refetch()}
              type="button"
            >
              <RotateCw size={15} />
              RECARGAR
            </Button>
            <Button variante="oscuro" onClick={() => setFicha("nueva")} type="button">
              <Plus size={16} />
              Nuevo {cargo}
            </Button>
          </span>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        <StatCard
          etiqueta="Registrados"
          valor={delCargo.length}
          icono={<Users size={20} />}
          acento="bg-navy-950"
        />
        <StatCard
          etiqueta="Activos"
          valor={delCargo.filter((a) => a.activo).length}
          icono={<UserCheck size={20} />}
          acento="bg-verde-inst-700"
        />
        <StatCard
          etiqueta="Con expedientes"
          valor={delCargo.filter((a) => a.expedientes > 0).length}
          icono={<FolderOpen size={20} />}
          acento="bg-guinda-800"
        />
      </div>

      <Card>
        <CardEncabezado
          titulo={`Padrón de ${plural.toLowerCase()}`}
          descripcion="Solo los activos aparecen al llenar los datos del expediente."
        />
        <div className="space-y-4 p-4 md:p-5">
          <FiltrosPadron
            filtro={filtro}
            etiqueta={`Buscar ${cargo}`}
            placeholder="Buscar por nombre, DNI, grado o correo…"
          />
          {query.isError ? (
            <EmptyState titulo="No se pudo cargar el padrón" descripcion={query.error.message} />
          ) : (
            <DataTable
              cargando={query.isPending}
              vacio={
                delCargo.length > 0
                  ? "Nadie coincide con la búsqueda."
                  : `Aún no hay ${plural.toLowerCase()} registrados.`
              }
              columnas={[
                {
                  encabezado: "Apellidos y nombres",
                  celda: (a) => (
                    <div>
                      <span className="font-semibold text-navy-950">
                        {a.apellidos}, {a.nombres}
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
                  encabezado: "También es",
                  celda: (a) => (
                    <span className="text-xs text-grafito-600">
                      {otrosCargos(a).join(", ") || "—"}
                    </span>
                  ),
                },
                {
                  encabezado: "Expedientes",
                  clase: "text-center tabular-nums",
                  celda: (a) => a.expedientes,
                },
                {
                  encabezado: "Estado",
                  celda: (a) => <StatusBadge estado={a.activo ? "ACTIVO" : "INACTIVO"} />,
                },
                {
                  encabezado: "Acciones",
                  clase: "text-right",
                  celda: (a) => {
                    const nombre = `${a.nombres} ${a.apellidos}`;
                    const enUso = a.expedientes > 0 && otrosCargos(a).length === 0;
                    return (
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          tamano="sm"
                          variante="contorno"
                          aria-label={`${a.activo ? "Desactivar" : "Activar"} a ${nombre}`}
                          disabled={actualizar.isPending}
                          onClick={() => void alternarEstado(a)}
                          type="button"
                        >
                          {a.activo ? "Desactivar" : "Activar"}
                        </Button>
                        <Button
                          tamano="sm"
                          variante="contorno"
                          aria-label={`Editar a ${nombre}`}
                          onClick={() => setFicha(a)}
                          type="button"
                        >
                          <Edit2 size={14} />
                        </Button>
                        {enUso ? (
                          // aria-disabled (no `disabled`): el motivo se lee también con teclado.
                          <Tooltip
                            texto={`Figura en ${a.expedientes} expediente(s): desactívelo en lugar de eliminarlo`}
                          >
                            <Button
                              aria-disabled="true"
                              aria-label={`Eliminar a ${nombre}: no disponible, figura en expedientes`}
                              className="cursor-not-allowed opacity-45"
                              tamano="sm"
                              variante="contorno"
                              type="button"
                            >
                              <Trash2 size={14} />
                            </Button>
                          </Tooltip>
                        ) : (
                          <Button
                            tamano="sm"
                            variante="peligro"
                            aria-label={`Eliminar a ${nombre}`}
                            onClick={() => setEliminando(a)}
                            type="button"
                          >
                            <Trash2 size={14} />
                          </Button>
                        )}
                      </div>
                    );
                  },
                },
              ]}
              filas={filtro.filas}
            />
          )}
        </div>
      </Card>

      {ficha && (
        <FichaAutoridad
          tipo={tipo}
          actual={ficha === "nueva" ? null : ficha}
          padron={padron}
          onCerrar={() => setFicha(null)}
        />
      )}

      {eliminando && (
        <ConfirmDialog
          titulo={`¿Eliminar de ${plural.toLowerCase()}?`}
          mensaje={
            otrosCargos(eliminando).length > 0
              ? `${eliminando.nombres} ${eliminando.apellidos} dejará de ser ${cargo}, pero seguirá como ${otrosCargos(eliminando).join(" y ")}.`
              : `${eliminando.nombres} ${eliminando.apellidos} no figura en ningún expediente. Esta acción no se puede deshacer.`
          }
          confirmar="Sí, eliminar"
          peligroso
          onConfirmar={() => void confirmarEliminar()}
          onCancelar={() => setEliminando(null)}
        />
      )}
    </AppShell>
  );
}

function FichaAutoridad({
  tipo,
  actual,
  padron,
  onCerrar,
}: {
  tipo: CargoPadron;
  /** `null` = alta. */
  actual: Autoridad | null;
  padron: readonly Autoridad[];
  onCerrar: () => void;
}) {
  const cargo = CARGO[tipo];
  const avisar = useToast();
  const crear = useCrearAutoridad();
  const actualizar = useActualizarAutoridad();
  const [f, setF] = useState<Datos>(actual ? datosDe(actual) : VACIO);
  const [errores, setErrores] = useState<Errores>({});

  /** Cargos que la persona ya tiene con ese DNI, aparte del que se está editando. */
  const registros =
    f.dni.length === 8 ? padron.filter((a) => a.dni === f.dni && a.id !== actual?.id) : [];
  const repetida = registros.some((a) => a.tipo === tipo);
  const cambiaNombre =
    actual !== null &&
    actual.expedientes > 0 &&
    textoAutoridad(actual) !==
      textoAutoridad({
        grado: f.grado,
        nombres: f.nombres,
        apellidos: `${f.apellidoPaterno.trim()} ${f.apellidoMaterno.trim()}`,
      });

  function cambiar(campo: keyof Datos, valor: string): void {
    setErrores((e) => ({ ...e, [campo]: undefined }));
    if (campo === "dni" && !actual && valor.length === 8) {
      // Ya registrada en otro cargo: se traen sus datos en vez de volver a escribirlos.
      const conocida = padron.find((a) => a.dni === valor);
      if (conocida) {
        setErrores({});
        setF(datosDe(conocida));
        return;
      }
    }
    setF((previo) => ({ ...previo, [campo]: valor }));
  }

  async function guardar(): Promise<void> {
    const v = CrearAutoridadSchema.safeParse({ ...f, tipo });
    if (!v.success) {
      const campos: Errores = {};
      for (const i of v.error.issues) campos[i.path[0] as keyof Datos] ??= i.message;
      setErrores(campos);
      return;
    }
    const { tipo: _tipo, ...datos } = v.data;
    try {
      if (actual) await actualizar.mutateAsync({ id: actual.id, ...datos });
      else await crear.mutateAsync(v.data);
      avisar(actual ? "Datos actualizados" : `Se registró a ${f.nombres.trim()} como ${cargo}`);
      onCerrar();
    } catch (e) {
      // Los conflictos (409) son siempre del DNI.
      if (e instanceof ApiError && e.status === 409) setErrores({ dni: e.message });
      else avisar(mensajeDe(e, "No se pudo guardar"), "error");
    }
  }

  const entrada = (campo: Exclude<keyof Datos, "grado">) => ({
    className: cn(controlClase, "h-10", errores[campo] && "border-red-400"),
    "aria-invalid": errores[campo] !== undefined,
    value: f[campo],
    onChange: (e: { target: { value: string } }) => cambiar(campo, e.target.value),
  });

  return (
    <Dialogo
      abierto
      onAbierto={(v) => {
        if (!v) onCerrar();
      }}
      titulo={actual ? `Editar ${cargo}` : `Nuevo ${cargo}`}
      descripcion="Escriba los datos tal como deben salir en los documentos."
      ancho="max-w-2xl"
    >
      <form
        className="space-y-4 py-2"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void guardar();
        }}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field
            etiqueta="DNI *"
            error={errores.dni ?? (repetida ? `Ya está registrado(a) como ${cargo}` : undefined)}
            ayuda={actual ? undefined : "Si ya tiene otro cargo, sus datos se completan solos."}
          >
            <input
              {...entrada("dni")}
              // biome-ignore lint/a11y/noAutofocus: el diálogo existe para llenar la ficha.
              autoFocus={!actual}
              inputMode="numeric"
              maxLength={8}
              onChange={(e) => cambiar("dni", e.target.value.replace(/\D/g, ""))}
            />
          </Field>
          <SelectorGrado
            obligatorio
            error={errores.grado}
            value={f.grado}
            onChange={(grado) => cambiar("grado", grado)}
          />
          <Field etiqueta="Nombres *" error={errores.nombres} className="sm:col-span-2">
            <input {...entrada("nombres")} />
          </Field>
          <Field
            etiqueta="Apellido paterno *"
            ayuda="Si es compuesto, escríbalo completo aquí."
            error={errores.apellidoPaterno}
          >
            <input {...entrada("apellidoPaterno")} />
          </Field>
          <Field etiqueta="Apellido materno" error={errores.apellidoMaterno}>
            <input {...entrada("apellidoMaterno")} />
          </Field>
          <Field etiqueta="Correo *" error={errores.email}>
            <input {...entrada("email")} placeholder="correo@unsa.edu.pe" type="email" />
          </Field>
          <Field etiqueta="Teléfono" error={errores.telefono}>
            <input {...entrada("telefono")} inputMode="tel" />
          </Field>
        </div>

        {registros.length > 0 && !repetida && (
          <Aviso tono="info">
            También es {registros.map((a) => CARGO[a.tipo]).join(" y ")}: lo que corrija aquí se
            actualiza en todos sus cargos.
          </Aviso>
        )}
        {cambiaNombre && actual && (
          <Aviso tono="aviso">
            Figura en {actual.expedientes} expediente(s) con el nombre o grado anterior. No se
            cambian solos: vuelva a elegir a esta persona en los datos de cada expediente.
          </Aviso>
        )}

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
          <Button variante="contorno" onClick={onCerrar} type="button">
            Cancelar
          </Button>
          <Button
            variante="oscuro"
            disabled={repetida || crear.isPending || actualizar.isPending}
            type="submit"
          >
            {actual ? "Guardar cambios" : `Registrar ${cargo}`}
          </Button>
        </div>
      </form>
    </Dialogo>
  );
}
