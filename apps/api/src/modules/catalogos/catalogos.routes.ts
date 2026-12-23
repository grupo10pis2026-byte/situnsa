import { programasContract, programasGestionContract } from "@pis/contracts";
import { initServer } from "@ts-rest/fastify";
import type { FastifyInstance } from "fastify";
import { autorizar, denegado } from "../../infra/auth/autorizacion.js";
import { respuestaErrorConConflicto } from "../../infra/http/errores.js";
import { OPCIONES_TS_REST } from "../../infra/http/manejador-errores.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { listarProgramasGestion, listarProgramasVigentes } from "./programas.repository.js";
import {
  ActualizarProgramaUseCase,
  CrearProgramaUseCase,
  EliminarProgramaUseCase,
} from "./use-cases/programas/programas.use-cases.js";

const s = initServer();

/**
 * Segundas especialidades: lectura pública de las vigentes (la usa la Mesa de
 * Partes sin sesión) y gestión solo para la administración (seguridad.*).
 */
export function registerProgramasRoutes(app: FastifyInstance): void {
  const publico = s.router(programasContract, {
    listar: async () => ({
      status: 200 as const,
      body: { items: await listarProgramasVigentes() },
    }),
  });
  void app.register(s.plugin(publico), OPCIONES_TS_REST);

  const gestion = s.router(programasGestionContract, {
    listarGestion: async ({ request }) => {
      const a = await autorizar(request.actor, { permiso: ["seguridad", "ver"] });
      if (!a.ok) return denegado(a);
      return { status: 200 as const, body: { items: await listarProgramasGestion() } };
    },
    crear: async ({ body, request }) => {
      const a = await autorizar(request.actor, { permiso: ["seguridad", "editar"] });
      if (!a.ok) return denegado(a);
      const actor = request.actor ?? { id: "", dni: "desconocido" };
      const r = await new CrearProgramaUseCase().execute(body, actor);
      if (!r.ok) return respuestaErrorConConflicto(r.error);
      return { status: 201 as const, body: r.value };
    },
    actualizar: async ({ params, body, request }) => {
      const a = await autorizar(request.actor, { permiso: ["seguridad", "editar"] });
      if (!a.ok) return denegado(a);
      const actor = request.actor ?? { id: "", dni: "desconocido" };
      const r = await new ActualizarProgramaUseCase().execute(params.codigo, body, actor);
      if (!r.ok) return respuestaErrorConConflicto(r.error);
      return { status: 200 as const, body: r.value };
    },
    eliminar: async ({ params, request }) => {
      const a = await autorizar(request.actor, { permiso: ["seguridad", "editar"] });
      if (!a.ok) return denegado(a);
      const actor = request.actor ?? { id: "", dni: "desconocido" };
      const r = await new EliminarProgramaUseCase().execute(params.codigo, actor);
      if (!r.ok) return respuestaErrorConConflicto(r.error);
      return { status: 200 as const, body: { ok: true as const, codigo: r.value.codigo } };
    },
  });
  void app.register(async (scoped) => {
    scoped.addHook("preHandler", requireAuth);
    await scoped.register(s.plugin(gestion), OPCIONES_TS_REST);
  });
}
