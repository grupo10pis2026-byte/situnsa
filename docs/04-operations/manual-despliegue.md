# Manual de despliegue — SITUNSA en infraestructura UNSA

> **Procedimiento paso a paso:** [`despliegue-ubuntu.md`](despliegue-ubuntu.md)
> (instalador `deploy/servidor/desplegar.sh`). Este documento es el análisis de
> fondo: topología, brechas y decisiones.

**Destinatario:** quien ejecuta el despliegue en los servidores de la FIPS.
**Estado:** redactado y verificado contra el entorno de paridad local
(`make prod-local`). **No ejecutado todavía en los servidores de la UNSA**:
los apartados marcados con «sin verificar en servidor» dependen de la red
interna y deben confirmarse durante el primer despliegue.

> Toda afirmación de este manual sale del propio repositorio. Donde el
> repositorio no define algo, se dice explícitamente en vez de inventar una
> recomendación genérica.

---

## 1. Alcance y topología

### 1.1 Servidores asignados

| Servidor | Dirección | Rol previsto |
|---|---|---|
| Front | `10.100.100.93` | Nginx de entrada |
| Back | `10.100.100.92` | API, base de datos y volumen documental |

Ambos son alcanzables **solo desde la red interna de la UNSA**. Desde fuera
no responden ni a ICMP ni al puerto 22 (comprobado el 2026-12-14 desde una
red externa: sin respuesta en ambos hosts).

### 1.2 Topología recomendada

El repositorio produce **un único artefacto de despliegue**:
`deploy/Dockerfile.render`, cuyo stage `runner` empaqueta Nginx, la SPA
compilada, la API Fastify y las migraciones **en el mismo contenedor**
(`deploy/Dockerfile.render:31-58`). El `entrypoint.sh` arranca la API en
`127.0.0.1:3001` (línea 67) y Nginx delante (línea 72).

Por tanto, la única configuración de dos servidores que el código soporta
**sin modificar fuentes** es:

```
Navegador  ──TLS──▶  10.100.100.93            10.100.100.92
                     (Nginx reverse proxy)    (contenedor completo:
                      terminación TLS          Nginx + API + Postgres
                      proxy_pass ──────────▶   + volumen documental)
```

- **`.92`** ejecuta el contenedor tal cual, con su volumen documental y su
  Postgres. El `X-Accel-Redirect` sigue ocurriendo **dentro** de ese
  contenedor, que es donde Nginx y los archivos comparten disco.
- **`.93`** actúa únicamente como proxy inverso con terminación TLS,
  reenviando las cabeceras `X-Forwarded-*` que el Nginx interno ya espera
  (`deploy/nginx.render.conf:20-23`).

### 1.3 Por qué NO separar front y back de verdad

Separar la SPA en `.93` y la API en `.92` como servicios independientes
**rompe tres cosas** y exige tocar código:

1. **Entrega de documentos.** La API responde
   `X-Accel-Redirect: /protected-files/...`
   (`apps/api/src/infra/http/entrega-archivo.ts:27-39`) y Nginx lo resuelve
   con `alias /var/data/titulacion-docs/` en una `location internal`
   (`deploy/nginx.render.conf:27-30`). Si Nginx vive en `.93` y los archivos
   en el disco de `.92`, esa ruta apunta a un directorio inexistente y
   **fallan las 6 rutas de descarga** del sistema. Mitigación por
   configuración: `DOCS_ENTREGA=stream`, que hace que la API transmita el
   archivo por stream (`entrega-archivo.ts:41-52`) sin bufferizar.
2. **Cookie de sesión.** `sameSite: "strict"` y
   `secure: NODE_ENV === "production"` están **codificados a fuego**
   (`apps/api/src/modules/auth/sesiones.ts:63-78`). Con orígenes distintos el
   navegador no envía la cookie a `/api/auth/refresh`, y sobre HTTP plano
   la descarta al establecerla: el login parece funcionar pero la sesión
   **no se renueva nunca**. No hay variable de entorno que lo ajuste.
3. **Origen de la API en la SPA.** `VITE_API_URL` se inlinea en tiempo de
   build (`apps/web/src/api/client.ts:3`) y el `Dockerfile.render` **no
   declara ningún `ARG`/`ENV`** para inyectarlo. El bundle sale siempre
   apuntando al mismo origen.

