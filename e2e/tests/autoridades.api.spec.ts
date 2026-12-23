import { type APIRequestContext, expect, test } from "@playwright/test";

/**
 * Padrón de autoridades (presidentes, secretarios y co-asesores) contra
 * Postgres real: alta en varios cargos, duplicados, edición compartida, estado
 * por cargo, eliminación protegida y separación respecto de las cuentas.
 *
 * Requiere el entorno levantado con el seed demo.
 * Uso: E2E_BASE_URL=http://localhost:3001 pnpm --filter pis-e2e test autoridades
 */

const CLAVE_DEMO = process.env.DEMO_PASSWORD ?? "x";

test.describe.configure({ mode: "serial" });

type Autoridad = {
  id: string;
  tipo: string;
  dni: string;
  nombres: string;
  apellidos: string;
  telefono: string | null;
  grado: string | null;
  activo: boolean;
  expedientes: number;
};
type Json = {
  items?: Autoridad[];
  error?: { codigo: string; mensaje: string; detalles?: Array<{ campo?: string }> };
};

let api: APIRequestContext;
let admin = "";
let presidente: Autoridad;
let secretario: Autoridad;

const sufijo = String(Date.now()).slice(-6);
const DNI = `5${sufijo}8`;
const persona = {
  dni: DNI,
  nombres: "Elsa",
  apellidoPaterno: `Prueba${sufijo}`,
  apellidoMaterno: "Padrón",
  email: `elsa.${sufijo}@unsa.edu.pe`,
  grado: "Dra.",
};

async function llamar<T = Json>(
  metodo: "GET" | "POST" | "PATCH" | "DELETE",
  ruta: string,
  data?: unknown,
  token = admin,
): Promise<{ status: number; json: T & Json }> {
  const r = await api.fetch(ruta, {
    method: metodo,
    headers: { Authorization: `Bearer ${token}` },
    ...(data !== undefined ? { data } : {}),
  });
  return { status: r.status(), json: (await r.json().catch(() => ({}))) as T & Json };
}

async function login(identificador: string): Promise<string> {
  const r = await api.post("/api/auth/login", { data: { identificador, password: CLAVE_DEMO } });
  expect(r.status(), `login ${identificador}`).toBe(200);
  return ((await r.json()) as { accessToken: string }).accessToken;
}

const delPadron = async (tipo: string) =>
  ((await llamar("GET", `/api/autoridades?tipo=${tipo}`)).json.items ?? []).filter(
    (a) => a.dni === DNI,
  );

test.beforeAll(async ({ playwright, baseURL }) => {
  api = await playwright.request.newContext({ baseURL: baseURL ?? "http://localhost:3001" });
  admin = await login("00000001");
});
test.afterAll(async () => {
  for (const tipo of ["PRESIDENTE", "SECRETARIO", "CO_ASESOR"])
    for (const a of await delPadron(tipo)) await llamar("DELETE", `/api/autoridades/${a.id}`);
  await api.dispose();
});

test("un tesista no puede modificar el padrón", async () => {
  const tesista = await login("12345678");
  const r = await llamar("POST", "/api/autoridades", { ...persona, tipo: "PRESIDENTE" }, tesista);
  expect(r.status).toBe(403);
});

test("alta con los errores por campo y sin admitir asesores", async () => {
  const mal = await llamar("POST", "/api/autoridades", {
    ...persona,
    tipo: "PRESIDENTE",
    dni: "12",
    email: "no",
  });
  expect(mal.status).toBe(400);
  expect(mal.json.error?.detalles?.map((d) => d.campo).sort()).toEqual(["body.dni", "body.email"]);
  const asesor = await llamar("POST", "/api/autoridades", { ...persona, tipo: "ASESOR" });
  expect(asesor.status).toBe(400);
});

test("la misma persona puede tener dos cargos, pero no repetir uno ni prestar su DNI", async () => {
  const p = await llamar<Autoridad>("POST", "/api/autoridades", { ...persona, tipo: "PRESIDENTE" });
  expect(p.status).toBe(201);
  presidente = p.json;
  expect(presidente.expedientes).toBe(0);
  const s = await llamar<Autoridad>("POST", "/api/autoridades", { ...persona, tipo: "SECRETARIO" });
  expect(s.status).toBe(201);
  secretario = s.json;

  const repetido = await llamar("POST", "/api/autoridades", { ...persona, tipo: "PRESIDENTE" });
  expect(repetido.status).toBe(409);
  expect(repetido.json.error?.mensaje).toContain("presidente");
  const ajeno = await llamar("POST", "/api/autoridades", {
    ...persona,
    nombres: "Rosa",
    tipo: "CO_ASESOR",
  });
  expect(ajeno.status).toBe(409);
  expect(ajeno.json.error?.mensaje).toContain("Elsa");
});

test("registrar a una autoridad no le crea una cuenta de usuario", async () => {
  const r = await llamar<{ items: Array<{ dni: string }> }>("GET", "/api/asesores");
  expect(r.status).toBe(200);
  expect(r.json.items.some((u) => u.dni === DNI)).toBe(false);
});

test("los datos se corrigen en todos los cargos y el estado es de cada uno", async () => {
  const r = await llamar<Autoridad>("PATCH", `/api/autoridades/${presidente.id}`, {
    nombres: "Elsa María",
    grado: "mg",
    activo: false,
  });
  expect(r.status).toBe(200);
  expect(r.json).toMatchObject({ nombres: "Elsa María", grado: "Mg.", activo: false });
  const [s] = await delPadron("SECRETARIO");
  expect(s).toMatchObject({ nombres: "Elsa María", grado: "Mg.", activo: true });
  const activos = await llamar("GET", "/api/autoridades?tipo=PRESIDENTE&activo=true");
  expect(activos.json.items?.some((a) => a.id === presidente.id)).toBe(false);
});

test("listar no escribe: un asesor sale de su cuenta y no se edita desde el padrón", async () => {
  const uno = (await llamar("GET", "/api/autoridades?tipo=ASESOR")).json.items ?? [];
  const dos = (await llamar("GET", "/api/autoridades?tipo=ASESOR")).json.items ?? [];
  expect(uno.length).toBeGreaterThan(0);
  expect(dos).toEqual(uno);
  expect(new Set(uno.map((a) => a.dni)).size).toBe(uno.length);
  const r = await llamar("PATCH", `/api/autoridades/${uno[0]?.id}`, { activo: false });
  expect(r.status).toBe(404);
});

test("no se elimina a quien figura en expedientes y no tiene otro cargo", async () => {
  const todos = (await llamar("GET", "/api/autoridades")).json.items ?? [];
  const enUso = todos.find(
    (a) =>
      a.expedientes > 0 && a.tipo !== "ASESOR" && !todos.some((o) => o.dni === a.dni && o !== a),
  );
  test.skip(!enUso, "ninguna autoridad del seed está en esa situación");
  const r = await llamar("DELETE", `/api/autoridades/${enUso?.id}`);
  expect(r.status).toBe(400);
  expect(r.json.error?.codigo).toBe("REQUISITO_PENDIENTE");
});

test("se elimina a quien no figura en expedientes", async () => {
  expect((await llamar("DELETE", `/api/autoridades/${secretario.id}`)).status).toBe(200);
  expect((await llamar("DELETE", `/api/autoridades/${presidente.id}`)).status).toBe(200);
  expect((await llamar("DELETE", `/api/autoridades/${presidente.id}`)).status).toBe(404);
});
