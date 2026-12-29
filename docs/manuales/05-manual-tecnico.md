---
titulo: Manual técnico
sistema: SITUNSA · Sistema de Titulación de Segunda Especialidad (FIPS – UNSA)
version: 1.5
fecha: 2026-12-28
---

# Manual técnico

Este manual es para quien **instala, opera, mantiene o amplía** SITUNSA:
desarrolladores y personal de TI. Reúne la arquitectura, la instalación, el
despliegue, la operación y la forma de extender el sistema. Donde ya existe un
documento más detallado en el repositorio, este manual lo enlaza en vez de
repetirlo.

Las reglas de código obligatorias están en `AGENTS.md`. Este manual las resume,
pero ese archivo es la referencia.

## 1. Visión general

SITUNSA digitaliza el trámite de titulación de Segunda Especialidad de la FIPS:
la recepción de solicitudes (Mesa de Partes Virtual), el expediente con sus
**7 etapas y 32 subetapas**, la gestión documental con generación de formatos
Word, el Taller de Tesis (sesiones, hitos, pensiones y encuestas) y una cadena
de custodia criptográfica de cada transición.

El diseño es deliberadamente **lean**: solo PostgreSQL, disco y Nginx. No hay
Redis, MinIO ni otros servicios: las colas usan `pg-boss` sobre PostgreSQL.

### 1.1 Stack

| Capa | Tecnología |
|---|---|
| Frontend | Vite + React 19 + TanStack Router/Query + Tailwind v4; primitivas UI con CVA + Radix |
| Backend | Fastify standalone + ts-rest + Zod |
| Contrato | `packages/contracts` (Zod + ts-rest): única fuente de verdad entre web y API |
| Dominio | `packages/domain`: FSM, Result, Specifications, reglas de avance, hash chain. Sin I/O |
| Datos | PostgreSQL 16 + Drizzle ORM (migraciones versionadas) |
| Colas | `pg-boss` (en el mismo PostgreSQL) |
| Archivos | Disco local; en producción Nginx los entrega con `X-Accel-Redirect` |
| Documentos | Plantillas `.docx` con etiquetas `<<CAMPO>>`; conversión a PDF con Gotenberg 8 |
| Correo | nodemailer por SMTP (dev: Mailpit) |
| Calidad | Biome, TypeScript `strict`, Vitest, Playwright, Turbo, pnpm workspaces |

### 1.2 Arquitectura

SITUNSA es una aplicación web de **tres niveles**. Un único contenedor
contiene Nginx, la SPA y la API. Junto a él corren PostgreSQL, que guarda los
datos y también las colas, y el conversor de documentos. El resto de servicios
es externo y en parte opcional.

![Figura 1. Arquitectura de despliegue de SITUNSA](img/arquitectura.svg)

#### Componentes

| Componente | Responsabilidad | Tecnología |
|---|---|---|
| **Navegador (SPA)** | Interfaz de cada rol. Guarda el token de acceso solo en memoria y valida cada respuesta contra el contrato. | React 19, Vite, TanStack Router/Query, Tailwind |
| **Nginx** | Sirve la SPA, reenvía `/api/` a la API y entrega los archivos protegidos desde el disco. | Nginx |
| **API** | Autenticación, autorización y reglas del trámite. Es la única que escribe en la base. | Fastify, ts-rest, Zod |
| **Workers** | Tareas en segundo plano dentro del mismo proceso de la API: correos, recordatorios, estados del taller, sincronización con Drive. | pg-boss |
| **PostgreSQL** | Datos, colas de pg-boss y la cadena de auditoría. | PostgreSQL 16, Drizzle |
| **Disco** | PDF cargados y formatos generados (`DOCS_VOLUME_PATH`). | Sistema de archivos |
| **Gotenberg** | Convierte a PDF los formatos Word generados. | Gotenberg 8 (LibreOffice) |
| **SMTP** | Envío de correos (activación, observaciones, avances). | Relay institucional; Mailpit en dev |
| **Google** *(opcional)* | Ingreso con cuenta `@unsa.edu.pe`, respaldo en Drive y correo entrante por IMAP. | OIDC, Drive API, IMAP |

#### Capas de la API

Cada petición atraviesa cuatro capas, y cada una solo conoce a la siguiente:

1. **Transporte** (`*.routes.ts`): valida la entrada con el esquema Zod del
   contrato y llama al use case. No contiene reglas de negocio.
2. **Use cases** (`use-cases/<accion>/`): autorizan al actor, abren la
   transacción (`uow.run`), consultan al dominio y persisten. Devuelven un
   `Result`.
3. **Dominio** (`@pis/domain`): reglas puras, sin I/O. Incluye la máquina de
   estados, las reglas de avance por clave de subetapa, los días hábiles y la
   cadena de hash.
4. **Persistencia e infraestructura**: Drizzle, almacenamiento de archivos,
   generación de DOCX y XLSX, y correo.

#### Recorrido de una petición: finalizar una subetapa

1. La Secretaría pulsa **Finalizar**. La SPA envía `POST /api/...` con el token
   Bearer.
2. Nginx reenvía la petición a la API, y Fastify valida el cuerpo contra el
   contrato.
3. El use case comprueba el permiso (`seguimiento.aprobar`) y el alcance, y abre
   una transacción.
4. El dominio decide si la subetapa puede cerrarse: documentos exigidos,
   subetapas obligatorias, transición válida.
5. En la **misma transacción** se actualiza el seguimiento y se agrega el
   evento a la cadena de auditoría. Si algo falla, se revierte todo.
6. Tras el commit se encola el correo al tesista. Un worker lo envía por SMTP
   segundos después.

#### Descarga de un documento

La API **nunca carga el PDF en memoria**. Autoriza la descarga y responde con la
cabecera `X-Accel-Redirect: /protected-files/...`; Nginx lee el archivo del disco
y lo envía. La ruta `/protected-files/` es interna: no se puede pedir
directamente desde el navegador. En desarrollo, sin Nginx (`DOCS_ENTREGA=stream`),
la API transmite el archivo en streaming.

