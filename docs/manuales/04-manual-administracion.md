---
titulo: Manual de uso — Administración del sistema
sistema: SITUNSA · Sistema de Titulación de Segunda Especialidad (FIPS – UNSA)
version: 1.5
fecha: 2026-12-27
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

Etiquetas más usadas (la lista completa está en el **Anexo A**, al final de este
manual):

| Etiqueta | Dato |
|---|---|
| `<<NOMBRES>>`, `<<NOMBRES02>>` | Todos los nombres del participante 1 y 2 («Juan Carlos») |
| `<<APELLIDOP>>`, `<<APELLIDOP02>>` | Apellido paterno |
| `<<APELLIDOM>>`, `<<APELLIDOM02>>` | Apellido materno (se omite si la persona tiene un solo apellido) |
| `<<DNI>>`, `<<CUI>>`, `<<CORREO>>`, `<<TELEFONO>>`, `<<DIRECCION>>`, `<<CIUDAD>>`, `<<NACIONALIDAD>>` | Datos personales (con sufijo `02` para el segundo participante) |
| `<<TESIS>>`, `<<MODALIDAD>>`, `<<PROGRAMA>>`, `<<CODIGO>>` | Título, modalidad, programa y código del expediente |
| `<<GRADO ASESOR>>` | Grado del asesor (Dr., Dra., Mg., …) |
| `<<NOMBRES ASESOR>>` | Nombres del asesor |
| `<<APELLIDOP ASESOR>>`, `<<APELLIDOM ASESOR>>` | Apellido paterno y apellido materno del asesor |
| Las mismas cuatro con `COASESOR`, `PRESIDENTE`, `SECRETARIO`, `INTEGRANTE`, `PRESIDENTE ETAPA 02`, … | Coasesor y jurado: `<<NOMBRES PRESIDENTE>>`, `<<APELLIDOP COASESOR>>`, … |
| `<<DECANO>>`, `<<DIRECTOR_USE>>` | Autoridades |
| `<<MOD_F_MIN>>`, `<<DEL_MOD_F>>`, `<<TITULADA>>`, `<<PRESENTADA>>` | Modalidad final con su concordancia: «la Tesis titulada», «del Trabajo Académico» |
| `<<OFICIO>>`, `<<DECRETO>>`, `<<RESOLUCION_DECANAL>>`, `<<ACTA_NUMERO>>`, `<<OFICIO_OTI>>`, `<<OFICIO_UGI>>`, `<<INFORME_SIMILITUD_NUM>>` | Números de documentos |
| `<<FECHA>>`, `<<FECHA_DECRETO>>`, `<<FECHA_DICTAMEN>>`, `<<FECHA_PUBLICACION>>`, … | Fechas del trámite |
| `<<HORA>>`, `<<VEREDICTO>>`, `<<SIMILITUD>>` | Sustentación y similitud |
| `<<ANIO>>`, `<<ANIO_LEMA>>` | Año y lema del año |

**Una etiqueta por dato.** Escriba cada nombre con sus etiquetas separadas, en el
orden que pida el documento:

| Para que salga… | Escriba |
|---|---|
| Juan Carlos Quispe Mamani | `<<NOMBRES>> <<APELLIDOP>> <<APELLIDOM>>` |
| Quispe Mamani, Juan Carlos | `<<APELLIDOP>> <<APELLIDOM>>, <<NOMBRES>>` |
| Dra. Ana Ruiz Soto (asesora) | `<<GRADO ASESOR>> <<NOMBRES ASESOR>> <<APELLIDOP ASESOR>> <<APELLIDOM ASESOR>>` |

Si la plantilla que sube solo dice `<<NOMBRES>>`, el sistema agrega a
continuación las etiquetas de apellido y se lo avisa (excepto en Mesa de Partes).

Los apellidos del asesor, del coasesor y del jurado se toman de su registro en
**Padrones**. Si el nombre escrito en el expediente no coincide con nadie
registrado, `<<NOMBRES ASESOR>>` escribe el nombre completo y las de apellido se
omiten: el documento sale con el nombre entero. Para que salgan separados,
registre a la persona y elíjala de la lista en el expediente.

