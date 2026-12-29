# Despliegue de SITUNSA en Ubuntu Server

Guía para instalar, poner en marcha y mantener SITUNSA en un servidor Ubuntu.
Todo corre en Docker: el servidor no necesita Node, pnpm ni `make`.

| Pieza | Dónde |
|---|---|
| Instalador | `deploy/servidor/desplegar.sh` |
| Actualizar a una versión nueva | `deploy/servidor/actualizar.sh` (§8.1) |
| Primera cuenta de administración | `deploy/servidor/crear-cuenta.sh` |
| Resto de cuentas | Página **Usuarios** del sistema (Sistema › Usuarios) |
| Código desplegado | `~/situnsa` (rama `demo`) |
| Configuración y secretos | `~/situnsa/.env` (permisos 600) |
| Datos (base de datos y documentos) | `~/situnsa-datos/` |
| Respaldos diarios | `~/situnsa-datos/backups/` |
| Registro de despliegues | `~/situnsa-despliegues.log` |

Contenedores (proyecto Compose `grupo10-local`): `web` (Nginx + SPA + API),
`postgres` (PostgreSQL 16, sin puerto al exterior), `gotenberg` (Word → PDF) y
`backup` (respaldo diario).

---

## 1. Requisitos

| Recurso | Mínimo |
|---|---|
| Sistema | Ubuntu Server 22.04 o 24.04 |
| CPU / RAM | 2 vCPU / 4 GB (la compilación es lo más exigente) |
| Disco | 10 GB libres para Docker (imágenes y compilación) + lo que ocupen los documentos |
| Red | Salida a GitHub, Docker Hub y el registro npm durante la instalación |
| Puerto | 80 libre, u otro (§6) |
| Usuario | Una cuenta normal con `sudo` (el instalador no usa `sudo`) |

## 2. Instalar Docker

```bash
sudo apt-get update
sudo apt-get install -y docker.io docker-compose-v2 git curl
sudo usermod -aG docker "$USER"
exit            # cerrar la sesión SSH y volver a entrar para que cuente el grupo
docker run --rm hello-world && docker compose version
```

> Si Docker está instalado por **snap**, el grupo `docker` no existe: crearlo con
> `sudo addgroup --system docker`, añadir el usuario, reiniciar con
> `sudo snap restart docker` y volver a entrar. El snap solo monta carpetas dentro
> de `$HOME`, por eso los datos van en `~/situnsa-datos`.

## 3. Primer despliegue

### 3.1 Decidir el tipo de datos (`SEED_MODE`)

| | `base` — **despliegue real** | `demo` — solo presentaciones |
|---|---|---|
| Qué crea | Catálogos institucionales: programas, roles y permisos, etapas del trámite, feriados, plan del Taller | Lo mismo más usuarios y expedientes **ficticios** |
| Usuarios | **Ninguno**: el primero con `crear-cuenta.sh`, el resto desde la página Usuarios (§4) | 9 cuentas de prueba con una clave común (`DEMO_PASSWORD`, 12+ caracteres) |

Para una entrega usar siempre **`base`**. Pasar después de `demo` a `base` no
borra los datos ficticios: habría que empezar con una base limpia (§8.4).

### 3.2 Ejecutar

```bash
curl -fsSLo ~/desplegar.sh https://raw.githubusercontent.com/grupo10pis2026-byte/situnsa/demo/deploy/servidor/desplegar.sh
SEED_MODE=base URL_PUBLICA=http://<ip-o-dominio> bash ~/desplegar.sh
```

Si el repositorio es privado, clonarlo primero (`git clone … ~/situnsa`) y
ejecutar `bash ~/situnsa/deploy/servidor/desplegar.sh` con las mismas variables.

`URL_PUBLICA` es la dirección con la que entran los usuarios y la que llevan los
enlaces de los correos. Sin ella se usa `http://<IP del servidor>`.

El script, en 8 pasos: comprueba Docker y el espacio; clona el código; comprueba
que el puerto esté libre; crea el `.env` con secretos aleatorios (nunca los
cambia después); prepara `~/situnsa-datos`; compila y arranca; espera a la API y
verifica la cadena de custodia; y programa el respaldo diario (02:00 de Perú).
Termina así:

```
HEALTH OK (HTTP 200) tras N intento(s)
✔ Cadena de custodia íntegra: 0 expediente(s), 0 evento(s)
  registros de prueba (seed demo): 0 · usuarios activos con clave: 0
SIGUIENTE PASO: no hay ningún usuario con clave. Crear el administrador: …
=== DESPLIEGUE TERMINADO: <commit> -> http://<ip-o-dominio>/ ===
```

