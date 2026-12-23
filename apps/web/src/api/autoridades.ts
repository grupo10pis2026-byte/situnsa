import {
  type ActualizarAutoridadInput,
  type AutoridadDTO,
  AutoridadDTOSchema,
  type AutoridadTipo,
  type CargoPadron,
  type CrearAutoridadInput,
} from "@pis/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiBaseUrl } from "./client.js";
import { errorDeRespuesta } from "./errores.js";
import { apiFetch } from "./session.js";

export type Autoridad = AutoridadDTO;
export type { AutoridadTipo, CargoPadron };

const LISTA = ["autoridades"] as const;

export function useAutoridades(filtro?: { tipo?: AutoridadTipo; activo?: "true" | "false" }) {
  const qs = new URLSearchParams(filtro).toString();
  return useQuery({
    queryKey: [...LISTA, filtro?.tipo ?? "", filtro?.activo ?? ""],
    queryFn: async (): Promise<Autoridad[]> => {
      const res = await apiFetch(`${apiBaseUrl}/api/autoridades${qs ? `?${qs}` : ""}`);
      if (!res.ok) throw await errorDeRespuesta(res, "No se pudieron cargar las autoridades");
      return z.object({ items: z.array(AutoridadDTOSchema) }).parse(await res.json()).items;
    },
  });
}

async function enviar(ruta: string, metodo: string, cuerpo?: unknown): Promise<unknown> {
  const res = await apiFetch(`${apiBaseUrl}/api/autoridades${ruta}`, {
    method: metodo,
    ...(cuerpo === undefined
      ? {}
      : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) }),
  });
  if (!res.ok) throw await errorDeRespuesta(res, "No se pudo guardar la autoridad");
  return res.json();
}

/** Los datos de una persona se comparten entre sus cargos y su ficha de asesor. */
function useRefrescar(): () => void {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: LISTA });
    void qc.invalidateQueries({ queryKey: ["asesores"] });
  };
}

export function useCrearAutoridad() {
  const refrescar = useRefrescar();
  return useMutation({
    mutationFn: async (input: CrearAutoridadInput): Promise<Autoridad> =>
      AutoridadDTOSchema.parse(await enviar("", "POST", input)),
    onSuccess: refrescar,
  });
}

export function useActualizarAutoridad() {
  const refrescar = useRefrescar();
  return useMutation({
    mutationFn: async ({
      id,
      ...cambios
    }: ActualizarAutoridadInput & { id: string }): Promise<Autoridad> =>
      AutoridadDTOSchema.parse(await enviar(`/${id}`, "PATCH", cambios)),
    onSuccess: refrescar,
  });
}

export function useEliminarAutoridad() {
  const refrescar = useRefrescar();
  return useMutation({
    mutationFn: async (id: string): Promise<void> => {
      await enviar(`/${id}`, "DELETE");
    },
    onSuccess: refrescar,
  });
}
