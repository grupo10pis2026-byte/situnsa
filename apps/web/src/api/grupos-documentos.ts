import {
  type CatalogoGruposDTO,
  CatalogoGruposDTOSchema,
  type GrupoDocumentosDTO,
  GrupoDocumentosDTOSchema,
  type GuardarGrupoDocumentosInput,
  type ListaGruposDocumentosDTO,
  ListaGruposDocumentosDTOSchema,
} from "@pis/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiBaseUrl } from "./client.js";
import { errorDeRespuesta } from "./errores.js";
import { descargarArchivoProtegido } from "./expedientes.js";
import { apiFetch } from "./session.js";

/** Grupos de documentos comunes a todos los expedientes (descarga en ZIP por expediente). */

const claveGrupos = ["grupos-documentos"] as const;
const base = `${apiBaseUrl}/api/grupos-documentos`;

export function useGruposDocumentos() {
  return useQuery({
    queryKey: claveGrupos,
    queryFn: async (): Promise<ListaGruposDocumentosDTO> => {
      const res = await apiFetch(base);
      if (!res.ok) throw await errorDeRespuesta(res, "No se pudieron cargar los grupos");
      return ListaGruposDocumentosDTOSchema.parse(await res.json());
    },
  });
}

/** Tipos de documento que se pueden agrupar. */
export function useCatalogoGrupos() {
  return useQuery({
    queryKey: [...claveGrupos, "catalogo"],
    queryFn: async (): Promise<CatalogoGruposDTO> => {
      const res = await apiFetch(`${base}/catalogo`);
      if (!res.ok) throw await errorDeRespuesta(res, "No se pudo cargar la lista de documentos");
      return CatalogoGruposDTOSchema.parse(await res.json());
    },
  });
}

/** Crear (sin `grupoId`) o actualizar (con `grupoId`) nombre y documentos. */
export function useGuardarGrupo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      grupoId?: string;
      datos: GuardarGrupoDocumentosInput;
    }): Promise<GrupoDocumentosDTO> => {
      const res = await apiFetch(input.grupoId ? `${base}/${input.grupoId}` : base, {
        method: input.grupoId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input.datos),
      });
      if (!res.ok) throw await errorDeRespuesta(res, "No se pudo guardar el grupo");
      return GrupoDocumentosDTOSchema.parse(await res.json());
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: claveGrupos }),
  });
}

export function useEliminarGrupo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (grupoId: string): Promise<void> => {
      const res = await apiFetch(`${base}/${grupoId}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!res.ok) throw await errorDeRespuesta(res, "No se pudo eliminar el grupo");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: claveGrupos }),
  });
}

/** ZIP del expediente: un grupo, o todos (una carpeta por grupo) si `grupo` es null. */
export function descargarGrupos(
  expediente: { id: string; codigo: string },
  grupo: { id: string; nombre: string } | null,
) {
  const url = `${apiBaseUrl}/api/expedientes/${expediente.id}/grupos-documentos`;
  return grupo
    ? descargarArchivoProtegido(
        `${url}/${grupo.id}/descargar`,
        `${expediente.codigo} - ${grupo.nombre}.zip`,
      )
    : descargarArchivoProtegido(
        `${url}/descargar`,
        `${expediente.codigo} - Grupos de documentos.zip`,
      );
}
