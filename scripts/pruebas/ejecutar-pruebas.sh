#!/usr/bin/env bash
# Orquestador de pruebas de SITUNSA.
#
# Uso:  scripts/pruebas/ejecutar-pruebas.sh <tipo> [<tipo> ...]
#
# Tipos (en el orden recomendado):
#   estatico    Biome (lint/formato) + typecheck de todos los paquetes
#   unitarias   Vitest: dominio, contratos, db, API (use cases) y web
#   smoke       Humo HTTP con curl contra un entorno levantado
#   seguridad   Playwright API: 401/403/404, fugas de error, cabeceras, enumeración
#   e2e-api     Playwright: regresión de API (mismas suites que CI) en un
#               entorno aislado: BD pis_titulacion_e2e recién sembrada,
#               API :3011, web :5183 (scripts/pruebas/entorno-e2e.sh)
#   e2e-ui      Playwright con navegador (taller-ui), mismo entorno aislado
#   legado      Specs heredados fuera de CI (smoke.spec, solicitudes.*):
#               desactualizados, solo informativos
#   auditoria   Verifica la cadena hash de auditoria_transiciones (exit 0)
#               de la BD de dev y, si se corrieron E2E, de la BD de pruebas
#   carga       Prueba de carga/rendimiento (p50/p95/p99, tasa de error)
#   rapido      = estatico + unitarias        (sin entorno; antes de cada commit)
#   sistema     = smoke + seguridad + e2e-api + e2e-ui + auditoria (entorno levantado)
#   todo        = rapido + sistema + carga
#
# Variables:
#   BASE_URL      URL del sistema para smoke/seguridad/carga (default
#                 http://localhost:5173 en dev; http://localhost para prod-local)
#   E2E_AISLADO=0 Corre los E2E contra BASE_URL en vez del entorno aislado
#                 (necesita una BD recién sembrada: make setup)
#   DEMO_PASSWORD Contraseña de las cuentas demo del seed (default "x")
#   CARGA_*       Ver scripts/pruebas/carga.mjs
#
# Nota: no usa Turbo para el gate estático/unitario porque en algunas
# máquinas el shim de pnpm no tiene shebang y Turbo falla con
# "Exec format error". Compila los paquetes con tsc directamente.
set -uo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$RAIZ"

export BASE_URL="${BASE_URL:-http://localhost:5173}"
export E2E_BASE_URL="${E2E_BASE_URL:-$BASE_URL}"
export DEMO_PASSWORD="${DEMO_PASSWORD:-x}"

VERDE=$'\033[32m'; ROJO=$'\033[31m'; AZUL=$'\033[36m'; FIN=$'\033[0m'
declare -a RESULTADOS=()
FALLOS=0

paso() {
  local nombre="$1"; shift
  printf '\n%s══ %s ══%s\n' "$AZUL" "$nombre" "$FIN"
  local inicio=$SECONDS
  if "$@"; then
    RESULTADOS+=("${VERDE}✔${FIN} $nombre ($((SECONDS - inicio))s)")
  else
    RESULTADOS+=("${ROJO}✘${FIN} $nombre ($((SECONDS - inicio))s)")
    FALLOS=$((FALLOS + 1))
  fi
}

requiere_entorno() {
  if ! curl -fsS -m 5 "$BASE_URL/api/health" >/dev/null 2>&1; then
    echo "${ROJO}No responde $BASE_URL/api/health.${FIN} Levanta el entorno (make dev o make prod-local) o ajusta BASE_URL."
    return 1
  fi
}

compilar_paquetes() {
  for p in packages/domain packages/contracts packages/db; do
    (cd "$p" && npx tsc -p tsconfig.json) || return 1
  done
}

estatico() {
  npx biome check . || return 1
  compilar_paquetes || return 1
  for p in packages/domain packages/contracts packages/db apps/api apps/web; do
    echo "typecheck $p"
    (cd "$p" && npx tsc -p tsconfig.json --noEmit) || return 1
  done
}

unitarias() {
  compilar_paquetes || return 1
  npx vitest run --config=vitest.config.ts
}

playwright() {
  (cd e2e && npx playwright test --config=./playwright.config.ts "$@")
}

