#!/usr/bin/env bash
# Prueba de humo (smoke) del sistema desplegado: verifica en segundos que el
# entorno está vivo y sus piezas críticas responden. Pensada para correr tras
# cada despliegue (dev, prod-local o Render). Solo lectura: no crea datos.
#
# Uso: BASE_URL=http://localhost bash scripts/pruebas/smoke.sh
#   SMOKE_USUARIO / DEMO_PASSWORD  cuenta para el login (default seed: 00000001 / x)
#   SMOKE_NGINX=1                  comprueba además que /protected-files/ es interno
#   SMOKE_MAILPIT=http://localhost:8025  comprueba Mailpit (vacío = omitir)
set -uo pipefail

BASE_URL="${BASE_URL:-http://localhost:5173}"
USUARIO="${SMOKE_USUARIO:-00000001}"
CLAVE="${DEMO_PASSWORD:-x}"
MAILPIT="${SMOKE_MAILPIT-http://localhost:8025}"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

ok=0; ko=0
check() { # check <descripción> <esperado> <obtenido>
  if [ "$2" = "$3" ]; then printf '  \033[32m✔\033[0m %s\n' "$1"; ok=$((ok + 1))
  else printf '  \033[31m✘\033[0m %s (esperado %s, obtenido %s)\n' "$1" "$2" "$3"; ko=$((ko + 1)); fi
}
codigo() { curl -s -m 10 -o "$TMP/cuerpo" -D "$TMP/cabeceras" -w '%{http_code}' "$@"; }

echo "Smoke contra $BASE_URL"

check "GET /api/health responde 200" 200 "$(codigo "$BASE_URL/api/health")"
check "health devuelve ok:true" 1 "$(grep -c '"ok":true' "$TMP/cuerpo")"
check "cabecera X-Content-Type-Options: nosniff (helmet)" 1 \
  "$(grep -ci '^x-content-type-options: nosniff' "$TMP/cabeceras")"

check "GET / sirve la SPA" 200 "$(codigo "$BASE_URL/")"
check "la SPA contiene <div id=\"root\">" 1 "$(grep -c 'id="root"' "$TMP/cuerpo")"

check "GET /api/auth/google/config responde 200" 200 "$(codigo "$BASE_URL/api/auth/google/config")"

check "GET /api/expedientes sin token ⇒ 401" 401 "$(codigo "$BASE_URL/api/expedientes")"
check "ruta API inexistente ⇒ 404" 404 "$(codigo "$BASE_URL/api/ruta-que-no-existe")"

estado=$(codigo -X POST -H 'Content-Type: application/json' \
  --data "{\"identificador\":\"$USUARIO\",\"password\":\"$CLAVE\"}" "$BASE_URL/api/auth/login")
check "POST /api/auth/login ($USUARIO) ⇒ 200" 200 "$estado"
TOKEN=$(sed -n 's/.*"accessToken":"\([^"]*\)".*/\1/p' "$TMP/cuerpo")
check "login devuelve accessToken" 1 "$([ -n "$TOKEN" ] && echo 1 || echo 0)"

if [ -n "$TOKEN" ]; then
  AUTH=(-H "Authorization: Bearer $TOKEN")
  check "GET /api/auth/sesion con token ⇒ 200" 200 "$(codigo "${AUTH[@]}" "$BASE_URL/api/auth/sesion")"
  check "GET /api/expedientes con token ⇒ 200" 200 "$(codigo "${AUTH[@]}" "$BASE_URL/api/expedientes")"
  check "GET /api/configuracion/proceso ⇒ 200" 200 "$(codigo "${AUTH[@]}" "$BASE_URL/api/configuracion/proceso")"
  check "GET /api/programas ⇒ 200" 200 "$(codigo "${AUTH[@]}" "$BASE_URL/api/programas")"
fi

if [ "${SMOKE_NGINX:-0}" = "1" ]; then
  check "/protected-files/ no es accesible directo (internal)" 404 \
    "$(codigo "$BASE_URL/protected-files/cualquier.pdf")"
fi

if [ -n "$MAILPIT" ]; then
  check "Mailpit responde ($MAILPIT)" 200 "$(codigo "$MAILPIT/api/v1/info")"
fi

echo; echo "Smoke: $ok correctas, $ko fallidas"
[ "$ko" -eq 0 ]
