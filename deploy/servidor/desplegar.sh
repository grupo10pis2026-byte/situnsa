#!/usr/bin/env bash
# Despliegue de SITUNSA en un servidor Ubuntu con Docker.
# Guía: docs/04-operations/despliegue-ubuntu.md
#
# Primer despliegue (datos reales):
#   SEED_MODE=base URL_PUBLICA=http://<ip-o-dominio> bash desplegar.sh
#   bash ~/situnsa/deploy/servidor/crear-cuenta.sh          # administrador
# Actualizar a la última versión de la rama:
#   bash desplegar.sh
#
# Variables (las dadas aquí se guardan en ~/situnsa/.env; si no se dan, se
# conserva lo que ya tenga el .env y, si no hay nada, el valor por defecto):
#   SEED_MODE        base (datos reales, sin usuarios) | demo (presentaciones)
#   DEMO_PASSWORD    solo con demo: 12+ caracteres [A-Za-z0-9._-]
#   URL_PUBLICA      URL con la que entran los usuarios (enlaces de los correos)
#                    por defecto http://<IP del servidor>
#   PUERTO           puerto publicado: 80 | 8081 | 127.0.0.1:8081 (tras un proxy local)
#   TRUST_PROXY      proxies de confianza (ver guía); por defecto loopback
#   COOKIE_SECURE    true|false; por defecto según URL_PUBLICA (https → true)
#   BLOQUEO_CUENTA   1 = bloquea 15 min tras 5 intentos fallidos; 0 = apagado
#                    (por defecto 0 en la entrega inicial)
#   RAMA / COMMIT    qué desplegar (rama demo por defecto)
#   DIR / DATOS      código (~/situnsa) y datos (~/situnsa-datos)
#   SERVICIOS_VIGILADOS  servicios ajenos que deben seguir activos (servidor compartido)
#
# Idempotente: actualiza su propio contenedor; aborta si el puerto lo ocupa
# otra cosa. Nunca borra datos ni rota secretos.
set -euo pipefail

# El paso 2 cambia el código del repositorio: si este script vive dentro de él,
# se ejecuta una copia para que el checkout no lo modifique a mitad de lectura.
if [ -z "${_SITUNSA_COPIA:-}" ]; then
  copia=$(mktemp)
  cp "$0" "$copia"
  _SITUNSA_COPIA="$copia" exec bash "$copia" "$@"
fi
trap 'rm -f "$_SITUNSA_COPIA"' EXIT

REPO="${REPO:-https://github.com/grupo10pis2026-byte/situnsa.git}"
RAMA="${RAMA:-demo}"
COMMIT="${COMMIT:-}"
DIR="${DIR:-$HOME/situnsa}"
DATOS="${DATOS:-$HOME/situnsa-datos}"
SERVICIOS_VIGILADOS="${SERVICIOS_VIGILADOS:-}"
REGISTRO="$HOME/situnsa-despliegues.log"
PROYECTO_VIEJO="deploy"              # stack anterior a la rama demo (si existe)
CONTENEDOR_WEB="grupo10-local-web-1" # nombre que produce deploy/docker-compose.prod.yml
ENVF="$DIR/.env"
DC="docker compose --env-file $ENVF -f $DIR/deploy/docker-compose.prod.yml"

paso() { echo; echo "===================== $* ====================="; }
fallar() { echo "ABORTADO: $*" >&2; exit 1; }
leer_env() { [ -f "$ENVF" ] && grep "^$1=" "$ENVF" | tail -1 | cut -d= -f2- || true; }
servicios() {
  for s in $SERVICIOS_VIGILADOS; do printf '  %-22s %s\n' "$s" "$(systemctl is-active "$s" || true)"; done
}

# ---------------------------------------------------------------------------
paso "0/8  COMPROBACIONES PREVIAS"
for c in git curl ss; do command -v "$c" >/dev/null || fallar "falta '$c' (sudo apt-get install -y git curl iproute2)."; done
if ! command -v docker >/dev/null; then
  fallar "Docker no está instalado. En Ubuntu: sudo apt-get install -y docker.io docker-compose-v2 && sudo usermod -aG docker $(whoami), cerrar sesión y volver a entrar (guía §2)."