## 2. Estructura del repositorio

```
apps/api            Fastify: transporte (*.routes.ts) → use cases → dominio/persistencia
  src/modules/      Un módulo por área (solicitudes, expedientes, seguimiento,
                    documentos, formatos, numeracion, grupos-documentos, talleres,
                    taller-config, tesistas, autoridades, asesores, cierre,
                    reportes, notificaciones, seguridad, auth, configuracion,
                    catalogos)
  src/infra/        auth, db (UoW), docx, email/mail, http (errores), jobs (pg-boss),
                    pdf, storage (local + Google Drive), xlsx, zip
  src/scripts/      verificar-auditoria, obtener-drive-token, probar-documentacion
apps/web            SPA: src/routes, src/api (fetch + Zod), src/components/{ui,domain,layout}
packages/domain     Kernel puro: expediente (FSM, catálogo, reglas, plazos),
                    documentos (etiquetas, plantillas), taller, audit (hash chain)
packages/contracts  Esquemas Zod + contratos ts-rest
packages/db         Drizzle: src/schema, src/seed, drizzle/ (migraciones SQL)
e2e/                Playwright (flujos por rol y flujo completo de titulación)
deploy/             Dockerfile.render, nginx.render.conf, entrypoint.sh,
                    docker-compose.prod.yml, backup/
docs/               Requisitos, dominio, operaciones, SDD, manuales
```

**Reglas de importación:** `apps/*` puede importar `packages/*`; `packages/*`
nunca importa `apps/*`; `domain` no importa `db` ni `contracts`.

## 3. Modelo de dominio

### 3.1 Estados del expediente

```
REGISTRADO → EN_PLAN → PLAN_APROBADO → EN_BORRADOR → EN_DICTAMEN →
APTO_SUSTENTACION → SUSTENTADO → EN_VALIDACION → EN_APROBACION → TITULO_EMITIDO
```

Además: `OBSERVADO` (vuelve al estado de origen al levantar la observación),
`DESAPROBADO_TRUNCO` y `ANULADO` (baja lógica). Las subetapas pasan por
`NO_INICIADO → EN_CURSO → FINALIZADO`, y los documentos por
`PENDIENTE → CARGADO → (OBSERVADO ⇄ CARGADO) → APROBADO`.

Detalle completo y diagramas: `docs/02-domain/state-machine.md`.

### 3.2 Catálogo de etapas y reglas de avance

- `packages/domain/src/expediente/seguimiento-catalogo.ts` define las 7 etapas y
  las 32 subetapas (`FLUJO_TITULACION`), con plazos y oficinas. Las subetapas
  retiradas el 10-12-2026 y su destino están en `CLAVES_SUBETAPA_RETIRADAS`; la
  migración 0034 movió los expedientes en curso.
- Cada subetapa tiene una **clave estable** (`CLAVES_SUBETAPA`, por ejemplo
  `E3_SORTEO_JURADOS`). Las reglas de avance (`reglas-avance.ts`) se asocian a la
  clave, **nunca al nombre ni al orden**, para que el área pueda renombrar o
  insertar subetapas desde Configuración sin romper las guardas.
- `CLAVES_CIERRE_AUTOMATICO` lista las subetapas que el sistema puede cerrar solo
  cuando se registra su evento (dictamen, designación, acta, documento…).
- Una etapa no cierra con subetapas obligatorias pendientes ni sin los documentos
  del checklist (`checklist-catalogo.ts` y la configuración en BD).

### 3.3 Cadena de custodia

Cada transición se registra en `auditoria_transiciones` con un hash SHA-256
encadenado al anterior (`packages/domain/src/audit/cryptographic-trail.ts`).

- Solo `appendAuditoria` (o el seed) escribe en esa tabla, **en la misma
  transacción** que el cambio, e incluye en el hash el `actorDni`.
- `pnpm --filter @pis/api verificar-auditoria` recorre y recalcula cada cadena.
  Debe terminar con código 0 después de tocar la auditoría o de restaurar un
  respaldo.

## 4. Patrones obligatorios del backend

### 4.1 Use cases con Result y Unit of Work

```ts
const r = await uow.run(async (tx) => {
  const gate = assertTransition(exp.estado, "PLAN_APROBADO");
  if (!gate.ok) return fail(gate.error);        // Result fallido ⇒ ROLLBACK
  await tx.update(expedientes).set({ estado: "PLAN_APROBADO" }).where(eq(expedientes.id, id));
  await appendAuditoria(tx, { /* misma transacción */ });
  return ok({ id });
});
if (!r.ok) return r;
await enqueueCorreo({ expedienteId: id, asunto, titulo, texto }); // solo después del commit
return r;
```

- Los errores de negocio se devuelven como `Result<T, DomainError>`; **nunca
  `throw`**.
- `uow.run` revierte si el callback devuelve `ok: false` o si lanza.
- Repositorios y helpers reciben `DbExecutor` (conexión o transacción), nunca el
  pool.
- Los correos se encolan **después** del commit.

### 4.2 Errores HTTP

`infra/http/manejador-errores.ts` es el único punto que traduce excepciones:
PostgreSQL 23505 → 409 `DATOS_DUPLICADOS`, 23503 → 409, 22xxx → 400 y el resto →
500 genérico con id de correlación. Nunca `reply.send(err)` ni exponer SQL. Los
routers ts-rest se registran con `OPCIONES_TS_REST` (validación →
`VALIDACION_FALLIDA`).

### 4.3 Rutas nativas Fastify

La subida multipart, las descargas y los reportes en archivo (XLSX del Consejo)
son rutas nativas de Fastify, no ts-rest. Tipar con el genérico de la ruta:

```ts
app.get<{ Params: { id: string } }>(url,
  { preHandler: async (req, reply) => requireAuth(req, reply) }, handler);
```

### 4.4 Frontend

- Usa `fetch` + `Schema.parse()` de `@pis/contracts`, no `@ts-rest/react-query`.
- Importa valores de dominio por **ruta profunda**
  (`@pis/domain/dist/expediente/dias-habiles.js`), nunca del barrel: el barrel
  arrastra `node:crypto`. Los `import type` son seguros.
