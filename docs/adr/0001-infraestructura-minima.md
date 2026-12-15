# ADR-0001: Infraestructura mínima (Postgres, disco y Nginx)

- Estado: vigente
- Fecha registrada: 2026-12-14 (decisión aplicada desde el inicio del proyecto)

## Contexto

SITUNSA se despliega en servidores internos de la UNSA, operados por el área de Sistemas, no por
el equipo de desarrollo. Cada servicio añadido es un servicio que alguien ajeno al proyecto
tendrá que instalar, monitorear, respaldar y reiniciar cuando falle.

## Decisión

Solo tres piezas de infraestructura: **Postgres 16, disco local y Nginx**. Nada más.

Las necesidades que normalmente justifican servicios extra se resuelven dentro de esas tres:

| Necesidad | Solución habitual | Lo que usa SITUNSA |
| --- | --- | --- |
| Cola de trabajos | Redis + BullMQ | pg-boss sobre Postgres |
| Almacenamiento de archivos | MinIO o S3 | Disco bajo `DOCS_VOLUME_PATH` |
| Entrega de archivos protegidos | Servidor de objetos | `X-Accel-Redirect` de Nginx |
| Caché | Redis | Ninguna; las consultas van indexadas |

## Alternativas consideradas

**Redis para la cola.** Descartada: pg-boss cumple el volumen esperado (correos de notificación,
no procesamiento masivo) y evita un servicio más con su propia persistencia y su propio respaldo.

**MinIO o S3 para archivos.** Descartada: los archivos son PDFs y DOCX de expedientes, con
volumen acotado y sin necesidad de distribución geográfica. Un volumen de disco respaldado junto
con la base es más simple de restaurar de forma coherente.

## Consecuencias

A favor: el despliegue es un contenedor y una base. El respaldo es un dump más un directorio.
No hay estado repartido entre cuatro sistemas que puedan quedar desincronizados.

En contra, y es real: **el almacenamiento en disco local ata la API al sistema de archivos de
Nginx**. Por eso no se puede separar la interfaz del backend en dos servidores sin cambiar
código (ver `docs/04-operations/manual-despliegue.md`). Esa limitación es consecuencia directa
de este ADR, y fue el precio aceptado.

También: pg-boss compite por conexiones con la aplicación en la misma base. Con el volumen
actual no es problema; con diez veces más carga habría que revisarlo.
