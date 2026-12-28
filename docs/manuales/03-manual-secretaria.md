---
titulo: Manual de uso — Secretaría y personal administrativo
sistema: SITUNSA · Sistema de Titulación de Segunda Especialidad (FIPS – UNSA)
version: 1.7
fecha: 2026-12-27
---

# Manual de uso — Secretaría y personal administrativo

Este manual es para el **personal de la Unidad de Segunda Especialidad**
(Secretaría, responsables de titulación y del área). Cubre el trabajo diario,
con imágenes del sistema: las solicitudes, los expedientes, el Taller de Tesis
y los padrones.

Lo que hace solo la administración (formatos, oficios y decretos, grupos de
documentos, usuarios y configuración del proceso) está en el *Manual de
administración del sistema*.

> **Primer ingreso.** La primera vez que entra, el sistema le muestra un
> **tutorial guiado** que recorre cada sección del menú. Puede omitirlo y
> repetirlo cuando quiera desde **Ayuda → Ayuda y tutorial**.

## 1. Acceso y pantalla principal

Ingrese con su **DNI o correo** y su clave, o con **Acceder con Google** usando
su correo `@unsa.edu.pe`. Tras **5 intentos fallidos** la cuenta puede
bloquearse **15 minutos**. La sesión dura hasta 8 horas.

Al entrar verá el **Panel de administración**: los totales de expedientes
(*Total*, *En curso*, *Finalizados*, *Sin iniciar*) y la lista de expedientes en
trámite.

![Figura 1. Panel de administración](img/secretaria/01-panel-expedientes.png)

### 1.1 El menú

El menú de la izquierda está ordenado en secciones según el tipo de trabajo.
Cada sección se puede **plegar** pulsando su título, y el menú entero se puede
contraer con el botón junto al nombre del sistema para dejar solo los íconos.
El sistema recuerda cómo lo dejó.

![Figura 2. El menú de la Secretaría](img/secretaria/00-menu.png)

| Sección | Opciones |
|---|---|
| **Trámite** | Bandeja de solicitudes · Expedientes · Validación de inscripciones |
| **Taller de tesis** | Talleres · Pagos · Reportes y alertas · Encuestas |
| **Padrones** | Tesistas · Autoridades |
| **Documentos** *(administración)* | Oficios y decretos · Formatos · Grupos de documentos |
| **Sistema** *(administración)* | Usuarios · Segundas especialidades · Configuración |
| **Ayuda** *(administración)* | Ayuda y tutorial |

La Secretaría tiene los mismos permisos que el administrador, por eso también ve
**Documentos**, **Sistema** y **Ayuda**.

Abajo están su nombre y dos botones: **Mi clave** (cambiar su clave) y
**Salir** (cerrar la sesión).

### 1.2 Herramientas de la barra superior

- **Buscar** (o las teclas `Ctrl + K`): escriba el código (`SET005`), el nombre
  del tesista o el DNI y vaya directo al expediente.
- **Campana**: notificaciones del sistema.

## 2. Bandeja de solicitudes (Mesa de Partes)

**Trámite → Bandeja de solicitudes** reúne lo que llega de la Mesa de Partes
Virtual. Arriba están los contadores (*Nuevas*, *En Revisión*, *Expedientes
Creados*, *Observadas* y *Tiempo Promedio*).

Puede buscar por código `SOL`, DNI o nombre, y filtrar por **modalidad** y
**estado** (NUEVA, EN REVISION, OBSERVADA, ACEPTADA, RECHAZADA). Pulse **Revisar**
para abrir una solicitud.

![Figura 3. Bandeja de solicitudes](img/secretaria/02-bandeja-solicitudes.png)

### 2.1 Revisar una solicitud

La solicitud tiene tres pestañas:

- **Datos de la Solicitud**: información académica y de los participantes. Si
  detecta un error de tipeo use **Corregir Datos**. Si un participante ya tenía
  cuenta, aparece **Cuenta Previa Detectada**.
- **Documentos Adjuntos**: el *Checklist documentario* a la izquierda y la vista
  previa del documento elegido a la derecha. Marque cada documento como
  **Conforme** u **Observado**; las flechas pasan al documento siguiente.
- **Trazabilidad**: todo lo que pasó con la solicitud.

![Figura 4. Solicitud: pestaña Datos de la Solicitud](img/secretaria/03-solicitud-datos.png)

