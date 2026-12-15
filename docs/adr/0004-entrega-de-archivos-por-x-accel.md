# ADR-0004: Entrega de archivos por `X-Accel-Redirect`

- Estado: vigente
- Fecha registrada: 2026-12-14 (decisión aplicada desde el inicio del proyecto)

## Contexto

El sistema entrega PDFs de expedientes y DOCX generados desde 48 plantillas. Leer esos archivos
en memoria de Node para reenviarlos por la respuesta significa que N descargas simultáneas
ocupan N veces el tamaño del archivo en el heap del proceso. Con expedientes escaneados de varios
MB, eso tumba el proceso bajo carga moderada.

## Decisión

**Prohibido cargar un archivo en memoria de Node para entregarlo.** La API responde con la
cabecera `X-Accel-Redirect` apuntando a `/protected-files/`, y Nginx sirve el archivo desde
disco. La ubicación `/protected-files/` está marcada como `internal`, así que no es alcanzable
directamente desde fuera.

En desarrollo, donde no hay Nginx, `entregarArchivo()` hace stream. El comportamiento lo elige
`DOCS_ENTREGA`.

La web descarga con Bearer mediante `abrirArchivoProtegido`, nunca con un enlace directo: el
enlace directo no llevaría la cabecera de autorización.

## Alternativas consideradas

**Stream desde Node sin cargar en memoria.** Es lo que hace el modo desarrollo. Funciona, pero
mantiene ocupado un worker de Node durante toda la descarga. Nginx hace eso mejor y es para lo
que está.

**URLs firmadas con expiración.** Descartada: exige un almacén de objetos o un mecanismo propio
de firma, y añade una ventana en la que el enlace funciona sin autenticación.

## Consecuencias

A favor: la memoria del proceso no depende del tamaño ni del número de descargas. La
autorización sigue ocurriendo en la API, que es quien sabe de expedientes y alcances.

En contra, y es la consecuencia que más pesa en el despliegue: **Nginx y la API tienen que
compartir sistema de archivos**. Esto es lo que impide separar interfaz y backend en dos
servidores distintos sin cambiar código. Seis rutas de descarga dejarían de funcionar.

Riesgo a vigilar: si `DOCS_ENTREGA` queda mal configurado en producción, la API intentará hacer
stream y el beneficio desaparece sin que nada falle de forma visible.
