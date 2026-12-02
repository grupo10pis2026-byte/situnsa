import {
  type ConfigEncuestaDTO,
  ConfigEncuestaDTOSchema,
  type EncuestaAlumnoDTO,
  EncuestaAlumnoDTOSchema,
  type ResponderEncuestaInput,
  type ResultadosEncuestaDTO,
  ResultadosEncuestaDTOSchema,
} from "@pis/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getApi, sendApi } from "./taller.js";

export type { ConfigEncuestaDTO, EncuestaAlumnoDTO, ResultadosEncuestaDTO };

export function useMiEncuesta() {
  return useQuery({
    queryKey: ["encuesta"],
    queryFn: () =>
      getApi("/api/encuesta", EncuestaAlumnoDTOSchema, "No se pudo cargar la encuesta"),
  });
}

export function useResponderEncuesta() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: ResponderEncuestaInput) =>
      sendApi("/api/encuesta", "POST", v, EncuestaAlumnoDTOSchema, "No se pudo enviar la encuesta"),
    onSuccess: (dto) => qc.setQueryData(["encuesta"], dto),
  });
}

export function useResultadosEncuesta(periodo: string) {
  return useQuery({
    queryKey: ["encuestas-resultados", periodo],
    queryFn: () =>
      getApi(
        `/api/encuestas/resultados${periodo ? `?periodo=${encodeURIComponent(periodo)}` : ""}`,
        ResultadosEncuestaDTOSchema,
        "No se pudo cargar los resultados",
      ),
  });
}

// ── Configuración de la encuesta y lanzamientos (Administrador) ─────────

export function useConfigEncuesta() {
  return useQuery({
    queryKey: ["encuesta-config"],
    queryFn: () =>
      getApi(
        "/api/encuestas/configuracion",
        ConfigEncuestaDTOSchema,
        "No se pudo cargar la encuesta",
      ),
  });
}

export type OperacionEncuesta =
  | { tipo: "crear"; texto: string }
  | { tipo: "editar"; id: string; texto: string }
  | { tipo: "eliminar"; id: string }
  | { tipo: "ordenar"; ids: string[] }
  | { tipo: "lanzar"; tallerId: string; fecha: string; dias: number }
  | { tipo: "cancelar"; id: string };

export function useOperarEncuesta() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (op: OperacionEncuesta) => {
      const S = ConfigEncuestaDTOSchema;
      switch (op.tipo) {
        case "crear":
          return sendApi(
            "/api/encuestas/preguntas",
            "POST",
            { texto: op.texto },
            S,
            "No se pudo agregar",
          );
        case "editar":
          return sendApi(
            `/api/encuestas/preguntas/${op.id}`,
            "PATCH",
            { texto: op.texto },
            S,
            "No se pudo guardar",
          );
        case "eliminar":
          return sendApi(`/api/encuestas/preguntas/${op.id}`, "DELETE", {}, S, "No se pudo quitar");
        case "ordenar":
          return sendApi(
            "/api/encuestas/preguntas/orden",
            "POST",
            { ids: op.ids },
            S,
            "No se pudo ordenar",
          );
        case "lanzar":
          return sendApi(
            "/api/encuestas/lanzamientos",
            "POST",
            { tallerId: op.tallerId, fecha: op.fecha, dias: op.dias },
            S,
            "No se pudo programar la encuesta",
          );
        case "cancelar":
          return sendApi(
            `/api/encuestas/lanzamientos/${op.id}`,
            "DELETE",
            {},
            S,
            "No se pudo cancelar",
          );
      }
    },
    onSuccess: (dto) => {
      qc.setQueryData(["encuesta-config"], dto);
      qc.invalidateQueries({ queryKey: ["dashboard-taller"] });
    },
  });
}