fi
docker info >/dev/null 2>&1 || fallar "docker no responde para $(whoami): ¿está en el grupo docker? (guía §2)."
docker compose version >/dev/null 2>&1 || fallar "falta Docker Compose v2 (sudo apt-get install -y docker-compose-v2)."
# Imágenes y caché de compilación van al directorio de Docker; los datos, a $HOME.
gb_libres() { df -BG --output=avail "$1" 2>/dev/null | tail -1 | tr -dc '0-9'; }
RAIZ_DOCKER=$(docker info --format '{{.DockerRootDir}}')
libre_docker=$(gb_libres "$RAIZ_DOCKER"); libre_docker=${libre_docker:-0}
libre_home=$(gb_libres "$HOME"); libre_home=${libre_home:-0}
[ "$libre_docker" -ge 10 ] || fallar "solo ${libre_docker} GB libres para Docker ($RAIZ_DOCKER); la compilación necesita >= 10 GB."
[ "$libre_home" -ge 2 ] || fallar "solo ${libre_home} GB libres en $HOME para datos y respaldos; se necesitan >= 2 GB."
echo "Docker $(docker info --format '{{.ServerVersion}}') · Compose $(docker compose version --short)"
echo "Libre: ${libre_docker} GB para Docker · ${libre_home} GB en $HOME (datos)"
[ -n "$SERVICIOS_VIGILADOS" ] && { echo "Servicios vigilados (deben seguir 'active' al final):"; servicios; }

PUERTO="${PUERTO:-$(leer_env PROD_PORT)}"
PUERTO="${PUERTO:-80}"
PUERTO_NUM="${PUERTO##*:}"
[[ "$PUERTO_NUM" =~ ^[0-9]+$ ]] || fallar "PUERTO inválido: '$PUERTO' (80, 8081 o 127.0.0.1:8081)."
URL_PUBLICA="${URL_PUBLICA:-$(leer_env PROD_APP_URL)}"
if [ -z "$URL_PUBLICA" ]; then
  # IP con la que el servidor sale a la red (iproute2); si no, la primera de hostname -I.
  ip_srv=$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for (i = 1; i < NF; i++) if ($i == "src") print $(i + 1)}' || true)
  [ -n "$ip_srv" ] || ip_srv=$(hostname -I 2>/dev/null | awk '{print $1}' || true)
  [ -n "$ip_srv" ] || fallar "no se pudo averiguar la IP del servidor: indicar URL_PUBLICA=http://<ip-o-dominio>."
  URL_PUBLICA="http://${ip_srv}$([ "$PUERTO_NUM" = 80 ] || echo ":$PUERTO_NUM")"
fi
URL_PUBLICA="${URL_PUBLICA%/}"
case "$URL_PUBLICA" in http://*|https://*) ;; *) fallar "URL_PUBLICA debe empezar por http:// o https://" ;; esac