Si sube o edita una plantilla con `<<ASESOR>>` o `<<PRESIDENTE>>` a secas, el
sistema la cambia por esas cuatro etiquetas y se lo avisa (excepto en Mesa de
Partes). Las plantillas anteriores se completan solas al generar.

El formato **Formato maestro de etiquetas** reúne todas las etiquetas
disponibles: descárguelo como referencia al preparar una plantilla.

### 1.2 Tareas frecuentes

| Quiero… | Cómo |
|---|---|
| Ver o descargar la plantilla vigente | Íconos **Ver** / **Descargar** de la fila. |
| Subir una nueva versión | Prepare el Word con las etiquetas y use **Subir versión**. La versión anterior queda en el historial. |
| Corregir un texto sin abrir Word | **Editar texto**: escriba el **texto actual** y por qué **reemplazarlo** (puede ser texto o una `<<ETIQUETA>>`). Use **Agregar otro reemplazo** para varios cambios. |
| Ver las etiquetas de un formato o ponerlas en mayúsculas | **Etiquetas**: lista las etiquetas de la plantilla vigente. Marque la casilla para **Solo mayúsculas**; sin marcar, el dato sale en **Mayúsculas y minúsculas**. La elección se conserva al subir otra versión. |
| Volver a una versión anterior | En el historial, **Usar esta versión**. |
| Deshacer todos los cambios | **Volver a la plantilla base**. |
| Crear un formato nuevo | **Agregar formato**: nombre, categoría (etapa) y archivo. |
| Cambiar el nombre de un formato | El **lápiz** junto al nombre. Sirve para cualquier formato, también los del sistema. |
| Eliminar un formato | **Eliminar formato** (papelera). Se puede restaurar desde la lista de eliminados. |

Los documentos que ya se generaron no cambian. La nueva plantilla se usa la
próxima vez que se pulse **INSERTAR DATOS EN DOCUMENTOS**.

**Cambiar el nombre** no toca nada más: la plantilla, sus versiones y sus
etiquetas se conservan. El nombre nuevo se ve en los expedientes, en los grupos
de documentos y en el archivo que se descarga, también en los documentos ya
generados. Vale para la pestaña en la que está: si el formato existe para 1 y 2
tesistas, cámbielo en las dos. En los grupos de documentos, que sirven para
ambos casos, el nombre nuevo aparece cuando coincide en las dos pestañas. Para
deshacerlo, abra el lápiz y pulse **Volver a «nombre original»**.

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
2. Escriba DNI, correo, nombres, apellido paterno y apellido materno (uno compuesto va completo en el paterno), y elija el **rol**:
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
| **Cambiar correo** | Solo para el personal: el correo está mal escrito o cambió. Los enlaces enviados al anterior dejan de servir; si aún no creó su clave, recibe uno nuevo. El de tesistas y asesores se corrige en su propia ficha. |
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

#### Accesos fallidos

El botón **Accesos fallidos** (arriba, en **Usuarios**) muestra los intentos de
ingreso rechazados del último día, 7, 30 o 90 días: fecha, cuenta, motivo y
dirección IP de origen. Sirve para dos cosas:

- **Ayudar a alguien que no puede entrar.** En pantalla solo ve un mensaje
  general; aquí aparece el motivo real (*Clave incorrecta*, *Cuenta bloqueada*,
  *Aún no creó su clave*…).
- **Detectar un ataque.** Muchos intentos seguidos desde la misma IP, o contra
  la misma cuenta, no son un olvido: avise al área de sistemas.

Si la columna **Cuenta** dice *Ninguna*, lo escrito no corresponde a ningún
usuario. El sistema no guarda lo que la persona escribió. Los registros se
borran solos a los 90 días.

### 5.3 Segundas especialidades

**Sistema → Segundas especialidades** es la lista de programas que se pueden
elegir en la Mesa de Partes, los expedientes y el Taller.