![Figura 5. Solicitud: checklist documentario](img/secretaria/04-solicitud-documentos.png)

Luego elija una de las tres decisiones de la parte superior:

| Botón | Qué pasa |
|---|---|
| **Observar** | Escriba qué debe corregir el estudiante. Se crean las cuentas TESISTA (sin clave) y se les envía el enlace para entrar. El estudiante subsana desde su portal; no hay fecha límite. |
| **Rechazar** | Escriba el **fundamento reglamentario**. Es una acción definitiva: la solicitud pasa a RECHAZADA. |
| **Aceptar y Crear SET** | Se activa cuando todos los documentos están **Conformes**. Confirme el programa, el título y el correlativo `SET` sugerido. Se crea el expediente, se habilitan los accesos al portal y se genera el seguimiento de las 7 etapas. |

![Figura 6. Observar una solicitud: el texto le llega al estudiante](img/secretaria/06-observar-solicitud.png)

![Figura 7. Aceptar una solicitud y crear el expediente SET](img/secretaria/05-aceptar-solicitud.png)

Cuando el estudiante reenvía una solicitud observada, vuelve a su bandeja para
revisarla.

## 3. Expedientes

**Trámite → Expedientes** (y el Panel de administración) muestran los totales y
la lista de expedientes. Filtre por texto (nombre, DNI o código), **etapa** y
**estado**, o use **Limpiar**.

Otras acciones:

- **Nuevo Expediente**: registro manual de un expediente con uno o dos
  participantes (título, programa y modalidad). El sistema genera el código y el
  seguimiento.
- **Listado para Consejo**: descarga un Excel con los expedientes que tienen en
  curso la subetapa *Consejo de Facultad*, con las columnas de votación.
- **Descargar grupos**: en cada fila, descarga en ZIP los grupos de documentos
  del expediente.

### 3.1 El detalle del expediente

Arriba del expediente están su estado, el avance (subetapas completadas y
porcentaje), **Descargar grupos** y **Observar expediente**. Debajo, cuatro
pestañas:

#### Datos

Los datos de los participantes y del trámite, organizados por etapa (datos
personales, datos de documentos, asesor, co-asesor, jurado…). **Los cambios se
guardan solos.** A la derecha, el panel **Fechas de documentos** reúne las
fechas de cada documento por etapa.

![Figura 8. Expediente: pestaña Datos con el panel de fechas](img/secretaria/07-expediente-datos.png)

- **N° de oficio y N° de decreto**: escriba el número o use **Vincular** para
  elegirlo del registro de oficios y decretos importado del Excel del área.
  **Desvincular** lo libera. Si el número ya no está en el último Excel, el
  sistema lo avisa.
- **Acceso al portal del tesista**: indica si cada participante ya creó su clave.
  **Enviar enlace de acceso** le reenvía el enlace (disponible tras validar la
  inscripción).

#### Documentos Etapa 01 y Documentos Etapa 02

Cada pestaña tiene dos grupos:

1. **Requisitos cargados por el postulante**: lo que entrega el tesista.
2. **Formatos institucionales emitidos por la facultad**: decreto, oficio de
   terna, carátulas, etiquetas, resoluciones, actas, oficios a OTI y UGI,
   invitación pública, autorizaciones…

![Figura 9. Expediente: documentos de la Etapa 01](img/secretaria/08-expediente-documentos.png)

**INSERTAR DATOS EN DOCUMENTOS** llena todos los formatos de la etapa con los
datos del expediente. Si falta algún dato, el formato queda con **campos
pendientes** resaltados; complételos en la pestaña *Datos* y vuelva a generar.

Acciones de cada documento (solo aparecen las que corresponden):

| Acción | Uso |
|---|---|
| **Ver** / **Descargar** | Revisar la versión vigente. |
| **Adjuntar** / **Volver a subir** | Cargar el archivo. |
| **Editar datos** | Ver y corregir todos los datos que usa el formato, también los que ya están completos. |
| **Ver campos pendientes** | Lista los datos que faltan en el formato. |
| **Observaciones (n)** | Registrar o revisar observaciones del documento. |
| **Dar V°B°** | Visto bueno. |

La lista se puede ver como **Filas**, **Tabla** o **Panel**.

**Editar datos** muestra todos los campos de la plantilla del formato, agrupados
(documento, trabajo, tesistas, asesor y jurado), con su valor actual. Cambie lo que
necesite y seleccione **Guardar y generar**: se crea una nueva versión del documento.

