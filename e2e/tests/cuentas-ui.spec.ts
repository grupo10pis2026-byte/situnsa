import { type APIRequestContext, expect, test } from "@playwright/test";

/**
 * Cuentas en la interfaz: la administración corrige el correo de una cuenta
 * del personal y esa persona recupera su clave desde el inicio de sesión.
 *
 * Crea su propia cuenta. Requiere la web, la API y Mailpit.
 * Uso: E2E_BASE_URL=http://localhost:5173 pnpm --filter pis-e2e test cuentas-ui
 */

const MAILPIT = process.env.E2E_MAILPIT_URL ?? "http://localhost:8025";
const CLAVE_DEMO = process.env.DEMO_PASSWORD ?? "x";
const sufijo = String(Date.now()).slice(-6);
const DNI = `7${sufijo}2`;
const CORREO = `secre.ui.${sufijo}@unsa.edu.pe`;

async function rutaDelCorreo(api: APIRequestContext, asunto: string): Promise<string> {
  const q = encodeURIComponent(`to:"${CORREO}" subject:"${asunto}"`);
  let ruta = "";
  await expect
    .poll(
      async () => {
        const r = await api.get(`${MAILPIT}/api/v1/search?query=${q}`);
        const id = ((await r.json()) as { messages?: Array<{ ID: string }> }).messages?.[0]?.ID;
        if (!id) return "";
        const m = (await (await api.get(`${MAILPIT}/api/v1/message/${id}`)).json()) as {
          Text: string;
        };
        ruta = /\/activar\?token=[A-Za-z0-9_\-%]+/.exec(m.Text)?.[0] ?? "";
        return ruta;
      },
      { timeout: 15_000 },
    )
    .not.toBe("");
  return ruta;
}

test("corregir el correo del personal y recuperar la clave olvidada", async ({ page, request }) => {
  test.setTimeout(60_000);
  const login = await request.post("/api/auth/login", {
    data: { identificador: "00000001", password: CLAVE_DEMO },
  });
  const { accessToken } = (await login.json()) as { accessToken: string };
  const alta = await request.post("/api/usuarios", {
    headers: { Authorization: `Bearer ${accessToken}` },
    data: {
      dni: DNI,
      nombres: "Interfaz",
      apellidoPaterno: "Prueba",
      apellidoMaterno: sufijo,
      email: `errado.ui.${sufijo}@unsa.edu.pe`,
      rol: "DECANO",
    },
  });
  expect(alta.status()).toBe(201);

  // La administración corrige el correo.
  await page.goto("/login");
  await page.getByPlaceholder("DNI, CUI o correo").fill("00000001");
  await page.getByPlaceholder("Ingrese su contraseña").fill(CLAVE_DEMO);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  // El recorrido guiado se abre solo la primera vez y taparía la página.
  await page.goto("/usuarios");
  const omitir = page.getByRole("button", { name: /omitir|saltar|cerrar/i }).first();
  await omitir.click({ timeout: 3_000 }).catch(() => undefined);
  await page.getByLabel("Buscar usuario").fill(DNI);
  await page.getByRole("button", { name: `Acciones de Interfaz Prueba ${sufijo}` }).click();
  await page.getByRole("menuitem", { name: "Cambiar correo" }).click();
  const dialogo = page.getByRole("dialog");
  await dialogo.getByLabel("Correo").fill("sin-arroba");
  await dialogo.getByRole("button", { name: "Guardar correo" }).click();
  await expect(dialogo.getByText("Escribe un correo válido")).toBeVisible();
  await dialogo.getByLabel("Correo").fill(CORREO);
  await dialogo.getByRole("button", { name: "Guardar correo" }).click();
  await expect(page.getByText(new RegExp(`Enviamos el enlace .* ${CORREO}`))).toBeVisible();

  // La persona pide el enlace desde el inicio de sesión y crea su clave.
  await page.context().clearCookies();
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.goto("/login");
  await page.getByRole("link", { name: /olvidaste tu clave/ }).click();
  await page.getByLabel("DNI, CUI o correo").fill(DNI);
  await page.getByRole("button", { name: "Enviar enlace" }).click();
  await expect(page.getByText(/hasta 3 enlaces por hora/)).toBeVisible();

  await page.goto(await rutaDelCorreo(request, "Restablece"));
  const claves = page.locator('input[type="password"]');
  await claves.nth(0).fill("Recuperada2026");
  await claves.nth(1).fill("Recuperada2026");
  await page.locator('button[type="submit"]').click();
  await page.getByRole("link", { name: "Ir al inicio de sesión" }).click();
  await page.getByPlaceholder("DNI, CUI o correo").fill(DNI);
  await page.getByPlaceholder("Ingrese su contraseña").fill("Recuperada2026");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
});
