/**
 * Segundas especialidades: catálogo público para los formularios y gestión.
 * Paths y esquemas de `packages/contracts/src/programas.contract.ts`.
 */
import {
  type ActualizarProgramaInput,
  type CrearProgramaInput,
  type ProgramaDTO,
  ProgramaDTOSchema,
  type ProgramaGestionDTO,
  ProgramaGestionDTOSchema,
} from "@pis/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiBaseUrl } from "./client.js";
import { errorDeRespuesta } from "./errores.js";
import { apiFetch } from "./session.js";

export type { ProgramaDTO, ProgramaGestionDTO };

/** Prefijo común: invalidarlo refresca los formularios y la gestión. */
const programasKey = ["programas"] as const;

/** Programas vigentes, para elegir en un registro nuevo (no requiere sesión). */
export function useProgramas() {
  return useQuery({
    queryKey: [...programasKey, "vigentes"],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<ProgramaDTO[]> => {
      const res = await apiFetch(`${apiBaseUrl}/api/programas`);
      if (!res.ok) throw await errorDeRespuesta(res, "No se pudieron cargar los programas");
      return z.object({ items: z.array(ProgramaDTOSchema) }).parse(await res.json()).items;
    },
  });
}

/** Todos los programas, con estado y uso (administración). */
export function useProgramasGestion() {
  return useQuery({
    queryKey: [...programasKey, "gestion"],
    queryFn: async (): Promise<ProgramaGestionDTO[]> => {
      const res = await apiFetch(`${apiBaseUrl}/api/programas/gestion`);
      if (!res.ok)
        throw await errorDeRespuesta(res, "No se pudieron cargar las segundas especialidades");
      return z.object({ items: z.array(ProgramaGestionDTOSchema) }).parse(await res.json()).items;
    },
  });
}

async function enviar(path: string, method: string, body?: unknown): Promise<unknown> {
  const res = await apiFetch(`${apiBaseUrl}${path}`, {
    method,
    ...(body !== undefined
      ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
      : {}),
  });
  if (!res.ok) throw await errorDeRespuesta(res, "Operación fallida");
  return res.json();
}

export function useCrearPrograma() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: CrearProgramaInput) =>
      ProgramaGestionDTOSchema.parse(await enviar("/api/programas", "POST", input)),
    onSuccess: () => void qc.invalidateQueries({ queryKey: programasKey }),
  });
}

export function useActualizarPrograma() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ codigo, ...body }: ActualizarProgramaInput & { codigo: string }) =>
      ProgramaGestionDTOSchema.parse(
        await enviar(`/api/programas/${encodeURIComponent(codigo)}`, "PATCH", body),
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: programasKey }),
  });
}

export function useEliminarPrograma() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (codigo: string) => {
      await enviar(`/api/programas/${encodeURIComponent(codigo)}`, "DELETE");
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: programasKey }),
  });
}
