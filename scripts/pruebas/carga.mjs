#!/usr/bin/env node
/**
 * Prueba de carga y rendimiento sin dependencias (fetch nativo de Node 24).
 * Lanza N usuarios virtuales concurrentes durante D segundos contra endpoints
 * de solo lectura representativos y reporta throughput, latencias
 * p50/p95/p99 y tasa de error por endpoint. Termina con código 1 si se
 * superan los umbrales (sirve como gate de rendimiento).
 *
 * Variables:
 *   BASE_URL          default http://localhost:5173
 *   CARGA_USUARIOS    usuarios virtuales concurrentes (default 20)
 *   CARGA_SEGUNDOS    duración (default 30)
 *   CARGA_P95_MS      umbral de p95 global (default 800)
 *   CARGA_ERROR_MAX   tasa de error máxima aceptada, 0–1 (default 0.01)
 *   SMOKE_USUARIO / DEMO_PASSWORD  cuenta del seed (default 00000001 / x)
 *   CARGA_JSON        ruta donde guardar las métricas en JSON (opcional)
 *
 * Importante: el API limita a RATE_LIMIT_MAX peticiones/min por IP
 * (default 500). Para medir capacidad real, levanta el API con
 * RATE_LIMIT_MAX=100000; si no, verás 429 contados como error.
 */

const BASE = (process.env.BASE_URL ?? "http://localhost:5173").replace(/\/$/, "");
const USUARIOS = Number(process.env.CARGA_USUARIOS ?? 20);
const SEGUNDOS = Number(process.env.CARGA_SEGUNDOS ?? 30);
const P95_MAX = Number(process.env.CARGA_P95_MS ?? 800);
const ERROR_MAX = Number(process.env.CARGA_ERROR_MAX ?? 0.01);
const USUARIO = process.env.SMOKE_USUARIO ?? "00000001";
const CLAVE = process.env.DEMO_PASSWORD ?? "x";
const EXPEDIENTE = process.env.CARGA_EXPEDIENTE ?? "33333333-3333-4333-8333-333333333333";

/** Mezcla de tráfico: peso relativo de cada endpoint. */
const ESCENARIO = [
  { nombre: "health", ruta: "/api/health", peso: 1, auth: false },
  { nombre: "listar expedientes", ruta: "/api/expedientes", peso: 4, auth: true },
  { nombre: "detalle expediente", ruta: `/api/expedientes/${EXPEDIENTE}`, peso: 4, auth: true },
  { nombre: "configuración proceso", ruta: "/api/configuracion/proceso", peso: 1, auth: true },
  { nombre: "notificaciones", ruta: "/api/notificaciones", peso: 2, auth: true },
];

async function login() {
  const r = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identificador: USUARIO, password: CLAVE }),
  });
  if (r.status !== 200) throw new Error(`login falló: HTTP ${r.status}`);
  return (await r.json()).accessToken;
}

function percentil(ordenado, p) {
  if (ordenado.length === 0) return 0;
  return ordenado[Math.min(ordenado.length - 1, Math.floor((p / 100) * ordenado.length))];
}

const ruleta = ESCENARIO.flatMap((e) => Array(e.peso).fill(e));
const stats = new Map(ESCENARIO.map((e) => [e.nombre, { lat: [], errores: 0, codigos: {} }]));

async function usuarioVirtual(token, fin) {
  while (Date.now() < fin) {
    const e = ruleta[Math.floor(Math.random() * ruleta.length)];
    const s = stats.get(e.nombre);
    const t0 = performance.now();
    try {
      const r = await fetch(`${BASE}${e.ruta}`, {
        headers: e.auth ? { Authorization: `Bearer ${token}` } : {},
      });
      await r.arrayBuffer();
      s.lat.push(performance.now() - t0);
      s.codigos[r.status] = (s.codigos[r.status] ?? 0) + 1;
      if (r.status >= 400) s.errores++;
    } catch {
      s.lat.push(performance.now() - t0);
      s.codigos.red = (s.codigos.red ?? 0) + 1;
      s.errores++;
    }
  }
}

const token = await login();
console.log(`Carga: ${USUARIOS} usuarios × ${SEGUNDOS}s contra ${BASE}\n`);
const fin = Date.now() + SEGUNDOS * 1000;
await Promise.all(Array.from({ length: USUARIOS }, () => usuarioVirtual(token, fin)));

const filas = [];
const todas = [];
let total = 0;
let errores = 0;
for (const [nombre, s] of stats) {
  const o = [...s.lat].sort((a, b) => a - b);
  todas.push(...o);
  total += o.length;
  errores += s.errores;
  filas.push({
    endpoint: nombre,
    peticiones: o.length,
    "p50 ms": Math.round(percentil(o, 50)),
    "p95 ms": Math.round(percentil(o, 95)),
    "p99 ms": Math.round(percentil(o, 99)),
    errores: s.errores,
    códigos: JSON.stringify(s.codigos),
  });
}
todas.sort((a, b) => a - b);
console.table(filas);

const p95 = Math.round(percentil(todas, 95));
const tasa = total ? errores / total : 1;
console.log(
  `\nTotal ${total} peticiones · ${(total / SEGUNDOS).toFixed(1)} req/s · ` +
    `p95 global ${p95} ms (umbral ${P95_MAX}) · error ${(tasa * 100).toFixed(2)}% (umbral ${(ERROR_MAX * 100).toFixed(2)}%)`,
);
if (filas.some((f) => f.códigos.includes("429"))) {
  console.log(
    "Aviso: hubo 429 (rate limit). Levanta el API con RATE_LIMIT_MAX alto para medir capacidad.",
  );
}
const aprobado = p95 <= P95_MAX && tasa <= ERROR_MAX;
console.log(aprobado ? "\n✔ Rendimiento dentro de umbrales" : "\n✘ Rendimiento fuera de umbrales");
if (process.env.CARGA_JSON) {
  const { writeFileSync } = await import("node:fs");
  writeFileSync(
    process.env.CARGA_JSON,
    JSON.stringify(
      {
        base: BASE,
        usuarios: USUARIOS,
        segundos: SEGUNDOS,
        umbralP95: P95_MAX,
        umbralError: ERROR_MAX,
        total,
        errores,
        p95,
        aprobado,
        endpoints: filas,
      },
      null,
      2,
    ),
  );
}
process.exit(aprobado ? 0 : 1);
