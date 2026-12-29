import { type APIRequestContext, expect, test } from "@playwright/test";

/**
 * Encuestas configurables (pedido del cliente, dic. 2026): el Administrador
 * edita las preguntas (una sola encuesta para todos los talleres, escala
 * 1 a 5) y lanza la encuesta a un taller con fecha y plazo; los alumnos
 * reciben el aviso en la campana (y por correo) y el dashboard muestra la
 * satisfacción por taller. Requiere el seed demo (TALLER 06 con una
 * encuesta abierta hoy).
 *   E2E_BASE_URL=http://localhost:3001 pnpm --filter pis-e2e test taller-encuestas
 */

const CLAVE = process.env.DEMO_PASSWORD ?? "x";
const ADMIN = "00000001";
const SECRETARIA = "00000002";
const ASESOR = "87654321";
const MARIA = "11223344";
const JUAN = "44556677";

type Json = Record<string, unknown> & { error?: { codigo: string; mensaje: string } };
type Config = {
  preguntas: Array<{ id: string; texto: string; orden: number; usos: number }>;
  lanzamientos: Array<{
    id: string;
    tallerId: string;
    taller: string;
    fechaLanzamiento: string;
    fechaLimite: string;
    estado: string;
    invitados: number;
    respondidas: number;
    avisadoAt: string | null;
  }>;
  talleres: Array<{ id: string; nombre: string }>;
  diasPlazoDefecto: number;
  hoy: string;
};

let api: APIRequestContext;
const tokens: Record<string, string> = {};
const sufijo = String(Date.now()).slice(-6);
let taller06 = "";
let hoy = "";

async function llamar<T = Json>(
  metodo: "GET" | "POST" | "PATCH" | "DELETE",
  ruta: string,
  quien: string,
  data?: unknown,
): Promise<{ status: number; json: T & Json }> {
  const r = await api.fetch(ruta, {
    method: metodo,
    headers: { Authorization: `Bearer ${tokens[quien]}` },
    ...(data !== undefined ? { data } : {}),
  });
  const texto = await r.text();
  let json = {} as T & Json;
  try {
    json = JSON.parse(texto) as T & Json;
  } catch {
    // sin cuerpo
  }
  return { status: r.status(), json };
}

function sumarDias(fecha: string, n: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ playwright, baseURL }) => {
  api = await playwright.request.newContext({ baseURL: baseURL ?? "http://localhost:80" });
  for (const dni of [ADMIN, SECRETARIA, ASESOR, MARIA, JUAN]) {
    const r = await api.post("/api/auth/login", { data: { identificador: dni, password: CLAVE } });
    expect(r.status(), `login ${dni}`).toBe(200);
    tokens[dni] = ((await r.json()) as { accessToken: string }).accessToken;
  }
  const c = await llamar<Config>("GET", "/api/encuestas/configuracion", ADMIN);
  expect(c.status).toBe(200);
  hoy = c.json.hoy;
  taller06 = c.json.talleres.find((t) => t.nombre === "TALLER 06")?.id ?? "";
  expect(taller06).not.toBe("");
});

// Desde la migración 0035 la Secretaría tiene los permisos del Administrador.
test("solo el Administrador y la Secretaría configuran la encuesta", async () => {
  expect((await llamar("GET", "/api/encuestas/configuracion", SECRETARIA)).status).toBe(200);
  for (const quien of [ASESOR, MARIA])
    expect((await llamar("GET", "/api/encuestas/configuracion", quien)).status).toBe(403);
  expect(
    (await llamar("POST", "/api/encuestas/preguntas", ASESOR, { texto: "Pregunta nueva" })).status,
  ).toBe(403);
});