**Guardar una copia del `.env`** en un gestor de contraseñas: sin `JWT_SECRET`
ni `POSTGRES_PASSWORD` no se pueden recuperar los datos en otro servidor.

## 4. Cuentas del personal

### 4.1 Primera cuenta (desde el servidor)

Con la base vacía nadie puede entrar todavía: la primera cuenta de
administración se crea en la terminal.

```bash
bash ~/situnsa/deploy/servidor/crear-cuenta.sh                  # administrador
ROL=SECRETARIA bash ~/situnsa/deploy/servidor/crear-cuenta.sh   # Secretaría (opcional)
```

Pide DNI, correo, nombres, apellido paterno, apellido materno y clave (mínimo 12 caracteres; no se muestra
ni queda en el historial). Las dos cuentas tienen los mismos permisos de
administración. No necesita correo: la clave se fija aquí mismo.

### 4.2 Las demás cuentas (página Usuarios)

Desde **Sistema › Usuarios** la administración:

- **registra al personal** (Administración, Secretaría o Decanato): la persona
  recibe por correo un enlace válido 72 horas para crear su clave;
- **reenvía enlaces** de activación o de restablecimiento de clave;
- **desbloquea** cuentas bloqueadas por 5 intentos fallidos (si el bloqueo está activo, §4.3);
- **desactiva y reactiva** cuentas (se cierran sus sesiones al instante; nada se
  borra) y **cambia el rol** del personal.

El sistema impide quedarse sin acceso: nadie se desactiva ni cambia su propio
rol, y siempre queda al menos una cuenta de administración activa. Las altas y
cambios quedan en el log del API con el canal `auditoria-usuarios`.

Cualquier usuario cambia su propia clave con **Mi clave** (bloque de la cuenta,
abajo en el menú); al hacerlo se cierran sus sesiones en otros equipos.

### 4.3 Bloqueo por intentos fallidos

En esta entrega el bloqueo está **apagado** (`BLOQUEO_CUENTA=0` en
`~/situnsa/.env`): un error al escribir la clave nunca bloquea la cuenta.
Para activarlo (5 intentos fallidos → 15 minutos bloqueada, desbloqueo desde
**Usuarios**):

```bash
BLOQUEO_CUENTA=1 bash ~/situnsa/deploy/servidor/desplegar.sh
```

Para volver a apagarlo, lo mismo con `BLOQUEO_CUENTA=0`.

> Los enlaces de la página Usuarios salen **por correo**: sin SMTP (§5) solo
> funciona `crear-cuenta.sh`.

En su **primer acceso** la administración ve un **tutorial guiado** que recorre
cada sección del menú. Se puede omitir y repetir desde **Ayuda** en el menú, que
contiene además la guía por escrito y preguntas frecuentes.

Tesistas y asesores **no** se crean aquí: el sistema les crea la cuenta (al
aceptar u observar una solicitud o al registrar un asesor) y les envía un enlace
de activación **por correo** (§5).

## 5. Correo (SMTP)

**Sin correo, tesistas y asesores no pueden obtener su clave**, ni nadie puede
recuperar la suya: los mensajes solo se escriben en el log. Es imprescindible
para el uso real.

Editar `~/situnsa/.env`:

| Opción | Variables |
|---|---|
| Servidor de correo institucional | `SMTP_HOST=<servidor>` `SMTP_PORT=587` `SMTP_USER=…` `SMTP_PASS=…` `MAIL_FROM=<remitente autorizado>` |
| Cuenta Google Workspace con contraseña de aplicación | `SMTP_HOST=smtp.gmail.com` `SMTP_PORT=465` `SMTP_SECURE=true` `SMTP_USER=cuenta@unsa.edu.pe` `SMTP_PASS=<16 caracteres>` `MAIL_FROM=` |

Aplicar y probar:

```bash
cd ~/situnsa && DC="docker compose --env-file .env -f deploy/docker-compose.prod.yml"
$DC up -d                       # unos segundos sin servicio
```

Probar con «¿Primera vez u olvidaste tu clave?» en la pantalla de inicio de
sesión: el correo debe llegar. Si no, `$DC logs --tail=50 web | grep -i correo`.

## 6. Forma de acceso

El instalador deja estas variables en el `.env`; pasarlas al script las cambia.

### 6.1 Directo por HTTP (lo más simple)

