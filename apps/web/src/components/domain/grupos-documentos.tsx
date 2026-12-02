import type {
  ExpedienteDetalleDTO,
  FuenteDocumentoGrupoDTO,
  GrupoDocumentosDTO,
} from "@pis/contracts";
import {
  Download,
  FileBadge,
  FileText,
  FolderArchive,
  FolderPlus,
  Pencil,
  Trash2,
} from "lucide-react";
import { useId, useState } from "react";
import {
  descargarGrupo,
  descargarTodosLosGrupos,
  useEliminarGrupo,
  useGruposDocumentos,
  useGuardarGrupo,
} from "../../api/grupos-documentos.js";
import { cn } from "../../utils/cn.js";
import { Button } from "../ui/button.js";
import { Card, CardEncabezado } from "../ui/card.js";
import { ConfirmDialog } from "../ui/confirm-dialog.js";
import { Dialogo } from "../ui/dialog.js";
import { EmptyState } from "../ui/empty-state.js";
import { controlClase, Field } from "../ui/field.js";
import { MenuAcciones } from "../ui/menu-acciones.js";
import { useToast } from "../ui/toast.js";
import { Tooltip } from "../ui/tooltip.js";

/** Documento elegible para un grupo (versión vigente del expediente). */
interface Elegible {
  fuente: FuenteDocumentoGrupoDTO;
  tipo: string;
  nombre: string;
  etapa: string;
  version: number | null;
}

const clave = (d: { fuente: string; tipo: string }) => `${d.fuente}:${d.tipo}`;

/**
 * Documentos que se pueden agrupar: los cargados (checklist + formatos
 * institucionales ya firmados y subidos) y los formatos generados.
 */
export function elegiblesDe(d: ExpedienteDetalleDTO): Elegible[] {
  const cargados: Elegible[] = d.checklist
    .filter((c) => c.documentoId !== null)
    .map((c) => ({
      fuente: "CARGADO",
      tipo: c.tipo,
      nombre: c.nombre,
      etapa: c.etapa,
      version: c.version,
    }));
  const vistos = new Set(cargados.map((c) => c.tipo));
  for (const g of d.generados) {
    if (g.documentoId && !vistos.has(g.tipo)) {
      vistos.add(g.tipo);
      cargados.push({
        fuente: "CARGADO",
        tipo: g.tipo,
        nombre: g.nombre,
        etapa: g.etapa,
        version: g.documentoVersion ?? null,
      });
    }
  }
  const generados: Elegible[] = d.generados.map((g) => ({
    fuente: "GENERADO",
    tipo: g.tipo,
    nombre: g.nombre,
    etapa: g.etapa,
    version: g.version,
  }));
  return [...cargados, ...generados];
}

const ETIQUETA_ETAPA: Record<string, string> = { E1: "Etapa 1", E2: "Etapa 2", E6: "Etapa 6" };

