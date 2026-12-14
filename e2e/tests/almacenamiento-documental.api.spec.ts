import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { type APIRequestContext, expect, test } from "@playwright/test";

/**
 * Verificación del almacenamiento documental (plan:
 * .scratch/verificacion-almacenamiento/plan.md, casos ALM-xx).
 * Cada prueba afirma el comportamiento DOCUMENTADO en
 * docs/modulos/01-almacenamiento-documental.md: una falla es un hallazgo.
 *
 * Requiere la API con el seed demo y, para las comprobaciones de disco,
 * ALM_DOCS_PATH = el DOCS_VOLUME_PATH de esa API (misma máquina).
 * Uso: E2E_BASE_URL=http://localhost:3011 ALM_DOCS_PATH=… DEMO_PASSWORD=…
 *      pnpm --filter pis-e2e test almacenamiento-documental
 */

const CLAVE_DEMO = process.env.DEMO_PASSWORD ?? "x";
const VOLUMEN = process.env.ALM_DOCS_PATH ?? "";
const SET005 = "33333333-3333-4333-8333-333333333333"; // tesista 12345678, E1.1 en curso
const SET007 = "77777777-7777-4777-8777-777777777777"; // tesista 11223344

let api: APIRequestContext;
let admin = "";
let tesista = "";
let tesista2 = "";
let n = 0;

const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
/** PDF mínimo con contenido único (hash distinto en cada llamada). */
const pdf = () => Buffer.from(`%PDF-1.4\n% caso ${++n} ${Date.now()} ${Math.random()}\n%%EOF\n`);

interface Resp {
  status: number;
  json: Record<string, unknown> & { error?: { codigo: string; mensaje: string } };
}

async function login(dni: string): Promise<string> {
  const r = await api.post("/api/auth/login", {
    data: { identificador: dni, password: CLAVE_DEMO },
  });
  expect(r.status(), `login ${dni}`).toBe(200);
  return ((await r.json()) as { accessToken: string }).accessToken;
}

async function subir(
  token: string | null,
  expedienteId: string,
  tipo: string | null,
  archivo: Buffer,
  nombre = "documento.pdf",
): Promise<Resp> {
  const multipart: Record<string, string | { name: string; mimeType: string; buffer: Buffer }> = {
    expedienteId,
  };
  if (tipo) multipart.tipo = tipo;
  multipart.file = { name: nombre, mimeType: "application/pdf", buffer: archivo };
  const r = await api.post("/api/documentos/upload", {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    multipart,
  });
  const texto = await r.text();
  let json = {};
  try {
    json = JSON.parse(texto);
  } catch {}
  return { status: r.status(), json: json as Resp["json"] };
}

async function get(ruta: string, token: string | null) {
  return api.get(ruta, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
}

async function post(ruta: string, token: string, data: unknown): Promise<Resp> {
  const r = await api.post(ruta, { headers: { Authorization: `Bearer ${token}` }, data });
  const texto = await r.text();
  let json = {};
  try {
    json = JSON.parse(texto);
  } catch {}
  return { status: r.status(), json: json as Resp["json"] };
}

/** Archivos publicados de un expediente en el volumen. */
function archivosDe(expedienteId: string): string[] {
  const dir = join(VOLUMEN, expedienteId);
  return VOLUMEN && existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".pdf")) : [];
}

test.beforeAll(async ({ playwright, baseURL }) => {
  api = await playwright.request.newContext({ baseURL: baseURL ?? "http://localhost:80" });
  admin = await login("00000001");
  tesista = await login("12345678");
  tesista2 = await login("11223344");
});

test.afterAll(async () => {
  await api.dispose();
});

