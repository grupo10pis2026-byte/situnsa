import { juradosContract } from "@pis/contracts";
import { db } from "@pis/db";
import { initServer } from "@ts-rest/fastify";
import type { FastifyInstance } from "fastify";
import { autorizar, denegado, esPersonal } from "../../infra/auth/autorizacion.js";
import { errorEnvelope, respuestaErrorConConflicto } from "../../infra/http/errores.js";
import { OPCIONES_TS_REST } from "../../infra/http/manejador-errores.js";
import { requireAuth } from "../../middleware/require-auth.js";
import {
  contextoSorteo,
  expedienteBasico,
  expedientesParaSorteo,
  listarPadron,
  listarSorteos,
  REQUERIDOS_SORTEO_COMPLETO,
  sorteoPorId,
  vistaElegibles,
} from "./jurados.repository.js";
import { AnularSorteoUseCase } from "./use-cases/anular-sorteo/anular-sorteo.use-case.js";
import {
  ActualizarJuradoPadronUseCase,
  CrearJuradoPadronUseCase,
  EliminarJuradoPadronUseCase,
} from "./use-cases/padron/padron.use-cases.js";
import { ReemplazarJuradoUseCase } from "./use-cases/reemplazar-jurado/reemplazar-jurado.use-case.js";
import { SortearJuradoUseCase } from "./use-cases/sortear-jurado/sortear-jurado.use-case.js";

const s = initServer();

const noEncontrado = (mensaje: string) => ({
  status: 404 as const,
  body: errorEnvelope("NO_ENCONTRADO", mensaje),
});

const soloPersonal = (mensaje: string) => ({
  status: 403 as const,
  body: errorEnvelope("SIN_PERMISO", mensaje),
});

