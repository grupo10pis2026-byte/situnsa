import { autoridadesContract } from "@pis/contracts";
import { db } from "@pis/db";
import { initServer } from "@ts-rest/fastify";
import type { FastifyInstance } from "fastify";
import { autorizar, denegado } from "../../infra/auth/autorizacion.js";
import { respuestaErrorConConflicto } from "../../infra/http/errores.js";
import { OPCIONES_TS_REST } from "../../infra/http/manejador-errores.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { listarAutoridades } from "./autoridades.repository.js";
import {
  ActualizarAutoridadUseCase,
  CrearAutoridadUseCase,
  EliminarAutoridadUseCase,
} from "./use-cases/autoridades.use-cases.js";

const s = initServer();
const SIN_ACTOR = { id: "", dni: "desconocido" };

/** Padrón de autoridades que se eligen en los datos del expediente. */
export function registerAutoridadesRoutes(app: FastifyInstance): void {
  const router = s.router(autoridadesContract, {
    listar: async ({ query, request }) => {
      const a = await autorizar(request.actor, { permiso: ["expediente", "ver"] });
      if (!a.ok) return denegado(a);
      const items = await listarAutoridades(db, {
        ...(query.tipo ? { tipo: query.tipo } : {}),
        ...(query.activo ? { activo: query.activo === "true" } : {}),
      });
      return { status: 200 as const, body: { items } };
    },

    crear: async ({ body, request }) => {
      const a = await autorizar(request.actor, { permiso: ["expediente", "editar"] });
      if (!a.ok) return denegado(a);
      const r = await new CrearAutoridadUseCase().execute(body, request.actor ?? SIN_ACTOR);
      if (!r.ok) return respuestaErrorConConflicto(r.error);
      return { status: 201 as const, body: r.value };
    },

    actualizar: async ({ params, body, request }) => {
      const a = await autorizar(request.actor, { permiso: ["expediente", "editar"] });
      if (!a.ok) return denegado(a);
      const r = await new ActualizarAutoridadUseCase().execute(
        params.id,
        body,
        request.actor ?? SIN_ACTOR,
      );
      if (!r.ok) return respuestaErrorConConflicto(r.error);
      return { status: 200 as const, body: r.value };
    },

    eliminar: async ({ params, request }) => {
      const a = await autorizar(request.actor, { permiso: ["expediente", "editar"] });
      if (!a.ok) return denegado(a);
      const r = await new EliminarAutoridadUseCase().execute(params.id, request.actor ?? SIN_ACTOR);
      if (!r.ok) return respuestaErrorConConflicto(r.error);
      return { status: 200 as const, body: { ok: true as const, id: r.value.id } };
    },
  });

  void app.register(async (scoped) => {
    scoped.addHook("preHandler", requireAuth);
    await scoped.register(s.plugin(router), OPCIONES_TS_REST);
  });
}
