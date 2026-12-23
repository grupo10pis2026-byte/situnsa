# Referencia de la API

Estado: vigente al 2026-12-14. Generada desde `packages/contracts/src/*.contract.ts`, que es la
única fuente de verdad del protocolo. Si esta tabla y el contrato discrepan, manda el contrato.

**99 endpoints** en 15 archivos de contrato, más 3 rutas nativas.

| Método | Cantidad |
| --- | --- |
| GET | 34 |
| POST | 54 |
| PATCH | 9 |
| PUT | 1 |
| DELETE | 1 |

El predominio de `POST` no es descuido de REST: cada `POST` es una **transición del expediente**,
no la creación de un recurso. `POST /api/expedientes/:id/validar` no crea nada; mueve el
expediente de un estado a otro y escribe un eslabón en la cadena de custodia. Modelarlo como
`PATCH` del estado habría escondido que la operación tiene reglas de transición.

## 1. Convenciones

**Autenticación.** Bearer JWT HS256, 15 minutos de vida, en la cabecera `Authorization`. La web
nunca guarda el token de acceso en `localStorage`. La renovación usa un token opaco de 48 bytes
del que la base solo almacena el resumen SHA-256.

El atajo `x-user-dni` (`middleware/stub-auth.ts`) **solo existe con `AUTH_STUB=1`** y es para
desarrollo y `curl`. Nunca en producción.

**Errores.** `infra/http/manejador-errores.ts` es el único punto que traduce excepciones:

| Origen | HTTP | Código |
| --- | --- | --- |
| Postgres 23505 (único duplicado) | 409 | `DATOS_DUPLICADOS` |
| Postgres 23503 (clave foránea) | 409 | — |
| Postgres 22xxx (dato inválido) | 400 | — |
| Validación Zod del router | 400 | `VALIDACION_FALLIDA` |
| Cualquier otro | 500 | genérico, con id de correlación |

Nunca se devuelve SQL ni la excepción cruda.

**Códigos de autorización.** Un 403 queda auditado. Un uuid con formato inválido devuelve **404**,
no 400: confirmar el formato confirmaría la existencia del recurso.

**Descargas.** Van por `X-Accel-Redirect` a `/protected-files/` en producción y por stream en
desarrollo (`DOCS_ENTREGA`). La web descarga con Bearer mediante `abrirArchivoProtegido`, nunca
con un enlace directo.

## 2. Endpoints por módulo

### Autenticación (7)

Sesión, activación y restablecimiento. `/login` y `/google` son los dos únicos puntos de entrada.

Contrato: `packages/contracts/src/auth.contract.ts`

| Método | Ruta |
| --- | --- |
| POST | `/api/auth/login` |
| POST | `/api/auth/google` |
| POST | `/api/auth/refresh` |
| POST | `/api/auth/logout` |
| POST | `/api/auth/activar` |
| POST | `/api/auth/restablecer` |
| GET | `/api/auth/sesion` |

### Programas (5)

Catálogo de segundas especialidades. `GET /api/programas` es público y devuelve solo las vigentes
(formulario de inscripción); el resto exige `seguridad.ver` / `seguridad.editar`. Un programa en uso
no se elimina: se desactiva.

Contrato: `packages/contracts/src/programas.contract.ts`

| Método | Ruta |
| --- | --- |
| GET | `/api/programas` |
| GET | `/api/programas/gestion` |
| POST | `/api/programas` |
| PATCH | `/api/programas/:codigo` |
| DELETE | `/api/programas/:codigo` |

### Mesa de Partes Virtual (10)

Inscripción y bandeja administrativa. Las dos rutas `public/subsanar/:token` permiten corregir sin cuenta. **Módulo con los hallazgos de autorización A-01 a A-03.**

Contrato: `packages/contracts/src/solicitudes.contract.ts`

| Método | Ruta |
| --- | --- |
| GET | `/api/v1/solicitudes` |
| GET | `/api/v1/solicitudes/sugerir-codigo-set` |
| GET | `/api/v1/solicitudes/:id` |
| PATCH | `/api/v1/solicitudes/:id/datos` |
| PATCH | `/api/v1/solicitudes/:id/documentos/:documentoId/conformidad` |
| POST | `/api/v1/solicitudes/:id/observar` |
| POST | `/api/v1/solicitudes/:id/rechazar` |
| POST | `/api/v1/solicitudes/:id/aceptar` |
| GET | `/api/v1/public/subsanar/:token` |
| POST | `/api/v1/public/subsanar/:token` |

### Expediente (9)

Alta, validación, observación y anulación. Cada POST es una transición de la máquina de estados.

