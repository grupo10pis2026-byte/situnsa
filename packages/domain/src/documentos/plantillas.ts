/**
 * Catálogo de plantillas documentales (HU-0017/0018/0020/0030, HU-0068).
 *
 * Son **formatos base** con etiquetas del legacy (<<TESIS>>, <<NOMBRES>>,
 * <<DECRETO>>…): el texto institucional definitivo lo valida el área y se
 * versiona aquí (VERSION_PLANTILLAS). Los documentos que redacta el tesista
 * (plan, anexos 17/18/33) no tienen plantilla. Puro, sin I/O.
 */

import type { ModalidadCanon } from "../expediente/modalidades.js";
import { extraerEtiquetas, type Segmento, segmentar } from "./etiquetas.js";

export const VERSION_PLANTILLAS = "v1";

export type EstiloPlantilla = "carta" | "caratula";

/** Etapas con formatos generables: E1/E2 (documentos del tesista) y E6 (informes del área). */
export type EtapaPlantilla = "E1" | "E2" | "E6";

export interface PlantillaDocumento {
  /** Tipo del checklist (o documento solo generado: CARATULA_PLAN, DECRETO_APROBACION). */
  readonly tipo: string;
  readonly nombre: string;
  readonly etapa: EtapaPlantilla;
  /** Solo se genera para estas modalidades; sin el campo, para todas. */
  readonly modalidades?: readonly ModalidadCanon[];
  readonly estilo: EstiloPlantilla;
  readonly titulo: string;
  readonly parrafos: readonly string[];
  readonly firmas: readonly string[];
  /** Redacción en plural cuando el expediente tiene dos tesistas; sin el campo, la misma. */
  readonly dosTesistas?: {
    readonly parrafos: readonly string[];
    readonly firmas: readonly string[];
  };
}

const LUGAR_FECHA = "Arequipa, <<FECHA_EMISION>>.";

/** Declaración de Secretaría General (texto del DOCX oficial, para el PDF de respaldo). */
function parrafosDatosPersonales(sufijo: "" | "01" | "02"): string[] {
  return [
    `Yo, <<NOMBRES${sufijo}>>, cuyos nombres y apellidos son los mismos que figuran en mi Documento Nacional de Identidad (DNI), identificado(a) con DNI N° <<DNI${sufijo}>>, declaro bajo juramento, en pleno uso de mis facultades y con conocimiento de las responsabilidades civiles y penales que conlleva la falsedad de la presente, lo siguiente:`,
    "1. Que los datos personales registrados en el Sistema Académico de la UNSA coinciden fiel y exactamente con los de mi DNI emitido por el RENIEC y que, de haber encontrado alguna diferencia, he realizado la corrección correspondiente antes de la presentación de este documento.",
    "2. Que esta información, incluido el uso correcto de tildes y signos ortográficos, ha sido verificada minuciosamente por mí y corresponde plenamente con la registrada en mi DNI.",
    "3. Que esta información es la utilizada en los documentos ya generados y la que debe figurar en los que se generen a partir de la fecha, conformando mi expediente dentro del Sistema de Grados y Títulos SISGRAD-GRADUATE.",
    "4. Que asumo total y exclusiva responsabilidad por la exactitud y veracidad de la información personal suministrada, y deslindo a la Universidad de los errores u omisiones que no haya comunicado y rectificado antes de la emisión de cualquier documento oficial.",
    "En fe de lo declarado, firmo la presente en Arequipa, a los <<DIA_EMISION>> días del mes de <<MES_EMISION>> de <<ANIO_EMISION>>.",
  ];
}

const TITULO_INFORME_SA =
  "INFORME DE SECRETARÍA ACADÉMICA\nPARA LA OBTENCIÓN DE TÍTULO DE <<PROGRAMAS>>\nINFORME N° <<INFORME_SA_NUM>>-<<ANIO>>-SAC-FIPS";

function parrafosInformeSa(requisitos: readonly string[]): string[] {
  return [
    "Señores:\nCOMISIÓN DE GRADOS Y TÍTULOS DE LA FIPS",
    "En mérito a lo solicitado por <<NOMBRES_CONJUNTOS>>, cumplo con informar a ustedes, los siguientes documentos para optar el TÍTULO DE <<PROGRAMAS>>:",
    requisitos.map((r, i) => `${i + 1}. ${r}`).join("\n"),
    "Estando conforme a lo señalado en el Reglamento de Grados y Títulos de la Segunda Especialidad de la Facultad de Ingeniería de Producción y Servicios; esta Secretaría dispone que el expediente siga su trámite respectivo para la obtención del Título de <<PROGR_MIN>> con los requisitos exigidos.",
    "Es todo cuanto tengo que informar a ustedes.",
    "Arequipa, <<FECHA_EMISION>>",
  ];
}

