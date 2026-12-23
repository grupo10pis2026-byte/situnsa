# Modelo de datos

Estado: vigente al 2026-12-14. Extraído de `packages/db/src/schema/`, no de un diagrama previo.

**43 tablas** y **18 enumerados de Postgres**, repartidos en 19 archivos de esquema. Toda tabla
nueva exige una migración Drizzle: `db:push` no vale para producción.

## 1. El centro del modelo

Dos tablas concentran casi todas las claves foráneas:

| Tabla referenciada | Referencias entrantes |
| --- | --- |
| `usuarios` | 26 |
| `expedientes` | 12 |
| `talleres` | 6 |
| `solicitudes` | 4 |
| `grupos_taller` | 3 |

Que `usuarios` reciba 26 referencias no es casualidad: casi todo registro guarda quién lo creó,
quién lo revisó o a quién pertenece. Esa es la base de la trazabilidad.

```
            solicitudes  (Mesa de Partes Virtual)
                  │ al aceptarse
                  ▼
usuarios ──────► expedientes ──────► subetapas ──────► auditoria_transiciones
   │                  │                                   (cadena SHA-256)
   │                  ├──► documentos ──► documento_revisiones
   │                  │                   documento_observaciones
   │                  ├──► documentos_generados   (48 plantillas DOCX)
   │                  ├──► jurados_expediente ──► jurados
   │                  ├──► sustentaciones ──► propuestas_sustentacion
   │                  ├──► validaciones_institucionales
   │                  └──► mensajes
   │
   ├──► usuarios_roles ──► roles ──► roles_permisos ──► permisos
   ├──► sesiones            (refresh tokens, solo el resumen)
   │
   └──► talleres ──► grupos_taller ──► grupo_miembros
                            │              │
                            │              └──► pagos_taller
                            ├──► cronograma_pensiones
                            ├──► taller_sesiones ──► taller_asistencias
                            ├──► taller_fases ──► taller_cumplimiento
                            ├──► taller_avances ──► taller_entregas
                            ├──► taller_pases
                            └──► auditoria_taller
```

## 2. Las tablas por área

### Catálogo del proceso (3)

Define las 7 etapas y 38 subetapas del trámite oficial. Es configuración, no datos del trámite.

| Tabla | Qué guarda |
| --- | --- |
| `catalogo_etapas` | Las 7 etapas del procedimiento FIPS |
| `catalogo_subetapas` | Las 38 subetapas, con su **clave estable** |
| `catalogo_docs_requeridos` | Qué documento exige cada subetapa, por modalidad |

La clave estable de la subetapa es lo que usan las reglas de avance
(`packages/domain/reglas-avance.ts`). Nunca el nombre ni el orden: ambos cambian.

### Expediente y seguimiento (4)

| Tabla | Qué guarda |
| --- | --- |
| `expedientes` | El trámite: código SET, modalidad, estado, programa |
| `subetapas` | La instancia por expediente de cada subetapa del catálogo |
| `auditoria_transiciones` | La cadena de custodia. Solo `appendAuditoria` escribe aquí |
| `mensajes` | Comunicación asociada al expediente |

### Mesa de Partes Virtual (5)

| Tabla | Qué guarda |
| --- | --- |
| `solicitudes` | La solicitud de inscripción antes de convertirse en expediente |
| `solicitud_participantes` | Los postulantes: DNI, CUI, correo, teléfono, domicilio |
| `solicitud_documentos` | Los anexos cargados y su conformidad |
| `solicitud_historial` | Trazabilidad de la solicitud |
| `tokens_subsanacion` | Token de un solo uso para que el postulante corrija sin cuenta |

`solicitud_participantes` es la tabla con más datos personales del sistema. Los hallazgos
A-01 y A-02 de la auditoría son exactamente lecturas indebidas de esta tabla.

### Documentos (4)

| Tabla | Qué guarda |
| --- | --- |
| `documentos` | Archivo subido: ruta absoluta bajo `DOCS_VOLUME_PATH`, bytes mágicos verificados |
| `documentos_generados` | Salida de las 48 plantillas DOCX |
| `documento_revisiones` | Visto bueno y revisión por documento |
| `documento_observaciones` | Observaciones y su resolución |

Los archivos no viven en la base: la base guarda la ruta, y la entrega va por
`X-Accel-Redirect`.

### Cierre del trámite (5)