- Los estilos se componen con las primitivas de `components/ui/` (Button, Card,
  Tabs, Field, DataTable…). Prohibido crear estilos ad hoc fuera de `ui/`.
- Los guards de rutas de la web (`api/guard.ts`) solo ocultan y redirigen; **la
  API revalida todo**.

## 5. Seguridad

### 5.1 Autenticación

- **Bearer JWT** de acceso (15 min, solo en memoria) y **refresh rotativo**
  en cookie HttpOnly (8 h). Bloqueo tras 5 intentos fallidos durante 15 minutos,
  controlado por `BLOQUEO_CUENTA` (apagado en la entrega inicial; ver §8).
- **Respuesta única**: todo ingreso rechazado devuelve `CREDENCIALES_INVALIDAS`
  con el mismo mensaje y hace la misma comparación bcrypt (contra un hash
  señuelo si no hay cuenta o clave), para no revelar qué cuentas existen.
- **Accesos fallidos**: el motivo real se guarda en `intentos_acceso` (cuenta,
  vía, motivo, IP y navegador; **nunca lo tecleado**). Se borran a los 90 días.
- **Google OIDC** (`login-google.use-case.ts`): solo cuentas del dominio
  `GOOGLE_DOMINIO` (claim `hd` + correo) que ya existen y están activas. No crea
  cuentas. La web obtiene el Client ID de `GET /api/auth/google/config`.
- **Enlaces de activación** de un solo uso (`/activar?token=…`, 72 h) y
  restablecimiento en `/restablecer`, que no revela si la cuenta existe.
- **Cambio de la clave propia**: `POST /api/auth/cambiar-clave`
  (`cambiar-clave.use-case.ts`). Exige la clave actual, que cuenta para el
  bloqueo como el login, y revoca las demás sesiones del usuario (conserva la
  del refresh actual). Política de clave: `ClaveNuevaSchema` (8+ caracteres,
  letras y números).
- **Cookie de refresh** `pis_refresh` (HttpOnly, SameSite=Strict, path
  `/api/auth`). Lleva `Secure` según `COOKIE_SECURE`; vacío = solo con
  `NODE_ENV=production`. Detrás de HTTP sin TLS debe ser `false` o el navegador
  la descarta y la sesión no sobrevive a un F5.
- **IP real del cliente**: `TRUST_PROXY` lista los proxies de confianza
  (`config/proxy-confiable.ts`, formato de *proxy-addr*). Se rechazan `true` y
  los números de saltos, que en Fastify 5 confían en cualquier
  `X-Forwarded-For` y permiten falsear la IP (y saltarse el límite de
  peticiones).
- El stub `x-user-dni` (`middleware/stub-auth.ts`) solo se activa con
  `AUTH_STUB=1` en desarrollo. **Nunca en producción.**

### 5.2 Autorización

`autorizar(actor, { permiso, alternativas?, expedienteId? })` combina:

- **RBAC** con permisos `modulo.accion`. Módulos: seguridad, inscripciones,
  taller, pagos, expedientes, documentos, seguimiento, portal_alumno,
  portal_asesor, aprobaciones, sustentacion, validaciones, notificaciones,
  auditoria, reportes. Acciones: ver, crear, editar, eliminar, aprobar,
  exportar.
- **Alcance por registro**: el tesista solo ve su expediente y carga en la
  subetapa activa (RN-06); el asesor solo ve lo asignado (RN-07).
- Un 403 queda auditado; un UUID inválido responde 404.

Roles sembrados (`packages/db/src/seed/roles-permisos.ts`): `ADMIN_SISTEMA`,
`RESP_TITULACION`, `RESP_AREA`, `VALIDADOR_TALLER`, `RESP_TALLER`, `ASESOR`,
`JURADO`, `TESISTA`, `AUTORIDAD`. En la web, los roles de sesión `ADMIN_FIPS` y
`SECRETARIA` ven las secciones de administración (desde la migración 0035, la
Secretaría tiene los mismos permisos que el administrador).

**Cuentas desactivadas.** `perfilDe` solo devuelve roles de usuarios con
`usuarios.activo = true`: al desactivar una cuenta pierde todos sus permisos en
la petición siguiente, aunque su JWT de acceso siga vigente, y sus sesiones se
revocan en la misma transacción.

Matriz completa: `docs/02-domain/permissions-matrix.md`.

### 5.3 Gestión de cuentas (página Usuarios)

Módulo `apps/api/src/modules/usuarios/` y contrato `usuarios.contract.ts`
(`/api/usuarios`). Permisos `seguridad.ver` (listar), `seguridad.crear` (alta) y
`seguridad.editar` (editar, desbloquear, enviar acceso); solo `ADMIN_SISTEMA`
los tiene (implícitos).

| Endpoint | Caso de uso |
|---|---|
| `GET /api/usuarios` | Todas las cuentas con estado (`ACTIVA`, `SIN_ACTIVAR`, `BLOQUEADA`, `DESACTIVADA`) y último acceso (máximo de `sesiones.creada_at`) |
| `GET /api/usuarios/accesos-fallidos?dias=7` | Ingresos rechazados de los últimos 1–90 días: total y los 200 más recientes (`seguridad.ver`) |
| `POST /api/usuarios` | Alta del personal (`ADMIN_FIPS`, `SECRETARIA`, `DECANO`) con sus roles RBAC y enlace de activación **tras el commit** |
| `PATCH /api/usuarios/:id` | Activar/desactivar y cambio de rol del personal (revocan sesiones) o de su correo (anula sus enlaces y el vínculo con Google; sin clave, emite otra activación) |
| `POST /api/usuarios/:id/desbloquear` | Pone a cero los intentos y el bloqueo |
| `POST /api/usuarios/:id/enviar-acceso` | Enlace de activación (sin clave) o de restablecimiento (con clave) |