`PUERTO=80`, `URL_PUBLICA=http://<ip-o-dominio>`. Las claves viajan sin cifrar por
la red: aceptable solo en una red interna.

### 6.2 HTTPS en el mismo servidor (recomendado con dominio)

Un Nginx del sistema termina TLS y reenvía a SITUNSA, que escucha solo en local:

```bash
sudo apt-get install -y nginx certbot python3-certbot-nginx
PUERTO=127.0.0.1:8081 URL_PUBLICA=https://titulacion.ejemplo.edu.pe \
  TRUST_PROXY="loopback,172.16.0.0/12" bash ~/situnsa/deploy/servidor/desplegar.sh
```

`/etc/nginx/sites-available/situnsa`:

```nginx
server {
    listen 80;
    server_name titulacion.ejemplo.edu.pe;
    client_max_body_size 64m;
    location / {
        proxy_pass http://127.0.0.1:8081;
        proxy_http_version 1.1;
        proxy_set_header Host              $host;
        proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 300s;
        proxy_buffering off;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/situnsa /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d titulacion.ejemplo.edu.pe   # añade el 443 y la redirección
```

Con `URL_PUBLICA` en `https://` el script pone `COOKIE_SECURE=true`.
`172.16.0.0/12` es la red interna de Docker por la que llega el Nginx del sistema.

### 6.3 Detrás de un proxy en otra máquina

`PUERTO=8081 TRUST_PROXY="loopback,<IP del proxy>" URL_PUBLICA=<URL del proxy>`.
El proxy debe enviar `X-Forwarded-For` y aceptar cuerpos de 64 MB
(`client_max_body_size 64m`). Es el caso del despliegue FIPS (`.93` → `.92`).

> **`TRUST_PROXY`** indica qué máquinas pueden informar la IP real del usuario.
> Si está mal, todos comparten el mismo límite de peticiones (errores `429` cuando
> muchos entran a la vez) y la auditoría registra la IP del proxy. Comprobar tras
> entrar desde un navegador: `$DC logs --since 5m web | grep -o '"remoteAddress":"[^"]*"' | sort | uniq -c`
> debe mostrar las IP de los usuarios (`127.0.0.1` es el control de salud). Nunca
> `TRUST_PROXY=true`.

### 6.4 Cortafuegos

Docker publica sus puertos por encima de `ufw`: una regla `ufw deny 8081` **no**
los cierra. Para que solo entre el proxy usar `PUERTO=127.0.0.1:…` (§6.2) o la
cadena `DOCKER-USER` de iptables.

## 7. Verificación

Desde un navegador, con la cuenta de administración:

| # | Prueba | Esperado |
|---|---|---|
| 1 | Iniciar sesión | Entra y aparece el tutorial guiado |
| 2 | Pulsar F5 | La sesión se mantiene |
| 3 | Subir un PDF de 20–50 MB a un expediente | Sube sin error `413` |
| 4 | Ver ese PDF | Se abre |
| 5 | Generar un formato y ver su vista previa | Se ve el PDF (Gotenberg) |
| 6 | «Olvidé mi clave» | Llega el correo (§5) |

En el servidor:

```bash
cd ~/situnsa && DC="docker compose --env-file .env -f deploy/docker-compose.prod.yml"
$DC ps                                                                   # todo healthy / Up
$DC exec -T web node apps/api/dist/scripts/verificar-auditoria.js; echo "código=$?"   # 0
```

## 8. Operación

Siempre desde `~/situnsa` y con `--env-file` (sin él, Compose usa valores de
ejemplo y no encuentra los datos):

```bash
cd ~/situnsa && DC="docker compose --env-file .env -f deploy/docker-compose.prod.yml"
```

| Tarea | Comando |
|---|---|
| Estado | `$DC ps` |
| Registros en vivo | `$DC logs -f web` |
| Reiniciar la aplicación | `$DC restart web` |
| Detener todo (conserva datos) | `$DC --profile backup down` |
| Arrancar todo | `$DC up -d && $DC --profile backup up -d backup` |
| Aplicar un cambio del `.env` | `$DC up -d` |
| Espacio | `du -sh ~/situnsa-datos/*; docker system df` |

**Nunca** `rm -rf ~/situnsa-datos` ni cambiar `POSTGRES_PASSWORD` en el `.env`
(PostgreSQL solo la lee al crear la base). Tras el arranque del servidor los
contenedores vuelven solos (`restart: unless-stopped`).

