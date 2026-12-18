---
titulo: Manual de uso — Administración del sistema
sistema: SITUNSA · Sistema de Titulación de Segunda Especialidad (FIPS – UNSA)
version: 1.2
fecha: 2026-12-18
---

# Manual de uso — Administración del sistema

Este manual es para el **administrador** y la **Secretaría**, que tienen los
mismos permisos. Cubre, con imágenes del sistema, las secciones **Documentos**,
**Sistema** y **Ayuda** del menú: los formatos Word, el registro de oficios y
decretos, los grupos de documentos, las **cuentas de usuario**, la configuración
del proceso y del Taller de Tesis, y el tutorial guiado.

El trabajo diario (solicitudes, expedientes, talleres y padrones) está en el
*Manual de la Secretaría*.

> **Los cambios de esta sección afectan a todos los usuarios.** Antes de cambiar
> una plantilla, una regla o una cuenta, revise a quién afecta, según lo que se
> indica en cada apartado.

## 1. Formatos (plantillas Word)

**Documentos → Formatos** administra las plantillas Word (`.docx`) que usa
**INSERTAR DATOS EN DOCUMENTOS** y los formatos en blanco que el postulante
descarga en la Mesa de Partes. Están agrupados por etapa y por número de
tesistas (pestañas **1 tesista** y **2 tesistas**). Use **Buscar formato** para
encontrar uno por su nombre.

Cada formato muestra su origen: **Base del sistema** (la plantilla que trae el
sistema), **Agregado por el área** o **Falta subir el archivo**.

![Figura 1. Gestión de formatos, agrupados por etapa](img/administracion/01-formatos.png)

### 1.1 Cómo funcionan las etiquetas

Una plantilla es un Word normal con **etiquetas** entre `<< >>`. Al generar el
documento, el sistema reemplaza cada etiqueta por el dato del expediente. Si un
dato falta, la etiqueta se mantiene, se resalta y el documento aparece con
**campos pendientes**.

Etiquetas más usadas:

| Etiqueta | Dato |
|---|---|
| `<<NOMBRES>>`, `<<NOMBRES02>>` | Nombres del participante 1 y 2 |
| `<<DNI>>`, `<<CUI>>`, `<<CORREO>>`, `<<TELEFONO>>`, `<<DIRECCION>>`, `<<CIUDAD>>`, `<<NACIONALIDAD>>` | Datos personales (con sufijo `02` para el segundo participante) |
| `<<TESIS>>`, `<<MODALIDAD>>`, `<<PROGRAMA>>`, `<<CODIGO>>` | Título, modalidad, programa y código del expediente |
| `<<ASESOR>>`, `<<PRESIDENTE>>`, `<<SECRETARIO>>`, `<<JURADO>>`, `<<INTEGRANTE>>` | Asesor y jurado |
| `<<DECANO>>`, `<<DIRECTOR_USE>>` | Autoridades |
| `<<OFICIO>>`, `<<DECRETO>>`, `<<DECANAL>>`, `<<ACTA_NUMERO>>`, `<<OFICIO_OTI>>`, `<<OFICIO_UGI>>`, `<<INFORME_SIMILITUD_NUM>>` | Números de documentos |
| `<<FECHA>>`, `<<FECHA_DECRETO>>`, `<<FECHA_DICTAMEN>>`, `<<FECHA_PUBLICACION>>`, … | Fechas del trámite |
| `<<HORA>>`, `<<VEREDICTO>>`, `<<SIMILITUD>>` | Sustentación y similitud |
| `<<ANIO>>`, `<<ANIO_LEMA>>` | Año y lema del año |

El formato **Formato maestro de etiquetas** reúne todas las etiquetas
disponibles: descárguelo como referencia al preparar una plantilla.

### 1.2 Tareas frecuentes

