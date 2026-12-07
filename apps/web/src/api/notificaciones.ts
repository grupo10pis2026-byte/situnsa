import { type MisNotificacionesDTO, MisNotificacionesDTOSchema } from "@pis/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getApi, sendApi } from "./taller.js";

export type { MisNotificacionesDTO };

/** Campana: se consulta cada minuto y al volver a la pestaña. */
export function useNotificaciones() {
  return useQuery({
    queryKey: ["notificaciones"],
    queryFn: () =>
      getApi("/api/notificaciones", MisNotificacionesDTOSchema, "No se pudo cargar los avisos"),
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
}

export function useLeerNotificacion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (op: { id: string } | { todas: true }) =>
      "todas" in op
        ? sendApi(
            "/api/notificaciones/leer-todas",
            "POST",
            {},
            MisNotificacionesDTOSchema,
            "No se pudo marcar",
          )
        : sendApi(
            `/api/notificaciones/${op.id}/leida`,
            "POST",
            {},
            MisNotificacionesDTOSchema,
            "No se pudo marcar",
          ),
    onSuccess: (dto) => qc.setQueryData(["notificaciones"], dto),
  });
}