Las reglas son puras, en `@pis/domain` (`seguridad/cuentas.ts`): nadie se
desactiva ni cambia su propio rol, el rol solo cambia entre roles del personal y
siempre queda una cuenta de administración activa. Para que dos cambios
simultáneos no dejen el sistema sin administradores, el caso de uso bloquea las
filas de administración activas con `SELECT … FOR UPDATE` antes de contar. La
auditoría de cuentas va al log estructurado (canal `auditoria-usuarios`), no a
la cadena de custodia, que es solo de expedientes.

«Olvidé mi clave» (`POST /api/auth/restablecer`, público) envía como máximo
`MAX_ENLACES_RESTABLECER_HORA` (3) enlaces por cuenta y hora. Pasado el tope
responde igual (202), no envía nada y el último enlace sigue vigente. Los envíos
de la administración no tienen tope, pero cuentan para el de la cuenta.

La **primera** cuenta de administración de una base vacía se crea desde el
servidor con `deploy/servidor/crear-cuenta.sh` (ver 12.1).

## 6. Archivos y documentos

- `LocalStorageService` guarda rutas absolutas bajo `DOCS_VOLUME_PATH`.
- La entrega usa `entregarArchivo()`: X-Accel-Redirect a `/protected-files/` en
  producción y streaming en desarrollo (`DOCS_ENTREGA`). Pase siempre
  `contentType` si el archivo no es PDF.
- La web descarga con Bearer (`abrirArchivoProtegido`), nunca con un enlace
  directo.
- **Mesa de Partes, límites** (`LIMITES_SOLICITUD` en `@pis/contracts`): 40 MB
  por archivo, 60 MB por envío y 20 archivos; hasta 5 envíos leídos a la vez
  (`recepcion-archivos.ts`). Solo se admiten los documentos del trámite y los que
  agregó el área, uno por requisito. Un mismo DNI puede tener varios trámites.
  Nginx admite 64 MB (`client_max_body_size`): si se sube el límite, hay que
  subirlo también en el proxy de entrada.
- **Mesa de Partes, anti-robots** (`reto-solicitud.ts`): el navegador pide
  `GET /api/v1/public/reto`, busca un número cuyo SHA-256 cumpla la dificultad y
  lo envía en `x-reto` y `x-reto-solucion`. Cada reto sirve una vez y vence a los
  10 minutos. No usa servicios externos. Los usados se recuerdan en memoria: con
  más de una instancia de la API habría que guardarlos en la base.
- **Mesa de Partes:** la fotografía solo en JPG y el resto en PDF, validados por
  *magic bytes* en `modules/solicitudes/archivos-solicitud.ts`.
- **Generación de formatos:** las plantillas `.docx` tienen etiquetas `<<CAMPO>>`
  (`packages/domain/src/documentos/etiquetas.ts` y `plantillas.ts`). Las
  etiquetas sin dato se conservan y se informan como pendientes. La conversión a
  PDF la hace Gotenberg (`infra/docx/docx-to-pdf.ts`, `GOTENBERG_URL`).
- **Copia en Google Drive** (`GOOGLE_DRIVE_ENABLED`, opcional): un worker
  sincroniza en segundo plano una carpeta por expediente. El sistema funciona
  igual sin Drive. Configuración en 6.1.

### 6.1 Configurar la copia en Google Drive

El sistema puede dejar en Google Drive una copia de los documentos de cada
expediente. La copia principal sigue siendo la del servidor, y Drive **no
sustituye** al respaldo diario (13.1), que además incluye la base de datos.

![Figura 2. Recorrido de un documento hasta Google Drive](img/drive/01-recorrido.svg)

> Las figuras 3 a 5 son **esquemas** de las páginas de Google, no capturas: Google
> cambia a veces el aspecto o el nombre de los botones.

**Antes de empezar.** Elija la cuenta de Google que guardará las copias.
Conviene una cuenta institucional del área y no una personal: el permiso alcanza
a todo el Drive de esa cuenta, y los archivos ocupan su espacio.

#### Paso 1. Crear el proyecto y activar la API de Drive

