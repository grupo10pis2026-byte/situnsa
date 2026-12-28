#!/usr/bin/env bash
# Lleva a las normas los formatos Word subidos por el área en producción.
# Ejecutar en el servidor, después de actualizar con desplegar.sh:
#   bash sanear-formatos.sh             # solo informa, no cambia nada
#   bash sanear-formatos.sh --aplicar   # respalda, pide confirmación y corrige
#   SI=1 bash sanear-formatos.sh --aplicar   # sin preguntar
# Al aplicar crea una versión nueva de cada formato y la activa; la anterior
# queda en Gestión de formatos (historial → Usar esta versión). Repetible.
set -euo pipefail

DIR="${DIR:-$HOME/situnsa}"
DC="docker compose --env-file $DIR/.env -f $DIR/deploy/docker-compose.prod.yml"
SCRIPT=apps/api/dist/scripts/sanear-formatos.js
# -u node: escribe archivos, y deben ser del mismo usuario que la API.
cd "$DIR"

MODO="${1:-}"
case "$MODO" in ""|--aplicar) ;; *) echo "Uso: bash sanear-formatos.sh [--aplicar]"; exit 2 ;; esac

$DC exec -T web test -f "$SCRIPT" ||
  { echo "ABORTADO: esta versión desplegada no trae el saneador. Actualizar antes con desplegar.sh." >&2; exit 1; }

echo "== Informe (no cambia nada) =="
estado=0
$DC exec -T -u node web node "$SCRIPT" || estado=$?
case "$estado" in
  0) echo "Nada que corregir."; exit 0 ;;
  3) ;; # hay formatos por sanear
  1) echo "AVISO: hay formatos con error; los demás se pueden corregir." ;;
  *) echo "ABORTADO: no se pudo leer la base (código $estado)." >&2; exit "$estado" ;;
esac
[ "$MODO" = "--aplicar" ] || { echo "Para corregirlos: bash $0 --aplicar"; exit 0; }

if [ "${SI:-0}" != "1" ]; then
  read -rp "¿Respaldar y aplicar estas correcciones? (escribir SI): " r
  [ "$r" = "SI" ] || { echo "Cancelado. No se cambió nada."; exit 1; }
fi

echo "== Respaldo previo (base y documentos) =="
$DC --profile backup run --rm backup /bin/sh /opt/backup/respaldo.sh ||
  { echo "ABORTADO: falló el respaldo; no se cambió nada." >&2; exit 1; }

echo "== Aplicando =="
aplicado=0
$DC exec -T -u node web node "$SCRIPT" --aplicar || aplicado=$?

echo "== Comprobación =="
final=0
$DC exec -T -u node web node "$SCRIPT" || final=$?
[ "$aplicado" = 0 ] && [ "$final" = 0 ] && { echo "Listo: todos los formatos subidos cumplen las normas."; exit 0; }
echo "ATENCIÓN: quedan formatos por revisar (ver arriba)." >&2
exit 1
