# Arquitectura de SITUNSA

Estado: vigente al 2026-12-14. Verificado contra el código, no contra el diseño previsto.

SITUNSA es un monorepo de cinco paquetes que se despliega como **un solo contenedor**: Nginx,
la interfaz y la API comparten sistema de archivos y proceso de arranque. Esa decisión no es
accidental y condiciona el despliegue (ver `docs/04-operations/manual-despliegue.md`).

## 1. Cifras del sistema

| Medida | Valor | Cómo se obtuvo |
| --- | --- | --- |
| Archivos fuente TypeScript | 309 | `find apps packages -name "*.ts" -o -name "*.tsx"`, sin `node_modules` ni `dist` |
| Endpoints declarados en contratos | 99 | Pares `method`/`path` en `packages/contracts/src/*.contract.ts` |
| Archivos de contrato | 15 | Mismo directorio |
| Tablas | 43 | Llamadas a `pgTable` en `packages/db/src/schema/` |
| Enumerados de Postgres | 18 | Llamadas a `pgEnum` |
| Casos de uso | 35 | Archivos bajo `apps/api/src/**/use-cases/` |
| Archivos de prueba | 58 | `*.test.ts` y `*.spec.ts` |
| Estados del expediente | 13 | `packages/domain/src/expediente/fsm.ts` |
| Transiciones legales | 24 | Mismo archivo |

## 2. Los cinco paquetes y por qué están separados

| Paquete | Responsabilidad | Restricción que lo define |
| --- | --- | --- |
| `packages/domain` | Reglas puras: máquina de estados, `Result`, especificaciones, cadena de custodia | Cero E/S. No importa `db` ni `contracts` |
| `packages/contracts` | Esquemas Zod y contratos ts-rest | Única fuente de verdad del protocolo HTTP |
| `packages/db` | Esquema Drizzle, migraciones, semillas | Único lugar que conoce Postgres |
| `apps/api` | Transporte Fastify y casos de uso | Importa los tres anteriores |
| `apps/web` | SPA React 19 | Importa solo `contracts` y rutas profundas de `domain` |

La regla de importación es direccional: `apps/*` puede importar `packages/*`; `packages/*` nunca
importa `apps/*`. Esto es lo que permite probar el dominio sin levantar base de datos ni servidor.

**Matiz importante:** `packages/domain` no es completamente isomórfico.
`audit/cryptographic-trail.ts` usa `node:crypto`, así que la web importa valores de dominio por
ruta profunda (`@pis/domain/dist/expediente/dias-habiles.js`) y nunca desde el índice del paquete.
Los `import type` sí son seguros porque desaparecen al compilar.

## 3. Recorrido de una petición

```
Navegador
   │  fetch + Schema.parse() de @pis/contracts
   ▼
Nginx  ──────────────────────────────────────────────┐
   │  proxy_pass                                      │  /protected-files/ (internal)
   ▼                                                  │
Fastify                                               │
   │  1. requireAuth           → Bearer JWT HS256     │
   │  2. autorizar()           → RBAC + alcance       │
   │  3. router ts-rest        → valida con Zod       │
   ▼                                                  │
Caso de uso                                           │
   │  uow.run(async (tx) => {                         │
   │     assertTransition(estado, siguiente)          │
   │     if (!gate.ok) return fail(...)   ← ROLLBACK  │
   │     await tx.update(...)                         │
   │     await appendAuditoria(tx, ...)  ← mismo tx   │
   │  })                                              │
   ▼                                                  │
   │  solo si el commit salió bien:                   │
   │  enqueueCorreo(...)  → pg-boss                   │
   ▼                                                  │
Respuesta ─── X-Accel-Redirect para archivos ─────────┘
```

Tres propiedades de ese recorrido merecen explicación.

**El `Result` en vez de excepciones.** Una regla de negocio incumplida devuelve
`Result<T, DomainError>`, no lanza. `uow.run` entiende un `Result` fallido como orden de
revertir la transacción. Consecuencia práctica: una transición ilegal del expediente no deja
escritura parcial, y tampoco deja una entrada de auditoría huérfana.

**La auditoría va dentro de la misma transacción.** `appendAuditoria` recibe el `tx`, no el pool.
Si el cambio de estado se revierte, el eslabón de la cadena se revierte con él. Es la única
forma de que la cadena de custodia signifique algo.

**El correo va después del commit.** `enqueueCorreo` se llama fuera de `uow.run`. Si se llamara
dentro y la transacción fallara, se habría notificado al tesista de algo que nunca ocurrió.

## 4. Autorización

