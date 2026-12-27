#!/usr/bin/env bash
# En el servidor que atiende el dominio por HTTPS (el que tiene el certificado):
# añade cabeceras de seguridad y anula el CORS abierto. No necesita cambiar la app.
#   sudo DOMINIO=<dominio> bash 05-cabeceras.sh            # detecta Apache o Nginx y muestra qué haría
#   sudo DOMINIO=<dominio> bash 05-cabeceras.sh --aplicar
#   sudo DOMINIO=<dominio> bash 05-cabeceras.sh --quitar
# Funciona solo, sin los demás archivos. Solo afecta a $DOMINIO.
#
# La CSP completa va en modo «Report-Only»: no bloquea nada, solo avisa en la
# consola del navegador. Cuando no salgan avisos en el uso normal (visor de PDF,
# acceso con Google, corrector), repetir con CSP=activa --aplicar.
set -euo pipefail
DOMINIO="${DOMINIO:-}"
CSP="${CSP:-aviso}"
fallar() { echo "ABORTADO: $*" >&2; exit 1; }
[[ "$DOMINIO" =~ ^[A-Za-z0-9.-]+$ ]] || fallar "indicar DOMINIO=<dominio público>, sin https://."
[ "$(id -u)" = 0 ] || fallar "ejecutar con sudo."
MODO="${1:-}"
case "$MODO" in ""|--aplicar|--quitar) ;; *) echo "Uso: sudo DOMINIO=<dominio> bash 05-cabeceras.sh [--aplicar|--quitar]"; exit 2 ;; esac

COMPLETA="default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; img-src 'self' data: blob:; font-src 'self' data: blob:; connect-src 'self' blob: https://accounts.google.com/gsi/; frame-src 'self' blob: https://accounts.google.com/gsi/; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'"
MINIMA="base-uri 'self'; form-action 'self'; frame-ancestors 'self'"
case "$CSP" in
  aviso) ACTIVA="$MINIMA"; INFORME="$COMPLETA" ;;
  activa) ACTIVA="$COMPLETA"; INFORME="" ;;
  *) fallar "CSP debe ser 'aviso' o 'activa'." ;;
esac

SERVIDOR="${SERVIDOR:-}"
if [ -z "$SERVIDOR" ]; then
  if [ -d /etc/apache2 ] && grep -rqsF "$DOMINIO" /etc/apache2/sites-enabled/; then SERVIDOR=apache
  elif [ -d /etc/nginx ] && grep -rqsF "$DOMINIO" /etc/nginx/sites-enabled/ /etc/nginx/conf.d/; then SERVIDOR=nginx
  else fallar "ni Apache ni Nginx tienen configurado $DOMINIO aquí: este no es el servidor de entrada."; fi
fi
echo "Servidor de entrada: $SERVIDOR ($DOMINIO)"

if [ "$SERVIDOR" = apache ]; then
  CONF=/etc/apache2/conf-available/situnsa-seguridad.conf
  # Todo dentro de <If>: los demás sitios de este Apache no cambian.
  # «setifempty» respeta las cabeceras que la API ya envía.
  contenido() {
    cat <<APACHE
# Generado por 05-cabeceras.sh (SITUNSA)
<If "%{HTTP_HOST} == '$DOMINIO'">
  Header setifempty Strict-Transport-Security "max-age=31536000"
  Header setifempty X-Content-Type-Options "nosniff"
  Header setifempty X-Frame-Options "SAMEORIGIN"
  Header setifempty Referrer-Policy "strict-origin-when-cross-origin"
  Header setifempty Permissions-Policy "camera=(), microphone=(), geolocation=()"
  Header setifempty Content-Security-Policy "$ACTIVA"
$([ -z "$INFORME" ] || echo "  Header setifempty Content-Security-Policy-Report-Only \"$INFORME\"")
  Header unset Access-Control-Allow-Origin
  Header unset Access-Control-Allow-Credentials
</If>
APACHE
  }
  recargar() { apache2ctl configtest && systemctl reload apache2; }
  if [ "$MODO" = --quitar ]; then a2disconf -q situnsa-seguridad; rm -f "$CONF"; recargar; echo "Retirado."; exit 0; fi
  echo; contenido; echo
  [ "$MODO" = --aplicar ] || { echo "SIMULACIÓN: no se cambió nada."; exit 0; }
  ANTES=""; if [ -f "$CONF" ]; then ANTES=$(mktemp); cp "$CONF" "$ANTES"; fi
  a2enmod -q headers
  contenido > "$CONF"; a2enconf -q situnsa-seguridad
  if ! recargar; then
    if [ -n "$ANTES" ]; then cp "$ANTES" "$CONF"; else a2disconf -q situnsa-seguridad; rm -f "$CONF"; fi
    fallar "Apache rechazó la configuración: se dejó como estaba."
  fi