### 8.1 Actualizar el sistema a una versión nueva

Un solo comando descarga la última versión de la rama `demo`, la compila, hace el
respaldo, reinicia y comprueba el resultado. **Se conservan** la base de datos, los
documentos, las cuentas y el `.env`. Los cambios de la base (migraciones) se
aplican solos al arrancar.

```bash
bash ~/situnsa/deploy/servidor/actualizar.sh
```

La **primera vez** el script todavía no está en el servidor. Se toma del repositorio:

```bash
cd ~/situnsa && git fetch origin
git show origin/demo:deploy/servidor/actualizar.sh > ~/actualizar.sh
bash ~/actualizar.sh
```

| Comando | Para qué |
|---|---|
| `actualizar.sh --ver` | Ver qué hay de nuevo, sin cambiar nada |
| `actualizar.sh` | Actualizar; muestra los cambios y pide escribir `SI` |
| `SI=1 bash …/actualizar.sh` | Actualizar sin preguntar |
| `FORZAR=1 bash …/actualizar.sh` | Volver a compilar aunque no haya una versión nueva |

**Antes de empezar:** elegir un momento sin uso y avisar a los usuarios. La
compilación tarda varios minutos y el sistema sigue atendiendo mientras tanto. Solo
deja de responder uno o dos minutos, al reiniciar.

**Qué hace, en orden**

1. Comprueba Docker, el espacio libre y que la base de datos esté en marcha.
2. Muestra los cambios que se instalarán y pide confirmación.
3. Si alguien cambió archivos del código en el servidor, los guarda en
   `~/situnsa-cambios-<fecha>.patch` y en `git stash`. Esos cambios **dejan de
   aplicarse**: hay que pasarlos al repositorio o al `.env`.
4. Descarga y compila la versión nueva. En el `.env` solo agrega `COOKIE_SECURE` y
   `TRUST_PROXY` si faltan. Detrás de un proxy en otra máquina, pasar su IP la
   primera vez: `TRUST_PROXY="loopback,<IP del proxy>"` (§6.3). También agrega
   `NO_NEW_PRIVILEGES`: `true` si este Docker lo admite, `false` si no (snap).
5. Respalda la base y los documentos.
6. Reinicia, espera a que el sistema responda y verifica la cadena de custodia.

Al terminar bien muestra:

```
El sistema responde (HTTP 200).
✔ Cadena de custodia íntegra: …
=== ACTUALIZADO: <commit>, <descripción> · respaldo <SELLO> ===
```

Después, entrar al sistema, abrir un expediente y descargar un documento.

**Si algo sale mal**

- Si falla **antes de reiniciar** (descarga, compilación o respaldo), el código
  vuelve solo a la versión anterior y el sistema sigue funcionando. Corregir la
  causa (§9) y repetir el comando.
- Si falla **después de reiniciar**, el script muestra los comandos exactos para
  volver a la versión anterior, con el respaldo que acaba de hacer. Las migraciones
  no tienen vuelta atrás: por eso hay que restaurar también los datos, y se pierde
  lo registrado después del respaldo. No avisar a los usuarios hasta resolverlo.

Cada actualización queda anotada (fecha, versión, anterior, auditoría y respaldo)
en `~/situnsa-despliegues.log`.

> **`desplegar.sh`** sigue sirviendo para la primera instalación, para cambiar la
> configuración (`URL_PUBLICA`, `PUERTO`, etc.) y para fijar una versión concreta:
> `COMMIT=<sha> bash ~/situnsa/deploy/servidor/desplegar.sh`. A diferencia de
> `actualizar.sh`, no hace respaldo y descarta los cambios hechos en el código.

### 8.1.1 Corregir los formatos subidos por el área

Los formatos Word subidos en **Gestión de formatos** no cambian al actualizar el
sistema. Este script los lleva a las normas de las plantillas base: quita los
resaltados, corrige la ortografía, pone el grado y los apellidos, y sustituye por
etiquetas los datos de una persona que hubieran quedado escritos. Ejecutarlo
**después** de actualizar (§8.1):

```bash
bash ~/situnsa/deploy/servidor/sanear-formatos.sh             # informa, no cambia nada
bash ~/situnsa/deploy/servidor/sanear-formatos.sh --aplicar   # respalda, pregunta y corrige
```

- Crea una versión nueva de cada formato y la activa. La anterior queda en el
  historial: para volver a ella, **Usar esta versión**.