1. Entre a [console.cloud.google.com](https://console.cloud.google.com) con esa
   cuenta y cree un proyecto (p. ej. `SITUNSA`). Si ya existe uno para el botón
   «Acceder con Google», use el mismo.
2. En **APIs y servicios → Biblioteca**, busque **Google Drive API** y pulse
   **Habilitar**.

#### Paso 2. Indicar quién puede autorizar la aplicación

En **Google Auth Platform**, pulse **Comenzar** si es la primera vez y complete
el nombre de la aplicación y el correo de contacto. Luego, en **Público**:

![Figura 3. Esquema: tipo de usuario y estado de publicación](img/drive/02-publico.svg)

- Con una cuenta `@unsa.edu.pe`, elija **Interno**. Esta opción solo aparece si el
  proyecto pertenece a la organización de la universidad.
- Con una cuenta `@gmail.com`, elija **Externo** y pulse **Publicar app**. Si queda
  en estado *Prueba*, **el token vence a los 7 días** y las copias se detienen.

#### Paso 3. Crear el cliente de OAuth

En **Google Auth Platform → Clientes → Crear cliente**:

![Figura 4. Esquema: datos del cliente de OAuth](img/drive/03-cliente.svg)

El sistema usa **un solo cliente** para Drive y para el botón «Acceder con
Google». Si el botón ya funciona, no cree otro: abra el cliente existente y
agregue solo la URI de redireccionamiento (4).

#### Paso 4. Crear la carpeta de destino

En el Drive de esa cuenta, cree una carpeta (p. ej. `SITUNSA_EXPEDIENTES`), ábrala
y copie su ID de la barra de direcciones:

![Figura 5. Dónde está el ID de la carpeta](img/drive/04-carpeta.svg)

#### Paso 5. Obtener el token

Se hace en una computadora con el proyecto instalado (sección 9) y un navegador,
no en el servidor. En su `.env` escriba:

```dotenv
GOOGLE_CLIENT_ID=…apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=…
GOOGLE_DRIVE_SHARED_DRIVE_ID=…   # el ID del paso 4, sea carpeta o unidad compartida
```

Cada variable debe aparecer **una sola vez** en el archivo. Después ejecute:

![Figura 6. Programa que obtiene el token](img/drive/05-terminal.svg)

1. Escriba los dos comandos desde la carpeta del proyecto.
2. Abra el enlace, elija la cuenta que guardará las copias y acepte. Si Google
   avisa que no verificó la aplicación, entre en **Configuración avanzada** y
   continúe: es la aplicación que usted acaba de crear.
3. El token queda guardado en el `.env`, en `GOOGLE_DRIVE_REFRESH_TOKEN`. No se
   muestra en pantalla.

#### Paso 6. Activarlo en el servidor

En el `.env` del servidor ponga estas cinco variables, con los valores que quedaron
en el de su computadora:

```dotenv
GOOGLE_DRIVE_ENABLED=true
GOOGLE_DRIVE_SHARED_DRIVE_ID=…
GOOGLE_DRIVE_REFRESH_TOKEN=…
GOOGLE_CLIENT_ID=…
GOOGLE_CLIENT_SECRET=…
```

Aplique el cambio (`restart` no basta: no vuelve a leer el `.env`):

```bash
cd ~/situnsa
docker compose --env-file .env -f deploy/docker-compose.prod.yml up -d web
```

`GOOGLE_CLIENT_ID` también hace aparecer el botón «Acceder con Google». Para que
funcione, la dirección del sistema debe estar en los orígenes de JavaScript del
cliente (3 en la figura 4).

#### Paso 7. Comprobar

Genere o suba un documento en un expediente. En menos de un minuto debe aparecer
en Drive:

![Figura 7. Carpetas que crea el sistema en Google Drive](img/drive/06-resultado.svg)

Para ver el estado de los envíos en el servidor (`completed` = copiado, `retry` =
se reintentará, `failed` = no se copió):

```bash
docker compose --env-file .env -f deploy/docker-compose.prod.yml exec postgres \
  sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "
    SELECT state, count(*), max(left(output::text, 120)) AS motivo
    FROM pgboss.job WHERE name = '\''sync-drive-institucional'\'' GROUP BY state;"'
```

#### Si algo falla

| Mensaje o síntoma | Causa y solución |
|---|---|
| `redirect_uri_mismatch` al abrir el enlace | La URI del paso 3 no es idéntica a `http://localhost:3333/oauth2callback`. |
| `org_internal` | La aplicación es **Interna** y se eligió una cuenta de fuera de la organización. |
| `admin_policy_enforced` | El administrador de Google de la universidad restringe el acceso a Drive: debe autorizar la aplicación. |
| `invalid_grant` en los envíos | El token venció o fue revocado: 7 días en estado *Prueba*, 6 meses sin uso, o acceso retirado en la cuenta. Repita los pasos 5 y 6. |
| `File not found` | El ID de la carpeta es incorrecto o la cuenta no tiene acceso a ella. |
| `Google Drive API has not been used…` | Falta habilitar la API (paso 1). |

Cada envío se intenta hasta seis veces. Si falla siempre, el documento sigue en el
servidor, pero **no se vuelve a enviar solo** al corregir la causa: hay que
generarlo de nuevo o subir otra versión.

#### Cuidado del token

- El token permite leer, cambiar y borrar **todo el Drive** de la cuenta. Trátelo
  como una contraseña: solo en el `.env`, nunca en Git, correos o capturas.
- Para cambiarlo, retire el acceso de la aplicación en
  [myaccount.google.com/connections](https://myaccount.google.com/connections) y
  repita los pasos 5 y 6. Entre un paso y otro no se copia nada a Drive; los
  archivos que ya están allí no se borran.
- Cambiar `GOOGLE_CLIENT_ID` también invalida el token: hay que obtener otro.
- Con una **unidad compartida** puede usarse una cuenta de servicio
  (`GOOGLE_SERVICE_ACCOUNT_KEY_FILE`) en lugar del token, pero
  `docker-compose.prod.yml` no monta ese archivo: habría que añadirlo.

## 7. Colas y tareas en segundo plano

`pg-boss` corre sobre el mismo PostgreSQL (esquema `pgboss`). Colas
(`infra/jobs/colas.ts`):

| Cola | Uso |
|---|---|
| `correos` | Envío de correos (siempre encolados después del commit) |
| `recordatorios` | Aviso de subetapas vencidas y recordatorios de plazos (lunes a viernes, 07:00 hora de Lima) |
| `revision-documentos` | Análisis documental (experimental, `ANALISIS_DOCUMENTAL_ENABLED`) |
| `sync-drive-institucional` | Sincronización con Google Drive |
| `inbound-email-check` | Lectura de correo entrante por IMAP cada 5 minutos (`INBOUND_EMAIL_ENABLED`) |
| `limpieza-accesos` | Borra los accesos fallidos de más de 90 días (00:30 hora de Lima) |
| `estados-taller` | Cambios de estado diarios del Taller de Tesis (00:10 hora de Lima, y también al arrancar) |

## 8. Variables de entorno

Plantilla: `.env.example`. En desarrollo la API carga el `.env` de la raíz con
`config/cargar-env.ts`, que debe ser el **primer import** de `server.ts`. En
producción las inyecta el orquestador (Render o Compose).

| Variable | Uso |
|---|---|
| `PORT` | Puerto de la API (3001 en dev) |
| `DATABASE_URL` | Conexión PostgreSQL |
| `JWT_SECRET` | Firma HS256, **mínimo 32 caracteres; obligatoria en producción** |
| `DOCS_VOLUME_PATH` | Carpeta de documentos |
| `DOCS_ENTREGA` | `accel` (Nginx) o `stream`. Vacío: `accel` en producción, `stream` en dev |
| `GOTENBERG_URL` | Conversor DOCX → PDF (por defecto `http://localhost:3002`) |
| `APP_URL` | URL pública para los enlaces de los correos (en Render, si falta, `RENDER_EXTERNAL_URL`) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE`, `MAIL_FROM` | Correo. Sin `SMTP_HOST` los correos solo se registran en el log |
| `GOOGLE_CLIENT_ID`, `GOOGLE_DOMINIO` | Botón «Acceder con Google» (vacío = sin botón). Dominio por defecto `unsa.edu.pe` |
| `AUTH_STUB` | `1` solo en dev/curl. **Siempre `0` en producción** |
| `DEMO_PASSWORD` | Clave de los usuarios del seed demo. Solo dev |
| `SEED_MODE` | En el contenedor: `demo` (por defecto) o `base`. **En producción debe ser `base`** |
| `GOOGLE_DRIVE_ENABLED`, `GOOGLE_DRIVE_SHARED_DRIVE_ID`, `GOOGLE_DRIVE_REFRESH_TOKEN`, `GOOGLE_CLIENT_SECRET` | Copia opcional en Drive (6.1). También admite `GOOGLE_SERVICE_ACCOUNT_KEY_FILE` |
| `INBOUND_EMAIL_ENABLED`, `IMAP_*` | Correo entrante opcional |
| `ANALISIS_DOCUMENTAL_ENABLED`, `PDF_EXTRACTOR_MODE`, `PDF_SANDBOX_QUEUE`, `GEMINI_*` | Análisis documental experimental |
| `RATE_LIMIT_MAX` | Límite de peticiones por minuto e IP (500 por defecto) |
| `SOLICITUDES_POR_HORA` | Envíos de la Mesa de Partes por hora e IP (30 por defecto). Requiere `TRUST_PROXY` correcto; si no, todos comparten el cupo |
| `BLOQUEO_CUENTA` | `1` bloquea la cuenta 15 minutos tras 5 intentos fallidos; `0` lo apaga (no cuenta fallos e ignora bloqueos vigentes). Sin la variable queda activo; el instalador y `docker-compose.prod.yml` lo dejan en `0` en la entrega inicial |
| `TRUST_PROXY` | Proxies de confianza para leer la IP real: lista de IPs, CIDR o nombres (`loopback`, `uniquelocal`). Ej.: `loopback,10.100.100.93`. Vacío = ninguno. No acepta `true` ni números |
| `COOKIE_SECURE` | `true`/`false` fuerza el atributo `Secure` de la cookie de sesión. Vacío = según `NODE_ENV`. Con HTTP sin TLS: `false` |
| `VITE_API_URL` | Vacío = mismo origen por el proxy `/api` (necesario para la cookie de sesión) |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DOCKER_VOLUMES_PATH`, `PROD_PORT` | Docker Compose |

## 9. Instalación para desarrollo

**Requisitos:** Node.js 20 o superior, pnpm 9 o superior, Docker con Compose y Git.

```bash
make install            # pnpm install
cp .env.example .env    # ajustar si hace falta
make setup              # Postgres + Mailpit, migraciones y seed demo (idempotente)
make dev                # Postgres/Mailpit en Docker; API y web en el host con recarga
```

| Servicio | URL |
|---|---|
| Web (Vite) | http://localhost:5173 |
| API | http://localhost:3001 (`/api/health`, documentación en `/docs`) |
| PostgreSQL | localhost:5432 |
| Mailpit | http://localhost:8025 (SMTP en :1025) |
| Gotenberg | http://localhost:3002 |

Usuarios del seed demo (clave = `DEMO_PASSWORD`, por defecto `x`): administración
`00000001`, Secretaría `00000002`, asesor `87654321`, tesistas `12345678` y
`11223344`. **Solo en local.**

El volumen `pgdata` sobrevive a `docker compose down`; solo `down -v` lo borra.
Después de `down -v`, repita `make setup`.

## 10. Flujo de trabajo y calidad

| Momento | Comando |
|---|---|
| Al programar | `make dev` |
| Antes de cada commit | `make check` (Biome + typecheck + Vitest) |
| Antes de abrir un PR | `make prod-local` (misma imagen que producción, Nginx X-Accel en el puerto 80; `PROD_PORT=8088` si el 80 está ocupado). Se baja con `make prod-down` |
| E2E de API | `E2E_BASE_URL=http://localhost:5173 pnpm --filter pis-e2e test flujo-titulacion`. Crea datos: **nunca contra producción** |

La CI (`.github/workflows/ci.yml`) ejecuta `verify` (Biome + typecheck + Vitest)
y `e2e-api` (con PostgreSQL y Mailpit como servicios).

**Convenciones:** código en inglés y comentarios y documentación en español.
Commits como `feat(rf-01): …`, `fix(api): …`, `docs(…): …`. Un spec por use
case y tests puros de dominio (menos de 100 ms). Sin `any` (Biome lo bloquea):
use `unknown` + narrowing o Zod.

**Si `make check` falla con «Exec format error»:** es el *shim* de pnpm sin
shebang, que Turbo no puede lanzar; no es un error del código. Corra el gate a
mano: `npx biome check .`, compile `packages/domain`, `packages/contracts` y
`packages/db` con `npx tsc -p tsconfig.json`, luego `npx tsc --noEmit` en cada
paquete y `npx vitest run` en la raíz.

## 11. Base de datos y migraciones

- Toda tabla o cambio de esquema necesita una **migración Drizzle**:
  `pnpm --filter @pis/db db:generate` y luego `db:migrate`. `db:push` es solo un
  atajo de prototipado: **no vale para CI ni producción**.
- drizzle-kit no resuelve los sufijos `.js` de NodeNext. Por eso
  `db:generate`/`db:push` compilan primero (`tsc → dist/`) y apuntan al esquema
  compilado (`DRIZZLE_SCHEMA`, ver `drizzle.config.ts`). No cambie este flujo sin
  probar contra un PostgreSQL local.
- Seeds: `db:seed:base` carga solo catálogos y roles (apto para producción);
  `db:seed` agrega datos demo (**solo dev**).
- **Al fusionar ramas con migraciones:** el migrador solo aplica las migraciones
  cuyo `when` (en `drizzle/meta/_journal.json`) es **mayor** que el de la última
  aplicada. Si renumera una migración, suba también su `when`, o se saltará
  **sin avisar** en las bases que ya están más adelante. Valide migrando desde
  cero y sobre una copia de la base de desarrollo.

Tablas principales (`packages/db/src/schema/`): usuarios y seguridad (roles,
permisos), solicitudes, expedientes, subetapas y catálogo del proceso,
documentos (con observaciones y revisiones), formatos y numeración, grupos de
documentos, mensajes y notificaciones, cierre (jurados, sustentación,
validaciones), autoridades, programas, talleres (operativa y v1), tokens de
acceso, idempotencia y `auditoria_transiciones`.

## 12. Despliegue en producción

### 12.1 Servidor Ubuntu (instalador)

Para un servidor propio, el camino recomendado es el instalador
`deploy/servidor/desplegar.sh`; para actualizar después, `actualizar.sh`
(§13.4).
Guía completa, con HTTPS, correo, cortafuegos y respaldos:
**`docs/04-operations/despliegue-ubuntu.md`**.

```bash
git clone -b demo https://github.com/grupo10pis2026-byte/situnsa.git ~/situnsa
SEED_MODE=base URL_PUBLICA=https://titulacion.example.edu.pe PUERTO=127.0.0.1:8081 \
  TRUST_PROXY="loopback,172.16.0.0/12" bash ~/situnsa/deploy/servidor/desplegar.sh
bash ~/situnsa/deploy/servidor/crear-cuenta.sh      # primera cuenta de administración
```

El instalador comprueba requisitos (Docker, Compose v2, espacio libre), genera
el `.env` con secretos propios (permisos 600, sin regenerarlos al actualizar),
levanta el compose, verifica la salud y la cadena de custodia, informa si la
base tiene datos demo y deja programados los respaldos. `crear-cuenta.sh` pide
los datos de forma interactiva (la clave no queda en el historial) y crea la
cuenta con sus roles RBAC; el resto de cuentas se gestiona desde **Sistema →
Usuarios**.

### 12.2 Docker Compose (manual)

`deploy/docker-compose.prod.yml` levanta:

| Servicio | Contenido |
|---|---|
| `postgres` | PostgreSQL 16 con volumen persistente |
| `gotenberg` | Conversor de documentos |
| `web` | Una imagen (`deploy/Dockerfile.render`) con Nginx, la SPA y la API. Al arrancar (`entrypoint.sh`) espera la base, aplica migraciones, ejecuta el seed y levanta Nginx y la API |
| `backup` | Perfil opcional de respaldos programados |

```bash
docker compose -f deploy/docker-compose.prod.yml up -d --build
docker compose -f deploy/docker-compose.prod.yml --profile backup up -d backup
```

Los datos quedan en `DOCKER_VOLUMES_PATH` (por defecto
`../docker-volumes/grupo10-proyecto/`): `postgres-local/`, `documentos/` y
`backups/`.

**Usuarios dentro del contenedor `web`.** La API, las migraciones y el seed corren
con el usuario `node` (uid 1000), sin privilegios: no pueden modificar el código ni
la configuración. Solo son root el arranque y el proceso principal de Nginx.

- En cada arranque, los archivos de `documentos/` que sean de otro usuario pasan a
  `node`. Por eso no hay que hacer nada al actualizar ni al restaurar un respaldo.
- Si `node` no puede escribir en esa carpeta, el contenedor se detiene **antes de
  tocar la base** y el log dice `no puede escribir en …`. Revise que el disco no
  esté lleno ni montado en solo lectura.
- `docker compose exec web …` entra como root. Para ejecutar algo que **escriba
  archivos**, añada `-u node`; si no, la API no podrá modificarlos hasta el
  siguiente arranque.

**Lista de verificación antes de abrir el sistema a usuarios:**

- [ ] `SEED_MODE=base` (si no, se crean los usuarios demo con clave `x`).
- [ ] `JWT_SECRET` propio, de 32 caracteres o más.
- [ ] `AUTH_STUB=0`.
- [ ] `APP_URL` con la URL pública real.
- [ ] SMTP institucional configurado y probado.
- [ ] `GOOGLE_CLIENT_ID` con los orígenes de producción autorizados (si se usa Google).
- [ ] Respaldos programados y copia fuera del servidor.
- [ ] `COOKIE_SECURE` y `TRUST_PROXY` acordes al acceso (HTTP/HTTPS, proxy).
- [ ] Crear la primera cuenta con `crear-cuenta.sh` y el resto desde Usuarios.

### 12.3 Render

`render.yaml` define el servicio web (Docker) y la base. **El plan gratuito no
tiene disco persistente ni respaldos:** los PDF se pierden en cada redeploy. Para
uso real se necesita un plan con disco persistente montado en
`/var/data/titulacion-docs`. Revise también `SEED_MODE` y `DEMO_PASSWORD`.

### 12.4 Comprobaciones tras desplegar

```bash
curl -s http://<host>/api/health          # {"ok":true,...}
curl -s http://localhost:3002/health      # Gotenberg
```

Después abra un expediente con documentos y descargue uno, para comprobar
X-Accel.

## 13. Operación

### 13.1 Respaldos

Objetivos: **RPO menor a 24 h** (un respaldo diario) y **RTO menor a 1 h**, con
**30 días de retención**.

| Pieza | Archivo |
|---|---|
| Base completa (`pg_dump` formato custom) | `situnsa-db-<SELLO>.dump` |
| Documentos | `situnsa-docs-<SELLO>.tar.gz` |
| Checksums | `situnsa-<SELLO>.sha256` |

- **Programado:** servicio `backup`, todos los días a las 07:00 UTC (02:00 en
  Arequipa). Se ajusta con `BACKUP_CRON` y `BACKUP_RETENCION_DIAS`.
- **Inmediato:** `make backup` (antes de una migración o un cambio riesgoso).
- **Copie los respaldos fuera del servidor.** Un respaldo en el mismo disco no
  protege ante la pérdida del disco.

### 13.2 Restaurar

```bash
make restore SELLO=20261005T070000Z
```

Detiene la API, verifica los checksums, restaura la base en una sola transacción,
guarda una copia de los documentos actuales (`situnsa-docs-previo-*.tar.gz`),
reemplaza los documentos, arranca la API y ejecuta `verificar-auditoria`. Debe
responder «Cadena de custodia íntegra» (código 0). Si informa una cadena rota, el
respaldo no es confiable: restaure el anterior y escale a seguridad.

Procedimiento completo: `docs/04-operations/backup-restore.md`.

### 13.3 Tareas habituales

| Tarea | Cómo |
|---|---|
| Verificar la cadena de custodia | `pnpm --filter @pis/api verificar-auditoria` (dev) o `node apps/api/dist/scripts/verificar-auditoria.js` (contenedor) |
| Ver correos en dev | Mailpit, http://localhost:8025 |
| Diagnosticar un error 500 | Buscar en el log de la API el id de correlación que recibió el usuario |
| Reenviar el acceso a un tesista | Expediente → Datos → **Enviar enlace de acceso**, o **Sistema → Usuarios** |
| Alta, baja, desbloqueo o reenvío de acceso de cualquier cuenta | **Sistema → Usuarios** |
| Crear una cuenta de administración sin acceso web (base vacía, o se perdió el acceso) | `bash ~/situnsa/deploy/servidor/crear-cuenta.sh` |
| Auditoría de cuentas | Log de la API, canal `auditoria-usuarios` |
| Actualizar oficios y decretos | Documentos → Oficios y decretos → **Importar Excel** |

### 13.4 Actualizar el sistema

```bash
bash ~/situnsa/deploy/servidor/actualizar.sh --ver   # qué hay de nuevo
bash ~/situnsa/deploy/servidor/actualizar.sh         # actualiza
```

El script muestra los cambios y pide confirmación. Luego guarda aparte lo que se
haya cambiado a mano en el código del servidor, compila la versión nueva, **respalda**
la base y los documentos, reinicia y verifica la salud y la cadena de custodia. Los
datos, las cuentas y el `.env` se conservan; las migraciones se aplican al arrancar.
La aplicación se corta uno o dos minutos: conviene un momento sin uso.

El final debe decir `=== ACTUALIZADO: … ===`. Luego, abrir un expediente y descargar
un documento.

**Si algo sale mal:** antes del reinicio, el código vuelve solo a la versión anterior
y el servicio no se toca. Después del reinicio, el script muestra los comandos para
volver atrás con el respaldo recién hecho (las migraciones no se deshacen solas).

La primera vez el script aún no está en el servidor: ver cómo obtenerlo en
`docs/04-operations/despliegue-ubuntu.md`, §8.1.

Con Docker Compose sin el instalador (§12.2), el equivalente es:
`make backup`, `git pull` y
`docker compose -f deploy/docker-compose.prod.yml up -d --build`.

## 14. Cómo extender el sistema

### 14.1 Agregar o cambiar una subetapa

- **Sin reglas nuevas** (solo nombre, plazo, oficina u obligatoriedad, o una
  subetapa personalizada): desde **Sistema → Configuración**, sin tocar código.
- **Con reglas de avance:** agregue la clave en `CLAVES_SUBETAPA` y en
  `FLUJO_TITULACION`, la regla en `reglas-avance.ts` y, si corresponde, la clave
  en `CLAVES_CIERRE_AUTOMATICO`. Escriba una migración que inserte la subetapa en
  el catálogo y en los expedientes en curso (como la 0034) y tests de dominio de
  la regla.

### 14.2 Agregar un formato

- **Plantilla nueva sin datos nuevos:** desde **Documentos → Formatos**, sin
  código.
- **Con una etiqueta nueva:** agregue el dato en `plantillas.ts` (de dónde sale el
  valor de `<<NUEVA_ETIQUETA>>`), el campo en el formulario de Datos si el área lo
  debe llenar y un test de la plantilla.

### 14.3 Agregar un permiso o un rol

1. Agregue la clave `modulo.accion` al rol en `seed/roles-permisos.ts` y una
   migración que la inserte en las bases existentes (como la 0035).
2. Use `autorizar(actor, { permiso: "modulo.accion" })` en el use case.
3. Si cambia lo que ve cada rol, actualice `apps/web/src/api/guard.ts` y el menú
   (`components/layout/app-shell.tsx`).
4. Actualice `docs/02-domain/permissions-matrix.md`.

### 14.4 Agregar un endpoint

1. Defina el esquema Zod y la ruta en `packages/contracts`.
2. Cree el use case en `apps/api/src/modules/<modulo>/use-cases/<accion>/`, con
   Result, UoW y su spec.
3. Registre la ruta en `<modulo>.routes.ts`.
4. Consúmalo desde `apps/web/src/api/` con `fetch` + `Schema.parse()`.

Web y API se actualizan **en el mismo PR**.

## 15. Restricciones explícitas

- ❌ `any`.
- ❌ `throw` para errores de negocio.
- ❌ Cambiar tablas sin migración Drizzle.
- ❌ Seed demo en producción.
- ❌ Redis, MinIO u otros servicios extra.
- ❌ Buffers de PDF en memoria de Node.
- ❌ Cambiar contratos sin actualizar web y API en el mismo PR.

## 16. Documentación relacionada

| Documento | Contenido |
|---|---|
| `AGENTS.md` | Protocolo de codificación (obligatorio) |
| `README.md` | Puesta en marcha rápida y estado del proyecto |
| `docs/02-domain/state-machine.md` | Estados, etapas y transiciones |
| `docs/02-domain/permissions-matrix.md` | Roles y permisos |
| `docs/02-domain/calendar-rules.md` | Días hábiles y plazos |
| `docs/02-domain/taller-de-tesis.md` | Reglas del Taller de Tesis |
| `docs/04-operations/backup-restore.md` | Respaldo y restauración |
| `docs/04-operations/despliegue-ubuntu.md` | Instalación y operación en un servidor Ubuntu |
| `docs/guia-despliegue-y-configuracion.md` | Despliegue y Google Drive |
| `docs/01-requirements/` | Requisitos funcionales, no funcionales y trazabilidad |