else
  MAPAS=/etc/nginx/conf.d/situnsa-seguridad.conf
  TROZO=/etc/nginx/snippets/situnsa-seguridad.conf
  LINEA="    include $TROZO;"
  SITIO_CONF="${SITIO_CONF:-$(grep -rlsF "$DOMINIO" /etc/nginx/sites-enabled/ /etc/nginx/conf.d/ | grep -vF situnsa-seguridad | head -1 || true)}"
  [ -n "$SITIO_CONF" ] || fallar "indicar SITIO_CONF=<archivo del sitio>."
  SITIO_CONF=$(readlink -f "$SITIO_CONF")
  # Un valor vacío no se envía: así no se duplican las cabeceras que ya manda la API.
  mapa() { printf 'map $upstream_http_%s $situnsa_%s { "" "%s"; default ""; }\n' "$1" "$2" "$3"; }
  mapas() {
    echo "# Generado por 05-cabeceras.sh (SITUNSA)"
    mapa strict_transport_security hsts "max-age=31536000"
    mapa x_content_type_options tipo "nosniff"
    mapa x_frame_options marco "SAMEORIGIN"
    mapa referrer_policy referencia "strict-origin-when-cross-origin"
    mapa content_security_policy csp "$ACTIVA"
  }
  trozo() {
    cat <<NGINX
# Generado por 05-cabeceras.sh (SITUNSA)
add_header Strict-Transport-Security \$situnsa_hsts always;
add_header X-Content-Type-Options \$situnsa_tipo always;
add_header X-Frame-Options \$situnsa_marco always;
add_header Referrer-Policy \$situnsa_referencia always;
add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;
add_header Content-Security-Policy \$situnsa_csp always;
$([ -z "$INFORME" ] || echo "add_header Content-Security-Policy-Report-Only \"$INFORME\" always;")
proxy_hide_header Access-Control-Allow-Origin;
proxy_hide_header Access-Control-Allow-Credentials;
NGINX
  }
  if [ "$MODO" = --quitar ]; then
    sed -i "\#include $TROZO;#d" "$SITIO_CONF"; rm -f "$MAPAS" "$TROZO"
    nginx -t && systemctl reload nginx; echo "Retirado."; exit 0
  fi
  echo; mapas; echo; trozo; echo
  echo "Y en $SITIO_CONF, tras cada server_name:"; echo "$LINEA"
  [ "$MODO" = --aplicar ] || { echo "SIMULACIÓN: no se cambió nada."; exit 0; }
  mkdir -p /etc/nginx/snippets
  COPIA=$(mktemp -d)
  cp "$SITIO_CONF" "$COPIA/sitio"
  if [ -f "$MAPAS" ]; then cp "$MAPAS" "$COPIA/mapas"; cp "$TROZO" "$COPIA/trozo"; fi
  mapas > "$MAPAS"; trozo > "$TROZO"
  grep -qF "include $TROZO;" "$SITIO_CONF" ||
    sed -i "/^[[:space:]]*server_name[[:space:]].*;/a\\$LINEA" "$SITIO_CONF"
  grep -qF "include $TROZO;" "$SITIO_CONF" || echo "AVISO: no se encontró server_name; añadir la línea a mano."
  if ! nginx -t || ! systemctl reload nginx; then
    cat "$COPIA/sitio" > "$SITIO_CONF"
    if [ -f "$COPIA/mapas" ]; then cp "$COPIA/mapas" "$MAPAS"; cp "$COPIA/trozo" "$TROZO"; else rm -f "$MAPAS" "$TROZO"; fi
    fallar "Nginx rechazó la configuración: se dejó como estaba."
  fi
fi
echo "LISTO. Comprobar desde otro equipo: bash verificar-externo.sh"
echo "y en el navegador: entrar con clave y con Google, abrir un PDF y subir un documento."
