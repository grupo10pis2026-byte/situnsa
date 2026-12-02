# Módulo Gestión del Taller de Tesis (spec v1.0)

> Fuente: «Taller de tesis.pdf» v1.0 (03/11/2026) y mockups del módulo.
> Implementación: rama `feat/taller-v1-modelo-dominio`. Este documento resume
> cómo quedó construido; las reglas viven en `packages/domain/src/taller/`.

## 1. Pantallas y rutas

| Pantalla | Rol | Ruta web | Contrato |
|---|---|---|---|
| P1 Lista de talleres | Secretaría | `/talleres` | `talleres.contract.ts` |
| P2 Crear / editar taller | Secretaría | `/talleres/nuevo`, `/talleres/$id/editar` | `talleres.contract.ts` |
| P3 Detalle del taller (Alumnos, Sesiones, Hitos, Plan, Grupos, Pensiones) | Secretaría | `/taller/$id` | `talleres`, `proyectos`, `sesiones`, `hitos` |
| P4/P5 Sesiones, asistencia y grupos | Asesor (Secretaría corrige) | `/asesor/taller` | `sesiones.contract.ts` |
| P6 Plan del taller y matriz de hitos | Asesor | `/asesor/taller` | `hitos.contract.ts` |
| P6b Entregas, P11 Ficha, P13 Cierre de un proyecto | Asesor (Secretaría y alumno consultan) | `/proyectos/$id/entregas` | `hitos`, `ficha-cierre` |
| P7 Mi Taller | Alumno | `/mi-taller` | `mi-taller.contract.ts` |
| P8 Mis pagos | Alumno | `/mis-pagos` | `pagos-taller.contract.ts` |
| P9 Pagos y deudores | Secretaría | `/pagos-taller` | `pagos-taller.contract.ts` |
| P10 Perfil del asesor / P15 Lista de asesores | Secretaría | `/asesores/$id`, `/asesores` | `asesores.contract.ts` |
| P12 Alertas, retiros y reportes | Secretaría | `/reportes-taller` | `alertas-taller.contract.ts` |
| P14 Encuesta / P14b Resultados | Alumno / Secretaría y asesor | `/encuesta`, `/encuestas-resultados` | `encuestas-taller.contract.ts` |
| Configuración de la encuesta y lanzamientos (§9) | Administrador | `/configuracion` (pestaña Taller) | `encuestas-taller.contract.ts` |
| Campana de notificaciones (§9) | Todos | todas las pantallas | `notificaciones.contract.ts` |
| P16 Configuración del taller | Administrador | `/configuracion` (pestaña Taller) | `taller-configuracion.contract.ts` |
| Dashboard del taller (Adenda 1.2 N2) | Secretaría, Dirección, Administrador | `/dashboard-taller` | `dashboard-taller.contract.ts` |
| D1 Asignar alumno · D2 Reprogramar/cancelar · D3 Aprobar plan | Secretaría · ambos · Asesor | diálogos | `proyectos`, `sesiones`, `hitos` |

Archivos (subidas multipart y descargas protegidas) son rutas nativas Fastify:
entregas (`/api/hitos/:id/entregas`, `/api/entregas/:id/archivo`, ZIP por hito),
comprobantes (`/api/pensiones-alumno/:id/comprobante`, `/api/comprobantes/:id/archivo`),
ficha (`/api/proyectos/:id/ficha/pdf|firmada`), cierre
(`/api/proyectos/:id/cierre/informe|firmado`) y reportes
(`/api/talleres/:id/reportes/:hito?formato=pdf|xlsx`).

## 2. Permisos (§4)

