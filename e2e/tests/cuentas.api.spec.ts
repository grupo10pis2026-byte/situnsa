import { type APIRequestContext, expect, test } from "@playwright/test";

/**
 * Cuentas contra Postgres y Mailpit reales: «olvidé mi clave» de principio a
 * fin, su tope de enlaces por hora y la corrección del correo del personal.
 *
 * Crea sus propias cuentas (no toca las del seed). Requiere el entorno
 * levantado y Mailpit (E2E_MAILPIT_URL, default http://localhost:8025).
 * Uso: E2E_BASE_URL=http://localhost:3001 pnpm --filter pis-e2e test cuentas.api
 */

const MAILPIT = process.env.E2E_MAILPIT_URL ?? "http://localhost:8025";
const CLAVE_DEMO = process.env.DEMO_PASSWORD ?? "x";
const MAX_POR_HORA = 3; // MAX_ENLACES_RESTABLECER_HORA de @pis/contracts
const TESISTA = "12345678";

test.describe.configure({ mode: "serial" });

type Usuario = { id: string; dni: string; email: string; tieneClave: boolean; rol: string };
type ErrorApi = { error: { codigo: string; mensaje: string } };

const sufijo = String(Date.now()).slice(-6);
const DNI = `7${sufijo}1`;
const CORREO_ERRADO = `secre.errada.${sufijo}@unsa.edu.pe`;
const CORREO = `secre.e2e.${sufijo}@unsa.edu.pe`;

let api: APIRequestContext;
let admin = "";
let cuenta: Usuario;

const con = (token: string) => ({ headers: { Authorization: `Bearer ${token}` } });
const entrar = (identificador: string, password: string) =>
  api.post("/api/auth/login", { data: { identificador, password } });
const olvide = (identificador: string) =>
  api.post("/api/auth/restablecer", { data: { identificador } });
const fijarClave = (token: string, password: string) =>
  api.post("/api/auth/activar", { data: { token, password } });

/** Tokens de los correos a esa dirección con ese asunto, el más reciente primero. */
async function tokensDe(email: string, asunto: string): Promise<string[]> {
  const q = encodeURIComponent(`to:"${email}" subject:"${asunto}"`);
  const r = await api.get(`${MAILPIT}/api/v1/search?query=${q}`);
  const { messages = [] } = (await r.json()) as { messages?: Array<{ ID: string }> };
  const tokens: string[] = [];
  for (const { ID } of messages) {
    const m = (await (await api.get(`${MAILPIT}/api/v1/message/${ID}`)).json()) as { Text: string };
    const t = /activar\?token=([A-Za-z0-9_\-%]+)/.exec(m.Text)?.[1];
    if (t) tokens.push(decodeURIComponent(t));
  }
  return tokens;
}

/** Espera a que haya `n` correos y devuelve sus tokens. */
async function esperarTokens(email: string, asunto: string, n: number): Promise<string[]> {
  await expect
    .poll(async () => (await tokensDe(email, asunto)).length, { timeout: 15_000 })
    .toBe(n);
  return tokensDe(email, asunto);
}

test.beforeAll(async ({ playwright, baseURL }) => {
  api = await playwright.request.newContext({ baseURL: baseURL ?? "http://localhost:80" });
  const hayMailpit = await api.get(`${MAILPIT}/api/v1/messages`).then(
    (r) => r.ok(),
    () => false,
  );
  test.skip(!hayMailpit, "Mailpit no disponible");
  const r = await entrar("00000001", CLAVE_DEMO);
  expect(r.status()).toBe(200);
  admin = ((await r.json()) as { accessToken: string }).accessToken;
  const alta = await api.post("/api/usuarios", {
    ...con(admin),
    data: {
      dni: DNI,
      nombres: "Secretaria",
      apellidoPaterno: "Prueba",
      apellidoMaterno: sufijo,
      email: CORREO_ERRADO,
      rol: "SECRETARIA",
    },
  });
  expect(alta.status()).toBe(201);
  cuenta = (await alta.json()) as Usuario;
});

test.afterAll(async () => {
  await api.dispose();
});