export const PLANTILLAS: readonly PlantillaDocumento[] = [
  {
    tipo: "SOLICITUD_INSCRIPCION",
    nombre: "Anexo 17 — Solicitud de inscripción del plan de tesis",
    etapa: "E1",
    estilo: "carta",
    titulo: "ANEXO 17\nSOLICITUD DE INSCRIPCIÓN DE PROYECTO DE <<MODALIDAD>>",
    parrafos: [
      "Señor(a): <<DECANO>>\nDecano de la Facultad de Ingeniería de Producción y Servicios",
      "DATOS DEL (DE LA) SOLICITANTE:\n  Apellidos y Nombres: <<APELLIDOP>> <<APELLIDOM>> <<SOLO_NOMBRES>>\n  Nacionalidad: <<NACIONALIDAD>>\n  DNI/C.E./Pasaporte: <<DNI>>\n  CUI: <<CUI>>\n  Dirección: <<DIRECCION>>\n  Distrito y Ciudad: <<CIUDAD>>\n  Teléfono/Celular: <<TELEFONO>>\n  Correo Electrónico: <<CORREO>>\n  Facultad: FACULTAD DE INGENIERÍA DE PRODUCCIÓN Y SERVICIOS\n  Programa de Estudios: <<PROGRAMA>>",
      "Ante usted me presento con el debido respeto y expongo:\nEn virtud del Reglamento General: Obtención del Título Profesional de Segunda Especialidad, solicito a usted considerar el Proyecto de <<MODALIDAD>>:\n«<<TESIS>>»",
      "Con el objeto de su inscripción y revisión, solicitando la designación:\n  Asesor: <<ASESOR>>\n  Coasesor: <<CO ASESOR>>",
      "Todo ello a efecto de optar el Título de Segunda Especialidad Profesional en <<PROGRAMA>>.",
      "Por lo expuesto, pido a usted acceder a mi solicitud disponiendo el trámite correspondiente.",
      "Arequipa, <<FECHA_SOLICITUD>>.",
    ],
    firmas: ["<<NOMBRES>>\nFirma del (de la) Solicitante\nDNI N° <<DNI>>"],
  },
  {
    tipo: "ACEPTACION_ASESORIA",
    nombre: "Formato de aceptación de asesoría",
    etapa: "E1",
    estilo: "carta",
    titulo: "FORMATO DE ACEPTACIÓN DE ASESORÍA",
    parrafos: [
      "Quien suscribe, <<ASESOR>>, acepta asesorar el <<MODALIDAD>> titulado «<<TESIS>>», presentado por <<NOMBRES_CONJUNTOS>> (DNI <<DNIS_CONJUNTOS>>), del programa <<PROGRAMA>>.",
      "Se compromete a cumplir el cronograma de asesoría consignado en el plan y a emitir el visto bueno correspondiente en cada etapa del proceso.",
      LUGAR_FECHA,
    ],
    firmas: ["<<ASESOR>>\nAsesor"],
  },
  {
    tipo: "DJ_CONFIDENCIALIDAD",
    nombre: "DJ de confidencialidad",
    etapa: "E1",
    estilo: "carta",
    titulo: "DECLARACIÓN JURADA DE CONFIDENCIALIDAD",
    parrafos: [
      "Yo, <<NOMBRES>>, identificado(a) con DNI N° <<DNI>>, declaro bajo juramento que la información de la organización utilizada en el trabajo «<<TESIS>>» se consigna con la autorización correspondiente y que no divulgaré datos confidenciales sin el consentimiento expreso de la entidad.",
      LUGAR_FECHA,
    ],
    firmas: ["<<NOMBRES>>\nDNI <<DNI>>"],
    dosTesistas: {
      parrafos: [
        "Nosotros, <<NOMBRES_1>> y <<NOMBRES_2>>, con DNI N° <<DNI_1>> y N° <<DNI_2>>, respectivamente, declaramos bajo juramento que la información de la organización utilizada en el trabajo «<<TESIS>>» se consigna con la autorización correspondiente y que no divulgaremos datos confidenciales sin el consentimiento expreso de la entidad.",
        LUGAR_FECHA,
      ],
      firmas: ["<<NOMBRES_1>>\nDNI <<DNI_1>>", "<<NOMBRES_2>>\nDNI <<DNI_2>>"],
    },
  },
  {
    tipo: "ANEXO_18",
    nombre: "Anexo 18 — Acta de conformidad de asesoramiento de proyecto",
    etapa: "E1",
    estilo: "carta",
    titulo: "ANEXO 18\nACTA DE CONFORMIDAD DE ASESORAMIENTO DE PROYECTO",
    parrafos: [
      "Señor(a): <<DECANO>>\nDecano de la Facultad de Ingeniería de Producción y Servicios",
      "DATOS DEL ASESOR Y GRADUANDO:\n  Asesor: <<ASESOR>>\n  Graduando(s): <<NOMBRES>> (DNI <<DNI>>)\n  Programa: <<PROGRAMA>>",
      "Por medio del presente documento, cumplo con informar que se ha procedido con la revisión del contenido, diseño, redacción, sistema de citas y referencias exigidas por la U.N.S.A. de la investigación titulada: «<<TESIS>>».",
      "En tal sentido, de la revisión efectuada se hace constar que la investigación queda: APROBADA y expedita para continuar con el trámite correspondiente.",
      "Arequipa, <<FECHA_CONFORMIDAD_ASESOR>>.",
    ],
    firmas: ["<<ASESOR>>\nFirma - Asesor"],
  },
  {
    tipo: "ANEXO_33",
    nombre: "Anexo 33 — Nombramiento de jurado evaluador",
    etapa: "E1",
    estilo: "carta",
    titulo:
      "UNIVERSIDAD NACIONAL DE SAN AGUSTÍN DE AREQUIPA\nFACULTAD DE INGENIERÍA DE PRODUCCIÓN Y SERVICIOS\nANEXO 33 — NOMBRAMIENTO DE JURADO EVALUADOR",
    parrafos: [
      "Arequipa, <<FECHA JURADOS>>.",
      "Vista la solicitud de <<NOMBRES>> y el expediente adjunto (<<CODIGO>>), a fin de optar el Título de Segunda Especialidad en <<PROGRAMA>>.",
      "SE DESIGNA LA TERNA DEL JURADO EVALUADOR, integrada por los señores Docentes:\n  Presidente: <<PRESIDENTE>>\n  Secretario: <<SECRETARIO>>\n  Asesor: <<ASESOR>>",
      "El Jurado revisará la documentación y estudiará el contenido del <<MODALIDAD>> titulado: «<<TESIS>>».",
      "Regístrese, comuníquese y archívese.",
    ],
    firmas: ["<<DECANO>>\nDecano — FIPS"],
  },
  {
    tipo: "CARATULA_PLAN",
    nombre: "Carátula del plan de tesis",
    etapa: "E1",
    estilo: "caratula",
    titulo: "<<TESIS>>",
    parrafos: [
      "UNIVERSIDAD NACIONAL DE SAN AGUSTÍN DE AREQUIPA",
      "FACULTAD DE INGENIERÍA DE PRODUCCIÓN Y SERVICIOS",
      "UNIDAD DE SEGUNDA ESPECIALIDAD",
      "ANEXO 2: PORTADA DE SEGUNDA ESPECIALIDAD",
      "<<MODALIDAD>> presentado por:",
      "<<NOM_MIN>>",
      "Para optar el Título de:",
      "<<PROGR_MIN>>",
      "Asesor: <<ASESOR>>",
      "AREQUIPA – PERÚ",
      "<<ANIO>>",
    ],
    firmas: [],
  },
  {
    tipo: "DECRETO_APROBACION",
    nombre: "Decreto de aprobación del plan",
    etapa: "E1",
    estilo: "carta",
    titulo: "DECRETO N° <<DECRETO>>",
    parrafos: [
      "“<<ANIO_LEMA>>”",
      "UNIDAD DE SEGUNDA ESPECIALIDAD",
      "DECRETO Nº <<DECRETO>>-USE-FIPS",
      "Arequipa, <<FECHA_DECRETO>>.",
      "Vista la solicitud presentada por don/doña <<NOMBRES>>, alumno(a) egresado(a) de la <<PROGRAMA>>, por el que solicita Inscripción del <<MODALIDAD>> de conformidad con lo establecido en el reglamento vigente de las Segundas Especialidades de la UNSA.",
      "CONSIDERANDO:\nQue el Director de la Unidad de Segunda Especialidad de la Facultad de Ingeniería de Producción y Servicios inscribió y registró el <<MODALIDAD>>: «<<TESIS>>».\nEl jurado que evaluó el presente <<MODALIDAD>> está integrado por los docentes:\n  Presidente: <<PRESIDENTE>>\n  Secretario: <<SECRETARIO>>\nSiendo su asesor el docente: <<ASESOR>>.\nQue, mediante ACTA DE CONFORMIDAD del <<MODALIDAD>>, el jurado evaluador acordó APROBAR y continuar con el trámite correspondiente.",
      "SE DECRETA:\nAcceder a la inscripción al <<MODALIDAD>> titulado: «<<TESIS>>»; presentado por don/doña <<NOMBRES>>, alumno(a) egresado(a) de la <<PROGRAMA>>, de la Facultad de Ingeniería de Producción y Servicios.\nRecomendación: <<RECOMENDACION>>.",
      "Regístrese, comuníquese, archívese.",
    ],
    firmas: [
      "<<DIRECTOR_USE>>\nDirector de la Unidad de Segunda Especialidad\nFacultad de Ingeniería de Producción y Servicios",
    ],
  },
  {
    tipo: "OFICIO_CIRCULAR_TERNA",
    nombre: "Oficio circular — Designación de terna evaluadora",
    etapa: "E1",
    estilo: "carta",
    titulo: "OFICIO CIRCULAR <<OFICIO>>-2026-USE-FIPS-UNSA",
    parrafos: [
      "“<<ANIO_LEMA>>”",
      "Arequipa, <<FECHA_CIRCULAR>>.",
      "Señores:\n<<PRESIDENTE>> (Presidente)\n<<SECRETARIO>> (Integrante)\n<<ASESOR>> (Asesor)\nPresente. –",
      "De mi consideración:",
      "Me dirijo a ustedes para comunicarles que la Unidad de acuerdo al reglamento de grados y títulos, ha visto por conveniente designarlos para la revisión y aprobación del Proyecto de <<MODALIDAD>> para la obtención del Título de <<PROGRAMA>>, titulado: «<<TESIS>>», presentado por <<NOMBRES>>, quien solicita la revisión y aprobación de su <<MODALIDAD>>.",
      "Se les hace saber también que, de acuerdo al nuevo reglamento de Grados y Títulos de la FIPS, tienen ocho días hábiles para esta revisión y el dictamen debe ser por escrito según los formatos que le corresponden a la comisión en la que ustedes participan.",
      "Luego de la aprobación final correspondiente, y con fines de registro electrónico el graduando enviará al correo de la Unidad el <<MODALIDAD>> aprobado, para lo cual se le solicita al presidente de dicha comisión hacer cumplir este pedido, de lo contrario la Unidad no emitirá el informe aprobatorio del <<MODALIDAD>>.",
      "Adjunto copia del <<MODALIDAD>>.\nSin otro particular me despido de ustedes.",
      "Atentamente,",
    ],
    firmas: [
      "<<DIRECTOR_USE>>\nDirector de la Unidad de Segunda Especialidad\nFacultad de Ingeniería de Producción y Servicios",
    ],
  },
  {
    tipo: "OBSERVACIONES_PLAN",
    nombre: "Formato de observaciones de plan de tesis",
    etapa: "E1",
    estilo: "carta",
    titulo: "FORMATO DE OBSERVACIONES DE <<MODALIDAD>>",
    parrafos: [
      "Sr(a) Director(a) de la Unidad de Segunda Especialidad:",
      "Remito a Ud. las opiniones y/o recomendaciones presentadas por los Docentes Evaluadores del <<MODALIDAD>> titulado: «<<TESIS>>», presentado por el (la) (los) Candidato (a)(s): <<NOMBRES>>.",
      "Que se adjuntan a la presente, las que deberán ser subsanadas en un periodo máximo de 08 días hábiles contados a partir de la recepción del presente formato, de acuerdo al Reglamento de inscripción del plan de tesis de la Facultad de Ingeniería de Producción y Servicios.",
      "Arequipa, <<FECHA_OBSERVACION>>.",
      "OPINIONES Y/O RECOMENDACIONES DEL <<MODALIDAD>>:\n<<RECOMENDACION>>",
      "EVALUADORES:\n  Presidente(a): <<PRESIDENTE>>\n  Asesor(a): <<ASESOR>>",
      "Fecha de Presentación: <<FECHA_PRESENTACION>>.",
    ],
    firmas: [
      "<<PRESIDENTE>>\nPresidente de la Comisión Evaluadora <<MODALIDAD>>",
      "<<ASESOR>>\nAsesor(a)",
    ],
  },
  {
    tipo: "ETIQUETAS",
    nombre: "Formato maestro de etiquetas",
    etapa: "E1",
    estilo: "carta",
    titulo: "FORMATO DE ETIQUETAS DEL EXPEDIENTE",
    parrafos: [
      "UNIVERSIDAD NACIONAL DE SAN AGUSTÍN DE AREQUIPA\nUNIDAD DE SEGUNDA ESPECIALIDAD",
      "RESUMEN Y ETIQUETAS OFICIALES DEL EXPEDIENTE <<CODIGO>>",
      "TESISTA: <<NOMBRES>> (DNI: <<DNI>>)",
      "TÍTULO: «<<TESIS>>»",
      "PROGRAMA: <<PROGRAMA>>",
      "ASESOR: <<ASESOR>>",
    ],
    firmas: [],
  },
  {
    tipo: "ACTA_CONFORMIDAD",
    nombre: "Acta de conformidad de tesis",
    etapa: "E2",
    estilo: "carta",
    titulo:
      "UNIVERSIDAD NACIONAL DE SAN AGUSTÍN\nFACULTAD DE INGENIERÍA DE PRODUCCIÓN Y SERVICIOS\nUNIDAD DE SEGUNDA ESPECIALIDAD\nACTA DE CONFORMIDAD",
    parrafos: [
      "Los que suscriben en la condición de jurados designados mediante Resolución Decanal N° <<RESOLUCION_DECANAL>> de fecha <<FECHA DECANAL>>, mediante el presente confirman la redacción de: <<TIPO_TRABAJO>>, denominado(a) y realizado(a) por:",
      "«<<TESIS>>»",
      "Autor(es): <<NOMBRES>> (DNI <<DNI>>)\nPrograma: <<PROGRAMA>>",
      "Lo que hacemos de conocimiento a efecto de continuar con el trámite de sustentación a fin de optar el Título de Segunda Especialidad Profesional en <<PROGRAMA>>.",
      "Mediante el presente se otorga conformidad del contenido, declarando la imposibilidad de realizar cambios sustanciales en el mismo durante o después de la sustentación.",
      "Arequipa, <<FECHA_CONFORMIDAD>>.",
    ],
    firmas: [
      "<<PRESIDENTE ETAPA 02>>\nPresidente",
      "<<INTEGRANTE>>\nIntegrante",
      "<<SECRETARIO ETAPA 02>>\nSecretario",
    ],
  },
  {
    tipo: "ACTA_DICTAMEN",
    nombre: "Acta de dictamen de tesis",
    etapa: "E2",
    estilo: "carta",
    titulo:
      "UNIVERSIDAD NACIONAL DE SAN AGUSTÍN\nFACULTAD DE INGENIERÍA DE PRODUCCIÓN Y SERVICIOS\nUNIDAD DE SEGUNDA ESPECIALIDAD\nACTA DE DICTAMEN",
    parrafos: [
      "Vista la Resolución Decanal N° <<RESOLUCION_DECANAL>>, así como el expediente adjunto, el Jurado Dictaminador integrado por los Docentes:\n  <<PRESIDENTE ETAPA 02>> (Presidente)\n  <<INTEGRANTE>> (Integrante)\n  <<SECRETARIO ETAPA 02>> (Secretario)",
      "Reunidos en la Sesión de fecha <<FECHA_DICTAMEN>>, con objeto de DICTAMINAR <<MOD_F_MIN>> <<TITULADA>>: «<<TESIS>>», <<PRESENTADA>> por: <<NOMBRES>>.",
      "Luego de haber revisado la investigación correspondiente se ACORDÓ DAR PASE AL ACTO DE SUSTENTACIÓN PÚBLICA, en <<LUGAR SUSTENTACION>>, fijado para el día <<FECHA>> a horas <<HORA>>.",
      "En fe de lo cual firmamos en Arequipa a los <<FECHA_DICTAMEN>>.",
    ],
    firmas: [
      "<<PRESIDENTE ETAPA 02>>\nPresidente",
      "<<INTEGRANTE>>\nIntegrante",
      "<<SECRETARIO ETAPA 02>>\nSecretario",
    ],
  },
  {
    tipo: "ACTA_SUSTENTACION",
    nombre: "Acta de sustentación",
    etapa: "E2",
    estilo: "carta",
    titulo: "ACTA DE SUSTENTACIÓN N° <<ACTA_NUMERO>>\nSEGUNDA ESPECIALIDAD EN <<PROGRAMA>>",
    parrafos: [
      "Para optar el Título de Segunda Especialidad Profesional en <<PROGRAMA>>.\nGraduando(s): <<NOMBRES>>",
      "En Arequipa, siendo las <<HORA>> horas, del día <<FECHA>>, en <<LUGAR SUSTENTACION>>, en cumplimiento a la Resolución Decanal Nº <<RESOLUCION_DECANAL>>, se reunió el jurado calificador integrado por:\n  Presidente: <<PRESIDENTE ETAPA 02>>\n  Integrante: <<INTEGRANTE>>\n  Secretario: <<SECRETARIO ETAPA 02>>",
      "Dándose inicio al Acto Público de Sustentación y Evaluación, en que expuso la investigación titulada: «<<TESIS>>».",
      "Rendida la sustentación, absueltas las observaciones y preguntas formuladas y efectuada la evaluación correspondiente, el resultado fue: <<VEREDICTO>>.",
      "En fe de lo cual se asentó la presente acta que firman los miembros integrantes del jurado.",
    ],
    firmas: [
      "<<PRESIDENTE ETAPA 02>>\nPresidente del Jurado",
      "<<INTEGRANTE>>\nIntegrante del Jurado",
      "<<SECRETARIO ETAPA 02>>\nSecretario del Jurado",
    ],
  },
  {
    tipo: "ANEXO_08",
    nombre: "Anexo N° 08 — Informe de conformidad del asesor",
    etapa: "E2",
    estilo: "carta",
    titulo: "ANEXO 8\nINFORME DE CONFORMIDAD DEL ASESOR",
    parrafos: [
      "Señor(a): <<DECANO>>\nDecano de la Facultad de Ingeniería de Producción y Servicios",
      "DATOS DEL ASESOR Y GRADUANDO:\n  Asesor: <<ASESOR>>\n  Graduando(s): <<NOMBRES>> (DNI <<DNI>>)\n  Programa: <<PROGRAMA>>",
      "Por medio del presente documento, cumplo con informar que se ha procedido con la revisión del contenido, diseño, redacción, sistema de citas y referencias exigidas por la U.N.S.A. de la investigación titulada: «<<TESIS>>».",
      "En tal sentido, de la revisión efectuada se hace constar que la investigación queda: APROBADA y expedita para continuar con el trámite correspondiente.",
      "Arequipa, <<FECHA_CONFORMIDAD_ASESOR>>.",
    ],
    firmas: ["<<ASESOR>>\nFirma - Asesor"],
  },
  {
    tipo: "ANEXO_27",
    nombre: "Anexo N° 27 — Solicitud para optar título 2da especialidad",
    etapa: "E2",
    estilo: "carta",
    titulo: "ANEXO N° 27\nSOLICITUD PARA OPTAR EL TÍTULO DE SEGUNDA ESPECIALIDAD",
    parrafos: [
      "Señor Decano de la Facultad de Ingeniería de Producción y Servicios — UNSA:",
      "Yo, <<NOMBRES>>, identificado(a) con DNI N° <<DNI>>, habiendo concluido y aprobado la sustentación <<DEL_MOD_F>> <<TITULADA>> «<<TESIS>>» (expediente <<CODIGO>>), solicito se me otorgue el Título de Segunda Especialidad Profesional en <<PROGRAMA>>.",
      "Adjunto la documentación exigida de conformidad con el Reglamento General de Grados y Títulos.",
      "Arequipa, <<FECHA_EMISION>>.",
    ],
    firmas: ["<<NOMBRES>>\nDNI <<DNI>>"],
  },
  {
    tipo: "ANEXO_02_DJ",
    nombre: "Anexo N° 02 — DJ no antecedentes terrorismo",
    etapa: "E2",
    estilo: "carta",
    titulo:
      "ANEXO 2\nDECLARACIÓN JURADA DE NO REGISTRAR ANTECEDENTES PENALES Y/O JUDICIALES POR TERRORISMO",
    parrafos: [
      "DATOS DEL DECLARANTE:\n  Apellidos y Nombres: <<APELLIDOP>> <<APELLIDOM>> <<SOLO_NOMBRES>>\n  Nacionalidad: <<NACIONALIDAD>>\n  DNI: <<DNI>>\n  CUI: <<CUI>>\n  Dirección: <<DIRECCION>>\n  Ciudad: <<CIUDAD>>\n  Teléfono: <<TELEFONO>>\n  Correo: <<CORREO>>\n  Programa: <<PROGRAMA>>",
      "Estando al amparo de lo dispuesto por los artículos 49° y 51° del D.S. 004-2019-JUS (TUO Ley N° 27444) y en pleno ejercicio de mis derechos ciudadanos: DECLARO BAJO JURAMENTO NO REGISTRAR ANTECEDENTES PENALES Y/O JUDICIALES POR LOS DELITOS DE TERRORISMO O APOLOGÍA AL TERRORISMO, a efecto de realizar el trámite de obtención del Título en <<PROGRAMA>>.",
      "Asimismo, manifiesto que lo declarado corresponde a la verdad, teniendo conocimiento de las responsabilidades civiles y penales (artículo 411° del Código Penal).",
      "Arequipa, <<FECHA_EMISION>>.",
    ],
    firmas: ["<<NOMBRES>>\nFirma y Huella Dactilar\nDNI N° <<DNI>>"],
  },
  {
    tipo: "ANEXO_02_DJ_P1",
    nombre: "Anexo N° 02 — DJ no antecedentes — Participante 01",
    etapa: "E2",
    estilo: "carta",
    titulo:
      "ANEXO 2\nDECLARACIÓN JURADA DE NO REGISTRAR ANTECEDENTES PENALES Y/O JUDICIALES POR TERRORISMO",
    parrafos: [
      "DATOS DEL DECLARANTE:\n  Apellidos y Nombres: <<APELLIDOP>> <<APELLIDOM>> <<SOLO_NOMBRES>>\n  Nacionalidad: <<NACIONALIDAD>>\n  DNI: <<DNI>>\n  CUI: <<CUI>>\n  Dirección: <<DIRECCION>>\n  Ciudad: <<CIUDAD>>\n  Teléfono: <<TELEFONO>>\n  Correo: <<CORREO>>\n  Programa: <<PROGRAMA>>",
      "Estando al amparo de lo dispuesto por los artículos 49° y 51° del D.S. 004-2019-JUS (TUO Ley N° 27444) y en pleno ejercicio de mis derechos ciudadanos: DECLARO BAJO JURAMENTO NO REGISTRAR ANTECEDENTES PENALES Y/O JUDICIALES POR LOS DELITOS DE TERRORISMO O APOLOGÍA AL TERRORISMO, a efecto de realizar el trámite de obtención del Título en <<PROGRAMA>>.",
      "Asimismo, manifiesto que lo declarado corresponde a la verdad, teniendo conocimiento de las responsabilidades civiles y penales (artículo 411° del Código Penal).",
      "Arequipa, <<FECHA_EMISION>>.",
    ],
    firmas: ["<<NOMBRES>>\nFirma y Huella Dactilar\nDNI N° <<DNI>>"],
  },
  {
    tipo: "ANEXO_02_DJ_P2",
    nombre: "Anexo N° 02 — DJ no antecedentes — Participante 02",
    etapa: "E2",
    estilo: "carta",
    titulo:
      "ANEXO 2\nDECLARACIÓN JURADA DE NO REGISTRAR ANTECEDENTES PENALES Y/O JUDICIALES POR TERRORISMO",
    parrafos: [
      "DATOS DEL DECLARANTE:\n  Apellidos y Nombres: <<APELLIDOP02>> <<APELLIDOM02>> <<SOLO_NOMBRES02>>\n  Nacionalidad: <<NACIONALIDAD02>>\n  DNI: <<DNI02>>\n  CUI: <<CUI02>>\n  Dirección: <<DIRECCION02>>\n  Ciudad: <<CIUDAD02>>\n  Teléfono: <<TELEFONO02>>\n  Correo: <<CORREO02>>\n  Programa: <<PROGRAMA>>",
      "Estando al amparo de lo dispuesto por los artículos 49° y 51° del D.S. 004-2019-JUS (TUO Ley N° 27444) y en pleno ejercicio de mis derechos ciudadanos: DECLARO BAJO JURAMENTO NO REGISTRAR ANTECEDENTES PENALES Y/O JUDICIALES POR LOS DELITOS DE TERRORISMO O APOLOGÍA AL TERRORISMO, a efecto de realizar el trámite de obtención del Título en <<PROGRAMA>>.",
      "Asimismo, manifiesto que lo declarado corresponde a la verdad, teniendo conocimiento de las responsabilidades civiles y penales (artículo 411° del Código Penal).",
      "Arequipa, <<FECHA_EMISION>>.",
    ],
    firmas: ["<<NOMBRES02>>\nFirma y Huella Dactilar\nDNI N° <<DNI02>>"],
  },
  {
    tipo: "ANEXO_32_VERACIDAD",
    nombre: "Anexo N° 32 — DJ veracidad de la información",
    etapa: "E2",
    estilo: "carta",
    titulo: "ANEXO 32\nDECLARACIÓN JURADA DE VERACIDAD DE LA INFORMACIÓN",
    parrafos: [
      "Yo(nosotros), <<NOMBRES>>, con DNI N° <<DNI>>, de la <<PROGRAMA>> de la Facultad de Ingeniería de Producción y Servicios, autor(es) <<DEL_MOD_F>> <<TITULADA>>: «<<TESIS>>».",
      "DECLARO BAJO JURAMENTO QUE:\nLa veracidad de la información consignada y que los documentos presentados son copia fiel del original. En el caso de no ser cierta la manifestación antes señalada, asumo las consecuencias legales correspondientes y la Universidad no reconocerá validez alguna a la documentación.",
      "Se ratifica en lo expresado en la ciudad de <<CIUDAD>>, a los <<DIA_EMISION>> días de <<MES_EMISION>> del <<ANIO_EMISION>>.",
    ],
    firmas: ["<<NOMBRES>>\nFirma y Huella Digital\nDNI N° <<DNI>>"],
  },
  {
    tipo: "AUTORIZACION_IMPRESION",
    nombre: "Autorización de impresión de tesis",
    etapa: "E2",
    estilo: "carta",
    titulo:
      "UNIVERSIDAD NACIONAL DE SAN AGUSTÍN DE AREQUIPA\nFACULTAD DE INGENIERÍA DE PRODUCCIÓN Y SERVICIOS\nUNIDAD DE SEGUNDA ESPECIALIDAD\nAUTORIZACIÓN DE IMPRESIÓN",
    parrafos: [
      "Señor(a): <<NOMBRES>>",
      "Cumpliendo con el Reglamento de Grados y Títulos, el jurado calificador acuerda APROBAR LA IMPRESIÓN de la investigación para optar el Título de Segunda Especialidad en <<PROGRAMA>>, titulada: «<<TESIS>>».",
      "Miembros del Jurado:\n  Presidente: <<PRESIDENTE ETAPA 02>>\n  Integrante: <<INTEGRANTE>>\n  Secretario: <<SECRETARIO ETAPA 02>>",
      "Arequipa, <<FECHA_IMPRESION>>.",
    ],
    firmas: [
      "<<PRESIDENTE ETAPA 02>>\nPresidente",
      "<<INTEGRANTE>>\nIntegrante",
      "<<SECRETARIO ETAPA 02>>\nSecretario",
    ],
  },
  {
    tipo: "AUTORIZACION_PUBLICACION",
    nombre: "Autorización de publicación de tesis",
    etapa: "E2",
    estilo: "carta",
    titulo:
      "UNIVERSIDAD NACIONAL DE SAN AGUSTÍN DE AREQUIPA\nFACULTAD DE INGENIERÍA DE PRODUCCIÓN Y SERVICIOS\nUNIDAD DE SEGUNDA ESPECIALIDAD\nAUTORIZACIÓN DE PUBLICACIÓN",
    parrafos: [
      "Señor(a): <<NOMBRES>>",
      "Cumpliendo con el Reglamento de Grados y Títulos, el jurado calificador acuerda APROBAR LA PUBLICACIÓN de dicha investigación para optar el Título de Segunda Especialidad en <<PROGRAMA>>, titulada: «<<TESIS>>».",
      "Miembros del Jurado:\n  Presidente: <<PRESIDENTE ETAPA 02>>\n  Integrante: <<INTEGRANTE>>\n  Secretario: <<SECRETARIO ETAPA 02>>",
      "Arequipa, <<FECHA_PUBLICACION>>.",
    ],
    firmas: [
      "<<PRESIDENTE ETAPA 02>>\nPresidente",
      "<<INTEGRANTE>>\nIntegrante",
      "<<SECRETARIO ETAPA 02>>\nSecretario",
    ],
  },
  {
    tipo: "ANEXO_01_DJ",
    nombre: "Anexo N° 01 — Autorización publicación digital repositorio",
    etapa: "E2",
    estilo: "carta",
    titulo: "ANEXO 01\nDECLARACIÓN JURADA Y AUTORIZACIÓN DE PUBLICACIÓN DIGITAL",
    parrafos: [
      "Lugar y Fecha: Arequipa, <<FECHA_EMISION>>.",
      "DATOS DEL AUTOR:\n  Apellidos y Nombres: <<APELLIDOP>> <<APELLIDOM>> <<SOLO_NOMBRES>>\n  DNI: <<DNI>>\n  CUI: <<CUI>>\n  Teléfono: <<TELEFONO>>\n  Correo: <<CORREO>>\n  Facultad: FACULTAD DE INGENIERÍA DE PRODUCCIÓN Y SERVICIOS\n  Programa: <<PROGRAMA>>",
      "Título de la Investigación: «<<TESIS>>»",
      "Por el presente documento autorizo a la Universidad Nacional de San Agustín de Arequipa a publicar en formato digital y en acceso abierto el trabajo de investigación en el Repositorio Institucional de la UNSA.",
    ],
    firmas: ["<<NOMBRES>>\nFirma del autor(a)\nDNI N° <<DNI>>"],
  },
  {
    tipo: "ANEXO_01_DJ_P1",
    nombre: "Anexo N° 01 — Declaración jurada — Participante 01",
    etapa: "E2",
    estilo: "carta",
    titulo: "ANEXO 01\nDECLARACIÓN JURADA Y AUTORIZACIÓN DE PUBLICACIÓN DIGITAL",
    parrafos: [
      "Lugar y Fecha: Arequipa, <<FECHA_EMISION>>.",
      "DATOS DEL AUTOR:\n  Apellidos y Nombres: <<APELLIDOP>> <<APELLIDOM>> <<SOLO_NOMBRES>>\n  DNI: <<DNI>>\n  CUI: <<CUI>>\n  Teléfono: <<TELEFONO>>\n  Correo: <<CORREO>>\n  Facultad: FACULTAD DE INGENIERÍA DE PRODUCCIÓN Y SERVICIOS\n  Programa: <<PROGRAMA>>",
      "Título de la Investigación: «<<TESIS>>»",
      "Por el presente documento autorizo a la Universidad Nacional de San Agustín de Arequipa a publicar en formato digital y en acceso abierto el trabajo de investigación en el Repositorio Institucional de la UNSA.",
    ],
    firmas: ["<<NOMBRES>>\nFirma del autor(a)\nDNI N° <<DNI>>"],
  },
  {
    tipo: "ANEXO_01_DJ_P2",
    nombre: "Anexo N° 01 — Declaración jurada — Participante 02",
    etapa: "E2",
    estilo: "carta",
    titulo: "ANEXO 01\nDECLARACIÓN JURADA Y AUTORIZACIÓN DE PUBLICACIÓN DIGITAL",
    parrafos: [
      "Lugar y Fecha: Arequipa, <<FECHA_EMISION>>.",
      "DATOS DEL AUTOR:\n  Apellidos y Nombres: <<APELLIDOP02>> <<APELLIDOM02>> <<SOLO_NOMBRES02>>\n  DNI: <<DNI02>>\n  CUI: <<CUI02>>\n  Teléfono: <<TELEFONO02>>\n  Correo: <<CORREO02>>\n  Facultad: FACULTAD DE INGENIERÍA DE PRODUCCIÓN Y SERVICIOS\n  Programa: <<PROGRAMA>>",
      "Título de la Investigación: «<<TESIS>>»",
      "Por el presente documento autorizo a la Universidad Nacional de San Agustín de Arequipa a publicar en formato digital y en acceso abierto el trabajo de investigación en el Repositorio Institucional de la UNSA.",
    ],
    firmas: ["<<NOMBRES02>>\nFirma del autor(a)\nDNI N° <<DNI02>>"],
  },
  {
    tipo: "CARATULA_FINAL",
    nombre: "Carátula plan de tesis final",
    etapa: "E2",
    estilo: "caratula",
    titulo: "<<TESIS>>",
    parrafos: [
      "UNIVERSIDAD NACIONAL DE SAN AGUSTÍN DE AREQUIPA",
      "FACULTAD DE INGENIERÍA DE PRODUCCIÓN Y SERVICIOS",
      "UNIDAD DE SEGUNDA ESPECIALIDAD",
      "ANEXO 2: PORTADA DE SEGUNDA ESPECIALIDAD",
      "<<TIPO_TRABAJO>> <<PRESENTADA>> por:",
      "<<NOM_MIN>>",
      "Para optar el Título de:",
      "<<PROGR_MIN>>",
      "Asesor: <<ASESOR>>",
      "AREQUIPA – PERÚ",
      "<<ANIO>>",
    ],
    firmas: [],
  },
  {
    tipo: "OBSERVACIONES_TESIS",
    nombre: "Formato de observaciones de borrador de tesis",
    etapa: "E2",
    estilo: "carta",
    titulo: "FORMATO DE OBSERVACIONES DEL BORRADOR DE TESIS",
    parrafos: [
      "Sr. Director de la Unidad de Segunda Especialidad de la Facultad de Ingeniería de Producción y Servicios de la UNSA.",
      "Remito a Ud. las opiniones y/o recomendaciones presentadas por los Docentes Evaluadores <<DEL_MOD_F>> <<TITULADA>>: «<<TESIS>>», <<PRESENTADA>> por el(la) Candidato(a): <<NOMBRES>>.",
      "Que se adjuntan a la presente, las que deberán ser subsanadas en un periodo máximo de 08 días hábiles contados a partir de la recepción del presente formato, de acuerdo al Reglamento de la FIPS.",
      "Arequipa, <<FECHA DE OBSERVACIONES 02>>.",
      "OPINIONES Y/O RECOMENDACIONES:\n<<RECOMENDACIONES_TESIS>>",
      "EVALUADORES:\n  Presidente: <<PRESIDENTE ETAPA 02>>\n  Integrante: <<INTEGRANTE>>\n  Asesor: <<ASESOR>>",
    ],
    firmas: ["<<PRESIDENTE ETAPA 02>>\nPresidente de la Terna del Jurado de Tesis"],
  },
  {
    tipo: "INFORME_SIMILITUD",
    nombre: "Informe de similitud Turnitin",
    etapa: "E2",
    estilo: "carta",
    titulo: "INFORME DE SIMILITUD\nNro. <<INFORME_SIMILITUD_NUM>>-<<ANIO>>-UI-FIPS-UNSA",
    parrafos: [
      "Yo, Elizabeth Enriqueta Vidal Duarte, en mi condición de directora de la Unidad de Investigación de la Facultad de Ingeniería de Producción y Servicios de la Universidad Nacional de San Agustín de Arequipa; de acuerdo con lo dispuesto, hago constar que el Trabajo de Investigación titulado:",
      "<<TESIS>>\nModalidad <<TIPO_TRABAJO>>",
      "Ha sido sometido a la herramienta de software antiplagio Turnitin, obteniendo un porcentaje de similitud del <<SIMILITUD>>% tal y como se evidencia en el reporte oficial emitido por la plataforma utilizada.",
      "Presentado por: <<NOMBRES_CONJUNTOS>>",
      "Por lo tanto, se concluye que el Trabajo de Investigación cumple con el criterio de originalidad y no presenta observaciones. Sin otro particular, es todo cuanto informo para conocimiento y fines pertinentes.",
      "Arequipa, <<FECHA DE SIMILITUD>>.",
    ],
    firmas: [
      "Dra. Elizabeth Enriqueta Vidal Duarte\nDirectora de la Unidad de Investigación\nFacultad de Ingeniería de Producción y Servicios",
    ],
  },
  {
    tipo: "INVITACION_PUBLICA",
    nombre: "Invitación pública a sustentación",
    etapa: "E2",
    estilo: "carta",
    titulo:
      "UNIVERSIDAD NACIONAL DE SAN AGUSTÍN DE AREQUIPA\nFACULTAD DE INGENIERÍA DE PRODUCCIÓN Y SERVICIOS\nUNIDAD DE SEGUNDA ESPECIALIDAD\nINVITACIÓN PÚBLICA",
    parrafos: [
      "<<PROGRAMA>>",
      "Se invita al público en general a la sustentación pública <<DEL_MOD_F>> <<TITULADA>>: «<<TESIS>>», para optar el Título de Segunda Especialidad en <<PROGRAMA>>.",
      "<<PRESENTADA_POR>>: <<NOMBRES>>",
      "JURADOS:\n  Presidente: <<PRESIDENTE ETAPA 02>>\n  Integrante: <<INTEGRANTE>>\n  Secretario: <<SECRETARIO ETAPA 02>>\n  Suplente: <<SUPLENTE ETAPA 02>>",
      "FECHA: <<FECHA>>\nHORA: <<HORA>>\nLUGAR: <<LUGAR SUSTENTACION>>",
      "Arequipa, <<FECHA_INVITACION>>.",
    ],
    firmas: [
      "<<DIRECTOR_USE>>\nDirector de la Unidad de Segunda Especialidad\nFacultad de Ingeniería de Producción y Servicios",
    ],
  },
  {
    tipo: "OFICIO_OTI_SIMILITUD",
    nombre: "Oficio a OTI para reporte de similitud",
    etapa: "E2",
    estilo: "carta",
    titulo: "OFICIO N° <<OFICIO_OTI>>-USE/FIPS\nSOLICITUD DE REPORTE DE SIMILITUD",
    parrafos: [
      "Arequipa, <<FECHA_OFICIO_OTI>>.",
      "Señor:\nMg. PICCONE DIAZ LUIS RENAN FELIPE\nJefe de la Oficina de Tecnologías de la Información — UNSA\nPresente. –",
      "Asunto: Reporte de Similitud — Unidad de Segunda Especialidad FIPS",
      "Es grato dirigirme a usted para saludarlo cordialmente y hacerle llegar <<MOD_F_MIN>> <<PRESENTADA>> por: <<NOMBRES>> (expediente <<CODIGO>>).",
      "La Unidad de Segunda Especialidad de la FIPS le solicita pasar <<MOD_F_MIN>> por la herramienta TURNITIN para poder continuar con los procesos administrativos correspondientes.",
      "Atentamente,",
    ],
    firmas: [
      "<<DIRECTOR_USE>>\nDirector de la Unidad de Segunda Especialidad\nFacultad de Ingeniería de Producción y Servicios",
    ],
  },
  {
    tipo: "OFICIO_UGI_REPOSITORIO",
    nombre: "Oficio a UGI para repositorio institucional",
    etapa: "E2",
    estilo: "carta",
    titulo: "OFICIO N° <<OFICIO_UGI>>-USE/FIPS\nAUTORIZACIÓN DE PUBLICACIÓN DIGITAL",
    parrafos: [
      "“<<ANIO_LEMA>>”\nArequipa, <<FECHA_OFICIO_UGI>>.",
      "Señores:\nUNIDAD DE GESTIÓN DE LA INFORMACIÓN — UNSA\nPresente. –",
      "Asunto: Autorización de publicación digital",
      "Es grato dirigirme a usted para saludarlo cordialmente y hacerles llegar los expedientes <<DEL_MOD_F>> del siguiente alumno(a): <<NOMBRES>>, para obtener el Título de Segunda Especialidad en <<PROGRAMA>>.",
      "La Unidad de Segunda Especialidad le solicita la autorización de publicación digital del trabajo de investigación «<<TESIS>>» en el Repositorio Institucional.",
      "Atentamente,",
    ],
    firmas: [
      "<<DIRECTOR_USE>>\nDirector de la Unidad de Segunda Especialidad\nFacultad de Ingeniería de Producción y Servicios",
    ],
  },
  {
    tipo: "RESOLUCION_DECANAL",
    nombre: "Resolución decanal de nombramiento de jurado",
    etapa: "E2",
    estilo: "carta",
    titulo:
      "UNIVERSIDAD NACIONAL DE SAN AGUSTÍN DE AREQUIPA\nFACULTAD DE INGENIERÍA DE PRODUCCIÓN Y SERVICIOS\nRESOLUCIÓN DECANAL N° <<RESOLUCION_DECANAL>>\nNOMBRAMIENTO DE JURADO",
    parrafos: [
      "Arequipa, <<FECHA JURADOS>>.",
      "Vista la solicitud de <<NOMBRES>> y el expediente adjunto (<<CODIGO>>), a fin de optar el Título de Segunda Especialidad en <<PROGRAMA>>, así como el informe de Secretaría de la FIPS.",
      "CONSIDERANDO:\nQue esta Unidad conduce a optar el Título de Segunda Especialidad de conformidad con lo dispuesto en el Estatuto de la UNSA y el Reglamento General de Segundas Especialidades, en uso de las atribuciones conferidas a este Decanato:",
      "SE DECRETA:\nNombrar la Terna del Jurado, integrado por los señores Docentes:\n  Presidente: <<PRESIDENTE ETAPA 02>>\n  Integrante: <<INTEGRANTE>>\n  Secretario: <<SECRETARIO ETAPA 02>>\n  Suplente: <<SUPLENTE ETAPA 02>>\nPresidida por el primero de los nombrados.",
      "El Jurado revisará la documentación y estudiará el contenido <<DEL_MOD_F>> <<TITULADA>>: «<<TESIS>>».\nEl Jurado dictaminará si cumple con los requisitos y comunicará su decisión en un plazo de veinte días hábiles.",
      "Regístrese, comuníquese y archívese.",
    ],
    firmas: ["<<DECANO>>\nDecano — FIPS"],
  },
  {
    tipo: "DJ_DATOS_PERSONALES",
    nombre: "DJ de veracidad de datos personales",
    etapa: "E2",
    estilo: "carta",
    titulo: "DECLARACIÓN JURADA DE VERACIDAD DE DATOS PERSONALES",
    parrafos: parrafosDatosPersonales(""),
    firmas: ["<<NOMBRES>>\nDNI N° <<DNI>>"],
  },
  {
    tipo: "DJ_DATOS_PERSONALES_P1",
    nombre: "DJ de veracidad de datos personales — Participante 01",
    etapa: "E2",
    estilo: "carta",
    titulo: "DECLARACIÓN JURADA DE VERACIDAD DE DATOS PERSONALES",
    parrafos: parrafosDatosPersonales("01"),
    firmas: ["<<NOMBRES01>>\nDNI N° <<DNI01>>"],
  },
  {
    tipo: "DJ_DATOS_PERSONALES_P2",
    nombre: "DJ de veracidad de datos personales — Participante 02",
    etapa: "E2",
    estilo: "carta",
    titulo: "DECLARACIÓN JURADA DE VERACIDAD DE DATOS PERSONALES",
    parrafos: parrafosDatosPersonales("02"),
    firmas: ["<<NOMBRES02>>\nDNI N° <<DNI02>>"],
  },
  {
    tipo: "ACTA_LEVANTAMIENTO",
    nombre: "Acta de levantamiento de observaciones",
    etapa: "E2",
    estilo: "carta",
    titulo:
      "UNIVERSIDAD NACIONAL DE SAN AGUSTÍN\nFACULTAD DE INGENIERÍA DE PRODUCCIÓN Y SERVICIOS\nUNIDAD DE SEGUNDA ESPECIALIDAD\nTÍTULO DE <<PROGRAMAS>>\nACTA DE LEVANTAMIENTO DE OBSERVACIONES",
    parrafos: [
      "Alumno(a)(s): <<NOMBRES_CONJUNTOS>>",
      "<<MOD_F>> <<TITULADA>>: <<TESIS>>.",
      "Fecha: <<FECHA_EMISION>>",
      "Jurados:",
    ],
    firmas: [
      "<<PRESIDENTE ETAPA 02>>\nPresidente",
      "<<INTEGRANTE>>\nIntegrante",
      "<<SECRETARIO ETAPA 02>>\nSecretario",
    ],
  },
  {
    tipo: "CONSTANCIA_TRAMITE",
    nombre: "Constancia interna de expediente en trámite",
    etapa: "E2",
    estilo: "carta",
    titulo: "CONSTANCIA INTERNA N° <<CONSTANCIA_NUM>>/<<ANIO>>-USE-FIPS-UNSA",
    parrafos: [
      "“<<ANIO_LEMA>>”",
      "La Dirección de la Unidad de Segunda Especialidad y Formación Continua de la Facultad de Ingeniería de Producción y Servicios de la Universidad Nacional de San Agustín de Arequipa hace constar por la presente que <<NOMBRES_CONJUNTOS>> sustentó <<FORMA_SUSTENTACION>> el día <<DIA_SUSTENTACION>> <<MOD_F_MIN>> <<TITULADA>>: “<<TESIS>>”.",
      "Dicho acto de sustentación concluyó con <<RESULTADO_SUSTENTACION>> por parte del jurado evaluador.",
      "A la fecha, el expediente se encuentra cumpliendo el flujo regular de la institución y en trámite para los siguientes procesos obligatorios: verificación en la plataforma antiplagio Turnitin; registro en el repositorio institucional; aprobación por Consejo de Facultad; ratificación por Consejo Universitario; e inscripción ante la SUNEDU.",
      "Se expide la presente constancia interna a solicitud del interesado(a) para los fines que estime convenientes, haciendo constar que la emisión física del Título de <<PROGR_MIN>> tomará el tiempo correspondiente a la culminación de las etapas administrativas antes mencionadas.",
      "Arequipa, <<FECHA_EMISION>>",
    ],
    firmas: ["<<DIRECTOR_USE>>\nDirector\nUnidad de Segunda Especialidad y Formación Continua"],
  },
  {
    // HU-0045: informe del área que abre la Etapa 6 (aprobaciones institucionales).
    tipo: "INFORME_SECRETARIA",
    nombre: "Informe para Secretaría Académica",
    etapa: "E6",
    estilo: "carta",
    titulo: "INFORME PARA SECRETARÍA ACADÉMICA",
    parrafos: [
      "Señor(a) Secretario(a) Académico(a) de la Facultad de Ingeniería de Producción y Servicios — UNSA:",
      "Se informa que el expediente <<CODIGO>>, de <<NOMBRES_CONJUNTOS>> (DNI <<DNIS_CONJUNTOS>>), del programa <<PROGRAMA>>, concluyó las etapas académicas del proceso de titulación. <<MOD_F>> «<<TESIS>>» contó con la asesoría de <<ASESOR>>.",
      "El plan fue aprobado mediante decreto N° <<DECRETO>>. El jurado, designado por resolución decanal <<RESOLUCION_DECANAL>>, estuvo integrado por <<JURADO>>.",
      "La sustentación se realizó el <<FECHA>> con resultado <<VEREDICTO>>. El índice de similitud del reporte Turnitin es de <<SIMILITUD>> % y el trabajo se encuentra registrado en el repositorio institucional: <<URL REPOSITORIO>>.",
      "Se remite el expediente para su revisión por la Comisión de Grados y Títulos y su posterior presentación al Consejo de Facultad.",
      LUGAR_FECHA,
    ],
    firmas: ["Responsable del Área de Titulación\nUnidad de Segunda Especialidad — FIPS"],
  },
  {
    tipo: "INFORME_SA_TESIS",
    nombre: "Informe de Secretaría Académica a la Comisión de Grados — Tesis",
    etapa: "E6",
    modalidades: ["TESIS", "ARTICULO"],
    estilo: "carta",
    titulo: TITULO_INFORME_SA,
    parrafos: parrafosInformeSa([
      "Acta de Sustentación",
      "Informe de similitud emitido por la Unidad de Investigación",
      "Acta de levantamiento de observaciones",
      "Solicitud dirigida al Sr. Decano de la Facultad",
      "Constancia de 1ra. Matrícula",
      "Constancia de egresado",
      "Certificado de Estudios",
      "Registro SUNEDU",
      "Fotografía en JPG",
      "Tesis en PDF",
    ]),
    firmas: ["Dra. Ana María Cuadros Valdivia\nSecretaria Académica"],
  },
  {
    tipo: "INFORME_SA_TRABAJO_ACADEMICO",
    nombre: "Informe de Secretaría Académica a la Comisión de Grados — Trabajo Académico",
    etapa: "E6",
    modalidades: ["TRABAJO_ACADEMICO"],
    estilo: "carta",
    titulo: TITULO_INFORME_SA,
    parrafos: parrafosInformeSa([
      "Acta de Sustentación virtual",
      "Informe de Similitud emitido por la Unidad de Investigación",
      "Acta de levantamiento de observaciones",
      "Solicitud dirigida al Sr. Decano de la Facultad",
      "Constancia de 1ra. Matrícula",
      "Constancia de egresado",
      "Certificado de estudio de la especialidad",
      "Título registrado en SUNEDU",
      "Certificado de Trabajo",
      "Reporte SUNARP",
      "Fotografía en JPG",
      "Trabajo Académico en PDF",
    ]),
    firmas: ["Dra. Ana María Cuadros Valdivia\nSecretaria Académica"],
  },
];

