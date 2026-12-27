# Scripts de seguridad del servidor

Llegan al servidor con `actualizar.sh` y se ejecutan desde
`~/situnsa/deploy/servidor/seguridad`. Sin `--aplicar`, ninguno cambia nada.

| Orden | Script | Dónde | Qué hace | Corte |
|---|---|---|---|---|
| 1 | `01-diagnostico.sh` | Servidor de la aplicación | Informe de solo lectura | No |
| 2 | `02-configuracion.sh` | Servidor de la aplicación | `SEED_MODE=base`, bloqueo por intentos, cookie segura, `JWT_SECRET` | 1-2 min |
| 3 | `03-cuentas-demo.sh` | Servidor de la aplicación | Desactiva las cuentas de prueba, sin borrarlas | No |
| 4 | `04-cerrar-puerto.sh` | Servidor de la aplicación (sudo) | Solo el proxy puede entrar al puerto publicado | No |
| 5 | `05-cabeceras.sh` | Servidor con el certificado HTTPS (sudo) | Cabeceras de seguridad y CORS cerrado | No |
| 6 | `verificar-externo.sh` | Cualquier equipo | Comprueba HTTPS, cabeceras, CORS y rutas privadas | No |

## Uso

Reemplazar lo que va entre `<>`. Revisar siempre la simulación antes de `--aplicar`.

```bash
cd ~/situnsa/deploy/servidor/seguridad

# 1. El informe contiene DNI y correos: no publicarlo.
(umask 077; bash 01-diagnostico.sh | tee ~/diagnostico-antes.txt)

# 2. Con URL_PUBLICA en https, la sesión deja de funcionar entrando por http://<ip>.
export URL_PUBLICA='https://<dominio>'
bash 02-configuracion.sh
bash 02-configuracion.sh --aplicar

# 3. Antes debe existir un administrador real.
bash ../crear-cuenta.sh
bash 03-cuentas-demo.sh
bash 03-cuentas-demo.sh --aplicar

# 4. La primera orden muestra qué IP se conectan; el proxy debe ser una de ellas.
bash 04-cerrar-puerto.sh
PROXIES='<ip del proxy>' sudo -E bash 04-cerrar-puerto.sh --aplicar

# 5. En el servidor que tiene el certificado; basta con copiar ese archivo.
sudo DOMINIO='<dominio>' bash 05-cabeceras.sh
sudo DOMINIO='<dominio>' bash 05-cabeceras.sh --aplicar

# 6. Desde cualquier equipo.
SITIO='https://<dominio>' bash verificar-externo.sh
```

Al terminar, comprobar en el navegador: entrar con clave y con Google, abrir un PDF
y subir un documento.

`02-configuracion.sh --rotar-jwt` cierra todas las sesiones. Si la clave es la de
ejemplo, se rota siempre.

## Deshacer

| Script | Cómo |
|---|---|
| 02 | Copiar `~/situnsa-seguridad/env-<fecha>` sobre `~/situnsa/.env` y ejecutar `docker compose --env-file ~/situnsa/.env -f ~/situnsa/deploy/docker-compose.prod.yml up -d --no-deps --no-build web` |
| 03 | `../crear-cuenta.sh`, o restaurar el respaldo que muestra el script (se pierde lo registrado después) |
| 04 y 05 | El mismo script con `sudo` y `--quitar` (el 05 también necesita `DOMINIO`) |
