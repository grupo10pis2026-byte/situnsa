# Funciones compartidas por los scripts de seguridad de SITUNSA.
# No se ejecuta solo: lo cargan los demás con `source`.
set -euo pipefail

DIR="${DIR:-$HOME/situnsa}"
ENVF="$DIR/.env"
GUARDADO="${GUARDADO:-$HOME/situnsa-seguridad}"
DC=(docker compose --env-file "$ENVF" -f "$DIR/deploy/docker-compose.prod.yml")

# Cuentas que crea la seed de prueba (packages/db/src/seed/demo.ts): DNI y correo.
# Se exige que coincidan los dos: un DNI así también podría ser de una persona real.
CUENTAS_DEMO="('00000001','angela@unsa.edu.pe'),('00000002','magnolia@unsa.edu.pe'),
('12345678','tesista.prueba@unsa.edu.pe'),('87654321','asesor.prueba@unsa.edu.pe'),
('11223344','maria.torres@unsa.edu.pe'),('22334455','carlos.quispe@unsa.edu.pe'),
('33445566','lucia.mamani@unsa.edu.pe'),('44556677','jorge.ramos@unsa.edu.pe')"

paso() { echo; echo "== $* =="; }
fallar() { echo "ABORTADO: $*" >&2; exit 1; }
bien()  { echo "  [ OK ]    $*"; }
aviso() { echo "  [AVISO]   $*"; AVISOS=$((${AVISOS:-0} + 1)); }
mal()   { echo "  [GRAVE]   $*"; GRAVES=$((${GRAVES:-0} + 1)); }

leer_env() { grep "^$1=" "$ENVF" 2>/dev/null | tail -1 | cut -d= -f2- || true; }

comprobar_entorno() {
  command -v docker >/dev/null || fallar "falta docker."
  [ -f "$ENVF" ] || fallar "no existe $ENVF (si el código está en otra carpeta: DIR=/ruta bash $0)."
  docker info >/dev/null 2>&1 || fallar "docker no responde para $(whoami): ¿está en el grupo docker?"
  [ -n "$("${DC[@]}" ps -q web)" ] && [ -n "$("${DC[@]}" ps -q postgres)" ] ||
    fallar "los contenedores web y postgres no están en marcha: ${DC[*]} ps"
}

# Consulta por la entrada estándar; las opciones extra pasan a psql.
sql() {
  "${DC[@]}" exec -T postgres sh -c \
    'exec psql -X -q -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 "$@"' _ "$@"
}

confirmar() {
  local r
  read -rp "$1 (escribir SI): " r || r=""
  [ "$r" = SI ] || { echo "Cancelado. No se cambió nada."; exit 1; }
}

respaldar() {
  local salida sello
  salida=$("${DC[@]}" --profile backup run --rm --no-deps -T backup /bin/sh /opt/backup/respaldo.sh </dev/null) ||
    fallar "el respaldo falló; no se cambió nada."
  sello=$(sed -n 's/^Respaldo \([0-9TZ]*\) listo.*/\1/p' <<<"$salida" | tail -1)
  [ -n "$sello" ] || fallar "el respaldo no terminó bien; no se cambió nada."
  echo "Respaldo de la base y los documentos: $sello"
}

url_salud() {
  local p
  p=$("${DC[@]}" port web 80 | head -1)
  echo "http://127.0.0.1:${p##*:}/api/health"
}

esperar_salud() {
  local url
  for _ in $(seq 1 60); do
    # El puerto puede tardar en publicarse tras recrear el contenedor.
    url=$(url_salud 2>/dev/null || true)
    [ "$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "$url" || true)" = 200 ] && return 0
    sleep 5
  done
  return 1
}