Manteniendo `.93` como simple proxy, el navegador ve **un solo origen** y
los tres problemas desaparecen sin tocar una línea de código.

---

## 2. Prerequisitos del servidor

### 2.1 En `.92` (back)

| Requisito | Versión exigida | Dónde se exige |
|---|---|---|
| Docker Engine | *no definida en el repositorio* | — |
| Plugin Compose v2 | sintaxis `docker compose`, soporte de `profiles:` | `Makefile:35,43` |
| git | cualquiera | — |

**Node.js y pnpm no hacen falta en el servidor** si la imagen se construye
con Docker: el stage `builder` los aporta (`deploy/Dockerfile.render:4-14`).
Solo serían necesarios si se decide compilar fuera de Docker, y entonces la
versión es **exacta**: Node `24.21.0` (`.nvmrc`, `.node-version`,
`package.json:25`) y pnpm `11.24.0` (`package.json:5`).

### 2.2 En `.93` (front)

Nginx en el host, con certificado TLS. **El repositorio no contiene nada
para este servidor**: ni configuración de Nginx de proxy inverso, ni compose,
ni certificados. Hay que escribirlo (ver §8, brecha B1).

### 2.3 Puertos

| Puerto | Servicio | Nota |
|---|---|---|
| 443 | TLS en `.93` | **No existe ninguna referencia a TLS en el repositorio** |
| 80 | Nginx del contenedor en `.92` | `deploy/docker-compose.prod.yml:28,30` |
| 3001 | API, solo loopback dentro del contenedor | `deploy/entrypoint.sh:67` |
| 5432 | Postgres, **no se publica** en el compose de producción | — |

### 2.4 Volúmenes persistentes

Todos cuelgan de `DOCKER_VOLUMES_PATH`, que por defecto es una **ruta
relativa** al directorio del compose. **En el servidor hay que fijarla
absoluta.**

| Contenido | Ruta en contenedor | Por qué importa |
|---|---|---|
| Documentos | `/var/data/titulacion-docs` | Sin bind mount, los PDF se pierden en cada redespliegue |
| Postgres | `/var/lib/postgresql/data` | — |
| Cola sandbox PDF | `/var/data/pdf-sandbox-queue` | Solo si se usa el análisis documental |
| Respaldos | `/backups` | Perfil `backup` |

La **cuarentena** de subidas vive en un directorio hermano del volumen
documental (`<DOCS_VOLUME_PATH>-cuarentena`, mode `0700`,
`local-storage.service.ts:37-39`) y **no se monta**: es temporal por diseño,
pero conviene saber que reside en la capa efímera del contenedor.

### 2.5 Memoria y disco

**El repositorio no declara ningún requisito de memoria ni de disco.** Lo
único cuantificado sirve como piso, no como dimensionamiento:

- Subida máxima por archivo: **50 MB** (`server.ts:44`,
  `deploy/nginx.render.conf:4`).
- Extractor de PDF: 128 MB de heap, contenedor limitado a 256 MB.
- Retención de respaldos: **30 días** (`deploy/backup/respaldo.sh:14`). El
  disco debe alojar 30 copias de base de datos más 30 comprimidos del
  volumen documental, **además** del volumen vivo.

---

## 3. Variables de entorno: las cinco que deciden si el despliegue es seguro

Los valores por defecto del repositorio son **de demostración**. Cinco
variables separan un despliegue correcto de un incidente de seguridad.

| Variable | Valor obligatorio | Qué pasa si se deja el default |
|---|---|---|
| `SEED_MODE` | **`base`** | Con el default `demo`, el arranque crea usuarios de demostración, entre ellos un **administrador total** con la clave de `DEMO_PASSWORD`. Prohibido por `AGENTS.md` §4 |
| `DEMO_PASSWORD` | **no definirla** | Su valor por defecto es `x`, un solo carácter |
| `JWT_SECRET` | **nuevo, ≥32 caracteres aleatorios** | Hay tres valores de ejemplo en el repositorio. Reutilizar cualquiera permite **forjar tokens de administrador** a quien lea el repo |
| `POSTGRES_PASSWORD` | **nueva** | `pis_dev` es la contraseña de ejemplo pública |
| `AUTH_STUB` | **`0`** explícito | Con `1`, una sola cabecera HTTP (`x-user-dni`) suplanta a cualquier usuario sin contraseña |