export function plantillaDe(tipo: string): PlantillaDocumento | null {
  return PLANTILLAS.find((p) => p.tipo === tipo) ?? null;
}

/** Plantillas que corresponden a la modalidad del expediente. */
export function plantillasDeModalidad(modalidad: ModalidadCanon): PlantillaDocumento[] {
  return PLANTILLAS.filter((p) => !p.modalidades || p.modalidades.includes(modalidad));
}

/** Determina si un tipo documental cuenta con plantilla generable en el sistema. */
export function tienePlantilla(tipo: string): boolean {
  return plantillaDe(tipo) !== null;
}

export interface DocumentoRenderizado {
  readonly tipo: string;
  readonly nombre: string;
  readonly estilo: EstiloPlantilla;
  readonly titulo: readonly Segmento[];
  readonly parrafos: ReadonlyArray<readonly Segmento[]>;
  readonly firmas: ReadonlyArray<readonly Segmento[]>;
  /** Etiquetas sin dato (campos pendientes del documento). */
  readonly pendientes: readonly string[];
  /** Tabla opcional tras los párrafos (fichas y reportes del taller). */
  readonly tabla?: TablaDocumento;
}

export interface TablaDocumento {
  /** Encabezados y ancho relativo de cada columna (se reparten el ancho útil). */
  readonly columnas: ReadonlyArray<{ readonly titulo: string; readonly peso: number }>;
  /** Celdas; una celda "pendiente" se resalta como las etiquetas sin dato. */
  readonly filas: ReadonlyArray<
    ReadonlyArray<{ readonly texto: string; readonly pendiente?: boolean }>
  >;
}

