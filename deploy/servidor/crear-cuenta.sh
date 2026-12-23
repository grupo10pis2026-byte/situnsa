#!/usr/bin/env bash
# Alta de cuentas del personal cuando SEED_MODE=base (no hay ningún usuario).
# Ejecutar en el servidor con el stack ya levantado (deploy/servidor/desplegar.sh):
#   bash crear-cuenta.sh                  # administrador (ADMIN_FIPS)
#   ROL=SECRETARIA bash crear-cuenta.sh   # Secretaría FIPS
# Pide los datos de forma interactiva; la clave no queda en el historial.
# Ambos roles reciben ADMIN_SISTEMA + RESP_TITULACION (MAPA_ROL_LEGACY,
# migración 0035). Sin SMTP es la única forma de dar clave al personal:
# las demás cuentas se activan por enlace enviado por correo.
set -euo pipefail

DIR="${DIR:-$HOME/situnsa}"
DC="docker compose --env-file $DIR/.env -f $DIR/deploy/docker-compose.prod.yml"
cd "$DIR"
ROL="${ROL:-ADMIN_FIPS}"
case "$ROL" in ADMIN_FIPS|SECRETARIA) ;; *) echo "ROL debe ser ADMIN_FIPS o SECRETARIA"; exit 1 ;; esac
URL_PUBLICA=$(grep '^PROD_APP_URL=' .env 2>/dev/null | tail -1 | cut -d= -f2-)
echo "Alta de cuenta con rol $ROL"

read -rp "DNI (8 dígitos): " DNI
[[ "$DNI" =~ ^[0-9]{8}$ ]] || { echo "DNI inválido"; exit 1; }
read -rp "Correo institucional: " EMAIL
EMAIL=$(printf '%s' "$EMAIL" | tr '[:upper:]' '[:lower:]' | tr -d '[:space:]')
[[ "$EMAIL" =~ ^[^@]+@[^@]+\.[^@]+$ ]] || { echo "Correo inválido"; exit 1; }
read -rp "Nombres: " NOMBRES
read -rp "Apellido paterno (compuesto: completo, p. ej. De la Cruz): " APELLIDO_P
[ -n "${APELLIDO_P// /}" ] || { echo "El apellido paterno es obligatorio"; exit 1; }
read -rp "Apellido materno (vacío si no tiene): " APELLIDO_M
read -rsp "Clave (mín. 12 caracteres): " CLAVE; echo
[ "${#CLAVE}" -ge 12 ] || { echo "Clave demasiado corta"; exit 1; }
read -rsp "Repetir clave: " CLAVE2; echo
[ "$CLAVE" = "$CLAVE2" ] || { echo "Las claves no coinciden"; exit 1; }

# Hash bcrypt (coste 12) con el mismo módulo que usa la API, dentro del contenedor.
HASH=$(printf '%s\n' "$CLAVE" | $DC exec -T web node --input-type=module -e '
import { hashearClave } from "/app/apps/api/dist/modules/auth/hash.js";
let c = ""; for await (const b of process.stdin) c += b;
process.stdout.write(hashearClave(c.replace(/\r?\n$/, "")));')
unset CLAVE CLAVE2
[[ "$HASH" == \$2* ]] || { echo "No se pudo generar el hash"; exit 1; }

$DC exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 \
  -v dni="$1" -v email="$2" -v nombres="$3" -v apellido_p="$4" -v apellido_m="$5" -v hash="$6" -v rol="$7"' _ \
  "$DNI" "$EMAIL" "$NOMBRES" "$APELLIDO_P" "$APELLIDO_M" "$HASH" "$ROL" <<'SQL'
BEGIN;
INSERT INTO usuarios (dni, email, nombres, apellido_paterno, apellido_materno, rol, password_hash, activo)
VALUES (:'dni', :'email', :'nombres', :'apellido_p', :'apellido_m', :'rol', :'hash', true);
INSERT INTO usuarios_roles (usuario_id, rol_id)
SELECT u.id, r.id FROM usuarios u
JOIN roles r ON r.nombre IN ('ADMIN_SISTEMA', 'RESP_TITULACION')
WHERE u.dni = :'dni'
ON CONFLICT DO NOTHING;
SELECT u.dni, u.email, string_agg(r.nombre, ', ') AS roles
FROM usuarios u JOIN usuarios_roles ur ON ur.usuario_id = u.id JOIN roles r ON r.id = ur.rol_id
WHERE u.dni = :'dni' GROUP BY u.dni, u.email;
COMMIT;
SQL
echo "Cuenta $ROL creada. Entrar en ${URL_PUBLICA:-la URL del sistema} con DNI $DNI."
echo "En el primer acceso se muestra el tutorial guiado; después está en el menú Ayuda."
