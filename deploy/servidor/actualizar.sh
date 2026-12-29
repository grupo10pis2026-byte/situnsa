#!/usr/bin/env bash
# Actualiza SITUNSA en el servidor a la última versión de la rama.
# Guía: docs/04-operations/despliegue-ubuntu.md, §8.1
#
#   bash ~/situnsa/deploy/servidor/actualizar.sh          # actualiza (pide confirmación)
#   bash ~/situnsa/deploy/servidor/actualizar.sh --ver    # solo dice qué hay de nuevo
#   SI=1 bash ~/situnsa/deploy/servidor/actualizar.sh     # sin preguntar
#
# Qué hace: guarda los cambios hechos a mano en el código, descarga la versión
# nueva, la compila, respalda la base y los documentos, reinicia y comprueba.
# Mientras compila y respalda, el sistema sigue atendiendo. Si la compilación o
# el respaldo fallan, el código vuelve a la versión anterior y el servicio no se
# toca. No cambia ningún valor del .env: solo agrega los que falten.
#
# Variables opcionales:
#   DIR          código desplegado (~/situnsa)
#   RAMA         rama que se despliega (demo)
#   TRUST_PROXY  proxies de confianza, solo si el .env aún no los tiene
#   FORZAR=1     vuelve a compilar aunque no haya una versión nueva
set -euo pipefail

# La descarga cambia este mismo archivo: se ejecuta una copia.
if [ -z "${_SITUNSA_COPIA:-}" ]; then
  copia=$(mktemp)
  cp "$0" "$copia"
  _SITUNSA_COPIA="$copia" exec bash "$copia" "$@"
fi

DIR="${DIR:-$HOME/situnsa}"
RAMA="${RAMA:-demo}"
ENVF="$DIR/.env"
REGISTRO="$HOME/situnsa-despliegues.log"
DC=(docker compose --env-file "$ENVF" -f "$DIR/deploy/docker-compose.prod.yml" --profile backup)
SELLO_LOCAL=$(date +%Y%m%d-%H%M%S)
FASE=inicio
ANTERIOR=""

paso() { echo; echo "== $* =="; }
fallar() { echo "ABORTADO: $*" >&2; exit 1; }
leer_env() { grep "^$1=" "$ENVF" | tail -1 | cut -d= -f2- || true; }

# Hasta el reinicio, salir por un error o con Ctrl+C deja el código como estaba.
al_salir() {
  local codigo=$?
  rm -f "$_SITUNSA_COPIA"
  if [ "$codigo" != 0 ] && [ "$FASE" = preparando ]; then
    if git -C "$DIR" reset --quiet --keep "$ANTERIOR"; then
      echo "No se actualizó: el código volvió a la versión anterior y el sistema sigue funcionando." >&2
    else
      echo "No se actualizó y el código quedó a medias. Ejecutar: git -C $DIR reset --keep $ANTERIOR" >&2
    fi
  fi
}
trap al_salir EXIT
trap 'exit 130' INT TERM

SOLO_VER=no
case "${1:-}" in
  "") ;;
  --ver) SOLO_VER=si ;;
  *) echo "Uso: bash actualizar.sh [--ver]"; exit 2 ;;
esac

# ---------------------------------------------------------------------------
paso "1/7  Comprobaciones"
for c in git curl docker flock; do command -v "$c" >/dev/null || fallar "falta '$c'."; done
[ -d "$DIR/.git" ] || fallar "no hay una instalación en $DIR (indicar DIR=<carpeta>, o instalar con desplegar.sh)."
[ -f "$ENVF" ] || fallar "falta $ENVF: sin él no se conoce la clave de la base de datos."
docker info >/dev/null 2>&1 || fallar "docker no responde para $(whoami): ¿está en el grupo docker?"
docker compose version >/dev/null 2>&1 || fallar "falta Docker Compose v2."
cd "$DIR"
exec 9>"$(git rev-parse --absolute-git-dir)/situnsa-actualizar.lock"
flock -n 9 || fallar "ya hay una actualización en marcha."
actual=$(git symbolic-ref --quiet --short HEAD || echo "ninguna")
[ "$actual" = "$RAMA" ] || fallar "el código está en la rama '$actual', no en '$RAMA' (indicar RAMA=$actual o cambiar de rama)."
[ -n "$("${DC[@]}" ps -q postgres)" ] || fallar "la base de datos no está en marcha: ${DC[*]} up -d"
echo "Correcto."