Contrato: `packages/contracts/src/expedientes.contract.ts`

| Método | Ruta |
| --- | --- |
| POST | `/api/expedientes/inscribir-plan` |
| POST | `/api/expedientes/:id/validar` |
| POST | `/api/expedientes/:id/levantar-observacion` |
| POST | `/api/expedientes/:id/enviar-acceso` |
| POST | `/api/expedientes/:id/mensajes` |
| GET | `/api/expedientes/:id` |
| POST | `/api/expedientes/:id/anular` |
| PATCH | `/api/expedientes/:id` |
| GET | `/api/expedientes` |

### Seguimiento (5)

Avance por subetapa. Las reglas viven en `@pis/domain/reglas-avance.ts` y usan la clave estable de la subetapa.

Contrato: `packages/contracts/src/seguimiento.contract.ts`

| Método | Ruta |
| --- | --- |
| POST | `/api/expedientes/:id/observar` |
| POST | `/api/subetapas/:id/derivar` |
| POST | `/api/subetapas/:id/finalizar` |
| GET | `/api/expedientes/:id/seguimiento` |
| GET | `/api/expedientes/:id/historial` |

### Documentos (10)

Análisis, visto bueno, observaciones y generación desde plantilla. La subida multipart no está aquí: es ruta nativa.

Contrato: `packages/contracts/src/documentos.contract.ts`

| Método | Ruta |
| --- | --- |
| POST | `/api/documentos/:id/analisis` |
| GET | `/api/documentos/:id` |
| GET | `/api/documentos/:id/descargar` |
| POST | `/api/expedientes/:id/documentos/generar` |
| GET | `/api/documentos-generados/:id/descargar` |
| POST | `/api/documentos/:id/visto-bueno` |
| GET | `/api/documentos/:id/revision` |
| GET | `/api/expedientes/:expedienteId/documentos/:tipo/observaciones` |
| POST | `/api/expedientes/:expedienteId/documentos/:tipo/observaciones` |
| PATCH | `/api/expedientes/:expedienteId/documentos/:tipo/observaciones/:observacionId/resolver` |

### Cierre del trámite (7)

Jurados, dictamen, sustentación y validaciones institucionales.

Contrato: `packages/contracts/src/cierre.contract.ts`

| Método | Ruta |
| --- | --- |
| GET | `/api/expedientes/:id/cierre` |
| POST | `/api/expedientes/:id/jurados` |
| POST | `/api/expedientes/:id/jurados/:juradoId/dictamen` |
| POST | `/api/expedientes/:id/sustentacion` |
| POST | `/api/expedientes/:id/sustentacion/propuesta` |
| POST | `/api/expedientes/:id/sustentacion/acta` |
| POST | `/api/expedientes/:id/validaciones` |

### Talleres (11)

Taller de Tesis: alta, asesor, alumnos y cancelación.

Contrato: `packages/contracts/src/talleres.contract.ts`

| Método | Ruta |
| --- | --- |
| GET | `/api/talleres` |
| POST | `/api/talleres` |
| POST | `/api/talleres/vista-previa` |
| GET | `/api/talleres/:id` |
| GET | `/api/talleres/:id/alumnos` |
| PATCH | `/api/talleres/:id` |
| POST | `/api/talleres/:id/asesor` |
| POST | `/api/talleres/:id/cancelar` |
| GET | `/api/asesores` |
| POST | `/api/asesores` |
| PATCH | `/api/asesores/:id` |

### Avances del taller (9)

Fases, cumplimiento, avances y pases de fase, con reversión.

Contrato: `packages/contracts/src/taller-avances.contract.ts`

| Método | Ruta |
| --- | --- |
| GET | `/api/talleres/:id/fases` |
| POST | `/api/talleres/:id/fases` |
| POST | `/api/fases/:id/cumplimiento` |
| GET | `/api/talleres/:id/avances` |
| POST | `/api/talleres/:id/avances` |
| POST | `/api/avances/:id/revisiones` |
| GET | `/api/talleres/:id/pases` |
| POST | `/api/talleres/:id/pases` |
| POST | `/api/talleres/:id/pases/revertir` |

### Sesiones del taller (8)

Apertura, cierre, reprogramación y marcado de asistencia.

Contrato: `packages/contracts/src/sesiones.contract.ts`

| Método | Ruta |
| --- | --- |
| GET | `/api/talleres/:id/sesiones` |
| GET | `/api/sesiones/:id/asistencia` |
| POST | `/api/sesiones/:id/abrir` |
| POST | `/api/sesiones/:id/cerrar` |
| POST | `/api/sesiones/:id/reprogramar` |
| POST | `/api/sesiones/:id/cancelar` |
| POST | `/api/sesiones/:id/marcar` |
| POST | `/api/sesiones/:id/corregir` |

