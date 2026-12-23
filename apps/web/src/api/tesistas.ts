import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiBaseUrl } from "./client.js";
import { apiFetch } from "./session.js";

export interface Tesista {
  id: string;
  dni: string;
  cui: string | null;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string;
  apellidos: string;
  email: string;
  telefono: string | null;
  nacionalidad: string | null;
  ciudad: string | null;
  direccion: string | null;
  grado: string | null;
  activo: boolean;
  expedienteCodigo: string | null;
  programa: string | null;
  modalidad: string | null;
  titulo: string | null;
  createdAt: string;
}

export function useTesistas(filtro?: { q?: string; activo?: string }) {
  const queryParams = new URLSearchParams();
  if (filtro?.q) queryParams.set("q", filtro.q);
  if (filtro?.activo !== undefined && filtro.activo !== "")
    queryParams.set("activo", filtro.activo);
  const qs = queryParams.toString();

  return useQuery({
    queryKey: ["tesistas", filtro?.q ?? "", filtro?.activo ?? ""],
    queryFn: async (): Promise<Tesista[]> => {
      const res = await apiFetch(`${apiBaseUrl}/api/tesistas${qs ? `?${qs}` : ""}`);
      if (!res.ok) throw new Error("No se pudieron cargar los tesistas");
      return ((await res.json()) as { items: Tesista[] }).items;
    },
  });
}

export function useCrearTesista() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      dni: string;
      cui?: string | undefined;
      nombres: string;
      apellidoPaterno: string;
      apellidoMaterno: string;
      email: string;
      telefono?: string | undefined;
      nacionalidad?: string | undefined;
      ciudad?: string | undefined;
      direccion?: string | undefined;
      grado?: string | undefined;
    }): Promise<Tesista> => {
      const res = await apiFetch(`${apiBaseUrl}/api/tesistas`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        const b = (await res.json().catch(() => ({ message: "No se pudo crear" }))) as {
          message?: string;
        };
        throw new Error(b.message ?? "No se pudo registrar al tesista");
      }
      qc.invalidateQueries({ queryKey: ["tesistas"] });
      return (await res.json()) as Tesista;
    },
  });
}

export function useActualizarTesista() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ...body
    }: {
      id: string;
      dni?: string;
      cui?: string | null;
      nombres?: string;
      apellidoPaterno?: string;
      apellidoMaterno?: string;
      email?: string;
      telefono?: string | null;
      nacionalidad?: string | null;
      ciudad?: string | null;
      direccion?: string | null;
      grado?: string | null;
      activo?: boolean;
    }): Promise<Tesista> => {
      const res = await apiFetch(`${apiBaseUrl}/api/tesistas/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const b = (await res.json().catch(() => ({ message: "No se pudo actualizar" }))) as {
          message?: string;
        };
        throw new Error(b.message ?? "No se pudo actualizar los datos del tesista");
      }
      qc.invalidateQueries({ queryKey: ["tesistas"] });
      qc.invalidateQueries({ queryKey: ["expediente"] });
      qc.invalidateQueries({ queryKey: ["expedientes"] });
      return (await res.json()) as Tesista;
    },
  });
}

export function useEliminarTesista() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string): Promise<void> => {
      const res = await apiFetch(`${apiBaseUrl}/api/tesistas/${id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const b = (await res.json().catch(() => ({ message: "No se pudo eliminar" }))) as {
          message?: string;
        };
        throw new Error(b.message ?? "No se pudo eliminar al tesista");
      }
      qc.invalidateQueries({ queryKey: ["tesistas"] });
      qc.invalidateQueries({ queryKey: ["expediente"] });
      qc.invalidateQueries({ queryKey: ["expedientes"] });
    },
  });
}