# ---------------------------------------------------------------------------
paso "2/7  Versión nueva"
git fetch --quiet origin "+refs/heads/$RAMA:refs/remotes/origin/$RAMA" || fallar "no se pudo consultar el repositorio (¿hay salida a internet?)."
OBJETIVO=$(git rev-parse "origin/$RAMA")
ANTERIOR=$(git rev-parse HEAD)
# Un reinicio que no terminó bien deja aquí «<última versión buena> <su respaldo>»:
# hay que repetir la actualización y, si se vuelve atrás, usar esos datos.
PENDIENTE="$(git rev-parse --absolute-git-dir)/situnsa-pendiente"
git merge-base --is-ancestor "$ANTERIOR" "$OBJETIVO" ||
  fallar "el servidor tiene commits que no están en origin/$RAMA; hay que revisarlos antes: git log origin/$RAMA..HEAD"
if [ "$ANTERIOR" = "$OBJETIVO" ]; then
  if [ ! -f "$PENDIENTE" ] && [ "${FORZAR:-0}" != 1 ]; then
    echo "Ya está en la última versión ($(git log -1 --format='%h, %s'))."
    exit 0
  fi
  echo "El código ya es el último; se vuelve a compilar y reiniciar."
else
  echo "Cambios que se instalarán:"
  git --no-pager log --format='  %h  %s' "$ANTERIOR..$OBJETIVO"
fi

MODIFICADOS=$(git status --porcelain --untracked-files=no)
if [ -n "$MODIFICADOS" ]; then
  echo
  echo "Archivos cambiados a mano en el servidor (se guardarán aparte y dejarán de aplicarse):"
  sed 's/^/  /' <<<"$MODIFICADOS"
fi
[ "$SOLO_VER" = no ] || exit 0

# Archivos sueltos del servidor que la versión nueva también trae.
choque=$(comm -12 <(git ls-files --others | sort) <(git diff --name-only --diff-filter=A "$ANTERIOR" "$OBJETIVO" | sort))
[ -z "$choque" ] || fallar "estos archivos del servidor chocan con la versión nueva; moverlos a otra carpeta y repetir:
$choque"

gb_libres() { df -BG --output=avail "$1" 2>/dev/null | tail -1 | tr -dc '0-9'; }
RAIZ_DOCKER=$(docker info --format '{{.DockerRootDir}}')
libres=$(gb_libres "$RAIZ_DOCKER" || true)
[ "${libres:-0}" -ge 5 ] || fallar "solo ${libres:-0} GB libres en $RAIZ_DOCKER; liberar espacio (docker system df)."
[ "$libres" -ge 10 ] || echo "AVISO: solo $libres GB libres en $RAIZ_DOCKER; la compilación puede quedarse sin espacio."

if [ "${SI:-0}" != 1 ]; then
  echo
  echo "La compilación tarda varios minutos; el sistema se corta uno o dos al reiniciar."
  read -rp "¿Actualizar ahora? (escribir SI): " r || r=""
  [ "$r" = SI ] || { echo "Cancelado. No se cambió nada."; exit 1; }
fi

# ---------------------------------------------------------------------------
paso "3/7  Código"
if [ -n "$MODIFICADOS" ]; then
  parche="$HOME/situnsa-cambios-$SELLO_LOCAL.patch"
  (umask 077 && git --no-pager diff --binary HEAD > "$parche")
  git stash push --quiet -m "cambios del servidor antes de actualizar ($SELLO_LOCAL)"
  echo "Cambios del servidor guardados en $parche (y en 'git stash list')."
fi
FASE=preparando
git merge --quiet --ff-only "$OBJETIVO"
echo "Código: $(git rev-parse --short "$ANTERIOR") -> $(git rev-parse --short HEAD)"

agregar() {
  grep -q "^$1=" "$ENVF" && return
  # Si el .env no termina en salto de línea, no pegar la variable a la última.
  [ -z "$(tail -c1 "$ENVF")" ] || echo >> "$ENVF"
  printf '%s=%s\n' "$1" "$2" >> "$ENVF"
  echo "Agregado al .env: $1=$2"
}
# Por HTTP la cookie de sesión no puede ser Secure: F5 cerraría la sesión.
case "$(leer_env PROD_APP_URL)" in https://*) segura=true ;; *) segura=false ;; esac
agregar COOKIE_SECURE "$segura"
agregar TRUST_PROXY "${TRUST_PROXY:-loopback}"

# ---------------------------------------------------------------------------
paso "4/7  Compilación (varios minutos; el sistema sigue atendiendo)"
"${DC[@]}" build web

