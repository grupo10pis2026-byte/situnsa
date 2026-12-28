import {
  AccesoEnviadoSchema,
  type AccesosFallidosDTO,
  AccesosFallidosDTOSchema,
  type CrearUsuarioInput,
  type EditarUsuarioInput,
  type UsuarioDTO,
  UsuarioDTOSchema,
} from "@pis/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiBaseUrl } from "./client.js";
import { errorDeRespuesta } from "./errores.js";
import { apiFetch } from "./session.js";

/** Página Usuarios (solo administración): cuentas, roles, estado y accesos. */

export type { UsuarioDTO };

const LISTA = ["usuarios"] as const;

export function useUsuarios() {
  return useQuery({
    queryKey: LISTA,
    queryFn: async (): Promise<UsuarioDTO[]> => {
      const res = await apiFetch(`${apiBaseUrl}/api/usuarios`);
      if (!res.ok) throw await errorDeRespuesta(res, "No se pudieron cargar los usuarios");
      return z.object({ items: z.array(UsuarioDTOSchema) }).parse(await res.json()).items;
    },
  });
}

export function useAccesosFallidos(dias: number) {
  return useQuery({
    queryKey: ["accesos-fallidos", dias],
    queryFn: async (): Promise<AccesosFallidosDTO> => {
      const res = await apiFetch(`${apiBaseUrl}/api/usuarios/accesos-fallidos?dias=${dias}`);
      if (!res.ok) throw await errorDeRespuesta(res, "No se pudieron cargar los accesos fallidos");
      return AccesosFallidosDTOSchema.parse(await res.json());
    },
  });
}

async function enviar(ruta: string, metodo: string, cuerpo: unknown): Promise<unknown> {
  const res = await apiFetch(`${apiBaseUrl}${ruta}`, {
    method: metodo,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(cuerpo),
  });
  if (!res.ok) throw await errorDeRespuesta(res, "No se pudo guardar");
  return res.json();
}

function useInvalidar() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: LISTA });
}

export function useCrearUsuario() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: async (input: CrearUsuarioInput): Promise<UsuarioDTO> =>
      UsuarioDTOSchema.parse(await enviar("/api/usuarios", "POST", input)),
    onSuccess: invalidar,
  });
}

export function useEditarUsuario() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: async ({ id, cambios }: { id: string; cambios: EditarUsuarioInput }) =>
      UsuarioDTOSchema.parse(await enviar(`/api/usuarios/${id}`, "PATCH", cambios)),
    onSuccess: invalidar,
  });
}

export function useDesbloquearUsuario() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: async (id: string) =>
      UsuarioDTOSchema.parse(await enviar(`/api/usuarios/${id}/desbloquear`, "POST", {})),
    onSuccess: invalidar,
  });
}

export function useEnviarAcceso() {
  return useMutation({
    mutationFn: async (id: string) =>
      AccesoEnviadoSchema.parse(await enviar(`/api/usuarios/${id}/enviar-acceso`, "POST", {})),
  });
}

/** Cambio de la clave propia (cualquier rol): cierra las demás sesiones. */
export async function cambiarClaveRequest(actual: string, nueva: string): Promise<void> {
  const res = await apiFetch(`${apiBaseUrl}/api/auth/cambiar-clave`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ actual, nueva }),
  });
  if (!res.ok) throw await errorDeRespuesta(res, "No se pudo cambiar la clave");
}
