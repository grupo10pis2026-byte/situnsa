import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Perfil } from "./autorizacion.js";

/**
 * Un permiso de lectura que tiene TESISTA (`documentos.ver`, `expedientes.ver`,
 * `sustentacion.ver`) no debe abrir escrituras de revisión ni listados globales.
 */
const { perfiles, efectos } = vi.hoisted(() => {
  const lectura = ["expedientes.ver", "documentos.ver", "sustentacion.ver"];
  const p = (rol: string, extra: string[] = []) => ({
    roles: [rol],
    permisos: new Set([...lectura, ...extra]),
  });
  return {
    perfiles: {
      TESISTA: p("TESISTA", ["documentos.crear", "portal_alumno.crear"]),
      ASESOR: p("ASESOR", ["documentos.aprobar", "portal_asesor.crear"]),
      JURADO: p("JURADO"),
      RESP_TITULACION: p("RESP_TITULACION", ["expedientes.editar", "sustentacion.crear"]),
    } as Record<string, Perfil>,
    efectos: { conformidad: vi.fn(), baseDeDatos: vi.fn() },
  };
});

vi.mock("./autorizacion.js", async (original) => {
  const real = await original<typeof import("./autorizacion.js")>();
  return {
    ...real,
    // La decisión por permisos es la real; solo se evita leer el perfil de la base.
    autorizar: async (
      actor: { rol: string },
      o: { permiso: [string, string]; alternativas?: Array<[string, string]> },
    ) => {
      const perfil = perfiles[actor.rol];
      const permitido =
        perfil &&
        [o.permiso, ...(o.alternativas ?? [])].some(([m, a]) => real.permite(perfil, m, a));
      return permitido ? { ok: true, perfil } : { ok: false, status: 403, body: { error: {} } };
    },
  };
});
vi.mock("../../middleware/require-auth.js", () => ({
  requireAuth: async (req: { headers: Record<string, string>; actor?: unknown }) => {
    req.actor = { id: "u", dni: "12345678", rol: req.headers["x-rol"] };
  },
}));
vi.mock("@pis/db", async (original) => ({
  ...(await original<typeof import("@pis/db")>()),
  db: {
    execute: async () => undefined,
    select: () => {
      efectos.baseDeDatos();
      throw new Error("sin base de datos en esta prueba");
    },
  },
}));
vi.mock(
  "../../modules/solicitudes/use-cases/gestionar-solicitud/gestionar-solicitud.use-case.js",
  () => ({
    ActualizarConformidadDocumentoUseCase: class {
      execute = async () => {
        efectos.conformidad();
        return { ok: true, value: { ok: true, estadoConformidad: "CONFORME" } };
      };
    },
    ActualizarDatosMenoresUseCase: class {},
    ObtenerDetalleSolicitudUseCase: class {},
  }),
);
vi.mock("../../modules/jurados/jurados.repository.js", async (original) => ({
  ...(await original<typeof import("../../modules/jurados/jurados.repository.js")>()),
  listarPadron: async () => [],
}));
vi.mock("../../modules/numeracion/numeracion.repository.js", async (original) => ({
  ...(await original<typeof import("../../modules/numeracion/numeracion.repository.js")>()),
  listarRegistros: async () => ({ items: [], total: 0 }),
  ultimaImportacion: async () => null,
}));

import { registerDocumentosRoutes } from "../../modules/documentos/documentos.routes.js";
import { registerJuradosRoutes } from "../../modules/jurados/jurados.routes.js";
import { registerNumeracionRoutes } from "../../modules/numeracion/numeracion.routes.js";
import { registerSolicitudesAdminRoutes } from "../../modules/solicitudes/solicitudes-admin.routes.js";

const ID = "33333333-3333-4333-8333-333333333333";
const CONFORMIDAD = `/api/v1/solicitudes/${ID}/documentos/${ID}/conformidad`;
const RESOLVER = `/api/expedientes/${ID}/documentos/PLAN_TESIS/observaciones/${ID}/resolver`;

let app: FastifyInstance;
beforeAll(async () => {
  app = Fastify();
  await app.register(rateLimit, { global: false });
  registerSolicitudesAdminRoutes(app);
  registerDocumentosRoutes(app);
  registerJuradosRoutes(app);
  registerNumeracionRoutes(app);
  await app.ready();
});
afterAll(() => app.close());

async function pedir(rol: string, method: "GET" | "PATCH", url: string, payload?: object) {
  const r = await app.inject({
    method,
    url,
    headers: { "x-rol": rol },
    ...(payload ? { payload } : {}),
  });
  return r.statusCode;
}

describe("los permisos de lectura no abren escrituras ni listados globales", () => {
  it.each(["TESISTA", "ASESOR", "JURADO"])(
    "%s no marca la conformidad de documentos",
    async (r) => {
      expect(await pedir(r, "PATCH", CONFORMIDAD, { estadoConformidad: "CONFORME" })).toBe(403);
      expect(efectos.conformidad).not.toHaveBeenCalled();
    },
  );

  it("el área de titulación sí marca la conformidad", async () => {
    const r = await pedir("RESP_TITULACION", "PATCH", CONFORMIDAD, {
      estadoConformidad: "CONFORME",
    });
    expect(r).toBe(200);
  });

  it("el tesista no da por resuelta una observación de su documento", async () => {
    efectos.baseDeDatos.mockClear();
    expect(await pedir("TESISTA", "PATCH", RESOLVER, {})).toBe(403);
    expect(efectos.baseDeDatos).not.toHaveBeenCalled();
  });

  it.each(["ASESOR", "JURADO", "RESP_TITULACION"])("%s sí puede resolverla", async (r) => {
    efectos.baseDeDatos.mockClear();
    await pedir(r, "PATCH", RESOLVER, {});
    expect(efectos.baseDeDatos).toHaveBeenCalled(); // pasó la autorización
  });

  it.each(["/api/jurados", "/api/numeracion/registros?tipo=DECRETO"])(
    "%s es solo del personal",
    async (url) => {
      for (const rol of ["TESISTA", "ASESOR", "JURADO"]) {
        expect(await pedir(rol, "GET", url), rol).toBe(403);
      }
      expect(await pedir("RESP_TITULACION", "GET", url)).toBe(200);
    },
  );
});
