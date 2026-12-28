import { createHash } from "node:crypto";
import { type APIRequestContext, expect, test } from "@playwright/test";

/**
 * Pruebas de seguridad de la API (sin navegador). Cubren los controles que
 * exige AGENTS.md §3 y §6: autenticación Bearer, RBAC + alcance RN-06/RN-07,
 * uuid inválido = 404, errores sin fugas de SQL/stack, cabeceras de helmet y
 * respuesta homogénea en el login (sin enumeración de usuarios).
 *
 * Solo lectura salvo intentos de login fallidos con identificadores
 * aleatorios inexistentes (no bloquean cuentas del seed).
 * Requiere el seed demo. Uso:
 *   E2E_BASE_URL=http://localhost:5173 pnpm --filter pis-e2e test seguridad
 */

const CLAVE_DEMO = process.env.DEMO_PASSWORD ?? "x";
const ADMIN = "00000001";
const TESISTA = "12345678"; // dueño de SET005
const EXP_PROPIO = "33333333-3333-4333-8333-333333333333"; // SET005
const EXP_AJENO = "55555555-5555-4555-8555-555555555555"; // SET004
const UUID_INEXISTENTE = "00000000-0000-4000-8000-000000000000";

/** Rastros que nunca deben aparecer en una respuesta de error. */
const FUGAS = [/SELECT\s/i, /INSERT\s/i, /violates/i, /drizzle/i, /node_modules/, /at\s+\S+\s\(/];

let api: APIRequestContext;
let tokenAdmin = "";
let tokenTesista = "";

async function login(identificador: string, password: string): Promise<string> {
  const r = await api.post("/api/auth/login", { data: { identificador, password } });
  expect(r.status(), `login ${identificador}`).toBe(200);
  return ((await r.json()) as { accessToken: string }).accessToken;
}

function con(token: string) {
  return { headers: { Authorization: `Bearer ${token}` } };
}

function sinFugas(texto: string): void {
  for (const patron of FUGAS) expect(texto, `fuga ${patron}`).not.toMatch(patron);
}

test.beforeAll(async ({ playwright, baseURL }) => {
  api = await playwright.request.newContext({ baseURL: baseURL ?? "http://localhost:80" });
  tokenAdmin = await login(ADMIN, CLAVE_DEMO);
  tokenTesista = await login(TESISTA, CLAVE_DEMO);
});

test.afterAll(async () => {
  await api.dispose();
});

test.describe("autenticación", () => {
  for (const ruta of ["/api/expedientes", "/api/auth/sesion", "/api/configuracion/proceso"]) {
    test(`sin token ⇒ 401 en ${ruta}`, async () => {
      const r = await api.get(ruta);
      expect(r.status()).toBe(401);
      expect(((await r.json()) as { error: { codigo: string } }).error.codigo).toBe("SIN_SESION");
    });
  }

  test("token manipulado ⇒ 401 SESION_INVALIDA", async () => {
    const [cab, cuerpo] = tokenAdmin.split(".");
    const falso = `${cab}.${cuerpo}.firmaInventada`;
    const r = await api.get("/api/expedientes", con(falso));
    expect(r.status()).toBe(401);
    expect(((await r.json()) as { error: { codigo: string } }).error.codigo).toBe(
      "SESION_INVALIDA",
    );
  });

  test("token con alg=none ⇒ 401", async () => {
    const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const cuerpo = JSON.parse(Buffer.from(tokenAdmin.split(".")[1] ?? "", "base64url").toString());
    const sinFirma = `${b64({ alg: "none", typ: "JWT" })}.${b64(cuerpo)}.`;
    const r = await api.get("/api/expedientes", con(sinFirma));
    expect(r.status()).toBe(401);
  });

  test("el stub x-user-dni no autentica (AUTH_STUB apagado)", async () => {
    test.skip(process.env.AUTH_STUB === "1", "entorno con AUTH_STUB=1");
    const r = await api.get("/api/expedientes", { headers: { "x-user-dni": ADMIN } });
    expect(r.status()).toBe(401);
  });

  test("login: misma respuesta para usuario inexistente y clave errónea", async () => {
    const inexistente = await api.post("/api/auth/login", {
      data: { identificador: `9${String(Date.now()).slice(-7)}`, password: "clave-incorrecta" },
    });
    const claveErronea = await api.post("/api/auth/login", {
      data: { identificador: ADMIN, password: "clave-incorrecta" },
    });
    // Un login correcto reinicia el contador de intentos (bloqueo 5×15 min).
    tokenAdmin = await login(ADMIN, CLAVE_DEMO);

    expect(inexistente.status()).toBe(claveErronea.status());
    expect([400, 401]).toContain(inexistente.status());
    type Err = { error: { codigo: string; mensaje: string } };
    const a = ((await inexistente.json()) as Err).error;
    const b = ((await claveErronea.json()) as Err).error;
    expect({ codigo: a.codigo, mensaje: a.mensaje }).toEqual({
      codigo: b.codigo,
      mensaje: b.mensaje,
    });
  });

  test("login: cuerpo inválido ⇒ 400 VALIDACION_FALLIDA, sin fugas", async () => {
    const r = await api.post("/api/auth/login", { data: { identificador: 123 } });
    expect(r.status()).toBe(400);
    sinFugas(await r.text());
  });
});

test.describe("autorización (RBAC + alcance)", () => {
  test("TESISTA no puede ver configuración (seguridad.ver) ⇒ 403", async () => {
    const r = await api.get("/api/configuracion/proceso", con(tokenTesista));
    expect(r.status()).toBe(403);
  });

  test("TESISTA no puede exportar el reporte del Consejo", async () => {
    const r = await api.get("/api/reportes/consejo-facultad", con(tokenTesista));
    expect([400, 403]).toContain(r.status()); // 400 si la validación del query va primero
    expect(r.status()).not.toBe(200);
  });

  test("TESISTA ve su propio expediente", async () => {
    const r = await api.get(`/api/expedientes/${EXP_PROPIO}`, con(tokenTesista));
    expect(r.status()).toBe(200);
  });

  test("TESISTA no ve un expediente ajeno (RN-07)", async () => {
    const r = await api.get(`/api/expedientes/${EXP_AJENO}`, con(tokenTesista));
    expect([403, 404]).toContain(r.status());
  });

  test("TESISTA no puede anular un expediente", async () => {
    const r = await api.post(`/api/expedientes/${EXP_PROPIO}/anular`, {
      ...con(tokenTesista),
      data: { motivo: "prueba de seguridad" },
    });
    expect([400, 403]).toContain(r.status());
  });

  test("TESISTA no marca la conformidad de documentos de una solicitud", async () => {
    const r = await api.patch(
      `/api/v1/solicitudes/${UUID_INEXISTENTE}/documentos/${UUID_INEXISTENTE}/conformidad`,
      { ...con(tokenTesista), data: { estadoConformidad: "CONFORME" } },
    );
    expect(r.status()).toBe(403);
  });

  test("TESISTA no da por resuelta una observación de su expediente", async () => {
    const r = await api.patch(
      `/api/expedientes/${EXP_PROPIO}/documentos/PLAN_TESIS/observaciones/${UUID_INEXISTENTE}/resolver`,
      { ...con(tokenTesista), data: {} },
    );
    expect(r.status()).toBe(403);
  });

  for (const ruta of ["/api/jurados", "/api/numeracion/registros?tipo=DECRETO"]) {
    test(`listado solo del personal: ${ruta}`, async () => {
      expect((await api.get(ruta, con(tokenTesista))).status()).toBe(403);
      expect((await api.get(ruta, con(tokenAdmin))).status()).toBe(200);
    });
  }

  test("ADMIN sí accede a configuración", async () => {
    const r = await api.get("/api/configuracion/proceso", con(tokenAdmin));
    expect(r.status()).toBe(200);
  });
});

test.describe("entradas maliciosas y errores", () => {
  // AGENTS.md pide 404 para uuid inválido (autorizar). En rutas ts-rest con
  // params Zod (expedientes) la validación responde antes con 400
  // VALIDACION_FALLIDA; en rutas nativas (documentos) es 404. Lo exigible en
  // seguridad: 4xx con envelope limpio, nunca 500 ni fugas.
  for (const ruta of [
    "/api/expedientes/no-es-un-uuid",
    "/api/documentos/no-es-un-uuid/descargar",
  ]) {
    test(`uuid inválido ⇒ 4xx limpio en ${ruta}`, async () => {
      const r = await api.get(ruta, con(tokenAdmin));
      expect([400, 404]).toContain(r.status());
      sinFugas(await r.text());
    });
  }

  test("uuid inexistente ⇒ 404", async () => {
    const r = await api.get(`/api/expedientes/${UUID_INEXISTENTE}`, con(tokenAdmin));
    expect(r.status()).toBe(404);
  });

  test("inyección SQL en filtros no rompe ni filtra", async () => {
    const q = encodeURIComponent("' OR 1=1; DROP TABLE expedientes; --");
    const r = await api.get(`/api/expedientes?q=${q}&busqueda=${q}`, con(tokenAdmin));
    expect(r.status()).toBeLessThan(500);
    sinFugas(await r.text());
  });

  test("ruta inexistente ⇒ 404 con envelope JSON", async () => {
    const r = await api.get("/api/ruta-que-no-existe", con(tokenAdmin));
    expect(r.status()).toBe(404);
    sinFugas(await r.text());
  });

  test("path traversal en descarga ⇒ sin acceso", async () => {
    const r = await api.get("/api/documentos/..%2F..%2Fetc%2Fpasswd/descargar", con(tokenAdmin));
    expect([400, 404]).toContain(r.status());
    expect(await r.text()).not.toContain("root:");
  });

  test("subida de archivo sin token ⇒ 401", async () => {
    const r = await api.post(`/api/expedientes/${EXP_PROPIO}/documentos`, {
      multipart: {
        archivo: { name: "x.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") },
      },
    });
    expect([401, 404]).toContain(r.status());
  });
});

