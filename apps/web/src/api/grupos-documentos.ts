import {
  type GrupoDocumentosDTO,
  GrupoDocumentosDTOSchema,
  type GuardarGrupoDocumentosInput,
  type ListaGruposDocumentosDTO,
  ListaGruposDocumentosDTOSchema,
} from "@pis/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiBaseUrl } from "./client.js";
import { errorDeRespuesta } from "./errores.js";
import { descargarArchivoProtegido, expedienteKey, expedientesKey } from "./expedientes.js";
import { apiFetch } from "./session.js";

/** Grupos de documentos del expediente (agrupar con nombre y descargar en ZIP). */

export const gruposDocumentosKey = (expedienteId: string) =>
  ["grupos-documentos", expedienteId] as const;

const base = (expedienteId: string) =>
  `${apiBaseUrl}/api/expedientes/${expedienteId}/grupos-documentos`;

export function useGruposDocumentos(expedienteId: string, enabled = true) {
  return useQuery({
    queryKey: gruposDocumentosKey(expedienteId),
    enabled,
    queryFn: async (): Promise<ListaGruposDocumentosDTO> => {
      const res = await apiFetch(base(expedienteId));
      if (!res.ok) throw await errorDeRespuesta(res, "No se pudieron cargar los grupos");
      return ListaGruposDocumentosDTOSchema.parse(await res.json());
    },
  });
}

/** Crear (sin `grupoId`) o actualizar (con `grupoId`) nombre y documentos. */
export function useGuardarGrupo(expedienteId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      grupoId?: string;
      datos: GuardarGrupoDocumentosInput;
    }): Promise<GrupoDocumentosDTO> => {
      const res = await apiFetch(
        input.grupoId ? `${base(expedienteId)}/${input.grupoId}` : base(expedienteId),
        {
          method: input.grupoId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input.datos),
        },
      );
      if (!res.ok) throw await errorDeRespuesta(res, "No se pudo guardar el grupo");
      return GrupoDocumentosDTOSchema.parse(await res.json());
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: gruposDocumentosKey(expedienteId) });
      // La auditoría (Resumen del Trámite) registra el cambio.
      void qc.invalidateQueries({ queryKey: expedienteKey(expedienteId) });
      // El listado muestra cuántos grupos tiene cada expediente.
      void qc.invalidateQueries({ queryKey: expedientesKey });
    },
  });
}

export function useEliminarGrupo(expedienteId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (grupoId: string): Promise<void> => {
      const res = await apiFetch(`${base(expedienteId)}/${grupoId}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!res.ok) throw await errorDeRespuesta(res, "No se pudo eliminar el grupo");
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: gruposDocumentosKey(expedienteId) });
      void qc.invalidateQueries({ queryKey: expedienteKey(expedienteId) });
      // El listado muestra cuántos grupos tiene cada expediente.
      void qc.invalidateQueries({ queryKey: expedientesKey });
    },
  });
}

/** ZIP de un grupo (el nombre final lo sugiere el servidor). */
export function descargarGrupo(expedienteId: string, grupo: { id: string; nombre: string }) {
  return descargarArchivoProtegido(
    `${base(expedienteId)}/${grupo.id}/descargar`,
    `${grupo.nombre}.zip`,
  );
}

/** ZIP con todos los grupos del expediente, una carpeta por grupo. */
export function descargarTodosLosGrupos(expedienteId: string, codigo: string) {
  return descargarArchivoProtegido(
    `${base(expedienteId)}/descargar`,
    `${codigo} - Grupos de documentos.zip`,
  );
}
