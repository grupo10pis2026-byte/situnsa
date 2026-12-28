#!/usr/bin/env bash
# Diagnóstico de seguridad de SITUNSA en el servidor de la aplicación.
# SOLO LECTURA: no cambia nada y no muestra claves.
#   bash 01-diagnostico.sh
# El resultado incluye correos y DNI del personal: no publicarlo.
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"
comprobar_entorno
GRAVES=0; AVISOS=0

paso "1. Configuración (.env)"
URL=$(leer_env PROD_APP_URL)
echo "  URL pública configurada: ${URL:-(vacía)}"
# El contenedor manda: el .env puede haber cambiado sin reiniciar.
vivo() { "${DC[@]}" exec -T web printenv "$1" </dev/null 2>/dev/null || true; }
if [ "$(vivo SEED_MODE)" = base ]; then bien "SEED_MODE=base"
else mal "SEED_MODE=$(vivo SEED_MODE): cada arranque recrea las cuentas de prueba y su clave"; fi
[ "$(leer_env SEED_MODE)" = "$(vivo SEED_MODE)" ] ||
  aviso "SEED_MODE del .env ('$(leer_env SEED_MODE)') no coincide con el del contenedor: falta reiniciar o definirlo"
if [ "$(vivo BLOQUEO_CUENTA)" = 0 ]; then mal "BLOQUEO_CUENTA=0: no se bloquean los intentos de adivinar claves"
else bien "bloqueo por intentos fallidos activo"; fi
if [ "$(vivo AUTH_STUB)" = 1 ]; then mal "AUTH_STUB=1: cualquiera puede hacerse pasar por otro usuario"
else bien "AUTH_STUB desactivado"; fi
case "$(vivo JWT_SECRET)" in
  prod-local-secret*|dev-secret*|ci-secret*) mal "JWT_SECRET es el valor de ejemplo publicado en GitHub: se pueden falsificar sesiones" ;;
  "") mal "JWT_SECRET vacío" ;;
  *) bien "JWT_SECRET propio" ;;
esac
case "$(leer_env POSTGRES_PASSWORD)" in
  ""|pis_dev) mal "POSTGRES_PASSWORD es la de ejemplo" ;;
  *) bien "POSTGRES_PASSWORD propia" ;;
esac
case "$URL" in
  https://*) if [ "$(vivo COOKIE_SECURE)" = false ]; then mal "COOKIE_SECURE=false con HTTPS"; else bien "cookie de sesión Secure"; fi ;;
  *) aviso "la URL pública no es https://: los enlaces de los correos salen sin cifrar (COOKIE_SECURE=$(vivo COOKIE_SECURE))" ;;
esac

paso "2. Cuentas"
echo "  Cuentas de prueba activas (última sesión, vinculada a Google):"
sql -tA -F ' | ' <<SQL | sed 's/^/    /'
SELECT u.dni, u.email, u.rol, 'clave: ' || CASE WHEN u.password_hash IS NULL THEN 'no' ELSE 'sí' END,
       'última sesión: ' || coalesce((SELECT to_char(max(s.creada_at) AT TIME ZONE 'America/Lima', 'YYYY-MM-DD HH24:MI') FROM sesiones s WHERE s.usuario_id = u.id), 'nunca'),
       'google: ' || CASE WHEN u.google_sub IS NULL THEN 'no' ELSE 'sí' END
