/**
 * Padrón de jurados y sorteo por expediente (RF-04, RN-04.1).
 * Paths y esquemas de `packages/contracts/src/jurados.contract.ts`.
 */
import {
  type ActualizarJuradoPadronInput,
  type CrearJuradoPadronInput,
  type ElegiblesSorteoDTO,
  ElegiblesSorteoDTOSchema,
  type ExpedienteSorteoDTO,
  ExpedienteSorteoDTOSchema,
  type JuradoPadronDTO,
  JuradoPadronDTOSchema,
  type ReemplazarJuradoInput,
  type SortearJuradoInput,
  type SorteoDTO,
  SorteoDTOSchema,
} from "@pis/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiBaseUrl } from "./client.js";
import { errorDeRespuesta } from "./errores.js";
import { expedienteKey, expedientesKey } from "./expedientes.js";
import { apiFetch } from "./session.js";

export type { ElegiblesSorteoDTO, ExpedienteSorteoDTO, JuradoPadronDTO, SorteoDTO };

const padronKey = ["jurados", "padron"] as const;
const sorteosKey = (expedienteId: string) => ["jurados", "sorteos", expedienteId] as const;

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

/* ─────────────────────────────── Padrón ─────────────────────────────── */

export function usePadronJurados(filtro?: { activo?: boolean }) {
  const qs = filtro?.activo === undefined ? "" : `?activo=${filtro.activo}`;
  return useQuery({
    queryKey: [...padronKey, qs],
    queryFn: async (): Promise<JuradoPadronDTO[]> => {
      const res = await apiFetch(`${apiBaseUrl}/api/jurados${qs}`);
      if (!res.ok) throw await errorDeRespuesta(res, "No se pudo cargar el padrón de jurados");
      return z.object({ items: z.array(JuradoPadronDTOSchema) }).parse(await res.json()).items;
    },
  });
}

export function useCrearJurado() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: CrearJuradoPadronInput) => {
      const out = JuradoPadronDTOSchema.parse(await enviar("/api/jurados", "POST", input));
      void qc.invalidateQueries({ queryKey: padronKey });
      return out;
    },
  });
}

export function useActualizarJurado() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...body }: ActualizarJuradoPadronInput & { id: string }) => {
      const out = JuradoPadronDTOSchema.parse(await enviar(`/api/jurados/${id}`, "PATCH", body));
      void qc.invalidateQueries({ queryKey: padronKey });
      return out;
    },
  });
}

export function useEliminarJurado() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await enviar(`/api/jurados/${id}`, "DELETE");
      void qc.invalidateQueries({ queryKey: padronKey });
    },
  });
}

/* ─────────────────────────────── Sorteo ─────────────────────────────── */

export interface OpcionesSorteoUI {
  excluirTerna: boolean;
  topeCarga: number | null;
}

/** Bandeja del sorteo: expedientes en E2–E4 y la situación de su jurado. */
export function useExpedientesSorteo() {
  return useQuery({
    queryKey: ["jurados", "bandeja"],
    queryFn: async (): Promise<ExpedienteSorteoDTO[]> => {
      const res = await apiFetch(`${apiBaseUrl}/api/sorteos-jurado/expedientes`);
      if (!res.ok) throw await errorDeRespuesta(res, "No se pudo cargar la bandeja del sorteo");
      return z.object({ items: z.array(ExpedienteSorteoDTOSchema) }).parse(await res.json()).items;
    },
  });
}

/** Vista previa de elegibles/excluidos (no sortea). */
export function useElegiblesSorteo(
  expedienteId: string,
  opciones: OpcionesSorteoUI,
  vinculoId: string | null,
  enabled: boolean,
) {
  const q = new URLSearchParams();
  if (opciones.excluirTerna) q.set("excluirTerna", "true");
  if (opciones.topeCarga !== null) q.set("topeCarga", String(opciones.topeCarga));
  if (vinculoId) q.set("vinculoId", vinculoId);
  const qs = q.toString();
  return useQuery({
    queryKey: ["jurados", "elegibles", expedienteId, qs],
    enabled,
    queryFn: async (): Promise<ElegiblesSorteoDTO> => {
      const res = await apiFetch(
        `${apiBaseUrl}/api/expedientes/${expedienteId}/sorteos/elegibles${qs ? `?${qs}` : ""}`,
      );
      if (!res.ok) throw await errorDeRespuesta(res, "No se pudieron calcular los elegibles");
      return ElegiblesSorteoDTOSchema.parse(await res.json());
    },
  });
}

export function useSorteos(expedienteId: string, enabled = true) {
  return useQuery({
    queryKey: sorteosKey(expedienteId),
    enabled,
    queryFn: async (): Promise<SorteoDTO[]> => {
      const res = await apiFetch(`${apiBaseUrl}/api/expedientes/${expedienteId}/sorteos`);
      if (!res.ok) throw await errorDeRespuesta(res, "No se pudo cargar el historial de sorteos");
      return z.object({ items: z.array(SorteoDTOSchema) }).parse(await res.json()).items;
    },
  });
}

/** Un sorteo cambia el jurado del expediente: refresca cierre, sorteos, padrón y estado. */
function refrescar(qc: ReturnType<typeof useQueryClient>, expedienteId: string): void {
  void qc.invalidateQueries({ queryKey: sorteosKey(expedienteId) });
  void qc.invalidateQueries({ queryKey: ["jurados", "elegibles", expedienteId] });
  void qc.invalidateQueries({ queryKey: padronKey });
  void qc.invalidateQueries({ queryKey: ["jurados", "bandeja"] });
  void qc.invalidateQueries({ queryKey: ["cierre", expedienteId] });
  void qc.invalidateQueries({ queryKey: expedienteKey(expedienteId) });
  void qc.invalidateQueries({ queryKey: expedientesKey });
}

export function useSortearJurado(expedienteId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: SortearJuradoInput) => {
      const out = SorteoDTOSchema.parse(
        await enviar(`/api/expedientes/${expedienteId}/sorteos`, "POST", input),
      );
      refrescar(qc, expedienteId);
      return out;
    },
  });
}

export function useReemplazarJurado(expedienteId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: ReemplazarJuradoInput) => {
      const out = SorteoDTOSchema.parse(
        await enviar(`/api/expedientes/${expedienteId}/sorteos/reemplazos`, "POST", input),
      );
      refrescar(qc, expedienteId);
      return out;
    },
  });
}

export function useAnularSorteo(expedienteId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ sorteoId, motivo }: { sorteoId: string; motivo: string }) => {
      const out = SorteoDTOSchema.parse(
        await enviar(`/api/expedientes/${expedienteId}/sorteos/${sorteoId}/anulacion`, "POST", {
          motivo,
        }),
      );
      refrescar(qc, expedienteId);
      return out;
    },
  });
}
