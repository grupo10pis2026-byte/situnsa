#!/usr/bin/env bash
# Desactiva las cuentas de prueba que crea la seed demo. No borra nada: el
# historial y la cadena de custodia conservan a sus autores.
#   bash 03-cuentas-demo.sh             # las lista y dice si se puede
#   bash 03-cuentas-demo.sh --aplicar   # las desactiva (respalda antes)
#   SOLO=12345678,87654321 bash 03-cuentas-demo.sh --aplicar   # solo algunas
#
# Si alguna persona entra con una de estas cuentas, coordinar antes y crearle la
# suya con su DNI real justo después:  bash ~/situnsa/deploy/servidor/crear-cuenta.sh
# Al desactivarlas se libera el correo para poder usarlo en la cuenta nueva.
source "$(dirname "${BASH_SOURCE[0]}")/comun.sh"
APLICAR=no
case "${1:-}" in "") ;; --aplicar) APLICAR=si ;; *) echo "Uso: bash 03-cuentas-demo.sh [--aplicar]"; exit 2 ;; esac
comprobar_entorno
FILTRO=""
if [ -n "${SOLO:-}" ]; then
  [[ "$SOLO" =~ ^[0-9]{8}(,[0-9]{8})*$ ]] || fallar "SOLO debe ser una lista de DNI separados por comas."
  FILTRO="AND u.dni IN ('${SOLO//,/\',\'}')"
fi
OBJETIVO="SELECT u.id FROM usuarios u JOIN (VALUES $CUENTAS_DEMO) d(dni, email)
  ON d.dni = u.dni AND d.email = lower(u.email) WHERE u.activo $FILTRO"

paso "Cuentas de prueba activas"
sql <<SQL
SELECT u.dni, u.email, u.rol, u.google_sub IS NOT NULL AS google,
  (SELECT to_char(max(s.creada_at) AT TIME ZONE 'America/Lima', 'YYYY-MM-DD HH24:MI') FROM sesiones s WHERE s.usuario_id = u.id) AS ultima_sesion,
  (SELECT count(*) FROM expedientes e WHERE u.id IN (e.participante1_id, e.participante2_id, e.asesor_id)) AS expedientes
FROM usuarios u WHERE u.id IN ($OBJETIVO) ORDER BY u.dni;
SQL
n=$(sql -tA <<<"SELECT count(*) FROM ($OBJETIVO) x;")
[ "$n" -gt 0 ] || { echo "Nada que desactivar."; exit 0; }

# Nunca dejar el sistema sin nadie que pueda administrarlo.
OTROS="SELECT count(DISTINCT u.id) FROM usuarios u
  JOIN usuarios_roles ur ON ur.usuario_id = u.id JOIN roles r ON r.id = ur.rol_id
  WHERE u.activo AND r.activo AND r.nombre = 'ADMIN_SISTEMA'
    AND (u.password_hash IS NOT NULL OR u.google_sub IS NOT NULL) AND u.id NOT IN ($OBJETIVO)"
admins=$(sql -tA <<<"$OTROS;")
echo "Otros administradores que pueden entrar: $admins"
[ "$admins" -gt 0 ] ||
  fallar "no quedaría ningún administrador. Crear uno primero: bash $DIR/deploy/servidor/crear-cuenta.sh"
[ "$("${DC[@]}" exec -T web printenv SEED_MODE </dev/null)" = base ] ||
  fallar "el sistema aún arranca con SEED_MODE=demo, que recrea estas cuentas. Ejecutar antes 02-configuracion.sh --aplicar"

if [ "$APLICAR" = no ]; then
  echo; echo "SIMULACIÓN: no se cambió nada. Para hacerlo: bash 03-cuentas-demo.sh --aplicar"; exit 0
fi
echo
echo "Si alguna 'ultima_sesion' es reciente, puede haber una persona real usando esa cuenta."
confirmar "¿Desactivar estas $n cuenta(s)?"
paso "Respaldo"
respaldar

paso "Desactivación"
sql <<SQL
BEGIN;
CREATE TEMP TABLE objetivo ON COMMIT DROP AS $OBJETIVO;
UPDATE sesiones SET revocada_at = now() WHERE revocada_at IS NULL AND usuario_id IN (SELECT id FROM objetivo);
UPDATE tokens_acceso SET usado_at = now() WHERE usado_at IS NULL AND usuario_id IN (SELECT id FROM objetivo);
UPDATE usuarios SET activo = false, password_hash = NULL, google_sub = NULL,
  email = 'prueba-' || dni || '@desactivada.invalid'
WHERE id IN (SELECT id FROM objetivo);
SELECT dni, email, rol, activo FROM usuarios WHERE id IN (SELECT id FROM objetivo) ORDER BY dni;
COMMIT;
SQL
mkdir -p "$GUARDADO"; chmod 700 "$GUARDADO"
echo "$(date -Is) $(whoami) desactivó $n cuenta(s) de prueba ${SOLO:+($SOLO)}" >> "$GUARDADO/registro.log"
exp=$(sql -tA <<<"SELECT coalesce(string_agg(codigo, ', ' ORDER BY codigo), '') FROM expedientes WHERE codigo IN ('SET004','SET005','SET007','SET008');")
[ -z "$exp" ] || echo "Quedan expedientes con códigos de la seed de prueba ($exp): comprobar si son ficticios y anularlos desde el sistema."
echo "LISTO. Si alguna persona usaba una de estas cuentas: bash $DIR/deploy/servidor/crear-cuenta.sh"