### Grupos y pagos (10)

Grupos, pensiones, cuotas y validación de pagos. **`/grupos/:id/cuotas` es el hallazgo A-04.**

Contrato: `packages/contracts/src/grupos-pagos.contract.ts`

| Método | Ruta |
| --- | --- |
| GET | `/api/grupos` |
| POST | `/api/grupos` |
| POST | `/api/grupos/:id/miembros` |
| POST | `/api/grupos/:id/pensiones` |
| GET | `/api/grupos/:id/cuotas` |
| POST | `/api/pagos` |
| GET | `/api/mis-cuotas` |
| POST | `/api/cuotas/:id/validar` |
| POST | `/api/cuotas/:id/observar` |
| GET | `/api/reportes/deudores` |

### Configuración del proceso (7)

Las 7 etapas y 38 subetapas y qué documentos exige cada una. Es configuración, no trámite.

Contrato: `packages/contracts/src/configuracion.contract.ts`

| Método | Ruta |
| --- | --- |
| GET | `/api/configuracion/proceso` |
| PATCH | `/api/configuracion/etapas/:numero` |
| POST | `/api/configuracion/etapas/:numero/subetapas` |
| PATCH | `/api/configuracion/subetapas/:id` |
| DELETE | `/api/configuracion/subetapas/:id` |
| POST | `/api/configuracion/documentos` |
| PATCH | `/api/configuracion/documentos/:tipo` |

### Seguridad (3)

Roles y permisos. `PUT /api/roles/:id/permisos` es el único PUT de la API.

Contrato: `packages/contracts/src/seguridad.contract.ts`

| Método | Ruta |
| --- | --- |
| GET | `/api/roles` |
| GET | `/api/permisos` |
| PUT | `/api/roles/:id/permisos` |

### Reportes (1)

El XLSX del Consejo de Facultad. Lo arma `infra/xlsx/escribir-xlsx.ts`, sin dependencias externas.

Contrato: `packages/contracts/src/reportes.contract.ts`

| Método | Ruta |
| --- | --- |
| GET | `/api/reportes/consejo-facultad` |

### Salud (1)

Sonda de disponibilidad.

Contrato: `packages/contracts/src/index.ts`

| Método | Ruta |
| --- | --- |
| GET | `/api/health` |

## 3. Rutas que no pasan por el contrato

`@ts-rest/fastify` no maneja multipart de forma fiable, así que la subida de archivos y algunas
descargas son rutas nativas de Fastify. El caso de uso detrás sí usa `Result`.

| Método | Ruta | Por qué es nativa |
| --- | --- | --- |
| GET | `/health` | Sonda sin contrato |
| GET | `/docs` | Stub: devuelve `{contract, version}`, no un OpenAPI navegable |
| POST | subida multipart en `documentos.routes.ts` | Multipart, límite de 50 MB por archivo |
| GET | descargas de `reportes/` y `taller-archivos` | Entrega por `X-Accel-Redirect` |

Se tipan con el genérico de la ruta, no con `FastifyRequest<…>`, porque esto último rompe con
`exactOptionalPropertyTypes`:

```ts
app.get<{ Params: { id: string } }>(
  url,
  { preHandler: async (req, reply) => requireAuth(req, reply) },
  handler,
);
```

## 4. Cómo probar la API a mano

En desarrollo, con `AUTH_STUB=1`:

```bash
curl -H "x-user-dni: 12345678" http://127.0.0.1:3011/api/expedientes
```

Con JWT real:

```bash
TOKEN=$(curl -s -X POST http://127.0.0.1:3011/api/auth/login \
  -H "content-type: application/json" \
  -d '{"identificador":"<dni>","password":"<clave>"}' | jq -r .accessToken)
curl -H "authorization: Bearer $TOKEN" http://127.0.0.1:3011/api/expedientes
```

Dos detalles que cuestan tiempo si no se saben: el servidor escucha en IPv4, así que
`localhost` puede resolver a IPv6 y fallar con *connection refused* — usa `127.0.0.1`. Y el
puerto por defecto en desarrollo es **3011**.

## Documentos relacionados

- Arquitectura: [`arquitectura.md`](arquitectura.md)
- Modelo de datos: [`modelo-datos.md`](modelo-datos.md)
- Matriz de permisos: [`../02-domain/permissions-matrix.md`](../02-domain/permissions-matrix.md)
- Auditoría de seguridad: [`../03-security/auditoria-2026-12-14.md`](../03-security/auditoria-2026-12-14.md)