| Quiero… | Cómo |
|---|---|
| Ver o descargar la plantilla vigente | Íconos **Ver** / **Descargar** de la fila. |
| Subir una nueva versión | Prepare el Word con las etiquetas y use **Subir versión**. La versión anterior queda en el historial. |
| Corregir un texto sin abrir Word | **Editar texto**: escriba el **texto actual** y por qué **reemplazarlo** (puede ser texto o una `<<ETIQUETA>>`). Use **Agregar otro reemplazo** para varios cambios. |
| Volver a una versión anterior | En el historial, **Usar esta versión**. |
| Deshacer todos los cambios | **Volver a la plantilla base**. |
| Crear un formato nuevo | **Agregar formato**: nombre, categoría (etapa) y archivo. |
| Renombrar o eliminar | **Renombrar formato** / **Eliminar formato**. |

Los documentos que ya se generaron no cambian. La nueva plantilla se usa la
próxima vez que se pulse **INSERTAR DATOS EN DOCUMENTOS**.

## 2. Oficios y decretos

**Documentos → Oficios y decretos** muestra el registro de números de **oficios
circulares** y **decretos**.

> **El Excel del área es la fuente maestra.** SITUNSA no numera: importa el
> Excel y vincula cada número a un único expediente.

### 2.1 Importar el Excel

1. Pulse **Importar Excel** y elija el libro (`.xlsx`). Debe tener las hojas
   **OFICIOS** y **DECRETOS** (el nombre no distingue mayúsculas).
2. El sistema muestra, por hoja, cuántos números leyó, cuántos son **nuevos**,
   cuántos **actualizó**, cuántos **vinculó automáticamente** a un expediente y
   cuántos fueron **retirados** (estaban antes y ya no figuran en el Excel).
3. Pulse **Listo**.

![Figura 2. Resultado de la importación del Excel](img/administracion/02-importacion-excel.png)

Columnas que lee de cada hoja (la del número es obligatoria; las demás, si
faltan, se avisan y quedan vacías):

| Hoja | Número | Otras columnas |
|---|---|---|
| **OFICIOS** | `N°` | ASUNTO, ENVIADO A, ENCARGADO, FECHA DEL DOC., FECHA DE ENVÍO, EXPEDIENTE, ANEXOS, CONFORMIDAD, ESTADO, OBSERVACIONES |
| **DECRETOS** | `Nro.CC` | NOMBRE ALUMNO, NOMBRE PLAN DE TESIS, ESPECIALIDAD, MODALIDAD, JURADOS, FECHA EMISIÓN, FECHA EXPIRACIÓN, FECHA AMPLIACIÓN |

Repita la importación cada vez que el área actualice el Excel.

### 2.2 Consultar

Arriba se ve la **última importación** (archivo, fecha y quién la hizo) con sus
totales. Elija la pestaña **Decretos** u **Oficios**, busque por número, alumno
o plan de tesis y filtre por estado: **Libres** (sin expediente), **Vinculados**
o **Retirados del Excel**.

![Figura 3. Registro de decretos importado del Excel](img/administracion/03-oficios-decretos.png)

### 2.3 Vincular un número a un expediente

Los números se vinculan desde la pestaña **Datos** de cada expediente, en el
bloque **N° de oficio y N° de decreto**:

- Escriba el número y pulse **Vincular**, o elija uno de **Coincidencias en el
  registro**, que el sistema sugiere según el nombre del alumno.
- Un número vinculado muestra **Del registro** y su asunto; **Desvincular** lo
  libera para otro expediente.

![Figura 4. Vincular el oficio y el decreto en los datos del expediente](img/administracion/04-expediente-vincular.png)

Mientras no se haya importado ningún Excel, los números se escriben a mano en
cada expediente.

## 3. Grupos de documentos

**Documentos → Grupos de documentos** define paquetes de documentos que se
descargan juntos en un ZIP. Por ejemplo, *«Para Consejo de Facultad»* con el
plan, el decreto y el oficio.

1. Pulse **Nuevo grupo** y escriba el nombre.
2. Marque los documentos que incluye (**Todos** / **Ninguno** para ir rápido).
3. Ordénelos: el ZIP respeta el orden de la lista.
4. Pulse **Guardar**.