function fecha(iso: string): string {
  return new Date(iso).toLocaleDateString("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/** Botón «Descargar todo» del expediente abierto (consulta sus grupos). */
export function BotonDescargarGrupos({
  expedienteId,
  codigo,
}: {
  expedienteId: string;
  codigo: string;
}) {
  const grupos = useGruposDocumentos(expedienteId);
  return (
    <BotonDescargarTodo
      codigo={codigo}
      expedienteId={expedienteId}
      total={grupos.data?.items.length ?? 0}
    />
  );
}

/** Un ZIP con una carpeta por cada grupo configurado; `compacto` para filas de tabla. */
export function BotonDescargarTodo({
  expedienteId,
  codigo,
  total,
  compacto = false,
}: {
  expedienteId: string;
  codigo: string;
  total: number;
  compacto?: boolean;
}) {
  const avisar = useToast();
  const [descargando, setDescargando] = useState(false);

  async function onDescargar(): Promise<void> {
    setDescargando(true);
    try {
      await descargarTodosLosGrupos(expedienteId, codigo);
    } catch (e) {
      avisar(e instanceof Error ? e.message : "No se pudo descargar", "error");
    } finally {
      setDescargando(false);
    }
  }

  const texto = descargando ? "PREPARANDO ZIP…" : "DESCARGAR TODO";
  return (
    <Tooltip
      texto={
        total === 0
          ? "Sin grupos configurados: créelos en la pestaña «Grupos de documentos»"
          : `Descargar todo: ZIP con ${total} grupo(s), una carpeta por grupo`
      }
    >
      {/* El span recibe el puntero: un botón deshabilitado no muestra tooltip. */}
      <span className="inline-flex">
        <Button
          aria-label={compacto ? `Descargar todos los grupos de ${codigo}` : undefined}
          disabled={total === 0 || descargando}
          onClick={() => void onDescargar()}
          tamano="sm"
          type="button"
          variante={compacto ? "contorno" : "oscuro"}
        >
          <FolderArchive size={14} />
          {compacto ? (descargando ? "…" : total) : texto}
        </Button>
      </span>
    </Tooltip>
  );
}

/** Pestaña «Grupos de documentos» del expediente. */
export function GruposDocumentosTab({
  detalle: d,
  editable,
}: {
  detalle: ExpedienteDetalleDTO;
  editable: boolean;
}) {
  const grupos = useGruposDocumentos(d.id);
  const eliminar = useEliminarGrupo(d.id);
  const avisar = useToast();
  const [editor, setEditor] = useState<GrupoDocumentosDTO | "nuevo" | null>(null);
  const [aEliminar, setAEliminar] = useState<GrupoDocumentosDTO | null>(null);
  const [descargando, setDescargando] = useState<string | null>(null);

  const elegibles = elegiblesDe(d);
  const nombrePor = new Map(elegibles.map((e) => [clave(e), e.nombre]));
  const puedeEditar = editable && d.estado !== "ANULADO";

  async function onDescargar(g: GrupoDocumentosDTO): Promise<void> {
    setDescargando(g.id);
    try {
      await descargarGrupo(d.id, g);
    } catch (e) {
      avisar(e instanceof Error ? e.message : "No se pudo descargar", "error");
    } finally {
      setDescargando(null);
    }
  }

  const lista = grupos.data?.items ?? [];

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 md:px-5">
          <div>
            <h2 className="text-sm font-bold text-navy-950">GRUPOS DE DOCUMENTOS</h2>
            <p className="mt-0.5 text-xs text-grafito-600">
              Junte documentos del expediente bajo un nombre y descárguelos en un ZIP. Siempre se
              descarga la versión vigente de cada documento.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <BotonDescargarGrupos codigo={d.codigo} expedienteId={d.id} />
            {puedeEditar && (
              <Button
                disabled={elegibles.length === 0}
                onClick={() => setEditor("nuevo")}
                tamano="sm"
                title={elegibles.length === 0 ? "El expediente aún no tiene documentos" : undefined}
                type="button"
              >
                <FolderPlus size={14} />
                NUEVO GRUPO
              </Button>
            )}
          </div>
        </div>
      </Card>

      {grupos.isPending ? (
        <output aria-label="Cargando grupos" className="block space-y-2">
          {[0, 1].map((i) => (
            <div className="h-20 animate-pulse rounded-xl bg-white" key={i} />
          ))}
        </output>
      ) : grupos.isError ? (
        <Card className="p-4 text-sm text-red-700">
          {grupos.error instanceof Error ? grupos.error.message : "No se pudieron cargar"}{" "}
          <button
            className="font-semibold underline underline-offset-2"
            onClick={() => void grupos.refetch()}
            type="button"
          >
            Reintentar
          </button>
        </Card>
      ) : lista.length === 0 ? (
        <EmptyState
          accion={
            puedeEditar && elegibles.length > 0 ? (
              <Button onClick={() => setEditor("nuevo")} tamano="sm" type="button">
                <FolderPlus size={14} />
                CREAR EL PRIMER GRUPO
              </Button>
            ) : undefined
          }
          descripcion="Por ejemplo, «Para Consejo de Facultad» con el plan, el decreto y el oficio."
          icono={<FolderArchive size={22} />}
          titulo="Aún no hay grupos de documentos"
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {lista.map((g) => {
            const faltan = g.documentos.filter((x) => !x.disponible).length;
            return (
              <Card key={g.id}>
                <CardEncabezado
                  accion={
                    <div className="flex items-center gap-1">
                      <Button
                        disabled={descargando === g.id}
                        onClick={() => void onDescargar(g)}
                        tamano="xs"
                        type="button"
                        variante="contorno"
                      >
                        <Download size={13} />
                        {descargando === g.id ? "PREPARANDO…" : "ZIP"}
                      </Button>
                      {puedeEditar && (
                        <MenuAcciones
                          etiqueta={`Más acciones del grupo ${g.nombre}`}
                          items={[
                            {
                              clave: "editar",
                              etiqueta: "Editar nombre y documentos",
                              icono: <Pencil size={13} />,
                              onSelect: () => setEditor(g),
                            },
                            {
                              clave: "eliminar",
                              etiqueta: "Eliminar grupo",
                              ayuda: "Los documentos del expediente no se borran",
                              icono: <Trash2 size={13} />,
                              onSelect: () => setAEliminar(g),
                            },
                          ]}
                        />
                      )}
                    </div>
                  }
                  descripcion={`${g.documentos.length} documento(s) · actualizado ${fecha(g.updatedAt)}${g.creadoPor ? ` · ${g.creadoPor}` : ""}`}
                  titulo={g.nombre}
                />
                <ul className="divide-y divide-slate-100 px-4 py-1 md:px-5">
                  {g.documentos.map((m) => (
                    <li className="flex items-center gap-2 py-1.5 text-xs" key={clave(m)}>
                      {m.fuente === "GENERADO" ? (
                        <FileBadge aria-hidden className="text-dorado-600" size={14} />
                      ) : (
                        <FileText aria-hidden className="text-navy-700" size={14} />
                      )}
                      <span
                        className={cn(
                          "min-w-0 flex-1 truncate",
                          m.disponible ? "text-grafito-900" : "text-grafito-600 line-through",
                        )}
                        title={nombrePor.get(clave(m)) ?? m.tipo}
                      >
                        {nombrePor.get(clave(m)) ?? m.tipo}
                        {m.fuente === "GENERADO" && " (formato)"}
                      </span>
                      <span className="shrink-0 tabular-nums text-grafito-600">
                        {m.disponible ? `v${m.version ?? 1}` : "No disponible"}
                      </span>
                    </li>
                  ))}
                </ul>
                {faltan > 0 && (
                  <p className="border-t border-slate-100 px-4 py-2 text-xs text-aviso-800 md:px-5">
                    {faltan} documento(s) no disponible(s): el ZIP incluirá un LEEME con el detalle.
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {editor && (
        <EditorGrupo
          detalle={d}
          elegibles={elegibles}
          grupo={editor === "nuevo" ? null : editor}
          onCerrar={() => setEditor(null)}
        />
      )}
      {aEliminar && (
        <ConfirmDialog
          confirmar="Eliminar"
          mensaje={`Se eliminará el grupo «${aEliminar.nombre}». Los documentos del expediente no se borran.`}
          onCancelar={() => setAEliminar(null)}
          onConfirmar={() => {
            const g = aEliminar;
            setAEliminar(null);
            eliminar.mutate(g.id, {
              onSuccess: () => avisar(`Grupo «${g.nombre}» eliminado`),
              onError: (e) =>
                avisar(e instanceof Error ? e.message : "No se pudo eliminar", "error"),
            });
          }}
          peligroso
          titulo="Eliminar grupo"
        />
      )}
    </div>
  );
}

/** Diálogo para crear o editar un grupo: nombre + selección de documentos. */
function EditorGrupo({
  detalle: d,
  elegibles,
  grupo,
  onCerrar,
}: {
  detalle: ExpedienteDetalleDTO;
  elegibles: Elegible[];
  grupo: GrupoDocumentosDTO | null;
  onCerrar: () => void;
}) {
  const guardar = useGuardarGrupo(d.id);
  const avisar = useToast();
  const [nombre, setNombre] = useState(grupo?.nombre ?? "");
  const [seleccion, setSeleccion] = useState<Set<string>>(
    () => new Set(grupo?.documentos.map(clave) ?? []),
  );
  const [error, setError] = useState<string | null>(null);
  const idNombre = useId();

  // Miembros que ya no están en el expediente: se muestran para poder quitarlos.
  const claves = new Set(elegibles.map(clave));
  const huerfanos: Elegible[] = (grupo?.documentos ?? [])
    .filter((m) => !claves.has(clave(m)))
    .map((m) => ({ ...m, nombre: m.tipo, etapa: "", version: null }));
  const secciones: Array<{ titulo: string; items: Elegible[] }> = [
    { titulo: "Documentos cargados", items: elegibles.filter((e) => e.fuente === "CARGADO") },
    { titulo: "Formatos generados", items: elegibles.filter((e) => e.fuente === "GENERADO") },
    ...(huerfanos.length > 0 ? [{ titulo: "Ya no disponibles", items: huerfanos }] : []),
  ];
  const orden = [...elegibles, ...huerfanos];

  function alternar(k: string, marcar: boolean): void {
    setSeleccion((s) => {
      const n = new Set(s);
      if (marcar) n.add(k);
      else n.delete(k);
      return n;
    });
  }

  function alternarSeccion(items: Elegible[], marcar: boolean): void {
    setSeleccion((s) => {
      const n = new Set(s);
      for (const it of items) {
        if (marcar) n.add(clave(it));
        else n.delete(clave(it));
      }
      return n;
    });
  }

  async function onGuardar(): Promise<void> {
    setError(null);
    const limpio = nombre.replace(/\s+/g, " ").trim();
    if (!limpio) return setError("Indique el nombre del grupo");
    const documentos = orden
      .filter((e) => seleccion.has(clave(e)))
      .map((e) => ({ fuente: e.fuente, tipo: e.tipo }));
    if (documentos.length === 0) return setError("Seleccione al menos un documento");
    try {
      await guardar.mutateAsync({
        ...(grupo ? { grupoId: grupo.id } : {}),
        datos: { nombre: limpio, documentos },
      });
      avisar(grupo ? `Grupo «${limpio}» actualizado` : `Grupo «${limpio}» creado`);
      onCerrar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar el grupo");
    }
  }

  return (
    <Dialogo
      abierto
      ancho="max-w-2xl"
      descripcion={`Expediente ${d.codigo}. El ZIP respeta el orden de esta lista.`}
      onAbierto={(v) => !v && onCerrar()}
      titulo={grupo ? "Editar grupo de documentos" : "Nuevo grupo de documentos"}
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void onGuardar();
        }}
      >
        <Field etiqueta="Nombre del grupo" htmlFor={idNombre}>
          <input
            className={controlClase}
            id={idNombre}
            maxLength={120}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Ej.: Para Consejo de Facultad"
            value={nombre}
          />
        </Field>

        {secciones.map((s) =>
          s.items.length === 0 ? null : (
            <fieldset className="space-y-1.5" key={s.titulo}>
              <div className="flex items-center justify-between gap-2">
                <legend className="text-[11px] font-bold tracking-wider text-grafito-600 uppercase">
                  {s.titulo} ({s.items.filter((i) => seleccion.has(clave(i))).length}/
                  {s.items.length})
                </legend>
                <div className="flex gap-1">
                  <Button
                    onClick={() => alternarSeccion(s.items, true)}
                    tamano="xs"
                    type="button"
                    variante="fantasma"
                  >
                    Todos
                  </Button>
                  <Button
                    onClick={() => alternarSeccion(s.items, false)}
                    tamano="xs"
                    type="button"
                    variante="fantasma"
                  >
                    Ninguno
                  </Button>
                </div>
              </div>
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {s.items.map((it) => {
                  const k = clave(it);
                  return (
                    <li key={k}>
                      <label className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm hover:bg-slate-50">
                        <input
                          checked={seleccion.has(k)}
                          className="rounded border-slate-300 text-navy-800 focus:ring-navy-800"
                          onChange={(e) => alternar(k, e.target.checked)}
                          type="checkbox"
                        />
                        <span className="min-w-0 flex-1 truncate text-grafito-900">
                          {it.nombre}
                        </span>
                        <span className="shrink-0 text-xs tabular-nums text-grafito-600">
                          {[ETIQUETA_ETAPA[it.etapa], it.version ? `v${it.version}` : null]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </fieldset>
          ),
        )}

        {error && (
          <p className="text-xs font-medium text-red-700" role="alert">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
          <Button onClick={onCerrar} tamano="sm" type="button" variante="contorno">
            Cancelar
          </Button>
          <Button disabled={guardar.isPending} tamano="sm" type="submit">
            {guardar.isPending ? "GUARDANDO…" : `GUARDAR (${seleccion.size})`}
          </Button>
        </div>
      </form>
    </Dialogo>
  );
}
