# Auditoría de seguridad — SITUNSA

**Fecha:** 2026-12-14
**Rama auditada:** `feat/modulo-obtencion-datos` (`a1bd2d9`)
**Método:** análisis estático del código y de la matriz RBAC, más
**verificación dinámica** de los hallazgos de autorización contra un entorno
local con la base de datos migrada y sembrada.

> **Nivel de confianza.** Los hallazgos marcados **[PROBADO]** se confirmaron
> con peticiones HTTP reales y se transcribe la respuesta. Los marcados
> **[ESTÁTICO]** salen de la lectura del código y **no se ejecutaron**: antes
> de tratarlos como ciertos conviene reproducirlos.

---

## 1. Resumen

| ID | Severidad | Estado | Título |
|---|---|---|---|
| C-01 | **Crítica** | **[PROBADO]** | El despliegue de producción ejecuta el seed de demostración: administrador total con clave de un carácter |
| A-01 | **Alta** | **[PROBADO]** | Cualquier tesista autenticado lee toda la Mesa de Partes, con datos personales de terceros |
| A-04 | **Alta** | **[PROBADO]** | Referencia directa insegura: un tesista lee las cuotas, nombres y DNI de grupos de taller a los que no pertenece |
| A-02 | Alta | [ESTÁTICO] | Descarga de documentos de cualquier solicitud con solo `expedientes.ver` |
| A-03 | Alta | [ESTÁTICO] | Un tesista puede marcar documentos como conformes (`documentos.ver` habilita una escritura) |
| A-05 | Alta | [ESTÁTICO] | Colisión de nombres en entregas de taller: el archivo de un alumno sobrescribe el de otro |
| A-06 | Alta | [ESTÁTICO] | Endpoint público de solicitudes sin límite de número de archivos y bufferizando en memoria |
| A-07 | Alta | [ESTÁTICO] | La cadena de custodia no cubre el contenido del evento y es reescribible con acceso a la base |
| M-01 … M-11 | Media | [ESTÁTICO] | Ver §4 |
| B-01 … B-04 | Baja | [ESTÁTICO] | Ver §5 |

**Causa raíz común de A-01 a A-04:** el módulo `solicitudes` **no existe** en
la lista de módulos de la matriz de permisos. Al no existir, el permiso
principal no se concede a nadie y la autorización recae en los permisos
*alternativos* declarados en cada ruta, entre ellos `expedientes.ver` y
`documentos.ver`, **que el rol TESISTA sí posee**.

Verificado en la base de datos sembrada: el rol `TESISTA` tiene
`documentos.crear`, `documentos.ver`, `expedientes.ver`, `notificaciones.ver`,
`pagos.ver`, `portal_alumno.crear`, `portal_alumno.ver`, `seguimiento.ver`,
`sustentacion.ver` y `taller.ver`.

---

## 2. C-01 — Seed de demostración en producción **[PROBADO]**

### Cadena de configuración

| Punto | Contenido |
|---|---|
| `deploy/entrypoint.sh:53` | `if [ "${SEED_MODE:-demo}" = "base" ]` → **el valor por omisión es `demo`** |
| `render.yaml` | **no define `SEED_MODE`** → aplica `demo` |
| `render.yaml:24` | `DEMO_PASSWORD: value: x` |
| `deploy/docker-compose.prod.yml:40` | `SEED_MODE: ${SEED_MODE:-demo}` |
| `packages/db/src/seed/roles-permisos.ts:267` | `return process.env.DEMO_PASSWORD ?? "x"` |

### Verificación

Se arrancó la API con la base sembrada por `packages/db/dist/seed.js` (el
seed de demostración, el mismo que ejecuta el entrypoint por omisión) y se
solicitó un inicio de sesión:

```
POST /api/auth/login  {"identificador":"12345678","password":"x"}
→ 200 OK
   {"usuario":{"dni":"12345678","rol":"TESISTA", …},"accessToken":"eyJ…"}
```

El seed crea además `00000001`, que en la base resultante tiene **dos roles:
`RESP_TITULACION` y `ADMIN_SISTEMA`**, este último con acceso total
implícito. Todas estas cuentas comparten la misma clave de un carácter.

### Impacto

Quien conozca o adivine un DNI del seed obtiene sesión válida; con
`00000001`, administración total. Los DNI están escritos en el propio
`entrypoint.sh`, versionado en el repositorio.

Contradice `AGENTS.md` §4, que prohíbe expresamente el seed de demostración
en producción.

### Corrección

1. Fijar `SEED_MODE: base` en `render.yaml` y en `deploy/docker-compose.prod.yml`.
2. Eliminar `DEMO_PASSWORD` de los ficheros de producción.
3. Hacer que `seed.ts` **aborte** si `NODE_ENV === "production"` sin una
   autorización explícita (p. ej. `ALLOW_DEMO_SEED=1`).
4. Crear el administrador inicial mediante enlace de activación, nunca con
   clave fija. **Hoy no existe procedimiento documentado para esto**
   (ver manual de despliegue, brecha B6).

