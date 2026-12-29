import { type ErrorEnvelope, usuariosContract } from "@pis/contracts";
import type { DomainError } from "@pis/domain";
import { initServer } from "@ts-rest/fastify";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { type Autorizacion, autorizar, denegado } from "../../infra/auth/autorizacion.js";
import { errorEnvelope, estadoHttp } from "../../infra/http/errores.js";
import { OPCIONES_TS_REST } from "../../infra/http/manejador-errores.js";
import { requireAuth } from "../../middleware/require-auth.js";
import {
  CrearUsuarioUseCase,
  DesbloquearUsuarioUseCase,
  EditarUsuarioUseCase,
  EnviarAccesoUsuarioUseCase,
} from "./use-cases/usuarios.use-cases.js";
import { listarAccesosFallidos, listarUsuarios } from "./usuarios.repository.js";

const s = initServer();

/**
 * Página Usuarios: módulo `seguridad` del RBAC. Solo la administración
 * (ADMIN_SISTEMA lo tiene implícito); ningún otro rol se siembra con él.
 */
async function autorizarSeguridad(
  actor: FastifyRequest["actor"],
  accion: "ver" | "crear" | "editar",
): Promise<Extract<Autorizacion, { ok: false }> | null> {
  const a = await autorizar(actor, { permiso: ["seguridad", accion] });
  return a.ok ? null : a;
}

function respuestaError(e: DomainError & { errores?: Array<{ campo: string; mensaje: string }> }): {
  status: 400 | 403 | 404 | 409;
  body: ErrorEnvelope;
} {
  return {
    status: estadoHttp(e.code),
    body: errorEnvelope(
      e.code,
      e.message,
      e.errores?.map((x) => ({ campo: x.campo, mensaje: x.mensaje })),
    ),
  };
}

function actorDe(req: FastifyRequest): { id: string; dni: string } {
  return req.actor ?? { id: "", dni: "desconocido" };
}

export function registerUsuariosRoutes(app: FastifyInstance): void {
  const router = s.router(usuariosContract, {
    listar: async ({ request }) => {
      const negado = await autorizarSeguridad(request.actor, "ver");
      if (negado) return denegado(negado);
      return { status: 200 as const, body: { items: await listarUsuarios() } };
    },
    accesosFallidos: async ({ query, request }) => {
      const negado = await autorizarSeguridad(request.actor, "ver");
      if (negado) return denegado(negado);
      return { status: 200 as const, body: await listarAccesosFallidos(query.dias) };
    },
    crear: async ({ body, request }) => {
      const negado = await autorizarSeguridad(request.actor, "crear");
      if (negado) return denegado(negado);
      const r = await new CrearUsuarioUseCase().execute(body, actorDe(request));
      if (!r.ok) return respuestaError(r.error);
      return { status: 201 as const, body: r.value };
    },
    editar: async ({ params, body, request }) => {
      const negado = await autorizarSeguridad(request.actor, "editar");
      if (negado) return denegado(negado);
      const r = await new EditarUsuarioUseCase().execute(
        params.id,
        {
          ...(body.activo !== undefined ? { activo: body.activo } : {}),
          ...(body.rol !== undefined ? { rol: body.rol } : {}),
          ...(body.email !== undefined ? { email: body.email } : {}),
        },
        actorDe(request),
      );
      if (!r.ok) return respuestaError(r.error);
      return { status: 200 as const, body: r.value };
    },
    desbloquear: async ({ params, request }) => {
      const negado = await autorizarSeguridad(request.actor, "editar");
      if (negado) return denegado(negado);
      const r = await new DesbloquearUsuarioUseCase().execute(params.id, actorDe(request));
      if (!r.ok) return respuestaError(r.error);
      return { status: 200 as const, body: r.value };
    },
    enviarAcceso: async ({ params, request }) => {
      const negado = await autorizarSeguridad(request.actor, "editar");
      if (negado) return denegado(negado);
      const r = await new EnviarAccesoUsuarioUseCase().execute(params.id, actorDe(request));
      if (!r.ok) return respuestaError(r.error);
      return { status: 200 as const, body: r.value };
    },
  });
  void app.register(async (scoped) => {
    scoped.addHook("preHandler", requireAuth);
    await scoped.register(s.plugin(router), OPCIONES_TS_REST);
  });
}