test.describe("cabeceras de seguridad", () => {
  test("helmet en las respuestas del API", async () => {
    const r = await api.get("/api/health");
    const h = r.headers();
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-frame-options"]).toBeDefined();
    expect(h["x-powered-by"]).toBeUndefined();
  });
});

test.describe("accesos fallidos", () => {
  test("se registran sin lo tecleado y solo los ve la administración", async () => {
    const tecleado = `clave-escrita-por-error-${Date.now()}`;
    const r = await api.post("/api/auth/login", {
      data: { identificador: tecleado, password: tecleado },
    });
    expect(r.status()).toBe(401);
    const malaClave = await api.post("/api/auth/login", {
      data: { identificador: TESISTA, password: "incorrecta" },
    });
    // Misma respuesta exista o no la cuenta (salvo el id de correlación).
    const error = async (x: typeof r) =>
      ((await x.json()) as { error: { codigo: string; mensaje: string } }).error;
    const [a, b] = [await error(r), await error(malaClave)];
    expect([a.codigo, a.mensaje]).toEqual([b.codigo, b.mensaje]);

    const lista = await api.get("/api/usuarios/accesos-fallidos?dias=1", con(tokenAdmin));
    expect(lista.status()).toBe(200);
    const texto = await lista.text();
    expect(texto).not.toContain(tecleado);
    const { items } = JSON.parse(texto) as {
      items: Array<{ motivo: string; usuario: { dni: string } | null }>;
    };
    expect(items.some((i) => i.motivo === "SIN_CUENTA" && i.usuario === null)).toBe(true);
    expect(items.some((i) => i.motivo === "CLAVE_INCORRECTA" && i.usuario?.dni === TESISTA)).toBe(
      true,
    );
    expect((await api.get("/api/usuarios/accesos-fallidos", con(tokenTesista))).status()).toBe(403);
    expect((await api.get("/api/usuarios/accesos-fallidos")).status()).toBe(401);
  });
});

test.describe("formulario público", () => {
  const RUTA = "/api/v1/public/solicitudes";
  const codigo = async (r: { json(): Promise<unknown> }) =>
    ((await r.json()) as { error: { codigo: string } }).error.codigo;

  test("exige la comprobación anti-robots, y cada una sirve una sola vez", async () => {
    const multipart = { nada: "x" };
    expect(await codigo(await api.post(RUTA, { multipart }))).toBe("RETO_INVALIDO");

    const { reto, dificultad } = (await (await api.get("/api/v1/public/reto")).json()) as {
      reto: string;
      dificultad: number;
    };
    let n = 0;
    while (
      createHash("sha256").update(`${reto}:${n}`).digest().readUInt32BE(0) >>>
      (32 - dificultad)
    )
      n++;
    const headers = { "x-reto": reto, "x-reto-solucion": String(n) };
    // Supera la comprobación y llega a la validación de los datos.
    expect(await codigo(await api.post(RUTA, { multipart, headers }))).toBe("VALIDACION_FALLIDA");
    expect(await codigo(await api.post(RUTA, { multipart, headers }))).toBe("RETO_INVALIDO");
  });
});
