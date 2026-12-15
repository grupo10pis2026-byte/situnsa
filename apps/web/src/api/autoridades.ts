import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiBaseUrl } from "./client.js";
import { apiFetch } from "./session.js";

export interface Autoridad {
  id: string;
  tipo: "PRESIDENTE" | "SECRETARIO" | "ASESOR" | "CO_ASESOR";
  dni: string;
  nombres: string;
  apellidos: string;
  email: string;
  telefono: string | null;
  grado: string | null;
  activo: boolean;
  createdAt: string;
}

export function useAutoridades(filtro?: { tipo?: string; activo?: string }) {
  const queryParams = new URLSearchParams();
  if (filtro?.tipo) queryParams.set("tipo", filtro.tipo);
  if (filtro?.activo !== undefined && filtro.activo !== "")
    queryParams.set("activo", filtro.activo);
  const qs = queryParams.toString();

  return useQuery({
    queryKey: ["autoridades", filtro?.tipo ?? "", filtro?.activo ?? ""],
    queryFn: async (): Promise<Autoridad[]> => {
      const res = await apiFetch(`${apiBaseUrl}/api/autoridades${qs ? `?${qs}` : ""}`);
      if (!res.ok) throw new Error("No se pudieron cargar las autoridades");
      return ((await res.json()) as { items: Autoridad[] }).items;
    },
  });
}

export function useCrearAutoridad() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      tipo: "PRESIDENTE" | "SECRETARIO" | "ASESOR" | "CO_ASESOR";
      dni: string;
      nombres: string;
      apellidos: string;
      email: string;
      telefono?: string | undefined;
      grado?: string | undefined;
    }): Promise<Autoridad> => {
      const res = await apiFetch(`${apiBaseUrl}/api/autoridades`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        const b = (await res.json().catch(() => ({ message: "No se pudo crear" }))) as {
          message?: string;
        };
        throw new Error(b.message ?? "No se pudo crear la autoridad");
      }
      qc.invalidateQueries({ queryKey: ["autoridades"] });
      qc.invalidateQueries({ queryKey: ["asesores"] });
      return (await res.json()) as Autoridad;
    },
  });
}

export function useActualizarAutoridad() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ...body
    }: {
      id: string;
      tipo?: "PRESIDENTE" | "SECRETARIO" | "ASESOR" | "CO_ASESOR";
      dni?: string;
      nombres?: string;
      apellidos?: string;
      email?: string;
      telefono?: string | null;
      grado?: string | null;
      activo?: boolean;
    }): Promise<Autoridad> => {
      const res = await apiFetch(`${apiBaseUrl}/api/autoridades/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const b = (await res.json().catch(() => ({ message: "No se pudo actualizar" }))) as {
          message?: string;
        };
        throw new Error(b.message ?? "No se pudo actualizar la autoridad");
      }
      qc.invalidateQueries({ queryKey: ["autoridades"] });
      qc.invalidateQueries({ queryKey: ["asesores"] });
      return (await res.json()) as Autoridad;
    },
  });
}

export function useEliminarAutoridad() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string): Promise<void> => {
      const res = await apiFetch(`${apiBaseUrl}/api/autoridades/${id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const b = (await res.json().catch(() => ({ message: "No se pudo eliminar" }))) as {
          message?: string;
        };
        throw new Error(b.message ?? "No se pudo eliminar la autoridad");
      }
      qc.invalidateQueries({ queryKey: ["autoridades"] });
      qc.invalidateQueries({ queryKey: ["asesores"] });
    },
  });
}