- Un campo marcado **Solo cambia en este documento** no modifica el expediente. La
  próxima vez que genere el formato saldrá de nuevo con el dato del expediente; para
  un cambio definitivo, corríjalo en la pestaña *Datos*.
- Los demás campos se guardan también en el expediente y valen para los otros
  formatos.
- El teléfono, la dirección, el correo y los demás datos personales del tesista solo
  se guardan si los cambia Secretaría o un administrador; para los demás cargos, el
  cambio sale únicamente en ese documento.
- El N° de oficio circular y el de decreto no se pueden cambiar aquí cuando están
  vinculados al registro: se cambian en **Oficios y decretos**.
- Si deja un campo vacío, se conserva el dato que tenía.

#### Resumen del Trámite

![Figura 10. Expediente: Resumen del Trámite con las etapas y sus subetapas](img/secretaria/09-expediente-resumen.png)

- **Etapas del trámite**: el avance de las 7 etapas. Seleccione una para ver sus
  subetapas, plazos, responsable y semáforo (las vencidas se marcan como **Plazo
  vencido**).
- **Finalizar**: cierra la subetapa. Una etapa no se puede cerrar con subetapas
  obligatorias pendientes ni sin los documentos que exige.
- **Derivar**: pasa la subetapa a otro responsable. Escriba el correo del nuevo
  responsable y confirme; queda en el historial y se le avisa por correo.
- **Cierre del trámite**: designar la **terna** (Etapa 1) y el **jurado**
  (Etapa 3), registrar sus pronunciamientos (*Favorable* / *Observar*), programar
  la **sustentación** (fecha, hora, lugar, presencial o virtual) dentro del rango
  que propuso el tesista, registrar el **acta** y las **validaciones
  institucionales** (por ejemplo, el porcentaje de similitud: menos de 20 % es
  conforme).
- **Informe para Secretaría Académica** (Etapa 6): descarga el informe en Word.
- **Comunicación con el tesista**: escriba un **Nuevo mensaje**; el tesista lo ve
  en *Mi Trámite*.
- **Historial del expediente** y **Cadena de custodia**: cada cambio queda
  registrado y firmado; no se puede alterar.
- **Imprimir ficha**.

#### Observar un expediente

**Observar expediente** pide un motivo, que el tesista ve en su portal. Cuando
el tesista corrige, use **Levantar observación**: el expediente vuelve al estado
en que estaba.

#### Eliminar un expediente

**Eliminar registro** hace una **baja lógica** (estado ANULADO): el expediente
deja de verse, pero se conservan el historial y la cadena de custodia.

> Si otra persona modifica el mismo expediente a la vez, aparece **«Atención —
> Trabajo Concurrente Detectado»**. Pulse **Recargar datos** antes de seguir.

## 4. Validación de inscripciones

**Trámite → Validación de inscripciones** lista las inscripciones al Taller de
Tesis pendientes. Busque por nombre, DNI o expediente y, en cada fila:

- **REVISAR**: abre el detalle de la inscripción.
- **VALIDAR Y MATRICULAR**: acepta la inscripción y convierte al postulante en
  tesista. Si no tenía cuenta, se le crea y se le envía el enlace de acceso.
- **OBSERVAR**: el motivo (mínimo 5 caracteres) le llega al tesista como mensaje.

![Figura 11. Validación de inscripciones](img/secretaria/18-validacion-inscripciones.png)

## 5. Taller de Tesis

### 5.1 Talleres

**Taller de tesis → Talleres** lista los talleres con filtros por **período**,
**estado** y **asesor**. Cada taller es un grupo de proyectos con un asesor y se
cierra a nuevas inscripciones cuando llega al cupo.

![Figura 12. Talleres de Tesis](img/secretaria/10-talleres.png)

**Crear un taller** (**Nuevo taller**):

1. **Datos del taller**: nombre (ej. *TALLER 08*), período (ej. *2026-II*),
   asesor (solo los disponibles), inicio y fin del curso, número de sesiones,
   cupo máximo de proyectos y enlace de reunión.
2. **Días y horario**: por defecto sábado y domingo. El horario puede quedar
   *por definir*.
3. **Calendario de sesiones**: el sistema propone las fechas sin feriados. Puede
   **Agregar sesión** o **Quitar** fechas.