/** Padrón de jurados y sorteo por expediente (RF-04, RN-04.1). */
export function registerJuradosRoutes(app: FastifyInstance): void {
  const router = s.router(juradosContract, {
    listarPadron: async ({ query, request }) => {
      const a = await autorizar(request.actor, { permiso: ["sustentacion", "ver"] });
      if (!a.ok) return denegado(a);
      // `sustentacion.ver` lo tienen TESISTA, ASESOR y JURADO; el padrón lleva DNI y carga.
      if (!esPersonal(a.perfil.roles)) return soloPersonal("El padrón de jurados es del personal");
      const activo = query.activo === undefined ? undefined : query.activo === "true";
      return { status: 200 as const, body: { items: await listarPadron(db, activo) } };
    },
    crearJurado: async ({ body, request }) => {
      const a = await autorizar(request.actor, { permiso: ["sustentacion", "editar"] });
      if (!a.ok) return denegado(a);
      const r = await new CrearJuradoPadronUseCase().execute(body);
      if (!r.ok) return respuestaErrorConConflicto(r.error);
      return { status: 201 as const, body: r.value };
    },
    actualizarJurado: async ({ params, body, request }) => {
      const a = await autorizar(request.actor, { permiso: ["sustentacion", "editar"] });
      if (!a.ok) return denegado(a);
      const r = await new ActualizarJuradoPadronUseCase().execute(params.juradoId, body);
      if (!r.ok) return respuestaErrorConConflicto(r.error);
      return { status: 200 as const, body: r.value };
    },
    eliminarJurado: async ({ params, request }) => {
      const a = await autorizar(request.actor, { permiso: ["sustentacion", "editar"] });
      if (!a.ok) return denegado(a);
      const r = await new EliminarJuradoPadronUseCase().execute(params.juradoId);
      if (!r.ok) return respuestaErrorConConflicto(r.error);
      return { status: 200 as const, body: { ok: true as const, id: r.value.id } };
    },
    expedientesSorteo: async ({ request }) => {
      const a = await autorizar(request.actor, { permiso: ["sustentacion", "crear"] });
      if (!a.ok) return denegado(a);
      return { status: 200 as const, body: { items: await expedientesParaSorteo(db) } };
    },
    elegibles: async ({ params, query, request }) => {
      const a = await autorizar(request.actor, {
        permiso: ["sustentacion", "crear"],
        expedienteId: params.id,
      });
      if (!a.ok) return denegado(a);
      const exp = await expedienteBasico(db, params.id);
      if (!exp) return noEncontrado("Expediente no encontrado");
      const ctx = await contextoSorteo(db, exp);
      const opciones = {
        excluirTerna: query.excluirTerna === "true",
        topeCarga: query.topeCarga ?? null,
      };
      if (query.vinculoId && !ctx.miembros.some((m) => m.vinculoId === query.vinculoId)) {
        return noEncontrado("Ese miembro no integra el jurado");
      }
      return {
        status: 200 as const,
        body: vistaElegibles(ctx, opciones, query.vinculoId ? 1 : REQUERIDOS_SORTEO_COMPLETO),
      };
    },
    listarSorteos: async ({ params, request }) => {
      const a = await autorizar(request.actor, {
        permiso: ["sustentacion", "ver"],
        expedienteId: params.id,
      });
      if (!a.ok) return denegado(a);
      return { status: 200 as const, body: { items: await listarSorteos(db, params.id) } };
    },
    sortear: async ({ params, body, request }) => {
      const a = await autorizar(request.actor, {
        permiso: ["sustentacion", "crear"],
        expedienteId: params.id,
      });
      if (!a.ok) return denegado(a);
      const actor = request.actor ?? { id: "", dni: "desconocido" };
      const r = await new SortearJuradoUseCase().execute(
        params.id,
        {
          modalidadActo: body.modalidadActo,
          asistenciaTesista: body.asistenciaTesista,
          ...(body.justificacion !== undefined ? { justificacion: body.justificacion } : {}),
          ...(body.grabacionUrl !== undefined ? { grabacionUrl: body.grabacionUrl } : {}),
          excluirTerna: body.excluirTerna,
          topeCarga: body.topeCarga,
          excluir: body.excluir,
        },
        actor,
      );
      if (!r.ok) return respuestaErrorConConflicto(r.error);
      const dto = await sorteoPorId(db, params.id, r.value.sorteoId);
      if (!dto) return noEncontrado("Sorteo no encontrado");
      return { status: 201 as const, body: dto };
    },
    reemplazar: async ({ params, body, request }) => {
      const a = await autorizar(request.actor, {
        permiso: ["sustentacion", "crear"],
        expedienteId: params.id,
      });
      if (!a.ok) return denegado(a);
      const actor = request.actor ?? { id: "", dni: "desconocido" };
      const r = await new ReemplazarJuradoUseCase().execute(
        params.id,
        {
          vinculoId: body.vinculoId,
          motivo: body.motivo,
          modalidadActo: body.modalidadActo,
          asistenciaTesista: body.asistenciaTesista,
          ...(body.justificacion !== undefined ? { justificacion: body.justificacion } : {}),
          ...(body.grabacionUrl !== undefined ? { grabacionUrl: body.grabacionUrl } : {}),
          excluirTerna: body.excluirTerna,
          topeCarga: body.topeCarga,
          excluir: body.excluir,
        },
        actor,
      );
      if (!r.ok) return respuestaErrorConConflicto(r.error);
      const dto = await sorteoPorId(db, params.id, r.value.sorteoId);
      if (!dto) return noEncontrado("Sorteo no encontrado");
      return { status: 201 as const, body: dto };
    },
    anular: async ({ params, body, request }) => {
      const a = await autorizar(request.actor, {
        permiso: ["sustentacion", "editar"],
        expedienteId: params.id,
      });
      if (!a.ok) return denegado(a);
      const actor = request.actor ?? { id: "", dni: "desconocido" };
      const r = await new AnularSorteoUseCase().execute(
        params.id,
        params.sorteoId,
        body.motivo,
        actor,
      );
      if (!r.ok) return respuestaErrorConConflicto(r.error);
      const dto = await sorteoPorId(db, params.id, params.sorteoId);
      if (!dto) return noEncontrado("Sorteo no encontrado");
      return { status: 200 as const, body: dto };
    },
  });
  void app.register(async (scoped) => {
    scoped.addHook("preHandler", requireAuth);
    await scoped.register(s.plugin(router), OPCIONES_TS_REST);
  });
}