test("corregir el correo anula el enlace anterior y envía otro al nuevo", async () => {
  const [errado] = await esperarTokens(CORREO_ERRADO, "Activa", 1);
  const r = await api.patch(`/api/usuarios/${cuenta.id}`, {
    ...con(admin),
    data: { email: ` ${CORREO.toUpperCase()} ` },
  });
  expect(r.status()).toBe(200);
  expect(((await r.json()) as Usuario).email).toBe(CORREO);

  // Quien recibió el correo mal dirigido ya no puede tomar la cuenta.
  expect((await fijarClave(errado ?? "", "Intruso2026")).status()).toBe(400);
  const [bueno] = await esperarTokens(CORREO, "Activa", 1);
  expect((await fijarClave(bueno ?? "", "Primera2026")).status()).toBe(200);
  expect((await entrar(CORREO, "Primera2026")).status()).toBe(200);
  expect((await entrar(CORREO_ERRADO, "Primera2026")).status()).toBe(401);
});

test("el correo no se repite, se valida y solo lo cambia la administración", async () => {
  const cambiar = (id: string, email: string, token = admin) =>
    api.patch(`/api/usuarios/${id}`, { ...con(token), data: { email } });
  const { items } = (await (await api.get("/api/usuarios", con(admin))).json()) as {
    items: Usuario[];
  };
  const tesista = items.find((u) => u.dni === TESISTA);
  expect(tesista).toBeDefined();

  expect((await cambiar(cuenta.id, tesista?.email.toUpperCase() ?? "")).status()).toBe(409);
  expect((await cambiar(cuenta.id, "sin-arroba")).status()).toBe(400);
  // El correo de un tesista se corrige en su ficha, no aquí.
  expect((await cambiar(tesista?.id ?? "", `x.${sufijo}@unsa.edu.pe`)).status()).toBe(400);

  const sesion = (await (await entrar(TESISTA, CLAVE_DEMO)).json()) as { accessToken: string };
  expect((await cambiar(cuenta.id, `y.${sufijo}@unsa.edu.pe`, sesion.accessToken)).status()).toBe(
    403,
  );
});

test("olvidé mi clave: enlace de un solo uso, cierra sesiones y cambia la clave", async ({
  playwright,
  baseURL,
}) => {
  // Otro equipo con la sesión abierta (su cookie de refresh).
  const otroEquipo = await playwright.request.newContext({
    baseURL: baseURL ?? "http://localhost:80",
  });
  const abierta = await otroEquipo.post("/api/auth/login", {
    data: { identificador: DNI, password: "Primera2026" },
  });
  expect(abierta.status()).toBe(200);

  expect((await olvide(DNI)).status()).toBe(202);
  const [token] = await esperarTokens(CORREO, "Restablece", 1);
  // Pedirlo no invalida la clave actual.
  expect((await entrar(DNI, "Primera2026")).status()).toBe(200);

  const debil = await fijarClave(token ?? "", "corta");
  expect(debil.status()).toBe(400);
  expect((await fijarClave(token ?? "", "Segunda2026")).status()).toBe(200);

  const reuso = await fijarClave(token ?? "", "Tercera2026");
  expect(reuso.status()).toBe(400);
  expect(((await reuso.json()) as ErrorApi).error.codigo).toBe("TOKEN_INVALIDO");

  expect((await otroEquipo.post("/api/auth/refresh", { data: {} })).status()).toBe(401);
  await otroEquipo.dispose();
  expect((await entrar(DNI, "Primera2026")).status()).toBe(401);
  expect((await entrar(DNI, "Segunda2026")).status()).toBe(200);
});

