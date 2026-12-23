import type { PasoRecorrido } from "../../ui/recorrido-guiado.js";

/**
 * Anclas del tutorial: valores de `data-tutorial` en el AppShell. Fuente única
 * para el menú y los pasos (un cambio de nombre rompe el typecheck, no el tour).
 */
export const ANCLA = {
  buscador: "buscador",
  tramite: "seccion-tramite",
  taller: "seccion-taller",
  padrones: "seccion-padrones",
  documentos: "seccion-documentos",
  sistema: "seccion-sistema",
  ayuda: "seccion-ayuda",
  notificaciones: "notificaciones",
  cuenta: "cuenta",
} as const;

export type Ancla = (typeof ANCLA)[keyof typeof ANCLA];

export interface PasoTutorial extends PasoRecorrido {
  id: string;
  ancla?: Ancla;
}

/**
 * Tutorial de la administración (administrador y Secretaría, mismos permisos):
 * lo muestra el recorrido guiado del primer acceso y la página Ayuda.
 */
export const PASOS_ADMINISTRACION: readonly PasoTutorial[] = [
  {
    id: "bienvenida",
    titulo: "Bienvenida al Sistema de Titulación",
    resumen:
      "En unos pasos verá dónde está cada parte del sistema. Puede salir con «Omitir» y repetirlo cuando quiera desde Ayuda, en el menú.",
  },
  {
    id: "buscador",
    ancla: ANCLA.buscador,
    titulo: "Buscador",
    resumen:
      "Encuentre cualquier expediente por su código (p. ej. SET005), por el nombre del tesista o por su DNI. Atajo de teclado: Ctrl + K.",
  },
  {
    id: "tramite",
    ancla: ANCLA.tramite,
    titulo: "Trámite",
    resumen: "El día a día de la titulación, desde la solicitud hasta el expediente.",
    puntos: [
      {
        nombre: "Bandeja de solicitudes",
        detalle:
          "Lo que llega por la Mesa de Partes. Abra cada solicitud y elija Aceptar (crea el expediente), Observar (el tesista corrige desde su portal) o Rechazar.",
      },
      {
        nombre: "Expedientes",
        detalle:
          "Todos los expedientes con su estado. Dentro de cada uno: datos, documentos por etapa y resumen del trámite.",
      },
      {
        nombre: "Validación de inscripciones",
        detalle: "Revise las inscripciones pendientes y conviértalas en expediente.",
      },
    ],
  },
  {
    id: "taller",
    ancla: ANCLA.taller,
    titulo: "Taller de tesis",
    resumen: "Gestión de los talleres y de sus pensiones.",
    puntos: [
      {
        nombre: "Talleres",
        detalle: "Cree los talleres: cada uno agrupa proyectos con un asesor y un cupo.",
      },
      {
        nombre: "Pagos",
        detalle:
          "Valide los comprobantes de pensión, registre pagos directos y consulte quién debe.",
      },
      { nombre: "Reportes y alertas", detalle: "Avance de los talleres y alertas de retraso." },
      {
        nombre: "Encuestas",
        detalle: "Resultados de la encuesta sobre cada asesor (anónima, de 1 a 5).",
      },
    ],
  },
  {
    id: "padrones",
    ancla: ANCLA.padrones,
    titulo: "Padrones",
    resumen: "Las personas que participan en el proceso.",
    puntos: [
      { nombre: "Tesistas", detalle: "Padrón de estudiantes con sus datos y expedientes." },
      {
        nombre: "Autoridades",
        detalle:
          "Asesores, co-asesores, presidentes y secretarios. Regístrelos aquí antes de asignarlos a un expediente o taller.",
      },
    ],
  },
  {
    id: "documentos",
    ancla: ANCLA.documentos,
    titulo: "Documentos",
    resumen: "Las plantillas y registros documentales del área.",
    puntos: [
      {
        nombre: "Oficios y decretos",
        detalle:
          "Se importan del Excel del área, que es la fuente maestra; el sistema los vincula a cada expediente.",
      },
      {
        nombre: "Formatos",
        detalle:
          "Plantillas Word con las que el sistema genera los documentos. Puede subir versiones nuevas; las anteriores quedan en el historial.",
      },
      {
        nombre: "Grupos de documentos",
        detalle: "Reúna documentos en grupos para descargarlos juntos.",
      },
    ],
  },
  {
    id: "sistema",
    ancla: ANCLA.sistema,
    titulo: "Sistema",
    resumen: "Las cuentas de acceso y la configuración del proceso.",
    puntos: [
      {
        nombre: "Usuarios",
        detalle:
          "Registre al personal (Administración, Secretaría, Decanato), reenvíe enlaces de acceso, desbloquee o desactive cuentas.",
      },
      {
        nombre: "Segundas especialidades",
        detalle:
          "Registre, renombre o desactive los programas que se ofrecen en la Mesa de Partes y en los expedientes. Los que están en uso no se eliminan: se desactivan.",
      },
      {
        nombre: "Configuración",
        detalle:
          "Etapas, subetapas, documentos requeridos y parámetros del Taller. Los cambios rigen para los expedientes que se validen desde ese momento.",
      },
    ],
  },
  {
    id: "notificaciones",
    ancla: ANCLA.notificaciones,
    titulo: "Notificaciones",
    resumen: "La campana avisa de lo que requiere su atención.",
  },
  {
    id: "cuenta",
    ancla: ANCLA.cuenta,
    titulo: "Su cuenta",
    resumen:
      "Aquí ve con qué usuario está trabajando. Con «Mi clave» cambia su clave; cierre sesión con «Salir» al terminar, sobre todo en equipos compartidos.",
  },
  {
    id: "ayuda",
    ancla: ANCLA.ayuda,
    titulo: "Ayuda",
    resumen:
      "Aquí puede repetir este recorrido y consultar esta guía y las preguntas frecuentes cuando lo necesite.",
  },
];