test("preguntas: agregar, editar, ordenar y quitar (una sola encuesta para todos)", async () => {
  const antes = (await llamar<Config>("GET", "/api/encuestas/configuracion", ADMIN)).json;
  expect(antes.diasPlazoDefecto).toBe(5);
  const corta = await llamar("POST", "/api/encuestas/preguntas", ADMIN, { texto: "abc" });
  expect(corta.status).toBe(400);
  const nueva = await llamar<Config>("POST", "/api/encuestas/preguntas", ADMIN, {
    texto: `  Los materiales del taller   son útiles ${sufijo} `,
  });
  expect(nueva.status, JSON.stringify(nueva.json)).toBe(201);
  expect(nueva.json.preguntas).toHaveLength(antes.preguntas.length + 1);
  const agregada = nueva.json.preguntas.at(-1);
  expect(agregada?.texto).toBe(`Los materiales del taller son útiles ${sufijo}`);

  const editada = await llamar<Config>("PATCH", `/api/encuestas/preguntas/${agregada?.id}`, ADMIN, {
    texto: `Los materiales del taller me ayudan ${sufijo}`,
  });
  expect(editada.status).toBe(200);

  const ids = editada.json.preguntas.map((p) => p.id);
  const invertido = [...ids].reverse();
  const orden = await llamar<Config>("POST", "/api/encuestas/preguntas/orden", ADMIN, {
    ids: invertido,
  });
  expect(orden.status).toBe(200);
  expect(orden.json.preguntas.map((p) => p.id)).toEqual(invertido);
  expect(
    (await llamar("POST", "/api/encuestas/preguntas/orden", ADMIN, { ids: invertido.slice(1) }))
      .status,
  ).toBe(400);
  // Vuelve al orden original y quita la pregunta de prueba (sin respuestas: se borra).
  await llamar("POST", "/api/encuestas/preguntas/orden", ADMIN, { ids });
  const quitada = await llamar<Config>(
    "DELETE",
    `/api/encuestas/preguntas/${agregada?.id}`,
    ADMIN,
    {},
  );
  expect(quitada.status).toBe(200);
  expect(quitada.json.preguntas.map((p) => p.id)).not.toContain(agregada?.id);
});

test("campana: el alumno del taller lanzado recibe el aviso y lo marca leído", async () => {
  const n = await llamar<{
    items: Array<{ id: string; tipo: string; enlace: string | null; leida: boolean }>;
    noLeidas: number;
  }>("GET", "/api/notificaciones", JUAN);
  expect(n.status).toBe(200);
  const aviso = n.json.items.find((x) => x.tipo === "ENCUESTA");
  expect(aviso, JSON.stringify(n.json)).toBeTruthy();
  expect(aviso?.enlace).toBe("/encuesta");
  const leida = await llamar<{ noLeidas: number; items: Array<{ id: string; leida: boolean }> }>(
    "POST",
    `/api/notificaciones/${aviso?.id}/leida`,
    JUAN,
    {},
  );
  expect(leida.status).toBe(200);
  expect(leida.json.items.find((x) => x.id === aviso?.id)?.leida).toBe(true);
  // Nadie marca avisos ajenos.
  expect((await llamar("POST", `/api/notificaciones/${aviso?.id}/leida`, MARIA, {})).status).toBe(
    404,
  );
});

test("el alumno responde dentro del plazo (1 a 5) una sola vez", async () => {
  const e = await llamar<{
    disponible: boolean;
    fechaLimite: string | null;
    preguntas: Array<{ id: string }>;
  }>("GET", "/api/encuesta", JUAN);
  expect(e.status).toBe(200);
  expect(e.json.disponible).toBe(true);
  expect(e.json.fechaLimite).toBe(sumarDias(hoy, 4));
  const fuera = await llamar("POST", "/api/encuesta", JUAN, {
    puntajes: e.json.preguntas.map((p) => ({ preguntaId: p.id, puntaje: 6 })),
  });
  expect(fuera.status).toBe(400);
  const body = { puntajes: e.json.preguntas.map((p) => ({ preguntaId: p.id, puntaje: 4 })) };
  expect((await llamar("POST", "/api/encuesta", JUAN, body)).status).toBe(201);
  expect((await llamar("POST", "/api/encuesta", JUAN, body)).status).not.toBe(201);
  const c = (await llamar<Config>("GET", "/api/encuestas/configuracion", ADMIN)).json;
  const l = c.lanzamientos.find((x) => x.tallerId === taller06 && x.estado === "ABIERTA");
  expect(l?.respondidas).toBeGreaterThanOrEqual(1);
  expect(l?.avisadoAt).not.toBeNull();
});