test("tope por hora: responde igual, no envía más y el último enlace sirve", async () => {
  // Ya se envió 1 en la prueba anterior; varias solicitudes a la vez no lo superan.
  const respuestas = await Promise.all(Array.from({ length: 5 }, () => olvide(CORREO)));
  const inexistente = await olvide(`nadie.${sufijo}@unsa.edu.pe`);
  for (const r of [...respuestas, inexistente]) {
    expect(r.status()).toBe(202);
    expect(await r.json()).toEqual({ ok: true });
  }
  await esperarTokens(CORREO, "Restablece", MAX_POR_HORA);
  await new Promise((res) => setTimeout(res, 3_000)); // margen para un envío de más
  const tokens = await tokensDe(CORREO, "Restablece");
  expect(tokens).toHaveLength(MAX_POR_HORA);

  // Solo el último emitido sirve; los correos simultáneos pueden llegar en otro orden.
  const estados: number[] = [];
  for (const t of tokens) estados.push((await fijarClave(t, "Cuarta2026")).status());
  expect(estados.sort()).toEqual([200, 400, 400]);

  // La administración sí puede enviarle otro.
  const envio = await api.post(`/api/usuarios/${cuenta.id}/enviar-acceso`, {
    ...con(admin),
    data: {},
  });
  expect(envio.status()).toBe(200);
  await esperarTokens(CORREO, "Restablece", MAX_POR_HORA + 1);
});

test("un tesista dado de alta por la Secretaría puede ver su taller y sus pagos", async () => {
  const dni = `6${sufijo}1`;
  const email = `tesista.alta.${sufijo}@unsa.edu.pe`;
  const alta = await api.post("/api/tesistas", {
    ...con(admin),
    data: {
      dni,
      nombres: "Tesista",
      apellidoPaterno: "Alta",
      apellidoMaterno: sufijo,
      email,
    },
  });
  expect(alta.status()).toBe(201);

  expect((await olvide(dni)).status()).toBe(202);
  const [token] = await esperarTokens(email, "Restablece", 1);
  expect((await fijarClave(token ?? "", "Primera2026")).status()).toBe(200);
  const sesion = (await (await entrar(dni, "Primera2026")).json()) as { accessToken: string };
  // Sin el rol RBAC TESISTA ambas responden 403.
  expect((await api.get("/api/mi-taller", con(sesion.accessToken))).status()).toBe(200);
  expect((await api.get("/api/mis-pagos", con(sesion.accessToken))).status()).toBe(200);
});

test("tesistas: un DNI o correo repetido responde 409 con el motivo, al crear y al editar", async () => {
  const datos = (n: number) => ({
    dni: `6${sufijo}${n}`,
    nombres: "Tesista",
    apellidoPaterno: "Duplicado",
    apellidoMaterno: sufijo,
    email: `tesista.dup${n}.${sufijo}@unsa.edu.pe`,
  });
  const crear = (data: object) => api.post("/api/tesistas", { ...con(admin), data });
  expect((await crear(datos(2))).status()).toBe(201);
  const otro = await crear(datos(3));
  expect(otro.status()).toBe(201);
  const { id } = (await otro.json()) as { id: string };
  const editar = (data: object) => api.patch(`/api/tesistas/${id}`, { ...con(admin), data });

  const porDni = "El DNI ya está registrado";
  const porCorreo = "El correo electrónico ya está registrado para otra persona";
  for (const [r, mensaje] of [
    [await crear({ ...datos(4), dni: datos(2).dni }), porDni],
    [await crear({ ...datos(4), email: datos(2).email }), porCorreo],
    [await editar({ dni: datos(2).dni }), porDni],
    [await editar({ email: datos(2).email }), porCorreo],
  ] as const) {
    expect(r.status()).toBe(409);
    expect(((await r.json()) as ErrorApi).error).toMatchObject({
      codigo: "DATOS_DUPLICADOS",
      mensaje,
    });
  }
});

test("tesistas: eliminar uno sin trámite borra su cuenta (no solo la desactiva)", async () => {
  const dni = `6${sufijo}5`;
  const alta = await api.post("/api/tesistas", {
    ...con(admin),
    data: {
      dni,
      nombres: "Tesista",
      apellidoPaterno: "Eliminado",
      apellidoMaterno: sufijo,
      email: `tesista.eliminado.${sufijo}@unsa.edu.pe`,
    },
  });
  expect(alta.status()).toBe(201);
  const { id } = (await alta.json()) as { id: string };
  expect((await api.delete(`/api/tesistas/${id}`, { ...con(admin), data: {} })).status()).toBe(200);
  const lista = (await (await api.get(`/api/tesistas?q=${dni}`, con(admin))).json()) as {
    items: unknown[];
  };
  expect(lista.items).toEqual([]);
});