- **Secretaría del Taller** = permiso `taller.crear` (en el seed: roles
  `RESP_TALLER` y `RESP_TITULACION`) o `pagos.editar` para P9. Crea y edita talleres, asigna
  alumnos, valida pagos, atiende alertas y registra retiros. Consulta las
  entregas en solo lectura (#24).
- **Asesor**: solo su taller (`talleres.asesor_id`). Registra asistencia, arma
  grupos, edita el plan, habilita y revisa hitos, aprueba el plan, registra la
  ficha y cierra la asesoría. Un taller ajeno responde 403 y queda en el
  historial (#11).
- **Alumno**: solo su proyecto. Sube entregas y comprobantes; no marca su
  asistencia (#7). Un alumno RETIRADO ve todo en solo lectura.
- **Administrador**: todo, incluido lo del asesor (Fase A).

## 3. Estados (FSM en `estados.ts`)

- Taller: `ABIERTO_INSCRIPCIONES ⇄ COMPLETO → EN_CURSO → FINALIZADO` (+ `CANCELADO`).
- Sesión: `PROGRAMADA/REPROGRAMADA → REALIZADA | CANCELADA` (REALIZADA al guardar todos los grupos).
- Tesista: `EN_TALLER → PLAN_APROBADO → ASESORIA_CERRADA`; `RETIRADO` desde los dos primeros.
- Hito: `NO_HABILITADO → HABILITADO → ENTREGADO → APROBADO | OBSERVADO → ENTREGADO…`;
  `HABILITADO/OBSERVADO → NO_ENTREGADO` al vencer; `NO_ENTREGADO → HABILITADO`
  con «Habilitar nueva entrega» (solo hitos no fijos, con fecha nueva).
  El plan no se aprueba con «Conforme»: requiere D3.
- Versión de entrega: `ENTREGADA → CONFORME | OBSERVADA` (no se editan ni borran).
- Pensión: `PENDIENTE → EN_REVISION → VALIDADA | OBSERVADA`, `PENDIENTE → VENCIDA`, pago directo desde pendiente, vencida u observada.
- Ficha: `SIN_REVISION → REVISADO → FIRMADO`; modificar un firmado exige motivo y vuelve a REVISADO.
- Alerta: `ACTIVA → ATENDIDA | DESCARTADA` (descartar exige motivo).

## 4. Integración con Titulación

- **D3 Aprobar plan** reutiliza `InscribirPlanUseCase` → `ValidarInscripcionUseCase`
  → `GenerarDocumentosUseCase(E1)` (Anexo 18). El proyecto queda vinculado al
  expediente (`proyectos_taller.expediente_id`).
- **Cierre de asesoría (P13)**: el Informe de Conformidad firmado (Anexo 21) se
  adjunta al expediente como `ACTA_CONFORMIDAD` (checklist E2) y la similitud
  preliminar queda en `expedientes.metadata.tallerCierre`, con registro en la
  cadena de auditoría del expediente. El seguimiento **no** se adelanta: la
  Etapa 5 (originalidad) sigue sus propias reglas de avance.
- **Inscripción validada**: `VerificadorInscripcion` (hoy: usuario TESISTA
  activo). El módulo de obtención de datos debe reemplazarlo y llamar a la
  operación `asignar` de D1 al validar una inscripción por la vía Taller.

## 5. Proceso diario (pg-boss `estados-taller`, 00:10 Lima)

`procesoDiarioTaller()` en `talleres/use-cases/estados-taller.job.ts`:

1. Talleres abiertos o completos pasan a EN_CURSO en su fecha de inicio.
2. Pensiones PENDIENTE con fecha pasada → VENCIDA (con aviso); aviso N días
   antes del vencimiento (`diasAvisoPension`). Un alumno retirado no acumula
   vencimientos ni avisos.
3. Hitos HABILITADO/OBSERVADO vencidos → NO_ENTREGADO, con alerta
   PLAN_NO_PRESENTADO o AVANCE_INCUMPLIDO y avisos.
4. Talleres EN_CURSO pasan a FINALIZADO el día siguiente a su fecha de fin.
5. Reportes programados (lunes tras la semana 2, cada avance y la semana 12):
   aviso a la Secretaría con un resumen y el enlace de descarga; queda en el
   historial y no se repite (se pone al día dentro de 7 días).

Al arrancar la API se corre una vez sin el aviso previo de pensiones.

## 6. Decisiones sobre lo «POR CONFIRMAR»

Todo lo que la especificación dejó por confirmar quedó resuelto con un valor
recomendado; cada parámetro muestra su motivo en P16 y la Unidad puede
cambiarlo sin desplegar (`DEFINICION_PARAMETROS_TALLER.decision`).

| Parámetro | Valor | Motivo |
|---|---|---|
| Cupo de proyectos | 15 | Spec v1.0 §3 prevalece sobre la guía del asesor (12) |
| Justificada cuenta como asistencia / corta la racha | Sí / Sí | No castiga una inasistencia justificada |
| Asistencia baja | < 70 % | Asistencia mínima habitual en la UNSA |
| Aviso de pensión | 3 días antes | Tiempo para pagar sin avisos de más |
| Tamaño de una entrega | 20 MB | Una tesis en Word con figuras suele pasar de 5 MB |
| Entregas fuera de plazo | No | El hito queda NO ENTREGADO y el asesor puede habilitar una nueva entrega |
| Advertencias de D3 bloquean | No | El asesor decide; la Secretaría gestiona el retiro |
| Retiro libera cupo | No | Con el taller en curso ya no entran alumnos (si se activa, un COMPLETO se reabre) |
| Mínimo de respuestas de la encuesta | 5 | Con menos se podría identificar a quien respondió |
| Calendario incompleto bloquea | No | El contador avisa; los feriados pueden dejar menos sesiones |

Otras decisiones:

- **Anexo 1 y Anexo 21**: se generan en el formato institucional del sistema
  (encabezado UNSA/FIPS, pie con código y plantilla). El Anexo 1 es una tabla
  con las 6 revisiones y columnas de firma; los reportes también salen en tabla.
  Si la Unidad entrega una plantilla oficial distinta, solo cambia el armado
  del documento en `ficha-cierre.service.ts`.
- **Anexo 21 = «Acta de conformidad de tesis»** (checklist E2): al cerrar la
  asesoría el informe firmado se adjunta como `ACTA_CONFORMIDAD`.
- **Avisos a la Secretaría**: a todos los usuarios activos cuyo rol tiene el
  permiso `taller.crear` (se resuelve por permiso, no por nombre de rol).
- **Encuesta**: 4 preguntas de escala 1–5 y comentario opcional (mockup P14);
  se editan en la tabla `encuesta_preguntas`.
- **Inscripción validada**: hasta que exista el módulo de obtención de datos,
  basta con un usuario TESISTA activo (`VerificadorInscripcion`).

## 7. Pruebas

- Dominio: `packages/domain/__tests__/taller-v1-*.spec.ts`.
- API e2e (CI): `taller-configuracion`, `asesores`, `talleres.api`,
  `proyectos.api`, `taller-seguimiento` (aceptación #12–#23). Requieren una
  base recién sembrada (`make setup`).
- Adenda 1.2: `taller-adenda12.api.spec.ts` y
  `packages/domain/__tests__/taller-adenda12.spec.ts`.
- Interfaz (CI): `taller-ui.spec.ts` (#7, #11, #18/#19, #24), contra la web
  (`E2E_BASE_URL=http://localhost:5173`), después de la suite de API.
- Paridad de producción: `make prod-local` (o `PROD_PORT=8088` si el 80 está
  ocupado) sirve las descargas nuevas por Nginx con `X-Accel-Redirect`.

## 8. Adenda 1.2 (cambios pedidos por el cliente)

| Cambio | Qué quedó | Decisión ante la duda |
|---|---|---|
| A1 Enlace único | `talleres.enlace_reunion` reemplaza a `enlace_sabado`/`enlace_domingo`. Se lee solo con `enlaceReunion(t)` (`grupos-horario.ts`); P2 tiene un campo, P7 y el asesor tienen «Unirme a la sesión». | Migración: se conserva el enlace del sábado (o el del domingo si no había). Si eran distintos, el taller queda con `enlace_revisar` y el enlace descartado en `enlace_descartado`; P2/P3 lo avisan, el proceso diario avisa por correo a la Secretaría y al guardar P2 se da por revisado. |
| A2 Horario opcional y grupos | Horas de `taller_dias` y `taller_sesiones` admiten null («Horario por definir»), todo o nada por taller. Grupos con horario por día en `grupo_horario_dias`. Al crear con horario nace el **Grupo A**; al completar el horario después se llenan las sesiones sin hora y nace el Grupo A si no hay grupos. | La Secretaría ya no asigna grupo en D1 (lo arma el asesor en P5). Migración de grupos: la hora antigua se copia a cada día donde cabe; si no cabe, el grupo toma el bloque completo de ese día (el asesor lo ajusta). |
| N1 Código del comprobante | `comprobantes_pension.codigo`, normalizado (sin espacios, mayúsculas, 3–40 caracteres). Índice único parcial sobre los comprobantes EN_REVISION y VALIDADO. P8 lo pide antes del archivo; P9 muestra la columna «Código». | Un código observado se puede volver a usar. Repetido: «Este código de comprobante ya fue registrado. Revisa que sea el correcto». La Secretaría de pagos o el Administrador lo corrige con motivo obligatorio (`PATCH /api/comprobantes/:id/codigo`, auditoría `CORREGIR_CODIGO_COMPROBANTE`). Los comprobantes anteriores quedan sin código. |
| N2 Dashboard | `GET /api/dashboard-taller` y `/api/dashboard-taller/pdf` con los mismos filtros (taller o todos, período, grupo). Inscripción, asistencia, plan, avances, pensiones, alertas, sesiones y comparación por taller. | Acceso: personal con `reportes.ver` o Administrador; asesor y alumno reciben 403. Los números salen de las mismas reglas que P3/P9/P12 (`tieneDeuda`, `porcentajeAsistenciaCurso`). La vista de todos no lista datos personales y excluye talleres cancelados. Cada indicador enlaza al detalle filtrado (`?tallerId=`, `?deudores=true`). |

Migraciones: `0018_adenda12_agregados` (columnas y tabla nuevas),
`0019_adenda12_datos` (traslado de enlaces y horarios de grupos) y
`0020_adenda12_sin_columnas_anteriores`.

## 9. Encuestas configurables y campana de notificaciones (pedido del cliente, dic. 2026)

| Pedido | Qué quedó | Decisión |
|---|---|---|
| Escala 1 a 5 | Cada pregunta se responde del 1 (muy en desacuerdo) al 5 (muy de acuerdo). | Igual que antes (`encuesta_puntajes` con CHECK 1–5). |
| El Administrador crea y edita la encuesta | P16 (Configuración → Taller de Tesis) tiene la tarjeta «Encuesta de satisfacción»: agregar, editar, ordenar y quitar preguntas. | Una pregunta con respuestas no se borra: se retira (`activa = false`) y sus resultados se conservan. Siempre queda al menos una. Mismo permiso que P16 (`seguridad.editar`). |
| La misma encuesta para todos los talleres | Hay una sola lista de preguntas; los cambios valen para las próximas respuestas. | — |
| Disparadores por fecha | Tarjeta «Lanzar la encuesta a un taller»: taller, fecha en que se abre y días para responder. Tabla con estado (programada, abierta, cerrada) y «respondieron x de y». | Tabla `encuesta_lanzamientos`. Sin cruces de fechas en un mismo taller. Se cancela solo antes de abrir. El proceso diario (00:10 Lima y al arrancar) abre los del día; si se lanza hoy, el aviso sale al momento. |
| Campana y correo | Campana en todas las pantallas (arriba a la derecha; en móvil, junto a las iniciales) con lo no leído; el aviso lleva a `/encuesta`. Correo con el taller y la fecha límite. | Tabla genérica `notificaciones` (`/api/notificaciones`). Un aviso por alumno y lanzamiento (`clave`), marcado con `avisado_at` en la misma transacción; el correo sale después del commit. Reciben el aviso los tesistas sin retiro. |
| Fecha límite configurable | Días para responder por lanzamiento (1 a 30). Parámetro nuevo de P16 «Días para responder una encuesta» (5 por defecto). | El plazo cuenta el día del lanzamiento (5 días desde el lunes = hasta el viernes). |
| Si no responde, no pasa nada | Sin alertas ni consecuencias; la encuesta se cierra al vencer el plazo. | La página del alumno lo dice. |
| Dashboard: satisfacción | Indicador «Satisfacción (encuesta)» (promedio / 5 y porcentaje), gráfico por taller (o por pregunta con un taller elegido), columna en la comparación y sección en el PDF. | Porcentaje = promedio / 5. Por anonimato el promedio se muestra desde el mínimo de respuestas (parámetro, 5 por defecto). El filtro de grupo no aplica: las respuestas no guardan alumno. |

Migración: `0031_encuestas_lanzamientos_notificaciones` (las respuestas y
participaciones anteriores quedan sin lanzamiento y conservan su regla de una
por período). Pruebas: `taller-encuestas.api.spec.ts` y
`packages/domain/__tests__/taller-encuestas.spec.ts`. El seed demo abre una
encuesta del TALLER 06 el día en que se ejecuta.
