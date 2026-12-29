/**
 * Requisitos documentarios de la Mesa de Partes por modalidad. Única lista
 * para el formulario y para la página principal: lo que se anuncia es lo que
 * se pide.
 */
export type Modalidad = "TESIS" | "TRABAJO_ACADEMICO" | "ARTICULO";

/** Soporte general de la UNSA (no de SITUNSA) para crear o activar el correo institucional. */
export const CORREO_SOPORTE_UNSA = "soportecorreo@unsa.edu.pe";

export interface RequisitoDoc {
  clave: string;
  nombre: string;
  requerido: boolean;
  esFoto?: boolean;
  formatos?: string;
  guiaTexto?: string;
  guiaCorreo?: string;
  guiaEnlaces?: Array<{ texto: string; url: string }>;
  guiaManual?: {
    texto: string;
    enlace: { texto: string; url: string };
    correoSoporte: string;
  };
}

export const REQUISITOS_POR_MODALIDAD: Readonly<Record<Modalidad, readonly RequisitoDoc[]>> = {
  TESIS: [
    {
      clave: "ANEXO_17",
      nombre: "Solicitud de Inscripción de Proyecto Plan de Tesis (ANEXO 17)",
      requerido: true,
      guiaTexto:
        "Completar y adjuntar el formato oficial Anexo 17 debidamente firmado por el/los tesista(s).",
    },
    {
      clave: "ANEXO_18",
      nombre: "Carta de Aceptación de Asesoramiento (ANEXO 18)",
      requerido: true,
      guiaTexto: "Carta de aceptación de asesoramiento firmada por el asesor propuesto.",
    },
    {
      clave: "PLAN_TESIS",
      nombre: "Proyecto Plan de Tesis en PDF",
      requerido: true,
      guiaTexto: "Se adjunta esquema. Utilizar el formato oficial actualizado:",
      guiaEnlaces: [
        {
          texto: "Descargar Formato Plan de Tesis (Google Docs)",
          url: "https://docs.google.com/document/d/1rHSCqSIEXVKPxxQYG0jAPfF9hhZVCxbJ/edit?usp=drive_web&ouid=106454452671119045265&rtpof=true",
        },
      ],
    },
    {
      clave: "AUTORIZACION_EMPRESA",
      nombre: "Autorización de Uso de Información de Empresa / Institución",
      requerido: false,
      guiaTexto:
        "En caso se haga uso del nombre o información de una empresa o institución, adjuntar la autorización suscrita por su representante o titular.",
    },
    {
      clave: "PAGO_TRAMITE",
      nombre: "Recibo por Trámite Documentario (S/. 6.00)",
      requerido: true,
      guiaTexto:
        "Adjuntar el abono correspondiente por trámite documentario (S/. 6.00), generando su ticket con el correo institucional indicando PENSIÓN a través de UNSAPay.",
      guiaEnlaces: [
        {
          texto: "Acceder a UNSAPay (ouis.unsa.edu.pe/unsapay/login)",
          url: "https://ouis.unsa.edu.pe/unsapay/login",
        },
      ],
      guiaManual: {
        texto:
          "Para conocer el paso a paso sobre cómo generar tu código de ticket, ingresa al manual:",
        enlace: {
          texto: "Manual de Procedimientos: Pagos UNSAPay",
          url: "https://fips.unsa.edu.pe/usefc/pagos-unsapay/",
        },
        correoSoporte: `En caso de no poder ingresar a su correo institucional, solicite soporte a: ${CORREO_SOPORTE_UNSA}`,
      },
    },
  ],
  TRABAJO_ACADEMICO: [
    {
      clave: "ANEXO_17",
      nombre: "Solicitud de Inscripción de Proyecto de Trabajo Académico (ANEXO 17)",
      requerido: true,
      guiaTexto: "Completar y adjuntar el formato oficial Anexo 17 debidamente firmado.",
    },
    {
      clave: "CONSTANCIA_TRABAJO",
      nombre: "Constancia o Certificado de Trabajo (≥ 2 años desde egreso)",
      requerido: true,
      guiaTexto:
        "Acreditar la experiencia en la especialidad con una constancia o certificado de trabajo de al menos 2 años a partir de la fecha de egreso.",
    },
    {
      clave: "CERTIFICADO_SUNARP",
      nombre: "Certificado de Vigencia de Personas Jurídicas expedido por SUNARP",
      requerido: true,
      guiaTexto:
        "Certificado de vigencia de personas jurídicas expedida por SUNARP del registro de la entidad donde desarrolló el trabajo.",
    },
    {
      clave: "AUTORIZACION_EMPRESA",
      nombre: "Autorización de Uso de Información de Empresa / Institución",
      requerido: false,
      guiaTexto:
        "En caso se haga uso del nombre o información de una empresa o institución, adjuntar la autorización suscrita por su representante o titular.",
    },
    {
      clave: "ANEXO_18",
      nombre: "Carta de Aceptación de Asesoramiento (ANEXO 18)",
      requerido: true,
      guiaTexto: "Carta de aceptación debidamente suscrita por el docente asesor.",
    },
    {
      clave: "PLAN_TRABAJO_ACADEMICO",
      nombre: "Proyecto de Trabajo Académico en PDF",
      requerido: true,
      guiaTexto: "Descargar y completar el esquema oficial de Plan de Trabajo Académico:",
      guiaEnlaces: [
        {
          texto: "Descargar Plan de Trabajo Académico (Google Docs)",
          url: "https://docs.google.com/document/d/1e3RGNju998E4rWh2pgwahXNyI269a0Ri/edit?rtpof=true&tab=t.0",
        },
      ],
    },
    {
      clave: "PAGO_TRAMITE",
      nombre: "Recibo por Trámite Documentario (S/. 6.00)",
      requerido: true,
      guiaTexto: "Recibo de trámite documentario por S/. 6.00 emitido mediante el portal UNSAPay.",
      guiaEnlaces: [
        {
          texto: "Acceder a UNSAPay",
          url: "https://ouis.unsa.edu.pe/unsapay/login",
        },
      ],
    },
  ],
  ARTICULO: [
    {
      clave: "ANEXO_17",
      nombre: "Solicitud de Inscripción de Proyecto de Tesis Formato Artículo (ANEXO 17)",
      requerido: true,
      guiaTexto:
        "Solicitud de inscripción de proyecto formato artículo Anexo 17 suscrita por el postulante.",
    },
    {
      clave: "ANEXO_18",
      nombre: "Carta de Aceptación de Asesoramiento (ANEXO 18)",
      requerido: true,
      guiaTexto:
        "Si el asesor es externo nacional o internacional, debe contar con índice H5, con reconocida trayectoria y refrendado con CV documentado.",
    },
    {
      clave: "ARTICULO_INDEXADO",
      nombre: "Artículo en Revista Indexada (Scopus o Web of Science)",
      requerido: true,
      guiaTexto:
        "Publicación del artículo en revista indexada en Scopus o Web of Science, con filiación a la UNSA.",
    },
    {
      clave: "PAGO_TRAMITE",
      nombre: "Recibo por Trámite Documentario (S/. 6.00)",
      requerido: true,
      guiaTexto: "Recibo de pago por trámite documentario S/. 6.00 emitido mediante UNSAPay.",
      guiaEnlaces: [
        {
          texto: "Acceder a UNSAPay",
          url: "https://ouis.unsa.edu.pe/unsapay/login",
        },
      ],
    },
  ],
};

/** Fotografías, obligatorias en todas las modalidades: una por participante. */
export function requisitosFoto(cantidadTesistas: 1 | 2): RequisitoDoc[] {
  return [
    {
      clave: "FOTO_ESTUDIANTE",
      nombre:
        cantidadTesistas === 2
          ? "Fotografía del Participante 1 (Fondo blanco, JPG)"
          : "Fotografía del Estudiante (Fondo blanco, JPG)",
      requerido: true,
      esFoto: true,
      formatos: "image/jpeg,.jpg,.jpeg",
      guiaTexto:
        "Fotografía reciente, de frente, a color con fondo blanco digitalizada, vestimenta formal – Formato JPG.",
    },
    ...(cantidadTesistas === 2
      ? [
          {
            clave: "FOTO_PARTICIPANTE_2",
            nombre: "Fotografía del Participante 2 (Fondo blanco, JPG)",
            requerido: true,
            esFoto: true,
            formatos: "image/jpeg,.jpg,.jpeg",
            guiaTexto:
              "Fotografía reciente, de frente, a color con fondo blanco digitalizada del segundo participante – Formato JPG.",
          },
        ]
      : []),
  ];
}
