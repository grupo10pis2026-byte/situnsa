import { Files, FolderArchive, FolderDown } from "lucide-react";
import { useState } from "react";
import { descargarGrupos, useGruposDocumentos } from "../../api/grupos-documentos.js";
import { BotonDividido } from "../ui/boton-dividido.js";
import { useToast } from "../ui/toast.js";
import { Tooltip } from "../ui/tooltip.js";

/**
 * Descarga los grupos de documentos de un expediente: el botón baja todos
 * (una carpeta por grupo) y la flecha permite elegir uno solo.
 */
export function DescargarGrupos({
  expediente,
  compacto = false,
}: {
  expediente: { id: string; codigo: string };
  /** Solo icono, para filas de tabla. */
  compacto?: boolean;
}) {
  const consulta = useGruposDocumentos();
  const avisar = useToast();
  const [descargando, setDescargando] = useState(false);
  const grupos = consulta.data?.items ?? [];
  // Sin permiso para ver documentos (403) no hay nada que descargar.
  if (consulta.isError) return null;

  async function descargar(grupo: { id: string; nombre: string } | null): Promise<void> {
    setDescargando(true);
    try {
      await descargarGrupos(expediente, grupo);
    } catch (e) {
      avisar(e instanceof Error ? e.message : "No se pudo descargar", "error");
    } finally {
      setDescargando(false);
    }
  }

  const boton = (
    // El span recibe el puntero: un botón deshabilitado no muestra tooltip.
    <span className="inline-flex">
      <BotonDividido
        deshabilitado={grupos.length === 0 || descargando}
        etiquetaMenu={`Elegir grupo de documentos de ${expediente.codigo}`}
        items={[
          {
            clave: "todos",
            etiqueta: `Todos los grupos (${grupos.length})`,
            icono: <Files size={14} />,
            onSelect: () => void descargar(null),
          },
          ...grupos.map((g) => ({
            clave: g.id,
            etiqueta: g.nombre,
            icono: <FolderArchive size={14} />,
            onSelect: () => void descargar(g),
          })),
        ]}
        onClick={() => void descargar(null)}
        variante={compacto ? "contorno" : "oscuro"}
        {...(compacto
          ? { etiqueta: `Descargar todos los grupos de documentos de ${expediente.codigo}` }
          : {})}
      >
        <FolderDown size={14} />
        {descargando ? "PREPARANDO…" : compacto ? null : "DESCARGAR GRUPOS"}
      </BotonDividido>
    </span>
  );
  return (
    <Tooltip
      texto={
        grupos.length === 0
          ? "Sin grupos: créelos en el menú «Grupos de documentos»"
          : "Descargar todos los grupos; la flecha permite elegir uno"
      }
    >
      {boton}
    </Tooltip>
  );
}