| Acción | Efecto |
|---|---|
| **Nueva especialidad** | Registra el código (p. ej. `SIS`) y el nombre oficial. No admite nombres repetidos, aunque cambien las tildes. |
| **Editar** | Cambia el nombre, no el código. Los trámites ya registrados conservan el nombre anterior. |
| **Desactivar** / **Activar** | Una inactiva deja de ofrecerse en registros nuevos; los trámites que ya la usan siguen igual. |
| **Eliminar** | Solo si ningún registro la usa. Si está en uso, desactívela. |

### 5.4 Ingreso con Google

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

## Anexo A. Todas las etiquetas

Estas son todas las etiquetas que el sistema sabe rellenar. Escríbalas entre
`<<` y `>>`; da igual usar mayúsculas o minúsculas. Cuando una fila tiene varias,
son equivalentes: use la primera; las demás se mantienen para plantillas
anteriores. Si la fila tiene una etiqueta con `02`, esa es la del participante 2.

**Si falta el dato** indica qué sale cuando el expediente no lo tiene:
*pendiente* significa que la etiqueta queda resaltada y el documento aparece con
campos pendientes. En los demás casos sale un valor automático: **revíselo antes
de firmar**.

Una etiqueta que no esté en esta lista no se rellena sola: el sistema lo avisa al
subir la plantilla y queda pendiente. Se puede escribir a mano en cada
documento, con **Editar datos**.

### A.1 Tesistas

Sin sufijo es el participante 1; con `02`, el participante 2.

| Etiqueta | Qué escribe | Si falta el dato |
|---|---|---|
| `<<NOMBRES>>`, `<<NOMBRES_1>>`, `<<NOMBRES 01>>`, `<<NOMBRES01>>` | Nombres del participante 1. Si la plantilla no usa las etiquetas de apellido, sale el nombre completo | Pendiente |
| `<<NOMBRES02>>`, `<<NOMBRES_2>>`, `<<NOMBRES 02>>` | Lo mismo, del participante 2 | Pendiente |
| `<<SOLO_NOMBRES>>`, `<<SOLO_NOMBRES_1>>`, `<<SOLO_NOMBRES 01>>`, `<<SOLO_NOMBRES01>>` | Solo los nombres de pila del participante 1 | Pendiente |
| `<<SOLO_NOMBRES02>>`, `<<SOLO_NOMBRES_2>>`, `<<SOLO_NOMBRES 02>>` | Solo los nombres de pila del participante 2 | Pendiente |
| `<<APELLIDOP>>`, `<<APELLIDOP_1>>`, `<<APELLIDOP 01>>`, `<<APELLIDOP01>>` | Apellido paterno del participante 1 | Pendiente |
| `<<APELLIDOP02>>`, `<<APELLIDOP_2>>`, `<<APELLIDOP 02>>` | Apellido paterno del participante 2 | Pendiente |
| `<<APELLIDOM>>`, `<<APELLIDOM_1>>`, `<<APELLIDOM 01>>`, `<<APELLIDOM01>>` | Apellido materno del participante 1 | Se omite si tiene un solo apellido |
| `<<APELLIDOM02>>`, `<<APELLIDOM_2>>`, `<<APELLIDOM 02>>` | Apellido materno del participante 2 | Se omite si tiene un solo apellido |
| `<<NOMBRES_CONJUNTOS>>` | Nombres completos de ambos, unidos con «y» | Pendiente |
| `<<NOM_MIN>>` | Nombre completo con mayúsculas iniciales; con 2 tesistas, uno por línea | Pendiente |
| `<<NOM_MIN_1>>` | Nombre completo del participante 1, con mayúsculas iniciales | Pendiente |
| `<<NOM_MIN02>>`, `<<NOM_MIN_2>>` | Nombre completo del participante 2, con mayúsculas iniciales | Pendiente |
| `<<DNI>>`, `<<DNI_1>>`, `<<DNI 01>>`, `<<DNI01>>` | DNI del participante 1 | Pendiente |
| `<<DNI02>>`, `<<DNI_2>>`, `<<DNI 02>>` | DNI del participante 2 | Pendiente |
| `<<DNIS_CONJUNTOS>>` | DNI de ambos, separados por «/» | Pendiente |
| `<<CUI>>`, `<<CUI_1>>`, `<<CUI 01>>`, `<<CUI01>>` | CUI del participante 1 | Pendiente |
| `<<CUI02>>`, `<<CUI_2>>`, `<<CUI 02>>` | CUI del participante 2 | Pendiente |
| `<<CORREO>>`, `<<CORREO02>>` | Correo de cada participante | Pendiente |
| `<<CORREO_MIN>>`, `<<CORREO_MIN02>>` | El mismo correo, siempre en minúsculas | Pendiente |
| `<<TELEFONO>>`, `<<TELEFONO02>>` | Teléfono o celular | Pendiente |
| `<<DIRECCION>>`, `<<DIRECCION02>>` | Dirección | «Av. Independencia s/n - Cercado» |
| `<<CIUDAD>>`, `<<CIUDAD02>>` | Ciudad | «Arequipa» |
| `<<NACIONALIDAD>>`, `<<NACIONALIDAD02>>` | Nacionalidad | «Peruana» |