test.describe("carga y disco", () => {
  test("ALM-01/02/21/23 · carga válida: versión, hash, disco y descarga idéntica", async () => {
    const archivo = pdf();
    const r = await subir(admin, SET005, "SOLICITUD_INSCRIPCION", archivo);
    expect(r.status, JSON.stringify(r.json)).toBe(201);
    expect(r.json.sha256).toBe(sha(archivo));
    expect(r.json.estado).toBe("CARGADO");

    // ALM-02: publicado dentro del volumen, mismo hash, 644.
    test.skip(!VOLUMEN, "sin ALM_DOCS_PATH");
    const coincidentes = archivosDe(SET005)
      .map((f) => join(VOLUMEN, SET005, f))
      .filter((p) => sha(readFileSync(p)) === sha(archivo));
    expect(coincidentes, "archivo en el volumen").toHaveLength(1);
    expect(statSync(coincidentes[0] as string).mode & 0o777).toBe(0o644);

    // ALM-23: metadatos.
    const meta = await get(`/api/documentos/${r.json.id}`, admin);
    expect(meta.status()).toBe(200);
    const m = (await meta.json()) as Record<string, unknown>;
    expect(m).toMatchObject({ id: r.json.id, tipo: "SOLICITUD_INSCRIPCION", sha256: sha(archivo) });

    // ALM-21: descarga por stream, bytes idénticos y cabeceras.
    const d = await get(`/api/documentos/${r.json.id}/descargar`, admin);
    expect(d.status()).toBe(200);
    expect(d.headers()["content-type"]).toContain("application/pdf");
    expect(d.headers()["content-disposition"]).toBe(
      `attachment; filename="SOLICITUD_INSCRIPCION_v${r.json.version}.pdf"`,
    );
    expect(d.headers()["cache-control"]).toContain("no-store");
    expect(sha(await d.body())).toBe(sha(archivo));
  });

  test("ALM-05 · nueva versión del mismo tipo: la anterior se conserva", async () => {
    const v1 = await subir(admin, SET005, "PLAN_ESTRUCTURADO", pdf());
    expect(v1.status).toBe(201);
    const v2 = await subir(admin, SET005, "PLAN_ESTRUCTURADO", pdf());
    expect(v2.status).toBe(201);
    expect(v2.json.version).toBe((v1.json.version as number) + 1);
    // Documentado: «cada carga crea la versión siguiente» con huella y custodia.
    const anterior = await get(`/api/documentos/${v1.json.id}/descargar`, admin);
    expect(anterior.status(), "la versión anterior sigue disponible").toBe(200);
  });

  test("ALM-06 · 5 cargas simultáneas del mismo tipo: versiones únicas y consecutivas", async () => {
    const rs = await Promise.all(
      Array.from({ length: 5 }, () => subir(admin, SET005, "DJ_CONFIDENCIALIDAD", pdf())),
    );
    expect(rs.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);
    const versiones = rs.map((r) => r.json.version as number).sort((a, b) => a - b);
    expect(new Set(versiones).size).toBe(5);
    expect((versiones[4] as number) - (versiones[0] as number)).toBe(4);
  });
});

test.describe("validación de archivos", () => {
  test("ALM-07..13 · rechazos sin dejar archivos", async () => {
    const antes = archivosDe(SET005).length;
    const html = Buffer.from("<html>no soy un pdf</html>");
    const casos: Array<[string, Promise<Resp>, number]> = [
      ["ALM-07 contenido no PDF", subir(admin, SET005, "ANEXO_18", html), 400],
      ["ALM-08 extensión .docx", subir(admin, SET005, "ANEXO_18", pdf(), "plan.docx"), 400],
      ["ALM-09 vacío", subir(admin, SET005, "ANEXO_18", Buffer.alloc(0)), 400],
      ["ALM-11 tipo desconocido", subir(admin, SET005, "TIPO_INEXISTENTE_QA", pdf()), 400],
      ["ALM-12 sin tipo", subir(admin, SET005, null, pdf()), 400],
    ];
    for (const [nombre, p, esperado] of casos) {
      const r = await p;
      expect(r.status, `${nombre}: ${JSON.stringify(r.json)}`).toBe(esperado);
    }
    // ALM-13: un nombre con ruta nunca escribe fuera del volumen.
    const ruta = await subir(admin, SET005, "ANEXO_18", pdf(), "../../fuga.pdf");
    expect([201, 400]).toContain(ruta.status);
    if (VOLUMEN) {
      expect(existsSync(join(dirname(VOLUMEN), "fuga.pdf"))).toBe(false);
      expect(existsSync(join(VOLUMEN, "fuga.pdf"))).toBe(false);
    }
    const nuevos = ruta.status === 201 ? 1 : 0;
    if (VOLUMEN) expect(archivosDe(SET005).length - nuevos).toBe(antes);
  });

  test("ALM-10 · archivo de más de 50 MB", async () => {
    const grande = Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(50 * 1024 * 1024 + 10)]);
    const r = await subir(admin, SET005, "ANEXO_33", grande);
    expect(r.status, JSON.stringify(r.json)).toBe(400);
  });
});

test.describe("permisos y alcance", () => {
  test("ALM-15 · sin token: 401", async () => {
    expect((await subir(null, SET005, "ANEXO_18", pdf())).status).toBe(401);
    const doc = await subir(admin, SET005, "ANEXO_18", pdf());
    expect((await get(`/api/documentos/${doc.json.id}`, null)).status()).toBe(401);
    expect((await get(`/api/documentos/${doc.json.id}/descargar`, null)).status()).toBe(401);
  });

  test("ALM-16/19 · el tesista no carga ni lee documentos de otro expediente", async () => {
    expect([403, 404]).toContain((await subir(tesista, SET007, "ANEXO_18", pdf())).status);
    const ajeno = await subir(admin, SET005, "ANEXO_33", pdf());
    expect(ajeno.status).toBe(201);
    expect([403, 404]).toContain(
      (await get(`/api/documentos/${ajeno.json.id}`, tesista2)).status(),
    );
    expect([403, 404]).toContain(
      (await get(`/api/documentos/${ajeno.json.id}/descargar`, tesista2)).status(),
    );
  });

  test("ALM-17/18 · RN-06: el tesista solo carga lo de su subetapa activa", async () => {
    expect((await subir(tesista, SET005, "ANEXO_18", pdf())).status).toBe(201); // E1.1
    expect((await subir(tesista, SET005, "ANEXO_27", pdf())).status).toBe(403); // E2
    expect((await subir(tesista, SET005, "ACTA_DICTAMEN", pdf())).status).toBe(403); // institucional
  });

  test("ALM-17b · RN-06: no reemplaza un documento de otra subetapa que no está observado", async () => {
    // El área carga un documento de la E2; el tesista (en E1.1) no debería poder reemplazarlo.
    expect((await subir(admin, SET005, "ANEXO_27", pdf())).status).toBe(201);
    const r = await subir(tesista, SET005, "ANEXO_27", pdf());
    expect(r.status, JSON.stringify(r.json)).toBe(403);
  });

  test("ALM-20 · id inválido o inexistente: 404", async () => {
    expect((await get("/api/documentos/no-es-uuid", admin)).status()).toBe(404);
    expect(
      (await get("/api/documentos/00000000-0000-4000-8000-000000000000/descargar", admin)).status(),
    ).toBe(404);
  });
});

