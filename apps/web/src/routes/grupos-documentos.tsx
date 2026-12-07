import type { ElegibleGrupoDTO, GrupoDocumentosDTO } from "@pis/contracts";
import { FileBadge, FileText, FolderArchive, FolderPlus, Pencil, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import {
  useCatalogoGrupos,
  useEliminarGrupo,
  useGruposDocumentos,
  useGuardarGrupo,
} from "../api/grupos-documentos.js";
import { AppShell } from "../components/layout/app-shell.js";
import { Button } from "../components/ui/button.js";
import { Card, CardEncabezado } from "../components/ui/card.js";
import { ConfirmDialog } from "../components/ui/confirm-dialog.js";
import { Dialogo } from "../components/ui/dialog.js";
import { EmptyState } from "../components/ui/empty-state.js";
import { controlClase, Field } from "../components/ui/field.js";
import { MenuAcciones } from "../components/ui/menu-acciones.js";
import { PageHeader } from "../components/ui/page-header.js";
import { useToast } from "../components/ui/toast.js";

const clave = (d: { fuente: string; tipo: string }) => `${d.fuente}:${d.tipo}`;

const ETIQUETA_ETAPA: Record<string, string> = { E1: "Etapa 1", E2: "Etapa 2", E6: "Etapa 6" };

/** Grupos de documentos: se definen una vez y valen para todos los expedientes. */
export function GruposDocumentosPage() {
  const grupos = useGruposDocumentos();
  const catalogo = useCatalogoGrupos();
  const eliminar = useEliminarGrupo();
  const avisar = useToast();
  const [editor, setEditor] = useState<GrupoDocumentosDTO | "nuevo" | null>(null);
  const [aEliminar, setAEliminar] = useState<GrupoDocumentosDTO | null>(null);
  const lista = grupos.data?.items ?? [];
  const elegibles = catalogo.data?.items ?? [];
  // El catálogo exige permiso de edición: sin él, la página es de solo lectura.
  const puedeEditar = elegibles.length > 0;

  return (
    <AppShell activo="/grupos-documentos">
      <PageHeader
        acciones={
          puedeEditar ? (
            <Button onClick={() => setEditor("nuevo")} type="button">
              <FolderPlus size={16} />
              Nuevo grupo
            </Button>
          ) : undefined
        }
        descripcion="Se aplican a todos los expedientes. Cada expediente descarga la versión vigente de sus propios documentos."
        titulo="Grupos de documentos"
      />
      {grupos.isPending ? (
        <output aria-label="Cargando grupos" className="block space-y-2">
          {[0, 1].map((i) => (
            <div className="h-20 animate-pulse rounded-xl bg-white" key={i} />
          ))}
        </output>
      ) : grupos.isError ? (
        <Card className="space-y-2 p-4 text-sm text-red-700">
          <p>{grupos.error.message}</p>
          <Button
            onClick={() => void grupos.refetch()}
            tamano="sm"
            type="button"
            variante="contorno"
          >
            Reintentar
          </Button>
        </Card>
      ) : lista.length === 0 ? (
        <EmptyState
          descripcion="Por ejemplo, «Para Consejo de Facultad» con el plan, el decreto y el oficio."
          icono={<FolderArchive size={22} />}
          titulo="Aún no hay grupos de documentos"
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {lista.map((g) => (
            <Card key={g.id}>
              <CardEncabezado
                accion={
                  puedeEditar && (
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
                          ayuda: "Los documentos no se borran",
                          icono: <Trash2 size={13} />,
                          onSelect: () => setAEliminar(g),
                        },
                      ]}
                    />
                  )
                }
                descripcion={`${g.documentos.length} documento(s)${g.creadoPor ? ` · ${g.creadoPor}` : ""}`}
                titulo={g.nombre}
              />
              <ul className="divide-y divide-slate-100 px-4 py-1 md:px-5">
                {g.documentos.map((m) => (
                  <li className="flex items-center gap-2 py-1.5 text-xs" key={clave(m)}>
                    {m.fuente === "GENERADO" ? (
                      <FileBadge aria-hidden className="shrink-0 text-dorado-600" size={14} />
                    ) : (
                      <FileText aria-hidden className="shrink-0 text-navy-700" size={14} />
                    )}
                    <span className="min-w-0 truncate" title={m.nombre}>
                      {m.nombre}
                      {m.fuente === "GENERADO" && " (formato)"}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
      {editor && (
        <EditorGrupo
          elegibles={elegibles}
          grupo={editor === "nuevo" ? null : editor}
          onCerrar={() => setEditor(null)}
        />
      )}
      {aEliminar && (
        <ConfirmDialog
          confirmar="Eliminar"
          mensaje={`Se eliminará el grupo «${aEliminar.nombre}» para todos los expedientes. Los documentos no se borran.`}
          onCancelar={() => setAEliminar(null)}
          onConfirmar={() => {
            const g = aEliminar;
            setAEliminar(null);
            eliminar.mutate(g.id, {
              onSuccess: () => avisar(`Grupo «${g.nombre}» eliminado`),
              onError: (e) => avisar(e.message, "error"),
            });
          }}
          peligroso
          titulo="Eliminar grupo"
        />
      )}
    </AppShell>
  );
}

/** Diálogo para crear o editar un grupo: nombre + selección de documentos. */
function EditorGrupo({
  elegibles,
  grupo,
  onCerrar,
}: {
  elegibles: ElegibleGrupoDTO[];
  grupo: GrupoDocumentosDTO | null;
  onCerrar: () => void;
}) {
  const guardar = useGuardarGrupo();
  const avisar = useToast();
  const [nombre, setNombre] = useState(grupo?.nombre ?? "");
  const [seleccion, setSeleccion] = useState<Set<string>>(
    () => new Set(grupo?.documentos.map(clave) ?? []),
  );
  const [error, setError] = useState<string | null>(null);
  const idNombre = useId();

  // Miembros que ya no están en el catálogo: se muestran para poder quitarlos.
  const claves = new Set(elegibles.map(clave));
  const huerfanos: ElegibleGrupoDTO[] = (grupo?.documentos ?? [])
    .filter((m) => !claves.has(clave(m)))
    .map((m) => ({ ...m, etapa: "" }));
  const secciones: Array<{ titulo: string; items: ElegibleGrupoDTO[] }> = [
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

  function alternarSeccion(items: ElegibleGrupoDTO[], marcar: boolean): void {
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
      descripcion="Se aplica a todos los expedientes. El ZIP respeta el orden de esta lista."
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
                          {ETIQUETA_ETAPA[it.etapa]}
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