/** Preguntas frecuentes de la página Ayuda. */
export const PREGUNTAS_FRECUENTES: ReadonlyArray<{ pregunta: string; respuesta: string }> = [
  {
    pregunta: "¿Cómo obtienen su clave los tesistas y asesores?",
    respuesta:
      "Por un enlace de un solo uso que les llega al correo: al aceptar u observar su solicitud, o al registrar al asesor. Si no lo recibieron, compruebe que el correo registrado sea correcto, abra el expediente y pulse «Enviar enlace de acceso» (disponible tras validar la inscripción).",
  },
  {
    pregunta: "¿Cómo doy acceso a una nueva persona del personal?",
    respuesta:
      "En Sistema › Usuarios pulse «Nuevo usuario», escriba su DNI, nombres y correo y elija el rol. Le llega un enlace (válido 72 horas) para crear su clave. Si vence, use «Reenviar enlace de activación» en el menú «⋯» de su fila.",
  },
  {
    pregunta: "Olvidé mi clave",
    respuesta:
      "En la pantalla de inicio de sesión pulse «¿Primera vez u olvidaste tu clave?» y siga el enlace que llega a su correo. La administración también puede enviárselo desde Usuarios.",
  },
  {
    pregunta: "Una cuenta está bloqueada",
    respuesta:
      "Tras 5 intentos fallidos la cuenta se bloquea 15 minutos. Puede esperar o, desde Usuarios, pulsar «Desbloquear» en su fila.",
  },
  {
    pregunta: "Alguien dejó de trabajar en la Facultad",
    respuesta:
      "En Usuarios abra el menú «⋯» de su fila y elija «Desactivar cuenta». No podrá entrar y se cierran sus sesiones; su historial se conserva. Siempre debe quedar al menos una cuenta de administración activa.",
  },
  {
    pregunta: "¿Cuánto dura la sesión?",
    respuesta:
      "Hasta 8 horas desde que inicia sesión. Después el sistema le pedirá entrar de nuevo.",
  },
];