# ---------------------------------------------------------------------------
paso "1/8  STACK ANTERIOR (proyecto '$PROYECTO_VIEJO')"
if [ -n "$(docker ps -aq --filter "label=com.docker.compose.project=$PROYECTO_VIEJO")" ]; then
  [ "${RETIRAR_ANTERIOR:-no}" = "si" ] ||
    fallar "hay un despliegue anterior (proyecto '$PROYECTO_VIEJO'). Reejecutar con RETIRAR_ANTERIOR=si (se respalda antes de retirarlo)."
  SELLO=$(date -u +%Y%m%dT%H%M%SZ)
  DEST="$DATOS/respaldo-stack-anterior"
  mkdir -p "$DEST"; chmod 700 "$DEST"
  echo "Respaldando el stack anterior en $DEST..."
  if docker ps -q --filter name=^deploy-postgres-1$ | grep -q .; then
    docker exec deploy-postgres-1 sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' \
      > "$DEST/situnsa-db-$SELLO.dump"
    echo "  BD: $(du -h "$DEST/situnsa-db-$SELLO.dump" | cut -f1)"
  fi
  if docker volume inspect deploy_docs-prod >/dev/null 2>&1; then
    docker run --rm -v deploy_docs-prod:/docs:ro postgres:16-alpine tar -czf - -C /docs . \
      > "$DEST/situnsa-docs-$SELLO.tar.gz"
    echo "  Documentos: $(du -h "$DEST/situnsa-docs-$SELLO.tar.gz" | cut -f1)"
  fi
  [ -d "$DIR/deploy/backups" ] && cp -a "$DIR/deploy/backups/." "$DEST/" && echo "  Copiados los respaldos diarios anteriores."
  (cd "$DEST" && sha256sum situnsa-* > "SHA256SUMS-$SELLO" 2>/dev/null || true)
  chmod 600 "$DEST"/* 2>/dev/null || true
  echo "Retirando los contenedores del proyecto '$PROYECTO_VIEJO' (sus volúmenes NO se tocan)..."
  docker ps -aq --filter "label=com.docker.compose.project=$PROYECTO_VIEJO" | xargs -r docker rm -f
  docker network rm "${PROYECTO_VIEJO}_default" >/dev/null 2>&1 || true
else
  echo "No hay stack anterior."
fi

# ---------------------------------------------------------------------------
paso "2/8  REPOSITORIO (rama $RAMA)"
if [ -d "$DIR/.git" ]; then
  git -C "$DIR" fetch --quiet origin
else
  git clone --quiet "$REPO" "$DIR"
fi
cd "$DIR"
OBJETIVO="${COMMIT:-origin/$RAMA}"
git rev-parse --verify --quiet "$OBJETIVO^{commit}" >/dev/null || fallar "no existe '$OBJETIVO' en el remoto."
ANTERIOR=$(git rev-parse --short HEAD 2>/dev/null || echo ninguno)
git checkout --quiet -f -B "$RAMA" "$OBJETIVO"
DESPLEGADO=$(git rev-parse --short HEAD)
echo "Código: $ANTERIOR -> $DESPLEGADO ($(git log -1 --format=%s | cut -c1-70))"

# ---------------------------------------------------------------------------
paso "3/8  PUERTO $PUERTO"
if ss -tuln | grep -qE "[:.]$PUERTO_NUM\s"; then
  ocupante=$(docker ps --filter "publish=$PUERTO_NUM" --format '{{.Names}}')
  [ "$ocupante" = "$CONTENEDOR_WEB" ] ||
    fallar "el puerto $PUERTO_NUM lo ocupa '${ocupante:-un proceso fuera de Docker}'. Elegir otro: PUERTO=8081."
  echo "Ocupado por nuestro propio $CONTENEDOR_WEB: se actualizará en su lugar."
else
  echo "Puerto $PUERTO_NUM libre."
fi

# ---------------------------------------------------------------------------
paso "4/8  VARIABLES ($ENVF)"
umask 077
[ -f "$ENVF" ] || : > "$ENVF"
chmod 600 "$ENVF"
asegurar() { grep -q "^$1=" "$ENVF" || { printf '%s=%s\n' "$1" "$2" >> "$ENVF"; echo "  + $1"; }; }
fijar() { sed -i "/^$1=/d" "$ENVF"; printf '%s=%s\n' "$1" "$2" >> "$ENVF"; }
aleatorio() { head -c 64 /dev/urandom | base64 | tr -d '\n=+/' | cut -c1-"$1"; }

if [ -n "${SEED_MODE:-}" ]; then
  case "$SEED_MODE" in demo|base) ;; *) fallar "SEED_MODE debe ser 'demo' o 'base'." ;; esac
  fijar SEED_MODE "$SEED_MODE"
fi
grep -q '^SEED_MODE=' "$ENVF" || fallar "falta decidir SEED_MODE=base (datos reales) o SEED_MODE=demo (guía §3)."
if [ -n "${DEMO_PASSWORD:-}" ]; then
  # Solo caracteres que Compose no interpreta en el .env ($ expande, # comenta).
  [[ "$DEMO_PASSWORD" =~ ^[A-Za-z0-9._-]{12,}$ ]] ||
    fallar "DEMO_PASSWORD debe tener 12 o más caracteres de [A-Za-z0-9._-]."
  fijar DEMO_PASSWORD "$DEMO_PASSWORD"
fi
if grep -q '^SEED_MODE=demo$' "$ENVF"; then
  # La seed demo reescribe en cada arranque la clave de sus cuentas (00000001 =
  # administradora) con DEMO_PASSWORD, que por defecto es "x".
  clave_demo=$(leer_env DEMO_PASSWORD)
  [ "${#clave_demo}" -ge 12 ] ||
    fallar "SEED_MODE=demo con DEMO_PASSWORD vacía o corta: cualquiera entraría como administrador. Reejecutar con DEMO_PASSWORD='<12+ caracteres>'."
else
  grep -q '^DEMO_PASSWORD=' "$ENVF" && { sed -i '/^DEMO_PASSWORD=/d' "$ENVF"; echo "  - DEMO_PASSWORD (no se usa con SEED_MODE=base)"; }
fi

# Secretos: se generan solo si faltan (nunca se rotan en silencio).
asegurar JWT_SECRET "$(aleatorio 48)"
asegurar POSTGRES_PASSWORD "$(aleatorio 24)"
fijar PROD_PORT "$PUERTO"
fijar PROD_APP_URL "$URL_PUBLICA"
# Sobre HTTP la cookie de sesión no puede ser Secure (F5 cerraría la sesión).
case "$URL_PUBLICA" in https://*) segura=true ;; *) segura=false ;; esac
fijar COOKIE_SECURE "${COOKIE_SECURE:-$segura}"
if [ -n "${TRUST_PROXY:-}" ]; then fijar TRUST_PROXY "$TRUST_PROXY"; else asegurar TRUST_PROXY "${TRUST_PROXY_DEFECTO:-loopback}"; fi
if [ -n "${BLOQUEO_CUENTA:-}" ]; then
  case "$BLOQUEO_CUENTA" in 0|1) ;; *) fallar "BLOQUEO_CUENTA debe ser 0 o 1." ;; esac
  fijar BLOQUEO_CUENTA "$BLOQUEO_CUENTA"
else
  asegurar BLOQUEO_CUENTA 0
fi
asegurar POSTGRES_USER pis
asegurar POSTGRES_DB pis_titulacion
asegurar DOCKER_VOLUMES_PATH "$DATOS"
asegurar DOCS_ENTREGA stream
asegurar ANALISIS_DOCUMENTAL_ENABLED 1
asegurar PDF_EXTRACTOR_MODE direct
asegurar GEMINI_REVISION_ENABLED 0
asegurar GOOGLE_CLIENT_ID ""
asegurar GOOGLE_DOMINIO unsa.edu.pe
asegurar SMTP_HOST ""
asegurar SMTP_PORT 587
asegurar SMTP_SECURE false
asegurar MAIL_FROM no-reply@fips.unsa.edu.pe
asegurar BACKUP_RETENCION_DIAS 30
echo "Resumen (secretos ocultos):"
grep -vE '^(JWT_SECRET|POSTGRES_PASSWORD|SMTP_PASS|DEMO_PASSWORD|GEMINI_API_KEY)=' "$ENVF" | sort | sed 's/^/  /'

# ---------------------------------------------------------------------------
paso "5/8  DIRECTORIOS DE DATOS ($DATOS)"
mkdir -p "$DATOS/postgres-local" "$DATOS/documentos" "$DATOS/sandbox/queue" "$DATOS/backups"
chmod 700 "$DATOS/backups"
# Docker por snap solo monta rutas dentro de $HOME y no ocultas: comprobarlo.
docker run --rm -v "$DATOS/documentos:/t" postgres:16-alpine \
  sh -c 'touch /t/.prueba-montaje && rm /t/.prueba-montaje' ||
  fallar "Docker no puede escribir en $DATOS (con Docker por snap, usar una ruta dentro de $HOME)."
echo "Montaje verificado."

# ---------------------------------------------------------------------------
paso "6/8  BUILD + UP"
echo "Tarda varios minutos (compila la aplicación y descarga Gotenberg). No cierres la terminal."
$DC up -d --build --remove-orphans

# ---------------------------------------------------------------------------
paso "7/8  VERIFICACIÓN"
echo "Esperando a la API (migraciones + seed en el primer arranque)..."
code=000
for i in $(seq 1 60); do
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "http://127.0.0.1:$PUERTO_NUM/api/health" || true)
  [ "$code" = "200" ] && { echo "HEALTH OK (HTTP 200) tras ${i} intento(s)"; break; }
  sleep 5
done
$DC ps
[ "$code" = "200" ] || fallar "la API no responde (último código $code). Revisar: $DC logs --tail=80 web"

echo
echo "Cadena de custodia (verificar-auditoria):"
if $DC exec -T web node apps/api/dist/scripts/verificar-auditoria.js; then
  AUDIT=ok
else
  AUDIT=FALLA
  echo "AVISO: verificar-auditoria terminó con error. No abrir el sistema a usuarios hasta resolverlo."
fi

echo
echo "Estado de los datos:"
psql_app() { $DC exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tA -c "$1"' _ "$1"; }
DEMO=$(psql_app "SELECT (SELECT count(*) FROM usuarios WHERE dni IN ('00000001','00000002','12345678','87654321','11223344','22334455','33445566','44556677','99990001')) + (SELECT count(*) FROM expedientes WHERE codigo IN ('SET004','SET005','SET007','SET008'))" | tr -dc '0-9')
CON_CLAVE=$(psql_app "SELECT count(*) FROM usuarios WHERE activo AND password_hash IS NOT NULL" | tr -dc '0-9')
echo "  registros de prueba (seed demo): ${DEMO:-?} · usuarios activos con clave: ${CON_CLAVE:-?}"
if grep -q '^SEED_MODE=base$' "$ENVF"; then
  if [ "${DEMO:-1}" != "0" ]; then
    echo "AVISO: SEED_MODE=base pero la base contiene datos de prueba (usuarios demo o SET00x)."
    echo "       No abrir a usuarios: empezar con una base limpia (guía §8.4)."
  fi
  [ "${CON_CLAVE:-0}" = "0" ] &&
    echo "SIGUIENTE PASO: no hay ningún usuario con clave. Crear el administrador: bash $DIR/deploy/servidor/crear-cuenta.sh"
  grep -q '^SMTP_HOST=.\+' "$ENVF" ||
    echo "AVISO: sin SMTP_HOST. Tesistas y asesores reciben su clave SOLO por correo: hasta configurarlo (guía §5) solo entran las cuentas creadas con crear-cuenta.sh."
fi

# ---------------------------------------------------------------------------
paso "8/8  RESPALDO DIARIO"
$DC --profile backup up -d backup
sleep 3
$DC --profile backup logs --tail=3 backup || true
[ -n "$SERVICIOS_VIGILADOS" ] && { echo; echo "Servicios vigilados:"; servicios; }

printf '%s  rama=%s  commit=%s  anterior=%s  auditoria=%s  seed=%s  datos_demo=%s\n' \
  "$(date -Is)" "$RAMA" "$DESPLEGADO" "$ANTERIOR" "$AUDIT" "$(leer_env SEED_MODE)" "${DEMO:-?}" >> "$REGISTRO"
echo
echo "=== DESPLIEGUE TERMINADO: $DESPLEGADO -> $URL_PUBLICA/  (registro en $REGISTRO) ==="