| Tabla | Qué guarda |
| --- | --- |
| `jurados` | Padrón de jurados |
| `jurados_expediente` | Terna asignada y su dictamen |
| `propuestas_sustentacion` | Fechas propuestas |
| `sustentaciones` | Fecha, acta y resultado |
| `validaciones_institucionales` | Turnitin y aprobaciones. Límite SUNEDU: 20 % de similitud |

### Taller de Tesis (12)

El módulo más grande por número de tablas.

| Tabla | Qué guarda |
| --- | --- |
| `talleres` | El taller: periodo, asesor, estado |
| `grupos_taller` | Grupos dentro del taller |
| `grupo_miembros` | Quién pertenece a qué grupo |
| `cronograma_pensiones` | Cuotas programadas |
| `pagos_taller` | Pagos registrados y su validación |
| `taller_sesiones` | Sesiones programadas |
| `taller_asistencias` | Asistencia por sesión |
| `taller_fases` | Fases del taller |
| `taller_cumplimiento` | Cumplimiento por fase |
| `taller_avances` | Avances entregados |
| `taller_entregas` | Entregas de cada avance |
| `taller_pases` | Pases de fase, con reversión |
| `auditoria_taller` | Trazabilidad propia del módulo |

`grupo_miembros` es la tabla que decide quién puede ver qué cuotas. El hallazgo A-04 es
precisamente una lectura de `pagos_taller` sin comprobar `grupo_miembros`.

### Seguridad (5)

| Tabla | Qué guarda |
| --- | --- |
| `usuarios` | Cuenta: DNI, bcrypt coste 12, intentos fallidos |
| `roles` | Los 10 roles. La columna es `nombre`, no `clave` |
| `permisos` | Los 90 permisos `modulo.accion` |
| `roles_permisos` | Qué permiso tiene cada rol |
| `usuarios_roles` | Qué rol tiene cada usuario |
| `sesiones` | Refresh tokens: **solo el resumen SHA-256**, nunca el token |

La matriz de permisos se siembra desde `packages/db/src/seed/roles-permisos.ts`. El array
`MODULOS` de ese archivo **no contiene `solicitudes`**, y esa ausencia es la causa raíz de los
cuatro hallazgos de autorización de la auditoría.

### Infraestructura (3)

| Tabla | Qué guarda |
| --- | --- |
| `programas` | Segundas especialidades (código, nombre, activo). Se siembran 13 solo si la tabla está vacía; después las gestiona la administración |
| `tokens_acceso` | Token de acceso del tesista sin cuenta |
| `idempotency_keys` | Evita el doble envío de una misma operación |

## 3. Los 18 enumerados

Postgres valida los estados en la base, no solo en TypeScript.

`estado_expediente` · `estado_solicitud` · `estado_subetapa` · `estado_documento` ·
`estado_conformidad_documento` · `estado_revision_documento` · `estado_entrega` ·
`estado_taller` · `estado_grupo` · `estado_sesion` · `estado_asistencia` ·
`estado_cumplimiento` · `estado_cuota` · `estado_drive_sync` · `modalidad` ·
`origen_documento` · `rol_usuario` · `via_ingreso`

Que `estado_expediente` sea un enumerado de Postgres y además una máquina de estados en
`packages/domain` es intencional: la base impide un valor inventado, y el dominio impide una
transición ilegal entre valores válidos. Son dos controles distintos.

## 4. Reglas de operación

- **Toda tabla nueva exige migración Drizzle** (`db:generate` + `db:migrate`).
- **`drizzle-kit` compila primero**: no resuelve sufijos `.js` → `.ts` con `require()` plano, así
  que `db:push` y `db:generate` apuntan al esquema compilado vía `DRIZZLE_SCHEMA`.
- **Las migraciones no tienen `down`.** Revertir un esquema exige restaurar un respaldo.
- **`db:seed:base` sí va a producción; `db:seed` (demo) nunca.** Ver `SEED_MODE` en el manual de
  despliegue.
- **Tras tocar la auditoría o restaurar un respaldo**,
  `pnpm --filter @pis/api verificar-auditoria` debe terminar con código 0.

## Documentos relacionados

- Arquitectura: [`arquitectura.md`](arquitectura.md)
- Referencia de la API: [`referencia-api.md`](referencia-api.md)
- Máquina de estados: [`../02-domain/state-machine.md`](../02-domain/state-machine.md)
- Matriz de permisos: [`../02-domain/permissions-matrix.md`](../02-domain/permissions-matrix.md)
- Respaldo y restauración: [`../04-operations/backup-restore.md`](../04-operations/backup-restore.md)