4. **Pensiones (3)**: monto de cada una. La 1.ª se da por pagada al validar la
   inscripción; la 2.ª y la 3.ª se sugieren el sábado de las semanas 4 y 8.
5. **Plan de 12 semanas**: al guardar se copia el plan institucional. El asesor
   lo ajusta después.

![Figura 13. Nuevo taller: datos, días y horario](img/secretaria/13-nuevo-taller.png)

**Detalle del taller** (**Ver**). Arriba están los datos del taller y los
botones **Cambiar asesor** (con motivo; el nuevo asesor ve el taller y el
anterior deja de verlo), **Editar** y **Cancelar taller** (queda cancelado con
su historial; sus sesiones pendientes se cancelan).

![Figura 14. Detalle del taller: pestaña Alumnos](img/secretaria/11-taller-detalle.png)

| Pestaña | Uso |
|---|---|
| **Alumnos** | Proyectos del taller con sus tesistas, grupo, asistencia y pensiones. **Asignar alumno** por DNI (y el del segundo tesista, si es pareja): se crean su asistencia y sus 3 pensiones y se le avisa por correo. |
| **Sesiones** | Asistencia (**Ver o corregir**), **Reprogramar** o **Cancelar sesión** (con motivo) y **Agregar sesión extra**. |
| **Hitos** | Seguimiento de entregas por proyecto (igual que el asesor). |
| **Plan** | Plan de 12 semanas del taller. |
| **Grupos de horario** | Grupos por horario y proyectos de cada grupo. |
| **Pensiones** | Estado de las pensiones del taller y **Editar pensiones**. |

![Figura 15. Detalle del taller: pestaña Sesiones](img/secretaria/12-taller-sesiones.png)

### 5.2 Pagos

**Taller de tesis → Pagos** muestra *Por validar*, *Vencidas*, *Alumnos con deuda*
y *Deuda total*. Filtre por taller, estado o alumno, o marque **Solo deudores**.

![Figura 16. Pagos y deudores](img/secretaria/14-pagos.png)

- **Comprobante**: abre el voucher que envió el alumno, para **Validar** u
  **Observar** el pago.
- **Corregir código**: corrige el código del comprobante (con motivo).
- **Registrar pago**: registra un pago hecho directamente en la oficina.

### 5.3 Reportes y alertas

**Taller de tesis → Reportes y alertas** tiene dos vistas:

- **Dashboard**: proyectos y cupo, asistencia promedio, planes aprobados,
  pensiones vencidas, alertas activas, sesiones dictadas y satisfacción. Se puede
  filtrar por taller, período y grupo, comparar talleres y **Exportar PDF**. Es
  solo de lectura.
- **Alertas y reportes**: las alertas por faltas o entregas no presentadas se
  generan el lunes siguiente a cada hito (semana 2, quincenales y cierre). Cada
  alerta se puede **Descartar** o atender con **Registrar retiro** (fecha y
  motivo). Los reportes a la Unidad se descargan en **PDF** o **Excel**.

![Figura 17. Reportes y alertas: Dashboard](img/secretaria/15-reportes-dashboard.png)

### 5.4 Encuestas

**Taller de tesis → Encuestas** muestra los promedios por asesor (1 a 5) y los
comentarios, filtrables por período. Para respetar el anonimato, un asesor solo
aparece cuando tiene un mínimo de respuestas.

Las preguntas y el lanzamiento de la encuesta se configuran en **Sistema →
Configuración → Taller de Tesis** (ver *Manual de administración*).

## 6. Padrones

### 6.1 Tesistas

**Padrones → Tesistas** es el padrón de estudiantes. Busque por DNI, CUI,
nombres, apellidos o correo. Puede crear (**Nuevo Tesista**), editar o
**Desactivar** un tesista. **Los cambios se reflejan de inmediato en los
expedientes y en los formatos.**

![Figura 18. Padrón de tesistas](img/secretaria/16-tesistas.png)

### 6.2 Autoridades

**Padrones → Autoridades** reúne en pestañas:

| Pestaña | Contenido |
|---|---|
| **Asesores** | Asesores del Taller. **Nuevo asesor** le asigna el rol Asesor y le envía por correo el enlace para crear su clave. **Ver perfil** muestra sus especialidades, historial de talleres, archivos (PDF) y resultados de encuestas. **Desactivar** lo retira (no con un taller activo). |
| **Co-asesores** | Docentes que se eligen como co-asesores en los datos del expediente. |
| **Presidentes** | Presidentes de jurado para las etapas 01 y 02. |
| **Secretarios** | Secretarios de jurado. |