/** Párrafos y firmas según el expediente tenga uno o dos tesistas. */
function redaccionDe(plantilla: PlantillaDocumento, datos: Readonly<Record<string, string>>) {
  const dos = (datos.NOMBRES_2 ?? "").trim() && plantilla.dosTesistas;
  return dos || plantilla;
}

/** Etiquetas que usa el texto de la plantilla con esos datos. */
export function etiquetasDePlantilla(
  plantilla: PlantillaDocumento,
  datos: Readonly<Record<string, string>>,
): string[] {
  const { parrafos, firmas } = redaccionDe(plantilla, datos);
  return extraerEtiquetas([plantilla.titulo, ...parrafos, ...firmas].join("\n"));
}

/** Inserta los datos en la plantilla y conserva las etiquetas pendientes. */
export function renderizarPlantilla(
  plantilla: PlantillaDocumento,
  datos: Readonly<Record<string, string>>,
): DocumentoRenderizado {
  const pendientes = new Set<string>();
  const aplicar = (texto: string): Segmento[] => {
    const r = segmentar(texto, datos);
    for (const p of r.pendientes) pendientes.add(p);
    return r.segmentos;
  };
  // En un título escrito en mayúsculas, los datos también van en mayúsculas.
  const fijo = plantilla.titulo.replace(/<<[^<>]+>>/g, "");
  const enMayusculas = /\p{L}/u.test(fijo) && fijo === fijo.toLocaleUpperCase("es");
  const titulo = aplicar(plantilla.titulo).map((t) =>
    enMayusculas && !t.pendiente ? { ...t, texto: t.texto.toLocaleUpperCase("es") } : t,
  );
  const { parrafos, firmas } = redaccionDe(plantilla, datos);
  return {
    tipo: plantilla.tipo,
    nombre: plantilla.nombre,
    estilo: plantilla.estilo,
    titulo,
    parrafos: parrafos.map(aplicar),
    firmas: firmas.map(aplicar),
    pendientes: [...pendientes].sort(),
  };
}