![Figura 5. Nuevo grupo de documentos](img/administracion/05-nuevo-grupo.png)

![Figura 6. Grupos de documentos creados](img/administracion/06-grupos-documentos.png)

Los grupos valen para **todos los expedientes**. Cada expediente descarga la
versión vigente de sus propios documentos, desde la lista de expedientes o desde
el detalle (**Descargar grupos**).

## 4. Configuración

**Sistema → Configuración** tiene dos pestañas.

### 4.1 Proceso de titulación

Muestra las **7 etapas** con sus subetapas. **Los cambios aplican a los
expedientes que se validen desde ahora**: los expedientes existentes conservan
su seguimiento.

![Figura 7. Configuración del proceso de titulación](img/administracion/07-configuracion-proceso.png)

Por cada subetapa puede editar:

| Campo | Uso |
|---|---|
| **Nombre** | Lo que ve el personal y el tesista. |
| **Plazo** | Texto del plazo (ej. *1 a 3 días hábiles*). |
| **Oficina** | Quién la atiende; la ve el tesista. |
| **Obligatoria** | Una etapa no se cierra con subetapas obligatorias pendientes. |
| **Automática** | El sistema la cierra solo cuando se registra lo que exige (dictamen, validación, documento, acta…). Solo está disponible en las subetapas que tienen un requisito propio. |

Etiquetas de cada subetapa:

- **Del sistema**: tiene reglas de avance asociadas. Se puede renombrar, pero no
  eliminar.
- **Personalizada**: la agregó el área. Se agrega al final de la etapa con
  **Nueva subetapa (personalizada)** y se puede **Eliminar**.
- **Opcional**: personalizada y no obligatoria.

**Documentos requeridos (checklist documental).** Para cada tipo de documento
indique en qué subetapa se exige. Esa subetapa **no se puede finalizar sin el
documento**, y es donde lo carga el tesista. Puede agregar tipos nuevos (tipo en
MAYÚSCULAS y nombre visible) y marcarlos como obligatorios. Si elige *Sin
guarda*, el documento no bloquea ninguna subetapa.

### 4.2 Taller de Tesis

Los talleres ya creados **conservan lo que copiaron al crearse**: estos cambios
valen para los talleres nuevos, salvo los parámetros, que rigen desde que se
guardan.

![Figura 8. Configuración del Taller de Tesis: feriados](img/administracion/08-configuracion-taller.png)

| Bloque | Uso |
|---|---|
| **Feriados** | Fecha y nombre (o *Todos los años*). El calendario propuesto de un taller nuevo los omite. |
| **Plan institucional de 12 semanas** | Contenido y entregable de cada semana. Se copia a cada taller nuevo. Las semanas 2 y 12 son hitos fijos. Si está vacío, falta ejecutar el seed base. |
| **Especialidades de los asesores** | Catálogo ampliable. Una especialidad desactivada deja de ofrecerse, pero los asesores que la tienen la conservan. |
| **Parámetros del taller** | Reglas configurables, cada una con su valor recomendado y el motivo. |
| **Encuesta de satisfacción** | Preguntas y lanzamientos (ver 4.3). |

**Parámetros disponibles:** cupo de proyectos por taller; sesiones por taller;
monto de cada pensión; si la falta justificada cuenta como asistencia y si corta
la racha de faltas; faltas seguidas que generan la alerta de retiro; umbral de
asistencia baja; anticipación del aviso de pensión; tamaño máximo de una entrega
y de un comprobante; aceptar entregas con plazo vencido; si las advertencias
impiden aprobar el plan; si un retiro libera el cupo; respuestas mínimas para
mostrar una encuesta; días para responder una encuesta; impedir guardar un
taller si las sesiones no suman el total.

### 4.3 Encuesta de satisfacción