test.describe("estados del documento y del expediente", () => {
  test("ALM-24/25 · V°B°: observar exige comentario; lo aprobado no lo reemplaza el tesista", async () => {
    const doc = await subir(tesista, SET005, "ACEPTACION_ASESORIA", pdf());
    expect(doc.status).toBe(201);
    const sinComentario = await post(`/api/documentos/${doc.json.id}/visto-bueno`, admin, {
      aprobado: false,
    });
    expect(sinComentario.status).toBe(400);
    const ok = await post(`/api/documentos/${doc.json.id}/visto-bueno`, admin, { aprobado: true });
    expect(ok.status, JSON.stringify(ok.json)).toBe(200);
    expect(ok.json.estado).toBe("APROBADO");
    expect((await subir(tesista, SET005, "ACEPTACION_ASESORIA", pdf())).status).toBe(403);
  });

  test("ALM-26 · expediente anulado no admite cargas", async () => {
    // El seed crea SET008 con un id aleatorio: se resuelve por código.
    const lista = await api.get("/api/expedientes?q=SET008", {
      headers: { Authorization: `Bearer ${admin}` },
    });
    const items = ((await lista.json()) as { items: { id: string; codigo: string }[] }).items;
    const SET008 = items.find((e) => e.codigo === "SET008")?.id ?? "";
    expect(SET008, "SET008 en el seed demo").not.toBe("");
    const anular = await post(`/api/expedientes/${SET008}/anular`, admin, { motivo: "QA" });
    expect(anular.status, JSON.stringify(anular.json)).toBe(200);
    const r = await subir(admin, SET008, "ANEXO_18", pdf());
    expect([400, 409]).toContain(r.status);
  });
});

test.describe("generados y ZIP", () => {
  test("ALM-27 · formatos generados: DOCX y vista PDF", async () => {
    const g = await post(`/api/expedientes/${SET005}/documentos/generar`, admin, { etapa: "E1" });
    expect(g.status, JSON.stringify(g.json)).toBe(200);
    const generados = g.json.generados as Array<{ id: string; tipo: string }>;
    expect(generados.length).toBeGreaterThan(0);
    const uno = generados[0] as { id: string };
    const docx = await get(`/api/documentos-generados/${uno.id}/descargar`, admin);
    expect(docx.status()).toBe(200);
    expect((await docx.body()).subarray(0, 2).toString()).toBe("PK");
    const vista = await get(`/api/documentos-generados/${uno.id}/pdf`, admin);
    expect(vista.status()).toBe(200);
    expect((await vista.body()).subarray(0, 5).toString()).toBe("%PDF-");
  });

  test("ALM-28 · grupo de documentos: ZIP con el PDF cargado intacto", async () => {
    const archivo = pdf();
    expect((await subir(admin, SET005, "ANEXO_33", archivo)).status).toBe(201);
    const grupo = await post("/api/grupos-documentos", admin, {
      nombre: `QA almacenamiento ${Date.now()}`,
      documentos: [{ fuente: "CARGADO", tipo: "ANEXO_33" }],
    });
    expect(grupo.status, JSON.stringify(grupo.json)).toBe(201);
    const zip = await get(
      `/api/expedientes/${SET005}/grupos-documentos/${grupo.json.id}/descargar`,
      admin,
    );
    expect(zip.status()).toBe(200);
    expect(zip.headers()["content-type"]).toContain("zip");
    const dir = mkdtempSync(join(tmpdir(), "alm-zip-"));
    const ruta = join(dir, "g.zip");
    writeFileSync(ruta, await zip.body());
    execFileSync("unzip", ["-q", "-t", ruta]); // integridad (CRC)
    const contenidos = execFileSync("unzip", ["-Z1", ruta]).toString().trim().split("\n");
    const hashes = contenidos.map((f) => sha(execFileSync("unzip", ["-p", ruta, f])));
    expect(hashes, `entradas: ${contenidos.join(", ")}`).toContain(sha(archivo));
  });
});

test("ALM-14 · la cuarentena queda vacía", async () => {
  test.skip(!VOLUMEN, "sin ALM_DOCS_PATH");
  const cuarentena = `${VOLUMEN}-cuarentena`;
  const restos = existsSync(cuarentena) ? readdirSync(cuarentena) : [];
  expect(restos).toEqual([]);
});