---

## 3. A-01 y A-04 — Fuga de datos personales **[PROBADO]**

### A-01 · Mesa de Partes legible por cualquier tesista

**Ubicación:** `apps/api/src/modules/solicitudes/solicitudes-admin.routes.ts:47-53`
(listado) y `:85-91` (detalle).

Las rutas exigen `solicitudes.listar` / `solicitudes.ver`, permisos que no
pueden concederse porque el módulo no existe, con alternativas
`inscripciones.ver` y **`expedientes.ver`**. Tampoco se pasa `expedienteId`,
así que **no se evalúa el alcance por registro**.

**Prueba.** Autenticado como el tesista `12345678`, con una solicitud
sintética cargada en la base:

```
GET /api/v1/solicitudes?limit=50      → 200 OK
{"items":[{"codigo":"PRUEBA-SEG-001", …,
  "tesistaTitular":{"nombresCompletos":"…","dni":"00000000","cui":"0000000000"}}],
 "meta":{"total":1},
 "kpis":{"nuevas":1,"enRevision":0,"expedientesCreados":0,"observadas":0,
         "tiempoPromedioEsperaHoras":0}}
```

El tesista recibe incluso el bloque `kpis`, destinado al personal del área.

```
GET /api/v1/solicitudes/<id>          → 200 OK
"participantes":[{"nombres":"…","apellidos":"…","dni":"00000000",
  "cui":"0000000000","email":"…","telefono":"000000000",
  "direccion":"…","departamento":"…","provincia":"…","distrito":"…"}]
```

Es decir: **nombre, DNI, CUI, correo, teléfono y domicilio completo** de
cualquier postulante.

**Efecto secundario confirmado, no previsto en el análisis estático.** La
simple lectura del detalle **transicionó la solicitud de `NUEVA` a
`EN_REVISION`** y escribió en la trazabilidad:

```
"accion":"EN_REVISION","actor":"Tesista Prueba","actorDni":"12345678",
"detalle":"Solicitud abierta para revisión"
```

Un tesista que solo mira contamina el flujo de trabajo del área **y queda
registrado como si fuera el revisor**.

### A-04 · Cuotas de taller de grupos ajenos

**Ubicación:** `apps/api/src/modules/talleres/grupos-pagos.routes.ts:128-150`.

La ruta exige `pagos.ver` —que el rol TESISTA posee— y, a diferencia del
resto del módulo de taller, **no invoca la comprobación de alcance**.

**Prueba.** Se verificó primero en la base que el tesista `12345678`
**no pertenece** al grupo consultado (0 filas en `grupo_miembros`). Aun así:

```
GET /api/grupos/<id>/cuotas           → 200 OK
{"items":[
  {"usuarioDni":"11223344","nombres":"…","nroCuota":1,"monto":150,
   "vencimiento":"2027-01-16","estado":"VALIDADO"},
  {"usuarioDni":"22334455","nombres":"…","nroCuota":1,"monto":150,
   "vencimiento":"2026-12-02","estado":"PENDIENTE"}, …]}
```

Nombres, DNI, importes, vencimientos y estado de pago de alumnos ajenos.
Iterando el identificador de grupo se obtiene el padrón económico completo.

### Corrección

1. **Añadir `solicitudes` a la lista de módulos** de la matriz de permisos,
   con sus acciones, y conceder los permisos solo a los roles de personal.
2. **Retirar `expedientes.ver` y `documentos.ver` de las alternativas** de
   todas las rutas administrativas. Como regla: un permiso de lectura nunca
   habilita una escritura.
3. En `listarCuotas`, aplicar la comprobación de alcance del taller y, para
   quien no sea personal, filtrar a sus propias cuotas, igual que ya hace la
   ruta de «mis cuotas».
4. Separar la lectura del detalle de la transición de estado: consultar no
   debe mutar.

---

## 4. Hallazgos medios [ESTÁTICO]

| ID | Hallazgo | Ubicación |
|---|---|---|
| M-01 | `AUTH_STUB=1` no está bloqueado por código en producción: una cabecera HTTP suplanta a cualquier usuario | `middleware/require-auth.ts:27-30` |
| M-02 | Enumeración de usuarios: las respuestas distinguen cuenta inexistente de cuenta sin clave o bloqueada | `login-local.use-case.ts:48-66` |
| M-03 | CORS refleja cualquier origen con credenciales | `server.ts:37-41` |
| M-04 | `CREATE TABLE IF NOT EXISTS` ejecutado desde un handler HTTP, fuera de las migraciones | `documentos.routes.ts:479-497` |
| M-05 | Dos handlers devuelven el mensaje de la excepción al cliente | `documentos.routes.ts:730-737`, `:863-870` |
| M-06 | Los tokens de subsanación viajan en la ruta de la URL y quedan en los registros | `solicitudes.contract.ts:466,510` |
| M-07 | La interfaz se sirve sin CSP, HSTS ni `X-Frame-Options` (helmet solo cubre la API) | `deploy/nginx.render.conf:13-15` |
| M-08 | El contenedor de producción corre como root | `deploy/Dockerfile.render:31-58` |
| M-09 | `zod` con vulnerabilidad de agotamiento de memoria, alcanzable desde el endpoint público | dependencia de producción |
| M-10 | `nodemailer` con 15 avisos, 3 de severidad alta | dependencia de producción |
| M-11 | El XLSX del Consejo no neutraliza prefijos de fórmula en texto introducido por el tesista | `infra/xlsx/escribir-xlsx.ts:118-154` |