FROM usuarios u JOIN (VALUES $CUENTAS_DEMO) d(dni, email) ON d.dni = u.dni AND d.email = lower(u.email)
WHERE u.activo ORDER BY u.dni;
SQL
n=$(sql -tA <<SQL
SELECT count(*) FROM usuarios u JOIN (VALUES $CUENTAS_DEMO) d(dni, email) ON d.dni = u.dni AND d.email = lower(u.email) WHERE u.activo;
SQL
)
if [ "$n" = 0 ]; then bien "no hay cuentas de prueba activas"; else mal "$n cuenta(s) de prueba activas (ver 03-cuentas-demo.sh)"; fi
n=$(sql -tA <<SQL
SELECT count(*) FROM usuarios u JOIN (VALUES $CUENTAS_DEMO) d(dni, email) ON d.dni = u.dni AND d.email <> lower(u.email) WHERE u.activo;
SQL
)
[ "$n" = 0 ] || aviso "$n cuenta(s) usan un DNI de prueba con otro correo: revisarlas a mano"
echo "  Administradores activos (deben ser todos conocidos):"
sql -tA -F ' | ' <<'SQL' | sed 's/^/    /'
SELECT DISTINCT u.dni, u.email, u.rol FROM usuarios u
LEFT JOIN usuarios_roles ur ON ur.usuario_id = u.id LEFT JOIN roles r ON r.id = ur.rol_id
WHERE u.activo AND (r.nombre = 'ADMIN_SISTEMA' OR u.rol IN ('ADMIN_FIPS', 'SECRETARIA')) ORDER BY 1;
SQL

paso "3. Sesiones y cadena de custodia"
echo "  IP de las sesiones de los últimos 7 días (si solo sale una, TRUST_PROXY está mal):"
sql -tA -F ' sesiones desde ' <<'SQL' | sed 's/^/    /'
SELECT count(*), coalesce(ip, '(sin ip)') FROM sesiones WHERE creada_at > now() - interval '7 days'
GROUP BY ip ORDER BY 1 DESC LIMIT 10;
SQL
if "${DC[@]}" exec -T web node apps/api/dist/scripts/verificar-auditoria.js </dev/null >/dev/null 2>&1; then
  bien "cadena de custodia íntegra"
else mal "verificar-auditoria falló: ${DC[*]} exec web node apps/api/dist/scripts/verificar-auditoria.js"; fi

paso "4. Servidor"
permisos() { # ruta, máximo permitido
  local p; [ -e "$1" ] || return 0
  p=$(stat -c %a "$1")
  if (( (8#$p & ~8#$2 & 8#077) == 0 )); then bien "permisos de $1: $p"
  else aviso "permisos de $1: $p (debería ser $2)"; fi
}
permisos "$ENVF" 600
DATOS=$(leer_env DOCKER_VOLUMES_PATH); DATOS="${DATOS:-$HOME/situnsa-datos}"
permisos "$DATOS/backups" 700
publicado=$("${DC[@]}" port web 80 | head -1)
case "$publicado" in
  127.0.0.1:*) bien "la aplicación solo escucha en local ($publicado)" ;;
  *) if systemctl is-active --quiet situnsa-puerto 2>/dev/null; then bien "puerto ${publicado##*:} restringido (situnsa-puerto)"
     else aviso "el puerto ${publicado##*:} admite conexiones directas de la red (ver 04-cerrar-puerto.sh)"; fi ;;
esac
# `exec` entra como root aunque la API no lo sea: se mira el dueño del proceso.
usuario_api=$("${DC[@]}" exec -T web ps -o user,args </dev/null | awk '/node .*server\.js/ { print $1; exit }')
case "$usuario_api" in
  node) bien "la API corre sin root (usuario node)" ;;
  "") aviso "no se pudo comprobar con qué usuario corre la API" ;;
  *) aviso "la API corre como $usuario_api" ;;
esac
if [ -n "$("${DC[@]}" --profile backup ps -q backup)" ]; then bien "contenedor de respaldo en marcha"
else mal "el respaldo diario no está en marcha"; fi
ultimo=$("${DC[@]}" --profile backup exec -T backup sh -c 'find /backups -name "situnsa-db-*.dump" -mtime -2 | wc -l' </dev/null 2>/dev/null | tr -d '\r' || true)
if [ "${ultimo:-0}" -gt 0 ]; then bien "hay respaldos de las últimas 48 horas"; else mal "no hay respaldos de las últimas 48 horas"; fi
. /etc/os-release 2>/dev/null || true
case "${VERSION_ID:-}" in 16.*|18.*|20.*) aviso "${PRETTY_NAME:-SO} sin soporte estándar" ;; *) echo "  Sistema: ${PRETTY_NAME:-desconocido}" ;; esac

echo
echo "RESULTADO: $GRAVES grave(s), $AVISOS aviso(s)."
