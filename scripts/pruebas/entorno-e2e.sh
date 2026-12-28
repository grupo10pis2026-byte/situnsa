#!/usr/bin/env bash
# Entorno E2E aislado, equivalente al job e2e-api de CI (.github/workflows/ci.yml):
# BD propia recién migrada y sembrada, API en :3011 y web (Vite) en :5183.
# No toca la BD de desarrollo (pis_titulacion) ni sus documentos: las suites
# del taller y del flujo modifican el seed (TALLER 06, grupos, SET005…) y
# solo son repetibles sobre una BD limpia.
#
# Uso: scripts/pruebas/entorno-e2e.sh levantar|bajar|estado
#
# Requiere el contenedor pis-postgres (make dev / docker compose up -d postgres).
# Desactiva servicios externos del .env: Google Drive, IMAP inbound. El correo
# va a Mailpit (SMTP_HOST=localhost:1025).
set -uo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$RAIZ"

DIR="$RAIZ/var/e2e"
E2E_DB="${E2E_DB:-pis_titulacion_e2e}"
E2E_API_PORT="${E2E_API_PORT:-3011}"
E2E_WEB_PORT="${E2E_WEB_PORT:-5183}"
PG_CONTENEDOR="${PG_CONTENEDOR:-pis-postgres}"
PG_USER="$(grep -E '^POSTGRES_USER=' .env 2>/dev/null | cut -d= -f2-)"; PG_USER="${PG_USER:-pis}"

# DATABASE_URL del .env con el nombre de BD cambiado al de pruebas.
URL_DEV="$(grep -E '^DATABASE_URL=' .env 2>/dev/null | cut -d= -f2-)"
URL_DEV="${URL_DEV:-postgres://pis:pis_dev@localhost:5432/pis_titulacion}"
E2E_DATABASE_URL="${URL_DEV%/*}/$E2E_DB"

# Variables del entorno de pruebas: el shell tiene prioridad sobre el .env
# (config/cargar-env.ts usa process.loadEnvFile, que no sobrescribe).
VARS=(
    DATABASE_URL="$E2E_DATABASE_URL"
    PORT="$E2E_API_PORT"
    APP_URL="http://localhost:$E2E_WEB_PORT"
    DOCS_VOLUME_PATH="$DIR/docs"
    DOCS_ENTREGA=stream
    AUTH_STUB=0
    DEMO_PASSWORD="${DEMO_PASSWORD:-x}"
    RATE_LIMIT_MAX="${E2E_RATE_LIMIT_MAX:-5000}"
    SOLICITUDES_POR_HORA=1000
    ANALISIS_DOCUMENTAL_ENABLED=1
    GOOGLE_DRIVE_ENABLED=false
    INBOUND_EMAIL_ENABLED=false
    SMTP_HOST=localhost SMTP_PORT=1025 SMTP_SECURE=false SMTP_USER= SMTP_PASS=
)
entorno() { env "${VARS[@]}" "$@"; }

esperar() { # esperar <url> <segundos> <log>
  for _ in $(seq 1 "$2"); do
    curl -fsS -m 2 "$1" >/dev/null 2>&1 && return 0
    sleep 1
  done
  echo "No respondió $1. Últimas líneas de $3:"; tail -n 40 "$3"
  return 1
}

vivo() { [ -f "$1" ] && kill -0 "$(cat "$1")" 2>/dev/null; }

bajar() {
  for nombre in web api; do
    if vivo "$DIR/$nombre.pid"; then
      # Mata el grupo de procesos (npx → tsx/vite → node).
      kill -- -"$(cat "$DIR/$nombre.pid")" 2>/dev/null || kill "$(cat "$DIR/$nombre.pid")" 2>/dev/null
      sleep 1
      echo "Detenido $nombre (pid $(cat "$DIR/$nombre.pid"))"
    fi
    rm -f "$DIR/$nombre.pid"
  done
}

levantar() {
  bajar
  for puerto in "$E2E_API_PORT" "$E2E_WEB_PORT"; do
    if curl -s -m 2 -o /dev/null "http://localhost:$puerto"; then
      echo "El puerto $puerto ya está en uso; libéralo o cambia E2E_API_PORT/E2E_WEB_PORT."; return 1
    fi
  done
  if ! docker exec "$PG_CONTENEDOR" pg_isready -U "$PG_USER" >/dev/null 2>&1; then
    echo "Postgres ($PG_CONTENEDOR) no está listo. Ejecuta: docker compose up -d postgres mailpit"; return 1
  fi

  rm -rf "$DIR"; mkdir -p "$DIR/docs"

  echo "▸ BD $E2E_DB: recrear, migrar y sembrar (seed demo)"
  docker exec "$PG_CONTENEDOR" psql -q -U "$PG_USER" -d postgres \
    -c "DROP DATABASE IF EXISTS $E2E_DB WITH (FORCE)" -c "CREATE DATABASE $E2E_DB" || return 1
  for p in packages/domain packages/contracts packages/db; do
    (cd "$p" && npx tsc -p tsconfig.json) || return 1
  done
  (cd packages/db && entorno npx tsx src/migrate.ts) >"$DIR/migrate.log" 2>&1 \
    || { tail -n 30 "$DIR/migrate.log"; return 1; }
  (cd packages/db && entorno npx tsx src/seed.ts) >"$DIR/seed.log" 2>&1 \
    || { tail -n 30 "$DIR/seed.log"; return 1; }

  echo "▸ API en :$E2E_API_PORT (log: var/e2e/api.log)"
  # exec + setsid: el pid guardado es el líder de su grupo (bajar mata el grupo
  # entero) y el proceso no retiene la salida del script.
  (cd apps/api && exec env "${VARS[@]}" setsid npx tsx src/server.ts) >"$DIR/api.log" 2>&1 </dev/null &
  echo $! >"$DIR/api.pid"
  esperar "http://localhost:$E2E_API_PORT/api/health" 60 "$DIR/api.log" || { bajar; return 1; }

  echo "▸ Web en :$E2E_WEB_PORT con proxy a la API de pruebas (log: var/e2e/web.log)"
  (cd apps/web && API_PROXY="http://localhost:$E2E_API_PORT" exec setsid npx vite \
    --port "$E2E_WEB_PORT" --strictPort) >"$DIR/web.log" 2>&1 </dev/null &
  echo $! >"$DIR/web.pid"
  esperar "http://localhost:$E2E_WEB_PORT/login" 60 "$DIR/web.log" || { bajar; return 1; }

  echo "✔ Entorno E2E listo: API http://localhost:$E2E_API_PORT · web http://localhost:$E2E_WEB_PORT · BD $E2E_DB"
}

case "${1:-}" in
  levantar) levantar ;;
  bajar) bajar ;;
  estado)
    for n in api web; do vivo "$DIR/$n.pid" && echo "$n: activo (pid $(cat "$DIR/$n.pid"))" || echo "$n: detenido"; done ;;
  # Ejecuta un comando con las variables del entorno de pruebas (p. ej. verificar-auditoria).
  ejecutar) shift; entorno "$@" ;;
  *) echo "Uso: $0 levantar|bajar|estado|ejecutar <cmd>"; exit 2 ;;
esac