# ── Entorno E2E aislado (se levanta una vez y se baja al salir) ──
E2E_API="http://localhost:${E2E_API_PORT:-3011}"
E2E_WEB="http://localhost:${E2E_WEB_PORT:-5183}"
E2E_LISTO=0
preparar_e2e() {
  if [ "${E2E_AISLADO:-1}" = "0" ]; then
    E2E_API="$BASE_URL"; E2E_WEB="$BASE_URL"; requiere_entorno; return
  fi
  [ "$E2E_LISTO" = "1" ] && return 0
  trap 'bash scripts/pruebas/entorno-e2e.sh bajar' EXIT
  bash scripts/pruebas/entorno-e2e.sh levantar && E2E_LISTO=1
}

# Suites que CI ejecuta en el job e2e-api (.github/workflows/ci.yml).
SUITES_API=(flujo-titulacion taller-configuracion asesores talleres.api proyectos.api
  taller-seguimiento taller-adenda12 taller-encuestas almacenamiento-documental)

smoke()     { requiere_entorno && bash scripts/pruebas/smoke.sh; }
seguridad() { requiere_entorno && E2E_BASE_URL="$BASE_URL" playwright seguridad.api; }
e2e_api() {
  preparar_e2e || return 1
  local r=0
  E2E_BASE_URL="$E2E_API" E2E_MAILPIT_URL="${E2E_MAILPIT_URL:-http://localhost:8025}" \
    ALM_DOCS_PATH="$RAIZ/var/e2e/docs" playwright "${SUITES_API[@]}" || r=1
  E2E_BASE_URL="$E2E_API" playwright analisis-documental --grep "API: permisos" || r=1
  FIN_E2E_API=$SECONDS
  return $r
}
# /api/auth/* tiene su propio tope de 60 peticiones/min por IP (no lo cambia
# RATE_LIMIT_MAX). Cada grupo casi lo agota: el siguiente espera a que se renueve.
FIN_E2E_API=""
esperar_cupo_auth() { # esperar_cupo_auth <SECONDS al terminar el grupo anterior>
  [ -n "$1" ] || return 0
  local espera=$((65 - (SECONDS - $1)))
  [ "$espera" -gt 0 ] || return 0
  echo "Esperando ${espera}s a que se renueve el límite de /api/auth (60/min)…"
  sleep "$espera"
}
e2e_ui() {
  preparar_e2e || return 1
  local r=0
  esperar_cupo_auth "$FIN_E2E_API"
  E2E_BASE_URL="$E2E_WEB" playwright taller-ui || r=1
  # Cuentas (API e interfaz): «olvidé mi clave» y correo del personal.
  esperar_cupo_auth "$SECONDS"
  E2E_BASE_URL="$E2E_WEB" playwright cuentas || r=1
  return $r
}
legado()  { requiere_entorno && E2E_BASE_URL="$BASE_URL" playwright smoke.spec solicitudes.api solicitudes.ui; }
auditoria() {
  (cd apps/api && npx tsx src/scripts/verificar-auditoria.ts) || return 1
  if [ "$E2E_LISTO" = "1" ]; then
    echo "BD de pruebas E2E:"
    bash scripts/pruebas/entorno-e2e.sh ejecutar npx tsx apps/api/src/scripts/verificar-auditoria.ts
  fi
}
carga()     { requiere_entorno && node scripts/pruebas/carga.mjs; }

ejecutar() {
  case "$1" in
    estatico)  paso "Estáticas (Biome + typecheck)" estatico ;;
    unitarias) paso "Unitarias e integración (Vitest)" unitarias ;;
    smoke)     paso "Humo (smoke HTTP)" smoke ;;
    seguridad) paso "Seguridad (API)" seguridad ;;
    e2e-api)   paso "E2E de API (Playwright)" e2e_api ;;
    e2e-ui)    paso "E2E de interfaz (Playwright)" e2e_ui ;;
    legado)    paso "Specs heredados (fuera de CI)" legado ;;
    auditoria) paso "Integridad de auditoría (hash chain)" auditoria ;;
    carga)     paso "Carga y rendimiento" carga ;;
    rapido)    ejecutar estatico; ejecutar unitarias ;;
    sistema)   for t in smoke seguridad e2e-api e2e-ui auditoria; do ejecutar "$t"; done ;;
    todo)      ejecutar rapido; ejecutar sistema; ejecutar carga ;;
    -h|--help|ayuda) sed -n '2,30p' "$0"; exit 0 ;;
    *) echo "Tipo desconocido: $1 (usa --help)"; exit 2 ;;
  esac
}

[ $# -eq 0 ] && set -- rapido
for tipo in "$@"; do ejecutar "$tipo"; done

printf '\n%s══ Resumen ══%s\n' "$AZUL" "$FIN"
printf '%s\n' "${RESULTADOS[@]}"
exit $(( FALLOS > 0 ? 1 : 0 ))