Si falta `JWT_SECRET` o mide menos de 32 caracteres, **el arranque aborta**
con `JWT_SECRET ausente` (`sesiones.ts:11-15`). Es el único fallo rápido que
el sistema tiene hoy; los otros cuatro fallan en silencio.

### 3.1 Resto de variables relevantes

| Variable | Valor para la UNSA | Nota |
|---|---|---|
| `NODE_ENV` | `production` | Ya fijado en la imagen. Si no lo es, se acepta un secreto JWT de desarrollo y la cookie pierde `Secure` |
| `COOKIE_SECURE` | vacío con HTTPS; `false` solo sobre HTTP plano | Vacío = `Secure` en producción. Sobre HTTP sin certificado la cookie `Secure` se descarta y F5 cierra la sesión (`sesiones.ts`, `cookieSegura`) |
| `TRUST_PROXY` | `loopback,<IP del proxy de entrada>` | Sin él la API ve todo como `127.0.0.1`: un solo cupo de peticiones para todos y auditoría sin IP real. Nunca `true` (falsificable) |
| `DATABASE_URL` | la del Postgres del contenedor | Sin ella el entrypoint aborta; la app suelta, en cambio, cae a un localhost inexistente **sin avisar** |
| `DOCS_VOLUME_PATH` | `/var/data/titulacion-docs` | Debe estar bind-montada |
| `DOCS_ENTREGA` | vacío (`accel`) con la topología de §1.2 | Con front y back separados de verdad: `stream` |
| `DOCKER_VOLUMES_PATH` | ruta **absoluta** | El default es relativo y frágil en un servidor |
| `APP_URL` | `https://<dominio o IP de .93>` | **Sin esto los correos de activación llevan enlaces rotos** y los tesistas no pueden crear su clave. El fallback es `RENDER_EXTERNAL_URL`, que en la UNSA no existe |
| `SMTP_HOST` | relay institucional | **Sin definir, los correos solo se escriben en el log y nadie los recibe.** Fallo silencioso |
| `MAIL_FROM` | remitente autorizado por el relay | Si el relay no autoriza el dominio, rechaza los envíos |
| `GEMINI_REVISION_ENABLED` | `0` | Si se activa, la API envía texto de documentos a un servicio externo. Decisión de privacidad, no solo técnica |
| `ANALISIS_DOCUMENTAL_ENABLED` | `0` salvo decisión expresa | Ver §8, brecha I4 |

El `.env` de producción **va fuera de git**, en el gestor de secretos
institucional. Si se pierde el `JWT_SECRET`, todas las sesiones mueren.

---

## 4. Procedimiento de despliegue

### Fase 0 — Antes de tocar el servidor

1. `make check` en local (Biome, typecheck y pruebas). Gate obligatorio de
   `AGENTS.md` §2.3.
2. `make prod-local` con un `.env` que **replique la configuración del
   servidor** (`SEED_MODE=base`, secretos nuevos, `AUTH_STUB=0`). Con los
   valores por defecto se estaría probando el escenario de demostración, no
   el de producción.
3. Probar explícitamente el modo de entrega que se vaya a usar en el
   servidor. El compose de paridad fuerza `stream`
   (`deploy/docker-compose.prod.yml:34`) «para evitar problemas de permisos
   con X-Accel»: si en producción se va a usar `accel`, hay que forzarlo en
   local y comprobar las descargas, **o la paridad es ilusoria justo en el
   punto más frágil**.

### Fase 1 — Preparación de `.92`

4. Instalar Docker y el plugin Compose.
5. Crear la raíz de volúmenes en una ruta absoluta y fijar su propiedad.
   **La asignación concreta del usuario de sistema y su UID/GID no está
   definida en el repositorio**: es una decisión del despliegue. El sandbox
   de PDF, si se usa, exige UID/GID `1000`.
6. `git clone` de la rama a desplegar.
7. Crear el `.env` junto al compose con las variables de §3.

### Fase 2 — Construcción

