#!/bin/sh
set -e

echo "=== Iniciando Situnsa en Render ==="

# 1. Configurar puerto dinámico en Nginx
PORT=${PORT:-10000}
echo "Configurando Nginx en puerto $PORT..."
# En Alpine, conf.d/*.conf se incluye en contexto root (server es ilegal ahí);
# los virtual hosts van en http.d/ (dentro del bloque http).
mkdir -p /etc/nginx/http.d /run/nginx
sed "s/__PORT__/$PORT/g" /etc/nginx/nginx.render.conf > /etc/nginx/http.d/default.conf

# La API corre con el usuario sin privilegios `node`; solo este arranque y el
# proceso principal de Nginx son root. Los archivos creados por versiones
# anteriores (o por una restauración) son de root: pasan a `node`. Se comprueba
# antes de tocar la base, para poder volver atrás sin más si algo falla.
USUARIO=node
DOCS="${DOCS_VOLUME_PATH:-/var/data/titulacion-docs}"
sin_permiso() {
  echo "ERROR: el usuario '$USUARIO' no puede escribir en $1. No se arranca: los archivos no se podrían guardar." >&2
  exit 1
}
# Escribe de verdad: `test -w` da por buena una carpeta montada en solo lectura.
puede_escribir() {
  su-exec "$USUARIO" sh -c 'f=$(mktemp "$1/.prueba-XXXXXX") && rm "$f"' _ "$1" 2>/dev/null
}
# -cuarentena: donde la API recibe cada subida antes de publicarla.
for dir in "$DOCS" "$DOCS-cuarentena"; do
  mkdir -p "$dir"
  # -h y sin seguir enlaces: nunca cambia algo de fuera de la carpeta.
  find "$dir" ! -user "$USUARIO" -exec chown -h "$USUARIO:$USUARIO" {} + 2>/dev/null || sin_permiso "$dir"
  puede_escribir "$dir" || sin_permiso "$dir"
done
# Cola del análisis de PDF: la comparte el supervisor del servidor, así que solo
# se toca la carpeta y solo si hace falta.
if [ -d "${PDF_SANDBOX_QUEUE:-}" ] && ! puede_escribir "$PDF_SANDBOX_QUEUE"; then
  chown "$USUARIO" "$PDF_SANDBOX_QUEUE" || true
fi

# 2. Esperar conexión a Postgres si DATABASE_URL está definida
if [ -n "$DATABASE_URL" ]; then
  echo "Esperando conexión a la base de datos..."
  su-exec "$USUARIO" node -e '
    // Resolver pg vía el workspace @pis/db: el layout aislado de pnpm no lo
    // expone en /app/node_modules y require("pg") pelado falla (MODULE_NOT_FOUND).
    const { createRequire } = require("module");
    const pg = createRequire("/app/packages/db/dist/migrate.js")("pg");
    const url = process.env.DATABASE_URL;
    const useSsl = process.env.DATABASE_SSL === "true" || url.includes("sslmode=require") || url.includes("render.com");
    const pool = new pg.Pool({ connectionString: url, ssl: useSsl ? { rejectUnauthorized: false } : undefined, connectionTimeoutMillis: 5000 });
    async function check() {
      for (let i = 0; i < 30; i++) {
        try {
          const client = await pool.connect();
          await client.query("SELECT 1");
          client.release();
          await pool.end();
          console.log("PostgreSQL listo!");
          process.exit(0);
        } catch (err) {
          console.log(`Intento ${i+1}/30 fallido (${err.message}). Reintentando en 2s...`);
          await new Promise(r => setTimeout(r, 2000));
        }
      }
      console.error("No se pudo conectar a PostgreSQL tras 30 intentos");
      process.exit(1);
    }
    check();
  '

  # 3. Aplicar migraciones y seed
  # SEED_MODE=demo (default): catálogos + roles + usuarios demo (00000001/x).
  # Solo para demo: cualquiera que conozca el DNI entra. Para uso serio,
  # poner SEED_MODE=base (solo catálogos+roles, sin usuarios demo) y crear
  # el admin a mano por SQL.
  echo "Aplicando migraciones versionadas..."
  su-exec "$USUARIO" node packages/db/dist/migrate.js

  if [ "${SEED_MODE:-demo}" = "base" ]; then
    echo "Ejecutando seed base (sin usuarios demo)..."
    su-exec "$USUARIO" node packages/db/dist/seed-base.js
  else
    echo "Ejecutando seed de datos demo..."
    su-exec "$USUARIO" node packages/db/dist/seed.js
  fi
else
  echo "ERROR: DATABASE_URL es obligatoria."
  exit 1
fi

# 4. Arrancar Fastify API en background
echo "Arrancando Fastify API en 127.0.0.1:3001..."
PORT=3001 HOST=127.0.0.1 su-exec "$USUARIO" node apps/api/dist/server.js &
API_PID=$!

# 5. Arrancar Nginx en background
echo "Arrancando Nginx..."
nginx -g "daemon off;" &
NGINX_PID=$!

# Manejador de señales
cleanup() {
  echo "Cerrando servicios..."
  kill -TERM "$API_PID" "$NGINX_PID" 2>/dev/null || true
  exit 0
}

trap cleanup INT TERM

# Esperar a que cualquiera termine
wait -n "$API_PID" "$NGINX_PID"
