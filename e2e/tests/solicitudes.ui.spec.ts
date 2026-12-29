import { expect, type Page, test } from "@playwright/test";

/**
 * Pruebas E2E de interfaz de usuario (UI) para el Módulo de Obtención de Datos.
 * Ejercita:
 * 1. Página principal (/) y paso al formulario de Mesa de Partes (/mesa-de-partes)
 * 2. Visualización de la Bandeja Administrativa de Solicitudes (/solicitudes)
 * 3. Métricas KPIs y filtros multicriterio
 * 4. Navegación hacia el Detalle de Solicitud con checklist documentario
 */

async function loginAdmin(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByPlaceholder("DNI, CUI o correo").fill("00000001");
  await page.getByPlaceholder("Ingrese su contraseña").fill("x");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

test("UI 01: de la página principal al formulario de Mesa de Partes", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/^Segunda Especialidad FIPS – UNSA/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Obtén tu título de Segunda Especialidad",
  );
  await expect(page.locator("body")).not.toContainText(/\bPIS\b/);

  // Los requisitos cambian con la modalidad y la cantidad de participantes.
  await expect(page.getByText("Fotografía del Estudiante")).toBeVisible();
  await page.getByRole("button", { name: "Dos personas" }).click();
  await expect(page.getByText("Fotografía del Participante 2")).toBeVisible();
  await page.getByRole("tab", { name: "Trabajo académico" }).click();
  await expect(page.getByText("expedido por SUNARP")).toBeVisible();
  await expect(page.getByText("Fotografía del Participante 2")).toBeHidden();

  await page.getByRole("link", { name: "Iniciar solicitud" }).click();
  await expect(page).toHaveURL(/\/mesa-de-partes$/);
  await expect(page.getByRole("heading", { name: "Paso 1: Modalidad" })).toBeVisible();

  // «Ver requisitos» vuelve a la presentación sin perder lo escrito.
  const titulo = page.getByPlaceholder(/Implementación de una plataforma/);
  await titulo.fill("Título de prueba del formulario");
  await page.getByRole("button", { name: "Ver requisitos" }).click();
  await page.getByRole("button", { name: "Continuar con mi solicitud" }).click();
  await expect(titulo).toHaveValue("Título de prueba del formulario");
});

test("UI 01a: el Taller de Titulación tiene su propia entrada", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Ingresar al Taller de Titulación" }).click();
  await expect(page).toHaveURL(/\/ingreso-taller$/);
  await expect(page.getByRole("heading", { name: "TALLER DE TITULACIÓN" })).toBeVisible();
});

test("UI 01b: la dirección anterior /landing lleva a la página principal", async ({ page }) => {
  await page.goto("/landing");
  await expect(page).toHaveURL(/\/$/);
});

test("UI 02: Bandeja administrativa de Solicitudes accesible para STAFF con KPIs", async ({
  page,
}) => {
  await loginAdmin(page);

  // Acceder a la bandeja mediante menú lateral o URL directa
  await page.goto("/solicitudes");
  await expect(page.getByRole("heading", { name: "Bandeja de Solicitudes" })).toBeVisible();

  // Verificar tarjetas de métricas (KPIs)
  await expect(page.getByText("Nuevas")).toBeVisible();
  await expect(page.getByText("En Revisión")).toBeVisible();
  await expect(page.getByText("Expedientes Creados")).toBeVisible();
  await expect(page.getByText("Observadas")).toBeVisible();
  await expect(page.getByText("Espera Promedio")).toBeVisible();

  // Verificar controles de filtro
  await expect(
    page.getByPlaceholder("Buscar por código, título, DNI o apellidos..."),
  ).toBeVisible();
  await expect(page.getByRole("combobox").first()).toBeVisible();

  // Verificar encabezados de la tabla de solicitudes
  await expect(page.getByText("CÓDIGO")).toBeVisible();
  await expect(page.getByText("MODALIDAD")).toBeVisible();
  await expect(page.getByText("ESTADO")).toBeVisible();
  await expect(page.getByText("ACCIONES")).toBeVisible();
});

test("UI 03: Detalle de solicitud renderiza checklist, participantes y acciones", async ({
  page,
}) => {
  await loginAdmin(page);
  await page.goto("/solicitudes");

  // Si hay alguna solicitud listada, hacer clic en "Gestionar" o "Ver detalle"
  const enlaceDetalle = page.getByRole("link", { name: /Gestionar|Ver detalle/i }).first();
  if (await enlaceDetalle.isVisible()) {
    await enlaceDetalle.click();
    await page.waitForURL(/\/solicitudes\/[a-f0-9-]+/);

    // Verificar secciones clave del detalle
    await expect(page.getByText("Datos de la Solicitud")).toBeVisible();
    await expect(page.getByText("Participantes")).toBeVisible();
    await expect(page.getByText("Documentos Adjuntos")).toBeVisible();
    await expect(page.getByText("Historial y Trazabilidad")).toBeVisible();

    // Verificar presencia de botones de acción
    await expect(page.getByRole("button", { name: /Observar/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Rechazar/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Aceptar y Crear Expediente/i })).toBeVisible();
  }
});