/**
 * Resuelve el nombre oficial de archivo según el tipo y el número de tesistas (1 o 2).
 * Respeta rigurosamente los nombres provistos en las plantillas oficiales de la FIPS.
 */
export function resolverNombreArchivo(
  tipo: string,
  numTesistas = 1,
  formato: "pdf" | "docx" = "pdf",
): string {
  const sufijo = numTesistas > 1 ? "02 TESISTAS" : "01 TESISTA";
  const ext = formato;
  switch (tipo) {
    case "SOLICITUD_INSCRIPCION":
    case "ANEXO_17":
      return `ANEXO 17 - ${sufijo}.${ext}`;
    case "CARATULA_PLAN":
      return `CARATULA_PLAN DE TESIS.${ext}`;
    case "DECRETO_APROBACION":
      return `DECRETO - ${sufijo}.${ext}`;
    case "OFICIO_CIRCULAR_TERNA":
    case "OFICIO_CIRCULAR":
      return `OFICIO CIRCULAR- ${sufijo}.${ext}`;
    case "OBSERVACIONES_PLAN":
    case "OBSERVACIONES_PLAN_TESIS":
      return `OBSERVACIONES DE PLAN DE TESIS - ${sufijo}.${ext}`;
    // Etapa 02
    case "ACTA_CONFORMIDAD":
      return `ACTA DE CONFORMIDAD_TESIS - ${sufijo}.${ext}`;
    case "ACTA_DICTAMEN":
      return `ACTA DE DICTAMEN_TESIS - ${sufijo}.${ext}`;
    case "ACTA_SUSTENTACION":
      return `ACTA DE SUSTENTACIÓN - ${sufijo}.${ext}`;
    case "ANEXO_08":
    case "INFORME_ASESORAMIENTO":
    case "ANEXO_18":
      return `ANEXO N° 08 INFORME DE CONFORMIDAD DE ASESORAMIENTO - ${sufijo}.${ext}`;
    case "ANEXO_27":
      return `ANEXO N° 27 SOLICITUD (2) PARA OPTAR TITULO 2DA. ESPECIALIDAD - ${sufijo}.${ext}`;
    case "ANEXO_02_DJ":
      return `ANEXO N°2 - ${sufijo} - DECLARACIÓN JURADA.${ext}`;
    case "ANEXO_02_DJ_P1":
      return `ANEXO N°2  _ 01 PARTICIPANTE - 02 TESISTA - DECLARACIÓN JURADA.${ext}`;
    case "ANEXO_02_DJ_P2":
      return `ANEXO N°2  _ 02 PARTICIPANTE - 02 TESISTA - DECLARACIÓN JURADA.${ext}`;
    case "ANEXO_32_VERACIDAD":
      return `ANEXO N°32 DECLARACIÓN JURADA VERACIDAD DE LA INFORMACIÓN - ${numTesistas > 1 ? "02 TESISTAS" : "01 TESISTA"}.${ext}`;
    case "AUTORIZACION_IMPRESION":
      return `AUTORIZACIÓN DE IMPRESIÓN_TESIS - ${sufijo}.${ext}`;
    case "AUTORIZACION_PUBLICACION":
      return `AUTORIZACIÓN DE PUBLICACIÓN_TESIS - ${sufijo}.${ext}`;
    case "ANEXO_01_DJ":
      return `Anexo-1 - ${sufijo}.${ext}`;
    case "ANEXO_01_DJ_P1":
      return `Anexo-1 _ 01 PARTICIPANTE - 02 TESISTA.${ext}`;
    case "ANEXO_01_DJ_P2":
      return `Anexo-1 _ 02 PARTICIPANTE - 02 TESISTA.${ext}`;
    case "CARATULA_FINAL":
      return `CARATULA_PLAN DE TESIS FINAL - ${sufijo}.${ext}`;
    case "OBSERVACIONES_TESIS":
      return `FORMATO - FIPS FORMATO DE OBSERVACIONES DE TESIS - ${sufijo}.${ext}`;
    case "INFORME_SIMILITUD":
      return `FORMATO INFORME SIMILITUD 00X-UINVESTIGACION-FIPS-2026 (XX_) - ${sufijo}.${ext}`;
    case "INVITACION_PUBLICA":
      return `INVITACIÓN PÚBLICA_TESIS-${sufijo}.${ext}`;
    case "OFICIO_OTI_SIMILITUD":
      return `OFICIO N° 322-2026-USE-FIPS A OTI SIMILITUD - ${sufijo}.${ext}`;
    case "OFICIO_UGI_REPOSITORIO":
      return `OFICIO N° XXX-2026-USE-FIPS A UGI REPOSITORIO - ${sufijo}.${ext}`;
    case "ACTA_LEVANTAMIENTO":
      return `ACTA DE LEVANTAMIENTO DE OBSERVACIONES - ${sufijo}.${ext}`;
    case "CONSTANCIA_TRAMITE":
      return `CONSTANCIA INTERNA EXPEDIENTE EN TRÁMITE - ${sufijo}.${ext}`;
    case "DJ_DATOS_PERSONALES":
      return `DECLARACIÓN JURADA VERACIDAD DE DATOS PERSONALES - ${sufijo}.${ext}`;
    case "DJ_DATOS_PERSONALES_P1":
      return `DECLARACIÓN JURADA VERACIDAD DE DATOS PERSONALES _ 01 PARTICIPANTE - 02 TESISTA.${ext}`;
    case "DJ_DATOS_PERSONALES_P2":
      return `DECLARACIÓN JURADA VERACIDAD DE DATOS PERSONALES _ 02 PARTICIPANTE - 02 TESISTA.${ext}`;
    case "INFORME_SA_TESIS":
      return `INFORME DE SECRETARÍA ACADÉMICA - TESIS - ${sufijo}.${ext}`;
    case "INFORME_SA_TRABAJO_ACADEMICO":
      return `INFORME DE SECRETARÍA ACADÉMICA - TRABAJO ACADÉMICO - ${sufijo}.${ext}`;
    case "RESOLUCION_DECANAL":
    case "ANEXO_33":
      return `RESOLUCIÓN DECANAL - ${sufijo}.${ext}`;
    default:
      return `${tipo.toLowerCase().replace(/_/g, "-")}.${ext}`;
  }
}