![Figura 19. Autoridades: pestaña Asesores](img/secretaria/17-autoridades.png)

En cada pestaña puede buscar por nombre, DNI o correo (con o sin tildes) y
mostrar solo los activos o los inactivos.

En **Co-asesores**, **Presidentes** y **Secretarios**:

- **Registrar.** Escriba primero el DNI: si la persona ya tiene otro cargo, la
  ficha se completa con sus datos. Registrar a una autoridad no le crea una
  cuenta en el sistema.
- **Editar.** Los datos personales son los mismos en todos los cargos de la
  persona: al corregirlos en uno se corrigen en los demás. Los expedientes en los
  que ya figura conservan el nombre anterior hasta que vuelva a elegirla en ellos.
- **Desactivar.** Deja de ofrecerse para ese cargo; sus otros cargos y su cuenta
  no cambian.
- **Eliminar.** Solo si no figura en ningún expediente o si conserva otro cargo.
  La columna **Expedientes** indica en cuántos figura; en ese caso, desactívela.

El **grado** (Dr., Dra., Mg., …) es obligatorio en presidentes, secretarios y
co-asesores, y opcional en los asesores. Es el que sale en los documentos con la
etiqueta `<<GRADO …>>`.

## 7. Cuentas y claves de los usuarios

La administración (incluida la Secretaría) gestiona las cuentas en **Sistema →
Usuarios** (ver *Manual de administración*, sección 5). Las consultas más
frecuentes del día a día:

| Le dicen… | Qué hacer |
|---|---|
| «No me llegó el enlace para crear mi clave» | **Usuarios** → menú **⋯** de la persona → **Reenviar enlace de activación**. Pídale que revise *Spam*. |
| «Olvidé mi clave» | Que use «¿Primera vez u olvidaste tu clave?» en el inicio de sesión, o envíele el enlace desde **Usuarios** (**Enviar enlace para restablecer la clave**). |
| «Mi clave es correcta y no me deja entrar» | **Usuarios** → busque su cuenta. Si dice *Bloqueada*, **Desbloquear** en su fila (o esperar 15 minutos). En **Accesos fallidos** verá el motivo del rechazo. |
| Un tesista no puede entrar al portal | En su expediente, **Datos → Acceso al portal del tesista**: compruebe que ya creó su clave y, si no, **Enviar enlace de acceso**. |

## 8. Cuando se actualiza el sistema

De vez en cuando el área de TI instala una **versión nueva** de SITUNSA, con
correcciones o mejoras. No tiene que hacer nada especial, pero conviene saber
qué pasa:

- **Se avisa antes.** La actualización se hace fuera del horario de atención y
  la administración le comunica el día y la hora.
- **El sistema deja de responder uno o dos minutos**, mientras se reinicia. Si
  en ese momento ve un error al guardar o la página no carga, espere un momento
  y vuelva a intentarlo.
- **No se pierde nada.** Los expedientes, documentos, solicitudes, talleres y
  cuentas se conservan. Su clave sigue siendo la misma.
- **Después, recargue la página** (tecla `F5`) para empezar a usar la versión
  nueva. Si una pantalla se ve distinta, consulte **Ayuda → Ayuda y tutorial**.
- **Si algo no funciona como antes**, anote la hora, el expediente y el mensaje
  que aparece, y avise a la administración o a TI. Mientras lo revisan, evite
  registrar cambios en ese expediente.

## 9. Buenas prácticas

- **Registre la evidencia.** Si un asesor o jurado se pronuncia por correo,
  adjunte ese correo o acta al registrarlo.
- **Corrija los datos en la pestaña Datos o en el padrón**, no en el Word
  descargado: así los formatos salen bien la próxima vez que se generen.
- **Revise el semáforo.** El sistema envía cada día un aviso de las subetapas
  vencidas.
- **Nunca comparta su clave.** Todas las acciones quedan registradas a su nombre
  en la cadena de custodia. Si cree que alguien la conoce, cámbiela con **Mi
  clave**.
- **Cierre la sesión** con **Salir** al terminar, sobre todo en equipos
  compartidos.
