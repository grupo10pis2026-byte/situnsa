#!/usr/bin/env bash
# Comprueba la seguridad visible desde fuera. Se ejecuta en CUALQUIER equipo.
# Solo hace consultas de lectura: no inicia sesión ni envía datos.
#   SITIO=https://<dominio> bash verificar-externo.sh
#   SITIO=https://<dominio> APP_DIRECTA=http://<ip del servidor>:<puerto> bash verificar-externo.sh   # desde la red interna
set -uo pipefail
SITIO="${SITIO:-}"; SITIO="${SITIO%/}"
[[ "$SITIO" =~ ^https://[A-Za-z0-9.-]+$ ]] || { echo "Uso: SITIO=https://<dominio> bash verificar-externo.sh"; exit 2; }
HOST="${SITIO#https://}"; HOST="${HOST%%/*}"
FALLOS=0
bien() { echo "  [ OK ]    $*"; }
mal()  { echo "  [FALLA]   $*"; FALLOS=$((FALLOS + 1)); }
cab() { curl -sS --max-time 20 -o /dev/null -D - "$@" | tr -d '\r'; }

raiz=$(cab "$SITIO/") || { echo "No se pudo conectar con $SITIO"; exit 2; }
[ -n "$raiz" ] || { echo "Sin respuesta de $SITIO"; exit 2; }
echo "== Cabeceras de la página web =="
for h in Strict-Transport-Security X-Content-Type-Options X-Frame-Options Referrer-Policy Content-Security-Policy; do
  n=$(grep -ic "^$h:" <<<"$raiz")
  case "$n" in 0) mal "falta $h" ;; 1) bien "$h" ;; *) mal "$h repetida $n veces" ;; esac
done
api=$(cab "$SITIO/api/health")
for h in Strict-Transport-Security Content-Security-Policy X-Frame-Options; do
  n=$(grep -ic "^$h:" <<<"$api"); [ "$n" = 1 ] && bien "API: $h" || mal "API: $h aparece $n veces"
done

echo "== CORS =="
if cab -H 'Origin: https://sitio-ajeno.example' "$SITIO/api/health" | grep -qi '^access-control-allow-origin: *\(https://sitio-ajeno\|\*\)'; then
  mal "acepta peticiones con credenciales desde cualquier sitio"
else bien "no acepta orígenes ajenos"; fi

echo "== HTTPS =="
destino=$(cab "http://$HOST/" | grep -i '^location:' | head -1)
grep -qi 'https://' <<<"$destino" && bien "http redirige a https" || mal "http no redirige a https"
fin=$(echo | openssl s_client -connect "$HOST:443" -servername "$HOST" 2>/dev/null | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2)
if [ -n "$fin" ]; then
  dias=$(( ($(date -d "$fin" +%s) - $(date +%s)) / 86400 ))
  [ "$dias" -ge 20 ] && bien "certificado válido $dias días más" || mal "el certificado vence en $dias días: revisar la renovación"
else mal "no se pudo leer el certificado"; fi
for v in tls1 tls1_1; do
  r=$(echo | timeout 15 openssl s_client -connect "$HOST:443" -servername "$HOST" "-$v" -cipher 'ALL:@SECLEVEL=0' 2>&1)
  grep -qE 'Cipher is [A-Z]' <<<"$r" && mal "acepta $v (obsoleto)" || bien "rechaza $v"
done

echo "== Rutas privadas sin sesión =="
for p in /api/expedientes /api/usuarios /api/tesistas /api/asesores /api/v1/solicitudes; do
  c=$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 "$SITIO$p")
  [ "$c" = 401 ] && bien "$p -> 401" || mal "$p -> $c (se esperaba 401)"
done

if [ -n "${APP_DIRECTA:-}" ]; then
  echo "== Acceso directo a la aplicación =="
  c=$(curl -s -o /dev/null -w '%{http_code}' --max-time 8 "$APP_DIRECTA/api/health")
  [ "$c" = 000 ] && bien "$APP_DIRECTA no responde (cerrado, o este equipo no llega a esa red)" || mal "$APP_DIRECTA responde ($c): se puede saltar el proxy"
fi
echo; echo "RESULTADO: $FALLOS fallo(s)."
[ "$FALLOS" = 0 ]