Hay **una sola encuesta** para todos los talleres. Cada pregunta se responde del
1 (muy en desacuerdo) al 5 (muy de acuerdo).

- **Agregar pregunta**, editar o **Quitar la pregunta**. Los cambios valen para
  las próximas respuestas.
- **Lanzar la encuesta a un taller**: elija el taller, el día en que se abre y
  cuántos días tienen los alumnos para responder. Ese día reciben el aviso en la
  campana y por correo. Se puede **Cancelar el lanzamiento** antes de que se abra.

## 5. Usuarios y accesos

**Sistema → Usuarios** reúne **todas las cuentas** del sistema: personal,
asesores, jurados y tesistas. Arriba están los totales (*Cuentas*, *Personal
activo*, *Sin activar*, *Bloqueadas*); debajo, la búsqueda por nombre, DNI o
correo y los filtros por **rol** y **estado**.

![Figura 9. Usuarios: todas las cuentas con su rol, estado y último acceso](img/administracion/09-usuarios.png)

Estados de una cuenta:

| Estado | Significa |
|---|---|
| **Activa** | Ya creó su clave y puede ingresar. |
| **Sin activar** | Aún no creó su clave: solo puede entrar con el enlace del correo. |
| **Bloqueada** | 5 intentos fallidos; se desbloquea sola a los 15 minutos (se muestra la hora). |
| **Desactivada** | No puede ingresar. Su historial se conserva. |

La columna **Último acceso** indica cuándo inició sesión por última vez (*Hoy*,
*Ayer*, *Hace n días* o *Nunca*).

### 5.1 Dar de alta al personal

Desde aquí se crean las cuentas del **personal**: Administración, Secretaría y
Decanato.

1. Pulse **Nuevo usuario**.
2. Escriba DNI, correo, nombres y apellidos, y elija el **rol**:
   - **Administración** y **Secretaría**: acceso completo, incluida esta página.
   - **Decanato**: consulta expedientes y reportes y aprueba lo que corresponde
     a su instancia; no administra el sistema.
3. Pulse **Crear cuenta**. La persona recibe en su correo un enlace, válido
   **72 horas**, para crear su clave.

![Figura 10. Nuevo usuario del personal](img/administracion/10-nuevo-usuario.png)

Las cuentas de **tesistas** y **asesores** no se crean aquí: nacen en su propio
flujo.

- **Tesistas**: al observar o aceptar una solicitud, o al validar una
  inscripción.
- **Asesores**: al registrarlos en **Padrones → Autoridades → Asesores**.

### 5.2 Acciones sobre una cuenta

En cada fila, el menú **⋯** ofrece las acciones que corresponden a esa cuenta:

| Acción | Cuándo usarla |
|---|---|
| **Reenviar enlace de activación** | La persona aún no creó su clave o el enlace venció. |
| **Enviar enlace para restablecer la clave** | La persona olvidó su clave. |
| **Desbloquear** (botón en la fila) | La cuenta está bloqueada y no quiere esperar los 15 minutos. |
| **Cambiar rol** | Solo para el personal: pasar entre Administración, Secretaría y Decanato. Cierra sus sesiones abiertas. |
| **Desactivar cuenta** / **Activar cuenta** | La persona deja de trabajar en la Facultad o vuelve. Al desactivarla pierde el acceso **de inmediato** y se cierran sus sesiones. |

![Figura 11. Menú de acciones de una cuenta](img/administracion/11-acciones-usuario.png)

El sistema impide quedarse sin acceso:

- Nadie puede **desactivarse ni cambiarse el rol a sí mismo** (su fila dice
  *(tú)* y esas opciones aparecen deshabilitadas, con el motivo).
- Siempre debe quedar **al menos una cuenta de administración activa**.
- Los **asesores** se desactivan desde **Autoridades → Asesores**, que comprueba
  que no tengan un taller en curso.

Ninguna cuenta se borra: desactivarla conserva su historial y su firma en la
cadena de custodia.

### 5.3 Ingreso con Google