/**
 * Retorna el nombre de la subcarpeta de etapa institucional dentro del expediente en Google Drive.
 */
export function resolverSubcarpetaEtapa(etapa: EtapaPlantilla | string): string {
  if (etapa === "E1") return "01. Plan de Tesis";
  if (etapa === "E2") return "02. Desarrollo y Sustentacion";
  return "";
}

function nombreDeArchivo(titulo: string): string {
  return titulo
    .replace(/[/\\?%*:|"<>]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Retorna el nombre del archivo al descargar según el estándar institucional:
 * {codigo} - {nombreOficialSegunPlantilla}.{ext}
 * Ejemplo: "SET005 - Anexo 17 — Solicitud de inscripción del plan de tesis.docx"
 * `nombreElegido` = nombre que el área le dio en «Gestión de formatos».
 */
export function resolverNombreArchivoDescarga(
  codigo: string,
  tipo: string,
  ext: "pdf" | "docx" = "docx",
  nombreElegido?: string,
): string {
  if (nombreElegido) return `${codigo} - ${nombreDeArchivo(nombreElegido)}.${ext}`;
  if (tipo === "ANEXO_01_DJ_P1") {
    return `${codigo} - Participante 01 - Anexo 01 - Declaración jurada.${ext}`;
  }
  if (tipo === "ANEXO_01_DJ_P2") {
    return `${codigo} - Participante 02 - Anexo 01 - Declaración jurada.${ext}`;
  }
  if (tipo === "ANEXO_02_DJ_P1") {
    return `${codigo} - Participante 01 - Anexo 02 - Declaración jurada no antecedentes.${ext}`;
  }
  if (tipo === "ANEXO_02_DJ_P2") {
    return `${codigo} - Participante 02 - Anexo 02 - Declaración jurada no antecedentes.${ext}`;
  }

  const p = plantillaDe(tipo);
  const titulo = p?.nombre ?? tipo.replace(/_/g, " ");
  return `${codigo} - ${nombreDeArchivo(titulo)}.${ext}`;
}