### A.2 Expediente, programa y modalidad

| Etiqueta | Qué escribe | Si falta el dato |
|---|---|---|
| `<<CODIGO>>`, `<<EXPEDIENTE>>`, `<<N° DE TRÁMITE>>`, `<<N° DE TRAMITE>>`, `<<NRO DE TRAMITE>>` | Código del expediente (p. ej. `SET010`) | Pendiente |
| `<<TESIS>>`, `<<TESIS 02>>`, `<<TESIS02>>` | Título del trabajo, sin comillas ni punto final | Pendiente |
| `<<PROGRAMA>>`, `<<PROGRAMAS>>`, `<<PROGRAMAS02>>` | Segunda especialidad, en mayúsculas | Pendiente |
| `<<PROGR_MIN>>`, `<<PROGR_MIN02>>` | Segunda especialidad, con mayúsculas iniciales | Pendiente |
| `<<MODALIDAD>>`, `<<MODALIDAD02>>` | Modalidad del plan: «Plan de Tesis», «Plan de Trabajo Académico»… | Siempre tiene dato |
| `<<TIPO_TRABAJO>>` | Modalidad final sin artículo: «Tesis», «Trabajo Académico» | Siempre tiene dato |
| `<<MOD_F>>`, `<<MODALIDAD FINAL>>` | Modalidad final con artículo: «La Tesis», «El Trabajo Académico» | Siempre tiene dato |
| `<<MOD_F_MIN>>` | Lo mismo, en medio de una oración: «la Tesis» | Siempre tiene dato |
| `<<DEL_MOD_F>>` | «de la Tesis», «del Trabajo Académico» | Siempre tiene dato |
| `<<TITULADA>>` | «titulada» o «titulado», según la modalidad final | Siempre tiene dato |
| `<<PRESENTADA>>` | «presentada» o «presentado», según la modalidad final | Siempre tiene dato |
| `<<PRESENTADA_POR>>` | «Presentada por» o «Presentado por», para el inicio de una línea | Siempre tiene dato |
| `<<GRUPO>>` | Grupo del expediente | «GRUPO 01» |

La **modalidad final** es la que se elige en el expediente, en **MODALIDAD FINAL**
(Etapa 02). Si se deja vacía, se deduce de la modalidad del plan. No escriba
«Tesis presentada por:» fijo en una plantilla: use `<<TIPO_TRABAJO>>
<<PRESENTADA>> por:`, que también sale bien en un Trabajo Académico.

### A.3 Asesor, jurado y autoridades

Cada persona tiene cuatro etiquetas, una por dato: grado, nombres, apellido
paterno y apellido materno. El grado se omite si no está registrado, y el
apellido materno, si la persona tiene uno solo.