test("lanzamientos: fecha y plazo validados, sin cruces y cancelables antes de abrir", async () => {
  // El TALLER 06 ya tiene una encuesta abierta: otra en el mismo rango se cruza.
  const cruce = await llamar("POST", "/api/encuestas/lanzamientos", ADMIN, {
    tallerId: taller06,
    fecha: hoy,
    dias: 3,
  });
  expect(cruce.status).toBe(400);
  const pasada = await llamar("POST", "/api/encuestas/lanzamientos", ADMIN, {
    tallerId: taller06,
    fecha: sumarDias(hoy, -1),
    dias: 5,
  });
  expect(pasada.status).toBe(400);
  const plazo = await llamar("POST", "/api/encuestas/lanzamientos", ADMIN, {
    tallerId: taller06,
    fecha: sumarDias(hoy, 30),
    dias: 0,
  });
  expect(plazo.status).toBe(400);

  const futura = await llamar<Config>("POST", "/api/encuestas/lanzamientos", ADMIN, {
    tallerId: taller06,
    fecha: sumarDias(hoy, 30),
    dias: 6,
  });
  expect(futura.status, JSON.stringify(futura.json)).toBe(201);
  const programada = futura.json.lanzamientos.find(
    (l) => l.tallerId === taller06 && l.fechaLanzamiento === sumarDias(hoy, 30),
  );
  expect(programada).toMatchObject({ estado: "PROGRAMADA", fechaLimite: sumarDias(hoy, 35) });
  expect(programada?.avisadoAt).toBeNull();
  const cancelada = await llamar<Config>(
    "DELETE",
    `/api/encuestas/lanzamientos/${programada?.id}`,
    ADMIN,
    {},
  );
  expect(cancelada.status).toBe(200);
  expect(cancelada.json.lanzamientos.some((l) => l.id === programada?.id)).toBe(false);
  // Una encuesta ya abierta no se cancela.
  const abierta = cancelada.json.lanzamientos.find(
    (l) => l.tallerId === taller06 && l.estado === "ABIERTA",
  );
  expect(
    (await llamar("DELETE", `/api/encuestas/lanzamientos/${abierta?.id}`, ADMIN, {})).status,
  ).toBe(400);
});

test("programar y cancelar a la vez no se bloquea ni deja encuestas cruzadas", async () => {
  const programadas = (c: Config) =>
    c.lanzamientos.filter((l) => l.tallerId === taller06 && l.estado === "PROGRAMADA");
  const leer = async () =>
    programadas((await llamar<Config>("GET", "/api/encuestas/configuracion", ADMIN)).json);
  const previas = new Set((await leer()).map((l) => l.id));
  const propias = async () => (await leer()).filter((l) => !previas.has(l.id));
  const cancelar = (l: { id: string }) =>
    llamar("DELETE", `/api/encuestas/lanzamientos/${l.id}`, ADMIN, {});

  for (let vuelta = 0; vuelta < 8; vuelta++) {
    const base = 200 + (vuelta % 2) * 10;
    // La primera fecha va repetida: solo una de las dos puede quedar.
    const respuestas = await Promise.all([
      ...(await propias()).map(cancelar),
      ...[0, 0, 20, 40].map((d) =>
        llamar("POST", "/api/encuestas/lanzamientos", ADMIN, {
          tallerId: taller06,
          fecha: sumarDias(hoy, base + d),
          dias: 5,
        }),
      ),
    ]);
    expect(respuestas.map((r) => r.status).filter((s) => s >= 500)).toEqual([]);
    const fechas = (await propias()).map((l) => l.fechaLanzamiento);
    expect(new Set(fechas).size).toBe(fechas.length);
  }
  for (const l of await propias()) expect((await cancelar(l)).status).toBe(200);
});

test("dashboard: satisfacción por taller, oculta bajo el mínimo de respuestas", async () => {
  const d = await llamar<{
    encuestas: {
      respuestas: number;
      invitados: number;
      minimo: number;
      visible: boolean;
      promedio: number | null;
      porcentaje: number | null;
    };
    comparacion: Array<{
      tallerId: string;
      satisfaccion: number | null;
      respuestasEncuesta: number;
    }>;
  }>("GET", `/api/dashboard-taller?tallerId=${taller06}`, SECRETARIA);
  expect(d.status).toBe(200);
  expect(d.json.encuestas.respuestas).toBeGreaterThanOrEqual(1);
  expect(d.json.encuestas.invitados).toBeGreaterThanOrEqual(d.json.encuestas.respuestas);
  if (d.json.encuestas.respuestas < d.json.encuestas.minimo) {
    expect(d.json.encuestas.visible).toBe(false);
    expect(d.json.encuestas.promedio).toBeNull();
  } else {
    expect(d.json.encuestas.porcentaje).toBe(
      Math.round(((d.json.encuestas.promedio ?? 0) / 5) * 100),
    );
  }
  const todos = await llamar<{
    comparacion: Array<{ tallerId: string; respuestasEncuesta: number }>;
  }>("GET", "/api/dashboard-taller", ADMIN);
  expect(todos.json.comparacion.find((t) => t.tallerId === taller06)?.respuestasEncuesta).toBe(
    d.json.encuestas.respuestas,
  );
});