---

## 5. Hallazgos bajos [ESTÁTICO]

| ID | Hallazgo |
|---|---|
| B-01 | Única interpolación de cadenas en SQL del repositorio; hoy no explotable, pero frágil |
| B-02 | El tesista puede marcar como resuelta la observación de su propio documento |
| B-03 | Secreto de firma por omisión incrustado en el compose de paridad |
| B-04 | Sin relay de correo configurado, los destinatarios se escriben al registro |

---

## 6. Controles correctamente implementados

Esta sección existe para **no rehacer lo que ya funciona** y para dejar
constancia de que los hallazgos anteriores son puntos concretos, no un
problema general de diseño.

- **Tokens.** Firma HS256 con el algoritmo fijado explícitamente (sin
  confusión de algoritmo), caducidad corta, comprobación del tipo de token, y
  secreto obligatorio de 32 caracteres como mínimo con fallo al arrancar.
- **Renovación.** Token opaco de 48 bytes; en la base **solo su resumen
  SHA-256**; rotación con revocación del anterior en cada renovación.
- **Cliente.** El token de acceso **nunca se guarda en `localStorage`**: vive
  en memoria con renovación silenciosa.
- **Contraseñas.** bcrypt con coste 12. Bloqueo tras 5 intentos durante
  15 minutos. Límite de peticiones propio en el ámbito de autenticación.
- **Google OIDC** verificado de verdad, con comprobación de audiencia y
  exigencia de correo verificado, **sin creación automática de cuentas**.
- **Entrega de archivos.** La ubicación protegida de Nginx está marcada como
  `internal`: no es alcanzable directamente. La autorización se resuelve
  **antes** de emitir la cabecera de redirección en todos los descargadores
  de documentos de expediente.
- **Almacenamiento.** Saneamiento del nombre de archivo, cuarentena con
  permisos restrictivos, publicación solo tras confirmar la transacción,
  nombres no adivinables y rechazo de rutas fuera del volumen.
- **Subidas.** Se verifican los bytes mágicos del archivo, no solo la
  extensión.
- **Cadena de custodia.** Bloqueo por expediente para que la cadena no se
  bifurque, escritura en la misma transacción, verificador que detecta
  alteración y bifurcación, y comprobación integrada en la verificación
  continua. **Solo una función y el seed escriben en la tabla de auditoría**,
  tal como exige `AGENTS.md`.
- **Errores.** Traducción centralizada sin exponer SQL, con identificador de
  correlación.
- **Infraestructura.** Puertos de base de datos no publicados. El endpoint de
  documentación no expone el esquema. Imagen base fijada por digest.
  Respaldos con comprobación de checksums antes de restaurar.

---

## 7. Orden de corrección propuesto

| Prioridad | Acción | Esfuerzo |
|---|---|---|
| 1 | `SEED_MODE=base` y retirar la clave de demostración de los ficheros de producción (C-01) | Minutos |
| 2 | Añadir el módulo `solicitudes` a la matriz y retirar las alternativas de lectura (A-01, A-02, A-03) | Horas |
| 3 | Comprobación de alcance en las cuotas de taller (A-04) | Horas |
| 4 | Bloquear `AUTH_STUB` fuera de desarrollo (M-01) | Minutos |
| 5 | Límites de archivos y validación por partes en el endpoint público (A-06) | Horas |
| 6 | Nombres únicos y escritura sin sobrescritura en entregas de taller (A-05) | Horas |
| 7 | HMAC y restricción de escritura en la tabla de auditoría (A-07) | Días, requiere migración |
| 8 | Lista blanca de orígenes, cabeceras de seguridad en Nginx, usuario sin privilegios en el contenedor (M-03, M-07, M-08) | Horas |

---

## 8. Reproducir la verificación

```
docker compose up -d postgres mailpit
pnpm --filter @pis/db db:migrate
pnpm --filter @pis/db db:seed
node apps/api/dist/server.js
```

Después, autenticarse como un tesista del seed y consultar
`GET /api/v1/solicitudes` y `GET /api/grupos/<id>/cuotas`. Ambas deben
devolver **403**, no 200. Mientras devuelvan 200, los hallazgos siguen
vigentes.

**Nota sobre el entorno de prueba:** la comprobación se ejecutó con Postgres
en el puerto 5433 para no interferir con otros servicios locales, y los datos
sintéticos introducidos se eliminaron al terminar.
