#!/usr/bin/env bash
# Deja entrar al puerto publicado de SITUNSA solo a los proxies de entrada.
# `ufw` no sirve para esto: Docker publica sus puertos por encima de ufw.
#   bash 04-cerrar-puerto.sh                                   # muestra quién se conecta hoy
#   PROXIES=<ip del proxy> sudo -E bash 04-cerrar-puerto.sh --aplicar
#   sudo bash 04-cerrar-puerto.sh --quitar                     # deshace todo
# Solo afecta a ese puerto: no toca ningún otro servicio del servidor.
# Comprueba el sitio con la PROD_APP_URL del .env; para usar otra: SITIO=<url>.
if [ -n "${SUDO_USER:-}" ] && [ -z "${DIR:-}" ]; then DIR="$(getent passwd "$SUDO_USER" | cut -d: -f6)/situnsa"; fi
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"
REGLA=/usr/local/sbin/situnsa-puerto
UNIDAD=/etc/systemd/system/situnsa-puerto.service
SITIO="${SITIO:-$(leer_env PROD_APP_URL)}"; SITIO="${SITIO%/}"

quitar() {
  systemctl disable --now situnsa-puerto >/dev/null 2>&1 || true
  if [ -x "$REGLA" ]; then "$REGLA" quitar; fi
  rm -f "$REGLA" "$UNIDAD"; systemctl daemon-reload
}
es_root() { [ "$(id -u)" = 0 ] || fallar "esta opción necesita sudo."; }

case "${1:-}" in
  --quitar) es_root; quitar; echo "Restricción retirada."; exit 0 ;;
  ""|--aplicar) ;;
  *) echo "Uso: bash 04-cerrar-puerto.sh [--aplicar|--quitar]"; exit 2 ;;
esac
comprobar_entorno
publicado=$("${DC[@]}" port web 80 | head -1); PUERTO="${publicado##*:}"
[[ "$PUERTO" =~ ^[0-9]+$ ]] || fallar "no se pudo averiguar el puerto publicado."
case "$publicado" in 127.0.0.1:*) echo "El puerto $PUERTO ya escucha solo en local: no hace falta."; exit 0 ;; esac

paso "Quién se ha conectado al puerto $PUERTO (registro del Nginx interno)"
# 127.0.0.1 = control de salud; 172.x = este mismo servidor a través de Docker.
VISTAS=$("${DC[@]}" exec -T web sh -c 'cat /var/log/nginx/access.log 2>/dev/null' </dev/null | awk '{print $1}' | sort | uniq -c | sort -rn | head -20)
echo "${VISTAS:-  (sin registros)}"
echo "TRUST_PROXY actual: $(leer_env TRUST_PROXY)"

if [ "${1:-}" != --aplicar ]; then
  echo
  echo "Solo consulta: no se cambió nada. La IP con más conexiones que no sea 127.0.0.1"
  echo "ni 172.x debería ser el proxy. Para aplicar:"
  echo "  PROXIES=<ip>[,<ip>] sudo -E bash 04-cerrar-puerto.sh --aplicar"
  exit 0
fi
es_root
[ -n "$SITIO" ] || fallar "indicar SITIO=<url pública del sistema>."
IFS=, read -ra LISTA <<<"${PROXIES:-}"
[ "${#LISTA[@]}" -gt 0 ] || fallar "indicar PROXIES=<ip del proxy>."
for ip in "${LISTA[@]}"; do [[ "$ip" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]] || fallar "IP inválida: '$ip'."; done
systemctl is-active --quiet situnsa-puerto && fallar "ya está aplicado. Para cambiar las IP: --quitar y repetir."

# Docker puede usar iptables «nft» o «legacy»: hay que usar el mismo que él.
IPT=""
for c in iptables iptables-nft iptables-legacy; do
  if command -v "$c" >/dev/null && "$c" -S DOCKER-USER >/dev/null 2>&1; then IPT=$(command -v "$c"); break; fi
done
[ -n "$IPT" ] || fallar "no existe la cadena DOCKER-USER: ¿Docker gestiona iptables en este servidor?"
antes=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "$SITIO/api/health" || true)
echo "Antes: $SITIO/api/health -> $antes"
[ "$antes" = 200 ] || fallar "desde este servidor no se puede comprobar $SITIO; sin esa comprobación no se aplica (otra dirección: SITIO=http://<ip del proxy>)."

paso "Aplicar: solo ${LISTA[*]} -> puerto $PUERTO"
cat > "$REGLA" <<REGLA_EOF
#!/bin/sh
# Generado por 04-cerrar-puerto.sh. Uso: situnsa-puerto poner|quitar
C=SITUNSA-PUERTO
quitar() {
  while $IPT -D DOCKER-USER -p tcp -m conntrack --ctorigdstport $PUERTO --ctdir ORIGINAL -j \$C 2>/dev/null; do :; done
  $IPT -F \$C 2>/dev/null; $IPT -X \$C 2>/dev/null
  while ip6tables -D INPUT ! -i lo -p tcp --dport $PUERTO -j DROP 2>/dev/null; do :; done
  return 0
}
poner() {
  n=0
  until $IPT -S DOCKER-USER >/dev/null 2>&1; do n=\$((n + 1)); [ \$n -lt 60 ] || exit 1; sleep 2; done
  quitar
  $IPT -N \$C || exit 1
$(for ip in "${LISTA[@]}"; do echo "  $IPT -A \$C -s $ip -j RETURN || exit 1"; done)
  # Redes de Docker de este mismo servidor.
  $IPT -A \$C -i docker0 -j RETURN || exit 1
  $IPT -A \$C -i br-+ -j RETURN || exit 1
  $IPT -A \$C -j DROP || exit 1
  $IPT -I DOCKER-USER -p tcp -m conntrack --ctorigdstport $PUERTO --ctdir ORIGINAL -j \$C || exit 1
  # Por IPv6 Docker usa un proxy propio, que pasa por INPUT.
  ip6tables -I INPUT ! -i lo -p tcp --dport $PUERTO -j DROP 2>/dev/null || true
}
case "\$1" in poner) poner ;; quitar) quitar ;; *) echo "Uso: \$0 poner|quitar"; exit 2 ;; esac
REGLA_EOF
chmod 755 "$REGLA"
cat > "$UNIDAD" <<UNIDAD_EOF
[Unit]
Description=SITUNSA: restringe el puerto $PUERTO a los proxies de entrada
After=network-online.target docker.service snap.docker.dockerd.service
[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=$REGLA poner
ExecStop=$REGLA quitar
[Install]
WantedBy=multi-user.target
UNIDAD_EOF
systemctl daemon-reload
if ! systemctl enable --now situnsa-puerto; then quitar; fallar "no se pudo aplicar la regla; se retiró."; fi
sleep 2
ok=si
for _ in 1 2 3; do
  c=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "$SITIO/api/health" || true)
  echo "Después: $SITIO/api/health -> $c"
  [ "$c" = 200 ] || ok=no
done
if [ "$ok" != si ]; then
  quitar
  fallar "el sitio dejó de responder: la regla se retiró. Falta alguna IP en PROXIES."
fi
echo "LISTO. Comprobar desde otro equipo de la red que http://<ip de este servidor>:$PUERTO ya no abre."