# ¿Arranca un programa en la imagen nueva? Se prueba antes de tocar el servicio.
arranca() { "${DC[@]}" run --rm --no-deps -T --entrypoint /bin/true web </dev/null; }
if [ -z "$(leer_env NO_NEW_PRIVILEGES)" ]; then
  if NO_NEW_PRIVILEGES=true arranca >/dev/null 2>&1; then
    agregar NO_NEW_PRIVILEGES true
  else
    echo "Este Docker no admite no-new-privileges (ocurre con Docker por snap): se desactiva."
    agregar NO_NEW_PRIVILEGES false
  fi
fi
arranca || fallar "el contenedor web no puede arrancar con esta configuración (motivo arriba; si el .env tiene NO_NEW_PRIVILEGES=true, probar con false)."

# ---------------------------------------------------------------------------
paso "5/7  Respaldo de la base y los documentos"
# --no-deps: no recrear la base de datos todavía.
salida=$("${DC[@]}" run --rm --no-deps -T backup /bin/sh /opt/backup/respaldo.sh </dev/null)
echo "$salida"
RESPALDO=$(sed -n 's/^Respaldo \([0-9TZ]*\) listo.*/\1/p' <<<"$salida" | tail -1)
[ -n "$RESPALDO" ] || fallar "el respaldo no terminó bien."

# ---------------------------------------------------------------------------
paso "6/7  Reinicio (uno o dos minutos sin servicio)"
FASE=reiniciando
[ -s "$PENDIENTE" ] || echo "$ANTERIOR $RESPALDO" > "$PENDIENTE"
read -r BUENA RESPALDO_BUENA < "$PENDIENTE"

no_termino() {
  cat >&2 <<AVISO

ABORTADO: $1

Ver el motivo:   ${DC[*]} logs --tail=80 web
Reintentar:      bash $DIR/deploy/servidor/actualizar.sh
Volver a la versión anterior (se pierde lo registrado después del respaldo $RESPALDO_BUENA):
  cd $DIR && git reset --keep $(git rev-parse --short "$BUENA")
  ${DC[*]} build web
  ${DC[*]} stop web
  ${DC[*]} run --rm backup /bin/sh /opt/backup/restaurar.sh $RESPALDO_BUENA
  ${DC[*]} up -d
  rm -f $PENDIENTE
AVISO
  exit 1
}
"${DC[@]}" up -d || no_termino "no se pudieron iniciar los contenedores."

# ---------------------------------------------------------------------------
paso "7/7  Comprobación"
echo "Esperando a que el sistema responda (hasta 5 minutos)..."
codigo=000
for _ in $(seq 1 60); do
  # El puerto tarda en publicarse tras recrear el contenedor, y desaparece si
  # este se reinicia: se consulta en cada intento y su ausencia no es un error.
  puerto=$("${DC[@]}" port web 80 2>/dev/null | head -1 || true); puerto="${puerto##*:}"
  if [[ "$puerto" =~ ^[1-9][0-9]*$ ]]; then
    codigo=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "http://127.0.0.1:$puerto/api/health" || true)
    [ "$codigo" = 200 ] && break
  fi
  sleep 5
done
"${DC[@]}" ps
if [ "$codigo" != 200 ]; then
  "${DC[@]}" logs --tail=40 web || true
  no_termino "el sistema no responde (último código: $codigo)."
fi
echo "El sistema responde (HTTP 200)."

AUDITORIA=ok
"${DC[@]}" exec -T web node apps/api/dist/scripts/verificar-auditoria.js </dev/null || AUDITORIA=FALLA
printf '%s  rama=%s  commit=%s  anterior=%s  auditoria=%s  respaldo=%s\n' "$(date -Is)" "$RAMA" \
  "$(git rev-parse --short HEAD)" "$(git rev-parse --short "$BUENA")" "$AUDITORIA" "$RESPALDO" >> "$REGISTRO"
[ "$AUDITORIA" = ok ] || no_termino "la cadena de custodia no se pudo verificar: no abrir el sistema a los usuarios."
rm -f "$PENDIENTE"

[ "$(leer_env SEED_MODE)" = base ] ||
  echo "AVISO: SEED_MODE no es 'base': en cada arranque se crean las cuentas de prueba (guía §3.1)."
[ -z "$MODIFICADOS" ] ||
  echo "AVISO: los cambios hechos a mano en el servidor ya no se aplican. Están en $parche."
echo
echo "=== ACTUALIZADO: $(git log -1 --format='%h, %s') · respaldo $RESPALDO ==="