| Etiqueta | Qué escribe | Si falta la persona |
|---|---|---|
| `<<GRADO ASESOR>>`, `<<NOMBRES ASESOR>>`, `<<APELLIDOP ASESOR>>`, `<<APELLIDOM ASESOR>>` | Datos del asesor | Pendiente |
| `<<GRADO COASESOR>>`, `<<NOMBRES COASESOR>>`, `<<APELLIDOP COASESOR>>`, `<<APELLIDOM COASESOR>>` | Datos del coasesor | Se omite |
| `<<GRADO CO ASESOR>>`, `<<NOMBRES CO ASESOR>>`, `<<APELLIDOP CO ASESOR>>`, `<<APELLIDOM CO ASESOR>>` | Datos del coasesor (igual que `COASESOR`) | Se omite |
| `<<GRADO PRESIDENTE>>`, `<<NOMBRES PRESIDENTE>>`, `<<APELLIDOP PRESIDENTE>>`, `<<APELLIDOM PRESIDENTE>>` | Datos del presidente de la terna del plan (Etapa 01) | Pendiente |
| `<<GRADO SECRETARIO>>`, `<<NOMBRES SECRETARIO>>`, `<<APELLIDOP SECRETARIO>>`, `<<APELLIDOM SECRETARIO>>` | Datos del secretario de la terna del plan (Etapa 01) | Pendiente |
| `<<GRADO INTEGRANTE>>`, `<<NOMBRES INTEGRANTE>>`, `<<APELLIDOP INTEGRANTE>>`, `<<APELLIDOM INTEGRANTE>>` | Datos del integrante del jurado | El asesor |
| `<<GRADO PRESIDENTE ETAPA 02>>`, `<<NOMBRES PRESIDENTE ETAPA 02>>`, `<<APELLIDOP PRESIDENTE ETAPA 02>>`, `<<APELLIDOM PRESIDENTE ETAPA 02>>` | Datos del presidente del jurado de la Etapa 02 | El presidente de la Etapa 01 |
| `<<GRADO SECRETARIO ETAPA 02>>`, `<<NOMBRES SECRETARIO ETAPA 02>>`, `<<APELLIDOP SECRETARIO ETAPA 02>>`, `<<APELLIDOM SECRETARIO ETAPA 02>>` | Datos del secretario del jurado de la Etapa 02 | El secretario de la Etapa 01 |
| `<<GRADO VOCAL ETAPA 02>>`, `<<NOMBRES VOCAL ETAPA 02>>`, `<<APELLIDOP VOCAL ETAPA 02>>`, `<<APELLIDOM VOCAL ETAPA 02>>` | Datos del vocal del jurado de la Etapa 02 | Pendiente |
| `<<GRADO SUPLENTE>>`, `<<NOMBRES SUPLENTE>>`, `<<APELLIDOP SUPLENTE>>`, `<<APELLIDOM SUPLENTE>>` | Datos del suplente del jurado | Pendiente |
| `<<GRADO SUPLENTE ETAPA 02>>`, `<<NOMBRES SUPLENTE ETAPA 02>>`, `<<APELLIDOP SUPLENTE ETAPA 02>>`, `<<APELLIDOM SUPLENTE ETAPA 02>>` | Datos del suplente del jurado (igual que `SUPLENTE`) | Pendiente |

En las carátulas sin coasesor se quita toda la línea «Coasesor:».

Etiquetas que escriben más de un dato. Se mantienen para las plantillas
anteriores; en las nuevas use las de arriba:

| Etiqueta | Qué escribe | Si falta el dato |
|---|---|---|
| `<<ASESOR>>`, `<<PRESIDENTE>>`, `<<SECRETARIO>>`, `<<INTEGRANTE>>`, `<<SUPLENTE>>`, `<<COASESOR>>`, `<<CO ASESOR>>` | Grado y nombre completo de esa persona (sin el grado, si la plantilla también usa su etiqueta `GRADO`) | Igual que en la tabla anterior |
| `<<PRESIDENTE ETAPA 02>>`, `<<SECRETARIO ETAPA 02>>`, `<<VOCAL ETAPA 02>>`, `<<SUPLENTE ETAPA 02>>` | Lo mismo, del jurado de la Etapa 02 | Igual que en la tabla anterior |
| `<<ASE_MINU>>` | Asesor, con mayúsculas iniciales | Pendiente |
| `<<JURADO>>` | Jurado completo en una línea, con el cargo de cada uno | Pendiente |

