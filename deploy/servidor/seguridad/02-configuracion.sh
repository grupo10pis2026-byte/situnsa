#!/usr/bin/env bash
# Corrige la configuración insegura del .env y reinicia solo el contenedor web.
#   bash 02-configuracion.sh                       # simulación: dice qué haría
#   bash 02-configuracion.sh --aplicar             # lo hace (respalda antes)
#   bash 02-configuracion.sh --aplicar --rotar-jwt # además cierra TODAS las sesiones
# Opcional: URL_PUBLICA=https://<dominio>  corrige la URL de los correos
# y activa la cookie Secure (deja de funcionar la sesión entrando por http://IP).
# Corte de servicio: uno o dos minutos. Si no arranca, vuelve al .env anterior.
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"
APLICAR=no; ROTAR=no
for a in "$@"; do case "$a" in
  --aplicar) APLICAR=si ;; --rotar-jwt) ROTAR=si ;;
  *) echo "Uso: bash 02-configuracion.sh [--aplicar] [--rotar-jwt]"; exit 2 ;;
esac; done
comprobar_entorno
umask 077

NUEVO=$(mktemp); trap 'rm -f "$NUEVO"' EXIT
cp "$ENVF" "$NUEVO"
[ -z "$(tail -c1 "$NUEVO")" ] || echo >> "$NUEVO"
CAMBIOS=0
fijar() { # nombre, valor, texto a mostrar
  local antes; antes=$(grep "^$1=" "$NUEVO" | tail -1 | cut -d= -f2- || true)
  [ "$antes" != "$2" ] || return 0
  sed -i "/^$1=/d" "$NUEVO"; printf '%s=%s\n' "$1" "$2" >> "$NUEVO"
  echo "  $1 -> ${3:-$2}"; CAMBIOS=$((CAMBIOS + 1))
}

paso "Cambios en $ENVF"
fijar SEED_MODE base
fijar BLOQUEO_CUENTA 1
if grep -q '^AUTH_STUB=1' "$NUEVO"; then fijar AUTH_STUB 0; fi
if grep -q '^DEMO_PASSWORD=' "$NUEVO"; then
  sed -i '/^DEMO_PASSWORD=/d' "$NUEVO"; echo "  DEMO_PASSWORD -> se quita"; CAMBIOS=$((CAMBIOS + 1))
fi
if [ -n "${URL_PUBLICA:-}" ]; then
  [[ "$URL_PUBLICA" =~ ^https://[A-Za-z0-9.-]+$ ]] || fallar "URL_PUBLICA debe ser https://dominio, sin barra final."
  fijar PROD_APP_URL "$URL_PUBLICA"
fi
case "$(grep '^PROD_APP_URL=' "$NUEVO" | tail -1 | cut -d= -f2-)" in
  https://*) fijar COOKIE_SECURE true ;;
  *) echo "  (COOKIE_SECURE no se toca: PROD_APP_URL no es https; ver URL_PUBLICA al inicio de este script)" ;;
esac
# El secreto que usa el contenedor: si es el de ejemplo, rotarlo es obligatorio.
actual=$("${DC[@]}" exec -T web printenv JWT_SECRET </dev/null || true)
case "$actual" in
  prod-local-secret*|dev-secret*|ci-secret*|"")
    [ "$ROTAR" = si ] || echo "  (JWT_SECRET es el de ejemplo: se rota aunque no se haya pedido)"
    ROTAR=si ;;
esac
unset actual
if [ "$ROTAR" = si ]; then
  fijar JWT_SECRET "$(head -c 64 /dev/urandom | base64 | tr -d '\n=+/' | cut -c1-48)" "(nuevo, oculto)"
fi
[ "$CAMBIOS" -gt 0 ] || { echo "  Nada que cambiar."; exit 0; }
if [ "$(leer_env POSTGRES_PASSWORD)" = pis_dev ] || [ -z "$(leer_env POSTGRES_PASSWORD)" ]; then
  echo "  AVISO: POSTGRES_PASSWORD es la de ejemplo. No se cambia aquí: requiere cambiarla también dentro de la base."
fi

if [ "$APLICAR" = no ]; then
  echo; echo "SIMULACIÓN: no se cambió nada. Para hacerlo: bash 02-configuracion.sh --aplicar"; exit 0
fi
echo
[ "$ROTAR" = no ] || echo "Se cerrarán todas las sesiones: todos tendrán que volver a entrar."
confirmar "El sistema se cortará uno o dos minutos. ¿Continuar?"

paso "Respaldo"
respaldar
mkdir -p "$GUARDADO"; chmod 700 "$GUARDADO"
COPIA="$GUARDADO/env-$(date +%Y%m%d-%H%M%S)"
cp "$ENVF" "$COPIA"
echo "Configuración anterior: $COPIA (contiene claves)"

paso "Reinicio"
cat "$NUEVO" > "$ENVF"; chmod 600 "$ENVF"
# --no-deps y --no-build: no toca la base ni cambia la versión instalada.
if ! "${DC[@]}" up -d --no-deps --no-build web || ! esperar_salud; then
  echo "No arrancó con la configuración nueva: se vuelve a la anterior." >&2
  cat "$COPIA" > "$ENVF"
  "${DC[@]}" up -d --no-deps --no-build web || true
  esperar_salud || fallar "tampoco responde con la anterior. Ver: ${DC[*]} logs --tail=80 web"
  fallar "configuración anterior restaurada; el sistema responde."
fi
if [ "$ROTAR" = si ]; then
  sql <<<"UPDATE sesiones SET revocada_at = now() WHERE revocada_at IS NULL;"
  echo "Sesiones cerradas."
fi
DATOS=$(leer_env DOCKER_VOLUMES_PATH); DATOS="${DATOS:-$HOME/situnsa-datos}"
chmod 700 "$DATOS/backups" 2>/dev/null || echo "AVISO: no se pudo ajustar $DATOS/backups (probar con sudo chmod 700)."
echo
echo "LISTO: el sistema responde. Siguiente paso: bash 03-cuentas-demo.sh"