8. `docker compose -f deploy/docker-compose.prod.yml build`.

   El stage `verify` del Dockerfile corre `pnpm check`, pero **no está en la
   cadena del `runner`**: no bloquea el build de la imagen. El gate real es
   el paso 1.

### Fase 3 — Arranque

9. `docker compose -f deploy/docker-compose.prod.yml up -d`.

   El `entrypoint.sh` encadena automáticamente, en este orden:
   espera a Postgres (30 intentos × 2 s) → migraciones versionadas de
   `packages/db/drizzle/` → seed (`base` o `demo` según `SEED_MODE`) → API
   en `127.0.0.1:3001` → Nginx.

   **Nunca** usar `make db-seed` (demo) ni `make db-push`: `AGENTS.md` §4
   prohíbe modificar tablas sin migración Drizzle.

10. **Crear el administrador real.** El propio entrypoint remite a «crear el
    admin a mano por SQL», pero **ese SQL no existe en el repositorio**. Con
    `SEED_MODE=base` no hay ningún usuario documentado para entrar al
    sistema. Es una brecha abierta (§8, B6) que hay que resolver antes del
    primer despliegue, preferentemente emitiendo un enlace de activación en
    vez de fijar una clave.

### Fase 4 — Verificación

11. `GET /api/health` debe devolver `{ ok: true, version: "0.1.0" }`.
12. **Cadena de custodia íntegra**:
    `docker compose -f deploy/docker-compose.prod.yml exec web node apps/api/dist/scripts/verificar-auditoria.js`
    debe terminar con **código 0**. `AGENTS.md` lo exige tras tocar la
    auditoría o restaurar un respaldo.
13. Iniciar sesión con el administrador y **descargar un documento**. Esta
    es la prueba que detecta un `X-Accel-Redirect` mal resuelto; ninguna
    otra lo hace.
14. Subir un PDF cercano al límite de 50 MB.

### Fase 5 — Respaldos

15. `docker compose -f deploy/docker-compose.prod.yml --profile backup up -d backup`
    (cron a las 07:00 UTC = 02:00 de Arequipa, retención 30 días).
16. **Copiar los respaldos fuera del servidor.** El propio runbook advierte
    que un respaldo en el mismo disco no protege ante pérdida del disco.

### Fase 6 — Front en `.93`

17. **No hay nada en el repositorio para este paso.** Escribir la
    configuración de Nginx de proxy inverso con terminación TLS, reenviando
    `X-Forwarded-*` hacia `.92`.

---

## 5. Verificación posterior a cada cambio

| Comprobación | Comando | Criterio |
|---|---|---|
| Salud | `GET /api/health` | `{ ok: true }` |
| Cadena de custodia | `verificar-auditoria.js` | **código 0** |
| Descarga de documentos | manual, desde la interfaz | el archivo abre |
| Correo | revisar que llegue una activación real | llega al buzón, no solo al log |

---

## 6. Rollback

| Qué | Cómo | Soporte en el repositorio |
|---|---|---|
| **Datos** | `make restore SELLO=<sello>` | Completo: verifica checksums SHA-256, restaura la base **en una sola transacción, todo o nada**, guarda los documentos actuales en un `-previo-` antes de reemplazarlos y ejecuta la verificación de auditoría. Reversible en ambos sentidos |
| **Código** | redesplegar otro commit | **Sin tags de versión ni registry.** En la práctica es `git checkout` + reconstruir, lo que tarda tanto como un despliegue completo |
| **Esquema** | restaurar un dump anterior | **Las migraciones Drizzle no tienen `down`.** `migrate.js` solo aplica hacia delante |

Por eso **`make backup` antes de migrar es obligatorio, no opcional**: es el
único camino de vuelta ante un cambio de esquema.

### Qué respaldar antes de cualquier cambio

1. `make backup` (genera dump, comprimido del volumen y fichero de
   checksums, con verificación de legibilidad).
2. Copiar los tres archivos **fuera del servidor**.
3. Guardar el `.env` de producción en el gestor de secretos institucional.
4. Registrar el **commit desplegado**.
5. Ejecutar `verificar-auditoria` **antes** del cambio, para tener
   constancia de que la cadena estaba íntegra y poder atribuir una rotura
   posterior.

---