Otras autoridades:

| Etiqueta | Qué escribe | Si falta el dato |
|---|---|---|
| `<<DECANO>>` | Decano de la Facultad | El decano que trae el sistema |
| `<<DIRECTOR_USE>>` | Director de la Unidad de Segunda Especialidad | El director que trae el sistema |
| `<<ADMIN>>` | Responsable administrativo del expediente | Pendiente |
| `<<CORREO_ADMIN>>` | Correo del responsable administrativo | Pendiente |

### A.4 Números de documentos

Escriba solo el número: el resto («-2026-USE-FIPS») va en la plantilla. Los de
acta, oficios a OTI y UGI, informes y constancia se guardan en el expediente:
pestaña **Datos**, sección ETAPA 02, «Números de documentos».

| Etiqueta | Qué escribe | Si falta el dato |
|---|---|---|
| `<<DECRETO>>`, `<<N° DECRETO>>` | N° de decreto | Pendiente |
| `<<OFICIO>>` | N° de oficio circular | Pendiente |
| `<<RESOLUCION_DECANAL>>` | N° completo de la resolución decanal: «058-2026-FIPS» | Pendiente |
| `<<DECANAL>>` | Resolución decanal tal como se registró | Pendiente |
| `<<ACTA_NUMERO>>`, `<<NUMERO_ACTA>>`, `<<NUMERO DE ACTA>>`, `<<N° DE ACTA>>` | N° de acta de sustentación | Pendiente |
| `<<OFICIO_OTI>>` | N° de oficio a OTI (similitud) | Pendiente |
| `<<OFICIO_UGI>>` | N° de oficio a UGI (repositorio) | Pendiente |
| `<<INFORME_SIMILITUD_NUM>>` | N° de informe de similitud | Pendiente |
| `<<CONSTANCIA_NUM>>` | N° de constancia interna | Pendiente |
| `<<INFORME_SA_NUM>>` | N° de informe de Secretaría Académica | Pendiente |

### A.5 Fechas y horas

Las fechas salen como «5 de junio de 2026».