El botón **Acceder con Google** solo admite cuentas `@unsa.edu.pe` de usuarios
que **ya existen y están activos**: no crea cuentas.

## 6. Mi clave

Cualquier usuario, de cualquier rol, cambia su propia clave con **Mi clave**,
abajo en el menú:

1. Escriba su **clave actual**.
2. Escriba la **clave nueva** dos veces: al menos 8 caracteres, con letras y
   números, y distinta de la actual.
3. Pulse **Guardar clave**.

![Figura 12. Cambiar la clave propia](img/administracion/12-mi-clave.png)

Al cambiarla se cierran sus sesiones en otros equipos; la actual sigue abierta.
Una clave actual incorrecta cuenta como intento fallido para el bloqueo.

## 7. Ayuda y tutorial guiado

La primera vez que la administración ingresa, el sistema abre un **tutorial
guiado** de 10 pasos que señala cada sección del menú y explica para qué sirve.

![Figura 13. Primer paso del tutorial guiado](img/administracion/14-tutorial-bienvenida.png)

![Figura 14. El tutorial resalta cada sección del menú](img/administracion/15-tutorial-paso.png)

- Avance con **Siguiente** o con las flechas del teclado; **Anterior** vuelve
  atrás.
- **Omitir** o la tecla `Esc` lo cierran.
- No vuelve a aparecer en ese navegador una vez cerrado.

Para repetirlo, abra **Ayuda → Ayuda y tutorial** y pulse **Ver tutorial
guiado**. Esa página contiene además la **guía por secciones del menú** (el mismo
contenido del tutorial, para consultarlo cuando quiera) y las **preguntas
frecuentes**.

![Figura 15. Página de Ayuda](img/administracion/13-ayuda.png)

## 8. Cuando se actualiza el sistema

Las versiones nuevas de SITUNSA las instala el área de TI (el procedimiento
técnico está en el *Manual técnico*, sección 13.4). A la administración le toca
**coordinar** la actualización y **comprobar** que todo sigue bien.

**Qué se conserva.** Una actualización no borra nada: se mantienen los
expedientes, los documentos, las plantillas y su historial, los oficios y
decretos, los grupos de documentos, la configuración del proceso y del Taller, y
las cuentas con sus claves.

**Antes**

1. **Acuerde con TI el día y la hora**, fuera del horario de atención.
2. **Avise al personal.** El sistema deja de responder uno o dos minutos
   mientras se reinicia; quien esté trabajando en ese momento puede ver un error
   al guardar.
3. **Confirme con TI que hará un respaldo** justo antes de actualizar.

**Después**

1. Recargue la página (tecla `F5`) e ingrese al sistema.
2. Abra un expediente y descargue uno de sus documentos.
3. Revise que **Formatos**, **Oficios y decretos**, **Configuración** y
   **Usuarios** muestran lo de siempre.
4. Avise al personal de que ya puede trabajar con normalidad.

**Si algo sale mal**, avise a TI cuanto antes y pida al personal que no registre
cambios mientras tanto. Si TI decide volver a la versión anterior, restaura el
respaldo hecho antes de la actualización: **lo registrado después se pierde** y
habría que volver a ingresarlo.

## 9. Recomendaciones

- **Antes de cambiar una plantilla**, descargue la vigente. Si algo sale mal, use
  **Usar esta versión** o **Volver a la plantilla base**.
- **Importe el Excel de oficios y decretos** cada vez que el área lo actualice,
  para que los números se vinculen solos.
- **No elimine subetapas personalizadas** con expedientes en curso sin revisarlo
  con el área: los expedientes ya validados conservan su seguimiento, pero los
  nuevos ya no la tendrán.
- **Mantenga al menos dos cuentas de administración activas**, para que una
  ausencia no deje a la Unidad sin poder gestionar cuentas.
- **Desactive de inmediato** las cuentas del personal que deja la Facultad.
- **Antes de cada actualización**, confirme con TI que hay un respaldo reciente.