## 7. Lo que el entorno de paridad local NO puede comprobar

Conviene tenerlo presente para no dar por validado lo que no se validó:

- **La separación front/back**: la paridad levanta un único contenedor con
  todo junto, así que los fallos de §1.3 son invisibles por construcción.
- **TLS y la cookie `Secure`**: en `localhost` el navegador trata el origen
  como contexto seguro, de modo que el fallo sobre HTTP plano **no se
  reproduce**.
- **El relay SMTP institucional**: en local se usa Mailpit.
- **Red interna, DNS y firewall de la UNSA.**
- **Permisos reales del usuario de sistema** sobre el volumen documental.
- **Arranque tras reiniciar el servidor** y rotación de logs: no hay nada
  que probar porque no existe (§8, I1 e I2).
- **Rendimiento**: no hay prueba de carga en el repositorio.

---

## 8. Brechas conocidas

Clasificadas por impacto. Las bloqueantes deben resolverse **antes** del
primer despliegue.

### Bloqueantes

| # | Brecha |
|---|---|
| B1 | No existe ningún artefacto de despliegue para dos hosts. El compose de producción es de **paridad local** (su cabecera lo dice) y `render.yaml` apunta a Render, no a un servidor propio |
| B2 | `X-Accel-Redirect` exige Nginx y API en el mismo sistema de archivos |
| B3 | Cookie de refresh con `SameSite=Strict`: cross-origin no funciona. *`Secure` ya es configurable con `COOKIE_SECURE` (sobre HTTP plano: `false`)* |
| B4 | **No hay TLS en ninguna parte del repositorio.** Sin él, las contraseñas de login viajan en claro por la red interna |
| B5 | Valores por defecto inseguros activos en el compose de producción (seed demo, secreto de ejemplo) |
| B6 | **No hay procedimiento para crear el administrador real.** Con `SEED_MODE=base` no hay forma documentada de entrar al sistema |
| B7 | **Gotenberg ausente en producción**: la conversión de formatos oficiales a PDF apunta a `localhost:3002`, que no existe fuera de desarrollo |

### Importantes

| # | Brecha |
|---|---|
| I1 | Ninguna unidad de arranque al iniciar el servidor. Los contenedores se reinician solos, pero **nada levanta el stack tras un reinicio del host** |
| I2 | **Sin rotación de logs.** La API escribe a stdout sin límite de tamaño: un contenedor de larga duración llena el disco |
| I3 | Los objetivos `make backup` y `make restore` están atados al nombre de servicio `web` del compose de paridad |
| I4 | El modo aislado del análisis de PDF **no es desplegable dentro del contenedor** (el `runner` no copia `scripts/`), pese a que la documentación dice que producción lo exige |
| I5 | El supervisor de PDF solo tiene scripts de arranque para Windows |
| I6 | CORS refleja cualquier origen con credenciales |
| I7 | ~~El contenedor de producción corre como root~~ Resuelta: la API corre con el usuario `node` (ver `deploy/entrypoint.sh`) |
| I8 | Sin monitorización ni alertas |
| I9 | No existía manual de despliegue (este documento cubre la brecha) |
| I10 | El `.env` de producción no tiene plantilla propia; faltan variables en el ejemplo |
| I12 | Volumen documental, base de datos y respaldos en el mismo disco por defecto |

### Deseables

Despliegue automatizado (el CI verifica pero no publica imagen ni
despliega), registry de imágenes, página de estado, límites de recursos por
servicio y política de parcheo de dependencias.

---

## 9. Lo que sí está sólido y debe usarse tal cual

Para no rehacer lo que ya funciona:

- **Migraciones versionadas e idempotentes** en `packages/db/drizzle/`.
- **Seed base separado del de demostración**, apto para producción.
- **Respaldo y restauración con checksums SHA-256 y transacción única**,
  con runbook propio en `docs/04-operations/backup-restore.md`.
- **Verificación de la cadena de custodia** como criterio de aceptación de
  cada despliegue y de cada restauración.
- **Imagen base fijada por digest** en el Dockerfile.

---

## Historial

| Fecha | Cambio |
|---|---|
| 2026-12-14 | Primera versión. Redactada a partir del análisis del repositorio; pendiente de ejecución en los servidores de la UNSA |