| Etiqueta | Qué escribe | Si falta el dato |
|---|---|---|
| `<<FECHA_EMISION>>` | Fecha en que se genera el documento | La fecha del día |
| `<<DIA_EMISION>>`, `<<MES_EMISION>>`, `<<ANIO_EMISION>>` | La misma fecha por partes: «5», «junio», «2026» | La fecha del día |
| `<<ANIO>>` | Año en curso | La fecha del día |
| `<<ANIO_LEMA>>` | Lema oficial del año, sin comillas | El lema que trae el sistema |
| `<<ANIO_PRESENTACION>>` | Año de presentación del trabajo | El año en curso |
| `<<FECHA>>` | Fecha de sustentación; si aún no hay, la de emisión (salvo en las actas de sustentación). En los Anexos 1, 2 y 17, siempre la de emisión | Según el documento |
| `<<FECHA APERTURA>>` | Apertura del expediente | Pendiente |
| `<<FECHA PRESENTACION>>` | Presentación del trabajo | Pendiente |
| `<<FECHA_PRESENTACION>>`, `<<FECHA DE PRESENTACIÓN>>` | Presentación del trabajo | La fecha del día |
| `<<FECHA_SOLICITUD>>`, `<<FECHA DE SOLICITUD>>` | Solicitud | La de apertura o, si no hay, la del día |
| `<<FECHA_DECRETO>>`, `<<FECHA DE DECRETO>>` | Decreto | La fecha del día |
| `<<FECHA_CIRCULAR>>`, `<<FECHA DE OFICIO CIRCULAR>>` | Oficio circular | La fecha del día |
| `<<FECHA_OBSERVACION>>`, `<<FECHA DE OBSERVACIONES>>` | Observaciones del plan | La fecha del día |
| `<<FECHA DE OBSERVACIONES 02>>` | Observaciones del borrador | La de observaciones del plan o, si no hay, la del día |
| `<<FECHA_CONFORMIDAD>>`, `<<FECHA DE CONFORMIDAD>>` | Conformidad | La fecha del día |
| `<<FECHA_CONFORMIDAD_ASESOR>>` | Conformidad del asesor | La de conformidad o, si no hay, la del día |
| `<<FECHA_DICTAMEN>>`, `<<FECHA DE DICTAMEN>>` | Dictamen | La fecha del día |
| `<<FECHA DECANAL>>` | Resolución decanal | Pendiente |
| `<<FECHA JURADOS>>`, `<<FECHA DE NOMBRAMIENTO DE JURADOS>>` | Nombramiento del jurado | La de la resolución decanal o, si no hay, la del día |
| `<<FECHA_INVITACION>>`, `<<FECHA DE INVITACIÓN PÚBLICA>>`, `<<FECHA DE INVITACION PUBLICA>>` | Invitación pública | La fecha del día |
| `<<FECHA DE SIMILITUD>>` | Informe de similitud | La fecha del día |
| `<<FECHA_OFICIO_OTI>>` | Oficio a OTI | La fecha del día |
| `<<FECHA_OFICIO_UGI>>` | Oficio a UGI | La fecha del día |
| `<<FECHA_IMPRESION>>`, `<<FECHA DE IMPRESION>>` | Autorización de impresión | La fecha del día |
| `<<FECHA_PUBLICACION>>`, `<<FECHA DE PUBLICACION>>` | Autorización de publicación | La fecha del día |
| `<<FECHA_EXP>>`, `<<FECHA DE EXP>>` | Exposición | La de apertura; si no hay, pendiente |
| `<<HORA_EXP>>`, `<<HORA DE EXP>>` | Hora de la exposición | Pendiente |

### A.6 Sustentación, similitud y repositorio

| Etiqueta | Qué escribe | Si falta el dato |
|---|---|---|
| `<<FECHA DE SUSTENTACION>>`, `<<FECHA DE SUSTENTACIÓN>>` | Fecha de sustentación | La fecha del día |
| `<<DIA_SUSTENTACION>>` | La fecha con su día: «viernes 20 de noviembre de 2026» | Pendiente |
| `<<HORA>>` | Hora de sustentación | Pendiente |
| `<<HORAS DE LA SUSTENTACION>>` | Hora de sustentación | «09:00» |
| `<<LUGAR SUSTENTACION>>`, `<<LUGAR SUSTENTACIÓN>>`, `<<LUGAR DE SUSTENTACION>>`, `<<LUGAR DE SUSTENTACIÓN>>` | Lugar o enlace, en mayúsculas | Pendiente |
| `<<FORMA_SUSTENTACION>>` | «de manera virtual» o «de manera presencial», según el lugar | Pendiente |
| `<<VEREDICTO>>`, `<<VERREDICTO>>` | Resultado: «APROBADO POR UNANIMIDAD» | Pendiente |
| `<<RESULTADO_SUSTENTACION>>` | Resultado en una oración: «la aprobación por unanimidad» | Pendiente |
| `<<RECOMENDACION>>` | Recomendación del jurado del plan | Pendiente |
| `<<RECOMENDACIONES_TESIS>>` | Observaciones del borrador | La recomendación del plan o «Ninguna observación registrada.» |
| `<<SIMILITUD>>` | Porcentaje de similitud, solo el número: «12» | Pendiente |
| `<<PORCENTAJE DE TURNITIN>>` | Porcentaje con el signo: «12 %» | Pendiente |
| `<<EXPEDIENTE DE SIMILITUD>>` | N° de expediente del trámite de similitud | El código del expediente |
| `<<URL REPOSITORIO>>` | Enlace del trabajo en el repositorio | Pendiente |
| `<<REPOSITORIO>>` | Enlace del trabajo en el repositorio | La dirección general del repositorio |