`autorizar(actor, { permiso, alternativas?, expedienteId? })` resuelve dos cosas distintas:

1. **RBAC**: el actor tiene el permiso `modulo.accion`.
2. **Alcance (RN-06/RN-07)**: además, el recurso le pertenece o está bajo su responsabilidad.

Un 403 se audita. Un uuid inválido devuelve 404, no 400, para no confirmar la existencia del
recurso.

El parámetro `alternativas` es un mecanismo de compatibilidad: si el permiso principal no está
concedido a nadie, la autorización acepta cualquiera de los alternativos. Es cómodo, y también
es la causa de los hallazgos de autorización descritos en
`docs/03-security/auditoria-2026-12-14.md`: un módulo cuyo permiso no existe en la matriz cae en
los alternativos de lectura, que casi todos los roles tienen.

## 5. Máquina de estados del expediente

Trece estados y veinticuatro transiciones legales. `assertTransition` es la única puerta:
ningún caso de uso cambia `expedientes.estado` sin pasar por ella.

```
REGISTRADO ──► EN_PLAN ──► PLAN_APROBADO ──► EN_BORRADOR ──► EN_DICTAMEN
                                                                  │
                                              ┌───────────────────┤
                                              ▼                   ▼
                                     APTO_SUSTENTACION    DESAPROBADO_TRUNCO
                                              │
                                              ▼
                                        SUSTENTADO ──► EN_VALIDACION
                                                            │
                                                            ▼
                                                      EN_APROBACION
                                                            │
                                                            ▼
                                                     TITULO_EMITIDO

OBSERVADO   ← estado de retorno compartido: se entra desde varias etapas
              y se vuelve a la etapa de origen al levantar la observación
ANULADO     ← terminal, alcanzable desde casi cualquier estado
```

`OBSERVADO` es el que más carga lleva: concentra el retorno de todas las etapas donde la
revisión puede rechazar. Por eso el expediente guarda de qué estado vino.

## 6. Decisiones que no son obvias

Cada una está registrada como ADR en `docs/adr/`.

| Decisión | Motivo | ADR |
| --- | --- | --- |
| Sin Redis ni MinIO | Postgres + disco + Nginx cubren cola y archivos; menos piezas que operar en un servidor institucional | [ADR-0001](../adr/0001-infraestructura-minima.md) |
| `Result` en lugar de excepciones | Las reglas de negocio no son fallos del programa; el compilador obliga a tratar el fallo | [ADR-0002](../adr/0002-result-en-vez-de-excepciones.md) |
| Contratos como única fuente de verdad | Web y API no pueden desincronizarse sin que falle la compilación | [ADR-0003](../adr/0003-contratos-como-fuente-de-verdad.md) |
| `X-Accel-Redirect` para descargas | Nunca cargar un PDF en memoria de Node | [ADR-0004](../adr/0004-entrega-de-archivos-por-x-accel.md) |
| Multipart y descargas como rutas nativas | `@ts-rest/fastify` no maneja multipart de forma fiable | [ADR-0005](../adr/0005-rutas-nativas-para-multipart.md) |
| Cadena de custodia SHA-256 en la misma transacción | Una auditoría que se puede revertir por separado no prueba nada | [ADR-0006](../adr/0006-cadena-de-custodia.md) |

## 7. Qué no está resuelto

Honestidad sobre los límites, porque un documento de arquitectura que solo describe aciertos no
sirve para decidir:

- **No hay TLS en el repositorio.** Ningún archivo de despliegue termina HTTPS.
- **Las migraciones no tienen `down`.** Volver atrás un esquema exige restaurar un respaldo.
- **El servicio de conversión DOCX a PDF apunta a `localhost:3002`** y no está declarado en
  producción.
- **El contenedor corre como root** y no hay arranque automático tras reiniciar el servidor.
- **`/docs` es un stub**: devuelve `{contract, version}`, no un OpenAPI navegable.

## Documentos relacionados

- Modelo de datos: [`modelo-datos.md`](modelo-datos.md)
- Referencia de la API: [`referencia-api.md`](referencia-api.md)
- Máquina de estados en detalle: [`../02-domain/state-machine.md`](../02-domain/state-machine.md)
- Matriz de permisos: [`../02-domain/permissions-matrix.md`](../02-domain/permissions-matrix.md)
- Glosario: [`../02-domain/glossary.md`](../02-domain/glossary.md)
- Auditoría de seguridad: [`../03-security/auditoria-2026-12-14.md`](../03-security/auditoria-2026-12-14.md)
- Manual de despliegue: [`../04-operations/manual-despliegue.md`](../04-operations/manual-despliegue.md)