- `! Revisar a mano` señala posibles datos de un caso real que el script no puede
  decidir solo (por ejemplo, el nombre de un jurado escrito en el texto).
- `i Hay plantilla base corregida`: el script no rehace la estructura (firmas,
  membretes). Si el área no necesita cambios propios en ese formato, conviene
  **Volver a la plantilla base**.
- Se puede repetir: un formato que ya cumple no se modifica.

### 8.2 Respaldos

Cada día a las 07:00 UTC (02:00 de Perú) se generan `situnsa-db-<SELLO>.dump`,
`situnsa-docs-<SELLO>.tar.gz` y `situnsa-<SELLO>.sha256`; se borran a los 30 días.

| Tarea | Comando |
|---|---|
| Respaldo inmediato | `$DC --profile backup run --rm backup /bin/sh /opt/backup/respaldo.sh` |
| Listar | `ls -lh ~/situnsa-datos/backups/` |
| Última ejecución automática | `$DC --profile backup logs --tail=5 backup` |

**Copiarlos fuera del servidor** al menos una vez por semana: un respaldo en el
mismo disco no protege si se pierde el disco.

```bash
scp "<usuario>@<servidor>:~/situnsa-datos/backups/situnsa-*" /ruta/de/respaldos/
```

### 8.3 Restaurar un respaldo

```bash
SELLO=20261217T070000Z          # el de los archivos en ~/situnsa-datos/backups/
$DC stop web
$DC --profile backup run --rm backup /bin/sh /opt/backup/restaurar.sh "$SELLO"
$DC start web
sleep 60
$DC exec -T web node apps/api/dist/scripts/verificar-auditoria.js; echo "código=$?"   # 0
```

Comprueba los SHA-256, restaura la base en una sola transacción y guarda antes los
documentos actuales (`situnsa-docs-previo-*.tar.gz`).

### 8.4 Empezar con una base limpia

Borra **todos** los datos de la aplicación. Hacer antes un respaldo y copiarlo fuera.

```bash
$DC --profile backup down
mv ~/situnsa-datos/postgres-local ~/situnsa-datos/postgres-local.$(date +%Y%m%d)   # apartar, no borrar
mv ~/situnsa-datos/documentos     ~/situnsa-datos/documentos.$(date +%Y%m%d)
SEED_MODE=base bash ~/situnsa/deploy/servidor/desplegar.sh
bash ~/situnsa/deploy/servidor/crear-cuenta.sh
```

## 9. Problemas frecuentes

| Síntoma | Causa | Qué hacer |
|---|---|---|
| `docker no responde para …` | El usuario no está en el grupo `docker` | §2 y volver a entrar por SSH |
| `falta decidir SEED_MODE` | Primer despliegue sin elegir | §3.1 |
| `SEED_MODE=demo con DEMO_PASSWORD vacía o corta` | La clave de las cuentas de prueba sería `x` | Pasar `DEMO_PASSWORD` de 12+ caracteres, o usar `base` |
| `el puerto N lo ocupa …` | Otro servicio usa el puerto | `PUERTO=8081` (y ajustar el proxy, §6) |
| `solo N GB libres para Docker` | Disco lleno | `docker system prune` (con cuidado si hay otros proyectos) |
| Falla `pnpm install` en la compilación | Sin salida a internet o límite de Docker Hub | `curl -I https://registry.npmjs.org`; reintentar |
| La API no responde tras el arranque | Migraciones o error de base de datos | `$DC logs --tail=80 web`; buscar `Migraciones aplicadas OK` |
| `password authentication failed` | Se cambió `POSTGRES_PASSWORD` | Restituir el valor anterior del `.env` |
| `web` en `Restarting (255)` y sin registros | Docker por snap no admite `no-new-privileges` | `NO_NEW_PRIVILEGES=false` en el `.env` y repetir `actualizar.sh` |
| `TRUST_PROXY inválido` | Se puso `true` o un número | Lista de IP: `loopback,10.0.0.5` |
| F5 cierra la sesión | `COOKIE_SECURE=true` sirviendo por HTTP | `COOKIE_SECURE=false` o activar HTTPS (§6.2) |
| `429 Too Many Requests` con mucha gente | `TRUST_PROXY` no reconoce al proxy | §6.3 |
| No llegan los correos | SMTP sin configurar o rechazado | §5 |
| `verificar-auditoria` falla | Cadena de custodia rota | No abrir a usuarios; restaurar el último respaldo íntegro (§8.3) |
| `413` al subir | Archivo de más de 50 MB | Límite del sistema |
