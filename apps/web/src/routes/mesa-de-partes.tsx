import type { FormatoPublicoDTO } from "@pis/contracts";
import { LIMITES_SOLICITUD } from "@pis/contracts";
import { Link } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  Image as ImageIcon,
  Info,
  Mail,
  Send,
  UploadCloud,
  User,
  Users,
} from "lucide-react";
import { useId, useState } from "react";
import { useProgramas } from "../api/catalogos.js";
import { formatoMesaDePartesUrl, useFormatosMesaDePartes } from "../api/formatos.js";
import { crearSolicitudPublica } from "../api/solicitudes.js";
import {
  errorPesoArchivo,
  errorPesoEnvio,
  TEXTO_PESO_MAXIMO,
} from "../components/domain/solicitudes/peso-archivos.js";
import { Button } from "../components/ui/button.js";
import { Card } from "../components/ui/card.js";
import { Dropzone } from "../components/ui/dropzone.js";
import { Field } from "../components/ui/field.js";
import { FormSection } from "../components/ui/form-section.js";
import { Select } from "../components/ui/select.js";
import { TextareaCorrector } from "../components/ui/textarea-corrector.js";
import { LandingPage } from "./landing.js";

type Modalidad = "TESIS" | "TRABAJO_ACADEMICO" | "ARTICULO";

/** Soporte general de la UNSA (no de SITUNSA) para crear o activar el correo institucional. */
const CORREO_SOPORTE_UNSA = "soportecorreo@unsa.edu.pe";

interface DatosParticipante {
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string;
  dni: string;
  cui: string;
  email: string;
  telefono: string;
  nacionalidad: string;
  ciudad: string;
  direccion: string;
}

const participanteInicial: DatosParticipante = {
  nombres: "",
  apellidoPaterno: "",
  apellidoMaterno: "",
  dni: "",
  cui: "",
  email: "",
  telefono: "",
  nacionalidad: "Peruana",
  ciudad: "Arequipa",
  direccion: "",
};

interface RequisitoDoc {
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

export function MesaDePartesPage() {
  const [enWizard, setEnWizard] = useState(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      return params.get("iniciar") === "true";
    }
    return false;
  });
  const [paso, setPaso] = useState<1 | 2 | 3 | 4>(1);

  // Paso 1: Académicos
  const [modalidad, setModalidad] = useState<Modalidad>("TESIS");
  const programas = useProgramas();
  const [programaElegido, setPrograma] = useState("");
  // Hasta que elija, queda marcado el primero del catálogo vigente.
  const programa = programaElegido || (programas.data?.[0]?.nombre ?? "");
  const [titulo, setTitulo] = useState("");
  const [anioEgreso, setAnioEgreso] = useState(new Date().getFullYear());
  const [cantidadTesistas, setCantidadTesistas] = useState<1 | 2>(1);

  // Paso 2: Participantes
  const [p1, setP1] = useState<DatosParticipante>({ ...participanteInicial });
  const [p2, setP2] = useState<DatosParticipante>({ ...participanteInicial });
  const idCorreo = useId();

  // Paso 3: Documentos (formatos en blanco gestionados en «Gestión de formatos» › Mesa de Partes)
  const formatosMP = useFormatosMesaDePartes(cantidadTesistas);
  // Requisito del wizard → su formato; los agregados por el área son su propio requisito (tipo).
  const formatoDe = (clave: string): FormatoPublicoDTO | null =>
    formatosMP.data?.formatos.find((f) => (f.requisito ?? f.tipo) === clave) ?? null;
  // Formatos que el área agregó a Mesa de Partes: documentos opcionales del trámite.
  const requisitosDelArea: RequisitoDoc[] = (formatosMP.data?.formatos ?? [])
    .filter((f) => f.requisito === null)
    .map((f) => ({
      clave: f.tipo,
      nombre: f.nombre,
      requerido: false,
      guiaTexto: "Descargue el formato, complételo, fírmelo y adjúntelo en PDF.",
    }));
  const [archivos, setArchivos] = useState<Record<string, File>>({});
  const [erroresArchivo, setErroresArchivo] = useState<Record<string, string>>({});

  // Paso 4: Declaración Jurada
  const [declaracionJurada, setDeclaracionJurada] = useState(false);

  // Estado de envío
  const [enviando, setEnviando] = useState(false);
  const [errorGlobal, setErrorGlobal] = useState<string | null>(null);
  const [resultadoExitoso, setResultadoExitoso] = useState<{
    modalidad: string;
    fecha: string;
    correos: string[];
  } | null>(null);

  // Requisitos documentarios según la modalidad seleccionada
  const docsRequeridos: RequisitoDoc[] = [
    ...(modalidad === "TESIS"
      ? [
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
        ]
      : modalidad === "TRABAJO_ACADEMICO"
        ? [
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
              guiaTexto:
                "Recibo de trámite documentario por S/. 6.00 emitido mediante el portal UNSAPay.",
              guiaEnlaces: [
                {
                  texto: "Acceder a UNSAPay",
                  url: "https://ouis.unsa.edu.pe/unsapay/login",
                },
              ],
            },
          ]
        : [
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
              guiaTexto:
                "Recibo de pago por trámite documentario S/. 6.00 emitido mediante UNSAPay.",
              guiaEnlaces: [
                {
                  texto: "Acceder a UNSAPay",
                  url: "https://ouis.unsa.edu.pe/unsapay/login",
                },
              ],
            },
          ]),
    ...requisitosDelArea,
    // Fotografías obligatorias para todas las modalidades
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

  function handleFileChange(clave: string, file: File | null, esFoto = false) {
    const error = file ? validarArchivo(file, esFoto) : null;
    setErroresArchivo((prev) => {
      const copia = { ...prev };
      if (error) copia[clave] = error;
      else delete copia[clave];
      return copia;
    });
    setArchivos((prev) => {
      const copia = { ...prev };
      if (file && !error) copia[clave] = file;
      else delete copia[clave];
      return copia;
    });
  }

  function validarPaso1(): boolean {
    setErrorGlobal(null);
    if (!titulo.trim() || titulo.trim().length < 10) {
      setErrorGlobal("El título del plan o trabajo debe tener al menos 10 caracteres");
      return false;
    }
    if (!programa) {
      setErrorGlobal(
        programas.isError
          ? "No se pudo cargar la lista de programas. Recargue la página e intente de nuevo."
          : "Debe seleccionar un programa de segunda especialidad",
      );
      return false;
    }
    return true;
  }

  function validarPaso2(): boolean {
    setErrorGlobal(null);
    if (!p1.nombres.trim() || !p1.apellidoPaterno.trim()) {
      setErrorGlobal("Complete los nombres y el apellido paterno del Participante 1");
      return false;
    }
    if (!/^\d{8}$/.test(p1.dni.trim())) {
      setErrorGlobal("El DNI del Participante 1 debe tener exactamente 8 dígitos numéricos");
      return false;
    }
    if (!/^\d{8}$/.test(p1.cui.trim())) {
      setErrorGlobal(
        p1.cui.trim()
          ? "El CUI del Participante 1 debe tener exactamente 8 dígitos numéricos"
          : "Complete el CUI del Participante 1 (obligatorio)",
      );
      return false;
    }
    if (!p1.email.trim() || !p1.email.trim().toLowerCase().endsWith("@unsa.edu.pe")) {
      setErrorGlobal(
        "El Participante 1 debe registrar obligatoriamente su correo institucional (@unsa.edu.pe)",
      );
      return false;
    }
    if (p1.telefono.trim() && !/^\d{9}$/.test(p1.telefono.trim())) {
      setErrorGlobal("El teléfono del Participante 1 debe tener exactamente 9 dígitos");
      return false;
    }

    if (cantidadTesistas === 2) {
      if (!p2.nombres.trim() || !p2.apellidoPaterno.trim()) {
        setErrorGlobal("Complete los nombres y el apellido paterno del Participante 2");
        return false;
      }
      if (!/^\d{8}$/.test(p2.dni.trim())) {
        setErrorGlobal("El DNI del Participante 2 debe tener exactamente 8 dígitos numéricos");
        return false;
      }
      if (!/^\d{8}$/.test(p2.cui.trim())) {
        setErrorGlobal(
          p2.cui.trim()
            ? "El CUI del Participante 2 debe tener exactamente 8 dígitos numéricos"
            : "Complete el CUI del Participante 2 (obligatorio)",
        );
        return false;
      }
      if (!p2.email.trim() || !p2.email.trim().toLowerCase().endsWith("@unsa.edu.pe")) {
        setErrorGlobal(
          "El Participante 2 debe registrar obligatoriamente su correo institucional (@unsa.edu.pe)",
        );
        return false;
      }
      if (p2.telefono.trim() && !/^\d{9}$/.test(p2.telefono.trim())) {
        setErrorGlobal("El teléfono del Participante 2 debe tener exactamente 9 dígitos");
        return false;
      }
      if (p1.dni.trim() === p2.dni.trim()) {
        setErrorGlobal("El Participante 1 y el Participante 2 no pueden tener el mismo DNI");
        return false;
      }
      if (p1.email.trim().toLowerCase() === p2.email.trim().toLowerCase()) {
        setErrorGlobal("Cada participante debe registrar un correo institucional distinto");
        return false;
      }
    }
    return true;
  }

  function validarPaso3(): boolean {
    setErrorGlobal(null);
    const faltantes = docsRequeridos.filter((doc) => doc.requerido && !archivos[doc.clave]);
    if (faltantes.length === 0) {
      const exceso = errorPesoEnvio(Object.values(archivos));
      if (exceso) setErrorGlobal(exceso);
      return exceso === null;
    }
    setErroresArchivo((prev) => {
      const copia = { ...prev };
      for (const doc of faltantes) copia[doc.clave] ??= "Este documento es obligatorio.";
      return copia;
    });
    setErrorGlobal(
      faltantes.length === 1
        ? `Falta adjuntar: ${faltantes[0]?.nombre}`
        : `Faltan ${faltantes.length} documentos obligatorios (marcados en rojo).`,
    );
    return false;
  }

  async function handleEnviarSolicitud() {
    setErrorGlobal(null);
    if (!declaracionJurada) {
      setErrorGlobal("Debe aceptar la declaración jurada para continuar");
      return;
    }

    setEnviando(true);
    try {
      const formData = new FormData();
      const payload = {
        modalidad,
        programa,
        titulo: titulo.trim(),
        anioEgreso,
        cantidadTesistas,
        participante1: {
          nombres: p1.nombres.trim(),
          apellidoPaterno: p1.apellidoPaterno.trim(),
          apellidoMaterno: p1.apellidoMaterno.trim(),
          dni: p1.dni.trim(),
          cui: p1.cui.trim(),
          email: p1.email.trim().toLowerCase(),
          telefono: p1.telefono.trim() || undefined,
          nacionalidad: p1.nacionalidad.trim() || "Peruana",
          ciudad: p1.ciudad.trim() || undefined,
          direccion: p1.direccion.trim() || undefined,
        },
        participante2:
          cantidadTesistas === 2
            ? {
                nombres: p2.nombres.trim(),
                apellidoPaterno: p2.apellidoPaterno.trim(),
                apellidoMaterno: p2.apellidoMaterno.trim(),
                dni: p2.dni.trim(),
                cui: p2.cui.trim(),
                email: p2.email.trim().toLowerCase(),
                telefono: p2.telefono.trim() || undefined,
                nacionalidad: p2.nacionalidad.trim() || "Peruana",
                ciudad: p2.ciudad.trim() || undefined,
                direccion: p2.direccion.trim() || undefined,
              }
            : undefined,
        declaracionJurada: true as const,
      };

      formData.append("datos", JSON.stringify(payload));

      for (const [clave, file] of Object.entries(archivos)) {
        const orden = clave.endsWith("_2") ? 2 : 1;
        formData.append(`archivo_${clave}_${orden}`, file);
      }

      await crearSolicitudPublica(formData);

      const nombresModalidad: Record<Modalidad, string> = {
        TESIS: "Modalidad de Tesis",
        TRABAJO_ACADEMICO: "Modalidad de Trabajo Académico",
        ARTICULO: "Tesis en Formato de Artículo en Revista Indexada",
      };

      setResultadoExitoso({
        correos: [p1.email, ...(cantidadTesistas === 2 ? [p2.email] : [])].map((c) =>
          c.trim().toLowerCase(),
        ),
        modalidad: nombresModalidad[modalidad],
        fecha: new Date().toLocaleDateString("es-PE", {
          day: "2-digit",
          month: "long",
          year: "numeric",
        }),
      });
    } catch (err: unknown) {
      setErrorGlobal(err instanceof Error ? err.message : "Error al registrar la solicitud");
    } finally {
      setEnviando(false);
    }
  }

  // Pantalla de confirmación amigable sin IDs internos
  if (resultadoExitoso) {
    return (
      <main className="min-h-screen bg-slate-50 py-16 px-4 sm:px-6 lg:px-8 flex items-center justify-center">
        <div className="w-full max-w-xl">
          <Card className="p-8 sm:p-10 text-center shadow-lg border border-slate-200/80 bg-white rounded-2xl">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-verde-inst-50 text-verde-inst-600 mb-6">
              <CheckCircle size={48} className="stroke-[2.2]" />
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-950 tracking-tight">
              ¡Solicitud Recibida con Éxito!
            </h1>
            <p className="mt-3 text-sm text-grafito-600 leading-relaxed">
              Tu documentación para titulación ha sido transmitida satisfactoriamente a la Unidad de
              Grados y Títulos de la FIPS - UNSA.
            </p>

            {/* Aviso principal: el seguimiento del trámite llega por correo */}
            <output className="mt-6 flex items-start gap-3 rounded-xl border border-dorado-500/40 bg-dorado-500/10 p-4 text-left">
              <Mail className="mt-0.5 shrink-0 text-navy-800" size={20} />
              <div className="space-y-1 text-xs text-slate-700">
                <p className="text-sm font-bold text-navy-950">Revisa tu correo institucional</p>
                <p>
                  Te enviamos la confirmación de tu solicitud a{" "}
                  <strong className="break-all text-navy-950">
                    {resultadoExitoso.correos.join(" y ")}
                  </strong>
                  . Todas las novedades de tu trámite (observaciones, aprobación y accesos al
                  portal) llegarán a ese correo: revísalo con frecuencia, incluida la carpeta de
                  spam o correo no deseado.
                </p>
              </div>
            </output>

            {/* Resumen sutil de la postulación */}
            <div className="my-6 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-left space-y-2 text-xs">
              <div className="flex justify-between items-center py-1 border-b border-slate-200">
                <span className="text-grafito-500 font-medium">Modalidad elegida:</span>
                <span className="font-bold text-navy-950">{resultadoExitoso.modalidad}</span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-slate-200">
                <span className="text-grafito-500 font-medium">Fecha de registro:</span>
                <span className="font-semibold text-slate-800">{resultadoExitoso.fecha}</span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span className="text-grafito-500 font-medium">Notificación:</span>
                <span className="font-semibold text-verde-inst-700">
                  Enviada al correo institucional
                </span>
              </div>
            </div>

            {/* Siguientes pasos */}
            <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-4 text-left text-xs text-blue-950 space-y-2 mb-8">
              <p className="font-bold text-navy-900 flex items-center gap-1.5">
                <Info size={14} className="text-blue-700" /> ¿Qué sucede ahora?
              </p>
              <ul className="list-disc pl-5 space-y-1 text-slate-700">
                <li>La secretaría revisará la conformidad y legibilidad de tus requisitos.</li>
                <li>
                  De estar conforme, se apertura tu expediente oficial (SET) y recibirás tus accesos
                  personales.
                </li>
                <li>
                  Si existiera alguna observación, te avisaremos por correo y podrás ingresar al
                  portal de titulación para actualizar tus documentos.
                </li>
              </ul>
            </div>

            <Link className="inline-block" to="/">
              <Button variante="primario" className="px-6">
                Volver a la Página Principal
              </Button>
            </Link>
          </Card>
        </div>
      </main>
    );
  }

  if (!enWizard) {
    return <LandingPage onIniciarTramite={() => setEnWizard(true)} />;
  }

  return (
    <main className="min-h-screen bg-slate-50/90 py-8 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl">
        {/* Encabezado Institucional */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setEnWizard(false)}
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-950 text-white font-bold text-lg shadow-sm hover:bg-navy-800 transition-colors"
              title="Volver a la presentación"
            >
              <GraduationCap size={24} />
            </button>
            <div>
              <h1 className="text-lg font-bold text-navy-950">Mesa de Partes Virtual</h1>
              <p className="text-xs text-grafito-600">
                Segunda Especialidad en Ingeniería de Sistemas · FIPS UNSA
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              tamano="sm"
              variante="fantasma"
              type="button"
              onClick={() => setEnWizard(false)}
            >
              Ver Requisitos
            </Button>
            <Link to="/login">
              <Button tamano="sm" variante="contorno">
                Ingreso Personal
              </Button>
            </Link>
          </div>
        </div>

        {/* Indicador de Pasos del Wizard */}
        <div className="mb-6 grid grid-cols-4 gap-2">
          {[
            { num: 1, label: "Datos Académicos", icono: <GraduationCap size={14} /> },
            { num: 2, label: "Participantes", icono: <User size={14} /> },
            { num: 3, label: "Documentos", icono: <UploadCloud size={14} /> },
            { num: 4, label: "Confirmación", icono: <Send size={14} /> },
          ].map((item) => (
            <div
              className={`flex items-center gap-2 rounded-xl p-3 border text-xs font-semibold transition-all ${
                paso === item.num
                  ? "border-navy-800 bg-navy-950 text-white shadow-md"
                  : paso > item.num
                    ? "border-verde-inst-300 bg-verde-inst-50 text-verde-inst-800"
                    : "border-slate-200 bg-white text-grafito-500"
              }`}
              key={item.num}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                  paso === item.num
                    ? "bg-white text-navy-950"
                    : paso > item.num
                      ? "bg-verde-inst-600 text-white"
                      : "bg-slate-100 text-slate-600"
                }`}
              >
                {paso > item.num ? "✓" : item.num}
              </span>
              <span className="truncate hidden sm:inline">{item.label}</span>
            </div>
          ))}
        </div>

        {errorGlobal && (
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-700">
            <AlertCircle size={16} className="shrink-0" />
            <span>{errorGlobal}</span>
          </div>
        )}

        <Card className="p-6 sm:p-8 shadow-card border border-slate-200 bg-white rounded-2xl">
          {/* PASO 1: DATOS ACADÉMICOS */}
          {paso === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-bold text-navy-950">
                  Paso 1: Modalidad y Datos Académicos
                </h2>
                <p className="text-xs text-grafito-600">
                  Seleccione la modalidad de titulación en Segunda Especialidad y registre el tema.
                </p>
              </div>

              {/* Grid 2 columnas pares */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field etiqueta="Modalidad de Titulación">
                  <Select
                    value={modalidad}
                    onChange={(v) => {
                      setModalidad(v as Modalidad);
                      setArchivos({}); // Limpiar archivos al cambiar modalidad
                    }}
                  >
                    <option value="TESIS">Modalidad de Tesis</option>
                    <option value="TRABAJO_ACADEMICO">Modalidad de Trabajo Académico</option>
                    <option value="ARTICULO">
                      Tesis o Artículo en Revista Indexada (Scopus/WoS)
                    </option>
                  </Select>
                </Field>

                <Field etiqueta="Programa de Segunda Especialidad">
                  <Select value={programa} onChange={(v) => setPrograma(v)}>
                    {!programas.data?.length && (
                      <option value="">
                        {programas.isPending ? "Cargando programas…" : "Sin programas disponibles"}
                      </option>
                    )}
                    {(programas.data ?? []).map((p) => (
                      <option key={p.codigo} value={p.nombre}>
                        {p.nombre}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>

              <Field
                ayuda="Título del proyecto según su plan presentado."
                etiqueta="Título del Plan de Tesis o Trabajo Académico"
              >
                <TextareaCorrector
                  placeholder="Ej. Implementación de una plataforma de analítica para la optimización de procesos"
                  rows={3}
                  value={titulo}
                  onChange={setTitulo}
                />
              </Field>

              {/* Grid 2 columnas pares */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field etiqueta="Año de Egreso">
                  <input
                    className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-grafito-900 shadow-card focus:border-navy-800 focus:outline-none"
                    max={2100}
                    min={1970}
                    type="number"
                    value={anioEgreso}
                    onChange={(e) => setAnioEgreso(Number(e.target.value) || 2026)}
                  />
                </Field>

                <Field etiqueta="Cantidad de Participantes">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      className={`flex items-center justify-center gap-1.5 rounded-lg border p-2 text-xs font-semibold ${
                        cantidadTesistas === 1
                          ? "border-navy-800 bg-navy-50 text-navy-950 font-bold"
                          : "border-slate-200 bg-white text-grafito-600 hover:bg-slate-50"
                      }`}
                      onClick={() => setCantidadTesistas(1)}
                      type="button"
                    >
                      <User size={14} /> 1 Participante
                    </button>
                    <button
                      className={`flex items-center justify-center gap-1.5 rounded-lg border p-2 text-xs font-semibold ${
                        cantidadTesistas === 2
                          ? "border-navy-800 bg-navy-50 text-navy-950 font-bold"
                          : "border-slate-200 bg-white text-grafito-600 hover:bg-slate-50"
                      }`}
                      onClick={() => setCantidadTesistas(2)}
                      type="button"
                    >
                      <Users size={14} /> 2 Participantes
                    </button>
                  </div>
                </Field>
              </div>

              <div className="flex justify-end pt-4 border-t border-slate-100">
                <Button
                  onClick={() => {
                    if (validarPaso1()) setPaso(2);
                  }}
                  variante="primario"
                >
                  Siguiente: Datos de Participantes <ArrowRight size={16} />
                </Button>
              </div>
            </div>
          )}

          {/* PASO 2: DATOS DE PARTICIPANTES */}
          {paso === 2 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-base font-bold text-navy-950">
                  Paso 2: Datos de Participante(s)
                </h2>
                <p className="text-xs text-grafito-600">
                  Ingrese los datos de filiación y contacto institucional para el trámite.
                </p>
              </div>

              {/* Alerta sutil */}
              <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-xs text-blue-900">
                <Info size={15} className="shrink-0 text-blue-700" />
                <span>
                  Es obligatorio registrar su correo institucional <strong>@unsa.edu.pe</strong>.
                </span>
              </div>

              {/* Participante 1 */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-5 space-y-4">
                <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-navy-950 text-white text-[11px] font-bold">
                    1
                  </span>
                  <span className="text-xs font-bold text-navy-950 uppercase tracking-wide">
                    Participante 1
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Field etiqueta="Nombres">
                    <input
                      className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-grafito-900 shadow-card focus:border-navy-800 focus:outline-none"
                      placeholder="Nombres completos"
                      value={p1.nombres}
                      onChange={(e) => setP1({ ...p1, nombres: e.target.value })}
                    />
                  </Field>
                  <Field
                    etiqueta="Apellido paterno"
                    ayuda="Si es compuesto, escríbelo completo aquí."
                  >
                    <input
                      className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-grafito-900 shadow-card focus:border-navy-800 focus:outline-none"
                      placeholder="Apellido paterno"
                      value={p1.apellidoPaterno}
                      onChange={(e) => setP1({ ...p1, apellidoPaterno: e.target.value })}
                    />
                  </Field>
                  <Field etiqueta="Apellido materno">
                    <input
                      className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-grafito-900 shadow-card focus:border-navy-800 focus:outline-none"
                      placeholder="Apellido materno"
                      value={p1.apellidoMaterno}
                      onChange={(e) => setP1({ ...p1, apellidoMaterno: e.target.value })}
                    />
                  </Field>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field etiqueta="DNI (8 dígitos)">
                    <input
                      className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs font-mono text-grafito-900 shadow-card focus:border-navy-800 focus:outline-none"
                      maxLength={8}
                      placeholder="12345678"
                      value={p1.dni}
                      onChange={(e) => setP1({ ...p1, dni: e.target.value.replace(/\D/g, "") })}
                    />
                  </Field>
                  <Field etiqueta="CUI (8 dígitos)">
                    <input
                      className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs font-mono text-grafito-900 shadow-card focus:border-navy-800 focus:outline-none"
                      maxLength={8}
                      placeholder="20201234"
                      value={p1.cui}
                      onChange={(e) =>
                        setP1({ ...p1, cui: e.target.value.replace(/\D/g, "").slice(0, 8) })
                      }
                    />
                  </Field>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field
                    etiqueta="Correo Institucional UNSA"
                    guia={<GuiaCorreoInstitucional />}
                    htmlFor={`${idCorreo}-1`}
                  >
                    <input
                      id={`${idCorreo}-1`}
                      className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-grafito-900 shadow-card focus:border-navy-800 focus:outline-none"
                      placeholder="estudiante@unsa.edu.pe"
                      type="email"
                      value={p1.email}
                      onChange={(e) => setP1({ ...p1, email: e.target.value })}
                    />
                  </Field>
                  <Field etiqueta="Teléfono / Celular (9 dígitos, opcional)">
                    <input
                      className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-grafito-900 shadow-card focus:border-navy-800 focus:outline-none"
                      maxLength={9}
                      placeholder="987654321"
                      value={p1.telefono}
                      onChange={(e) =>
                        setP1({ ...p1, telefono: e.target.value.replace(/\D/g, "").slice(0, 9) })
                      }
                    />
                  </Field>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field etiqueta="Dirección Domiciliaria (opcional)">
                    <input
                      className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-grafito-900 shadow-card focus:border-navy-800 focus:outline-none"
                      placeholder="Av. Independencia s/n"
                      value={p1.direccion}
                      onChange={(e) => setP1({ ...p1, direccion: e.target.value })}
                    />
                  </Field>
                  <Field etiqueta="Ciudad">
                    <input
                      className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-grafito-900 shadow-card focus:border-navy-800 focus:outline-none"
                      placeholder="Arequipa"
                      value={p1.ciudad}
                      onChange={(e) => setP1({ ...p1, ciudad: e.target.value })}
                    />
                  </Field>
                </div>
              </div>

              {/* Participante 2 si aplica */}
              {cantidadTesistas === 2 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-5 space-y-4">
                  <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-navy-800 text-white text-[11px] font-bold">
                      2
                    </span>
                    <span className="text-xs font-bold text-navy-800 uppercase tracking-wide">
                      Participante 2
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <Field etiqueta="Nombres">
                      <input
                        className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-grafito-900 shadow-card focus:border-navy-800 focus:outline-none"
                        placeholder="Nombres completos"
                        value={p2.nombres}
                        onChange={(e) => setP2({ ...p2, nombres: e.target.value })}
                      />
                    </Field>
                    <Field
                      etiqueta="Apellido paterno"
                      ayuda="Si es compuesto, escríbelo completo aquí."
                    >
                      <input
                        className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-grafito-900 shadow-card focus:border-navy-800 focus:outline-none"
                        placeholder="Apellido paterno"
                        value={p2.apellidoPaterno}
                        onChange={(e) => setP2({ ...p2, apellidoPaterno: e.target.value })}
                      />
                    </Field>
                    <Field etiqueta="Apellido materno">
                      <input
                        className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-grafito-900 shadow-card focus:border-navy-800 focus:outline-none"
                        placeholder="Apellido materno"
                        value={p2.apellidoMaterno}
                        onChange={(e) => setP2({ ...p2, apellidoMaterno: e.target.value })}
                      />
                    </Field>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Field etiqueta="DNI (8 dígitos)">
                      <input
                        className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs font-mono text-grafito-900 shadow-card focus:border-navy-800 focus:outline-none"
                        maxLength={8}
                        placeholder="87654321"
                        value={p2.dni}
                        onChange={(e) => setP2({ ...p2, dni: e.target.value.replace(/\D/g, "") })}
                      />
                    </Field>
                    <Field etiqueta="CUI (8 dígitos)">
                      <input
                        className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs font-mono text-grafito-900 shadow-card focus:border-navy-800 focus:outline-none"
                        maxLength={8}
                        placeholder="20205678"
                        value={p2.cui}
                        onChange={(e) =>
                          setP2({ ...p2, cui: e.target.value.replace(/\D/g, "").slice(0, 8) })
                        }
                      />
                    </Field>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Field
                      etiqueta="Correo Institucional UNSA"
                      guia={<GuiaCorreoInstitucional />}
                      htmlFor={`${idCorreo}-2`}
                    >
                      <input
                        id={`${idCorreo}-2`}
                        className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-grafito-900 shadow-card focus:border-navy-800 focus:outline-none"
                        placeholder="segundo_estudiante@unsa.edu.pe"
                        type="email"
                        value={p2.email}
                        onChange={(e) => setP2({ ...p2, email: e.target.value })}
                      />
                    </Field>
                    <Field etiqueta="Teléfono / Celular (9 dígitos, opcional)">
                      <input
                        className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-grafito-900 shadow-card focus:border-navy-800 focus:outline-none"
                        maxLength={9}
                        placeholder="912345678"
                        value={p2.telefono}
                        onChange={(e) =>
                          setP2({ ...p2, telefono: e.target.value.replace(/\D/g, "").slice(0, 9) })
                        }
                      />
                    </Field>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Field etiqueta="Dirección Domiciliaria (opcional)">
                      <input
                        className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-grafito-900 shadow-card focus:border-navy-800 focus:outline-none"
                        placeholder="Calle Los Rosales 123"
                        value={p2.direccion}
                        onChange={(e) => setP2({ ...p2, direccion: e.target.value })}
                      />
                    </Field>
                    <Field etiqueta="Ciudad">
                      <input
                        className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-grafito-900 shadow-card focus:border-navy-800 focus:outline-none"
                        placeholder="Arequipa"
                        value={p2.ciudad}
                        onChange={(e) => setP2({ ...p2, ciudad: e.target.value })}
                      />
                    </Field>
                  </div>
                </div>
              )}

              <div className="flex justify-between pt-4 border-t border-slate-100">
                <Button onClick={() => setPaso(1)} variante="contorno">
                  <ArrowLeft size={16} /> Atrás
                </Button>
                <Button
                  onClick={() => {
                    if (validarPaso2()) setPaso(3);
                  }}
                  variante="primario"
                >
                  Siguiente: Documentos Requeridos <ArrowRight size={16} />
                </Button>
              </div>
            </div>
          )}

          {/* PASO 3: DOCUMENTOS DIGITALES CON DRAG & DROP Y AYUDAS SUTILES */}
          {paso === 3 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-bold text-navy-950">
                  Paso 3: Carga de Documentos Requeridos
                </h2>
                <p className="text-xs text-grafito-600">
                  Arrastre o seleccione cada documento en formato PDF (las fotografías, solo en
                  JPG).
                </p>
              </div>

              <ProgresoDocumentos
                cargados={docsRequeridos.filter((d) => d.requerido && archivos[d.clave]).length}
                total={docsRequeridos.filter((d) => d.requerido).length}
              />

              {[
                {
                  titulo: "Documentos del trámite",
                  ayuda: `Formato PDF, máximo ${LIMITES_SOLICITUD.mbPorArchivo} MB por archivo y ${LIMITES_SOLICITUD.mbPorEnvio} MB en total.`,
                  icono: <FileText size={16} />,
                  docs: docsRequeridos.filter((d) => !d.esFoto),
                },
                {
                  titulo:
                    cantidadTesistas === 2
                      ? "Fotografías de los participantes"
                      : "Fotografía del estudiante",
                  ayuda: `Fondo blanco, de frente, a color y con vestimenta formal. Solo formato JPG, máximo ${LIMITES_SOLICITUD.mbPorArchivo} MB.`,
                  icono: <ImageIcon size={16} />,
                  docs: docsRequeridos.filter((d) => d.esFoto),
                },
              ].map((grupo) => (
                <FormSection
                  className="shadow-none"
                  gridClassName="grid grid-cols-1 gap-4 p-4 md:grid-cols-2 md:p-5"
                  icono={grupo.icono}
                  key={grupo.titulo}
                  titulo={grupo.titulo}
                  ayuda={grupo.ayuda}
                >
                  {grupo.docs.map((doc) => (
                    <Dropzone
                      aceptar={doc.formatos ?? "application/pdf,.pdf"}
                      archivo={archivos[doc.clave] ?? null}
                      ayuda={
                        tieneGuia(doc) || formatoDe(doc.clave) ? (
                          <GuiaDocumento doc={doc} formato={formatoDe(doc.clave)} />
                        ) : undefined
                      }
                      error={erroresArchivo[doc.clave] ?? null}
                      etiqueta={doc.nombre}
                      key={doc.clave}
                      onArchivo={(file) => handleFileChange(doc.clave, file, doc.esFoto)}
                      requerido={doc.requerido}
                      restricciones={`${doc.esFoto ? "Solo JPG" : "PDF"} · ${TEXTO_PESO_MAXIMO}`}
                      tipo={doc.esFoto ? "foto" : "documento"}
                    />
                  ))}
                </FormSection>
              ))}

              <div className="flex justify-between pt-4 border-t border-slate-100">
                <Button onClick={() => setPaso(2)} variante="contorno">
                  <ArrowLeft size={16} /> Atrás
                </Button>
                <Button
                  onClick={() => {
                    if (validarPaso3()) setPaso(4);
                  }}
                  variante="primario"
                >
                  Siguiente: Revisión y Envío <ArrowRight size={16} />
                </Button>
              </div>
            </div>
          )}

          {/* PASO 4: REVISIÓN FINAL Y DECLARACIÓN JURADA */}
          {paso === 4 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-base font-bold text-navy-950">
                  Paso 4: Declaración Jurada y Envío
                </h2>
                <p className="text-xs text-grafito-600">
                  Revise el resumen de su solicitud antes de realizar el envío oficial.
                </p>
              </div>

              {/* Resumen en 2 columnas */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-3 border-b border-slate-200">
                  <div>
                    <span className="text-grafito-500 uppercase text-[10px] font-bold">
                      Modalidad:
                    </span>
                    <p className="font-semibold text-navy-950">
                      {modalidad === "TESIS"
                        ? "Modalidad de Tesis"
                        : modalidad === "TRABAJO_ACADEMICO"
                          ? "Modalidad de Trabajo Académico"
                          : "Tesis o Artículo en Revista Indexada"}
                    </p>
                  </div>
                  <div>
                    <span className="text-grafito-500 uppercase text-[10px] font-bold">
                      Programa:
                    </span>
                    <p className="font-semibold text-navy-950">{programa}</p>
                  </div>
                </div>

                <div>
                  <span className="text-grafito-500 uppercase text-[10px] font-bold">Título:</span>
                  <p className="font-semibold text-navy-950">{titulo}</p>
                </div>

                <div className="pt-3 border-t border-slate-200">
                  <span className="text-grafito-500 uppercase text-[10px] font-bold">
                    Participante(s):
                  </span>
                  <p className="font-semibold text-navy-950 mt-0.5">
                    1. {p1.nombres} {p1.apellidoPaterno} {p1.apellidoMaterno} (DNI: {p1.dni} ·{" "}
                    {p1.email})
                  </p>
                  {cantidadTesistas === 2 && (
                    <p className="font-semibold text-navy-950 mt-1">
                      2. {p2.nombres} {p2.apellidoPaterno} {p2.apellidoMaterno} (DNI: {p2.dni} ·{" "}
                      {p2.email})
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-200">
                  <span className="text-grafito-500 uppercase text-[10px] font-bold">
                    Documentos listos:
                  </span>
                  <p className="text-grafito-700 font-medium mt-0.5">
                    {Object.keys(archivos).length} archivo(s) digital(es) cargados y validados
                  </p>
                </div>
              </div>

              {/* Declaración Jurada */}
              <label className="flex items-start gap-2.5 rounded-xl border border-navy-200 bg-navy-50/40 p-4 text-xs text-navy-950 cursor-pointer">
                <input
                  checked={declaracionJurada}
                  className="mt-0.5 rounded border-navy-300 text-navy-800 focus:ring-navy-800"
                  onChange={(e) => setDeclaracionJurada(e.target.checked)}
                  type="checkbox"
                />
                <span className="leading-relaxed">
                  Declaro bajo juramento que toda la información consignada y los documentos
                  adjuntos son auténticos y corresponden a mi persona, asumiendo responsabilidad
                  administrativa, civil y penal en caso de falsedad (Ley N° 27444).
                </span>
              </label>

              <div className="flex justify-between pt-4 border-t border-slate-100">
                <Button disabled={enviando} onClick={() => setPaso(3)} variante="contorno">
                  <ArrowLeft size={16} /> Atrás
                </Button>
                <Button
                  disabled={!declaracionJurada || enviando}
                  onClick={() => void handleEnviarSolicitud()}
                  variante="primario"
                >
                  <Send size={16} />{" "}
                  {enviando ? "Transmitiendo solicitud..." : "Confirmar y Enviar Solicitud"}
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </main>
  );
}

/** Valida formato y peso de un archivo del Paso 3 (el servidor vuelve a validar). */
function validarArchivo(file: File, esFoto: boolean): string | null {
  if (esFoto) {
    // Reglamento FIPS (1ra etapa, req. 8): fotografía digitalizada en formato JPG.
    const extensionValida = /\.jpe?g$/i.test(file.name);
    const mimeValido = file.type === "" || file.type === "image/jpeg" || file.type === "image/jpg";
    if (!extensionValida || !mimeValido) return "La fotografía debe estar en formato JPG.";
  } else if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
    return `"${file.name}" no es un PDF. Solo se aceptan archivos PDF.`;
  }
  return errorPesoArchivo(file);
}

function tieneGuia(doc: RequisitoDoc): boolean {
  return Boolean(doc.guiaTexto || doc.guiaEnlaces || doc.guiaCorreo || doc.guiaManual);
}

/** Barra de avance de documentos obligatorios del Paso 3. */
function ProgresoDocumentos({ cargados, total }: { cargados: number; total: number }) {
  const porcentaje = total === 0 ? 100 : Math.round((cargados / total) * 100);
  const completo = cargados === total;
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3">
      <div className="mb-1.5 flex items-center justify-between text-xs">
        <span className="font-semibold text-navy-950">Documentos obligatorios</span>
        <span
          className={`font-mono font-bold ${completo ? "text-verde-inst-700" : "text-grafito-600"}`}
        >
          {cargados} de {total} cargados
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-slate-200">
        <div
          className={`h-full rounded-full transition-all ${completo ? "bg-verde-inst-700" : "bg-navy-800"}`}
          style={{ width: `${porcentaje}%` }}
        />
      </div>
    </div>
  );
}

/** Enlace de descarga directa del formato vigente de Mesa de Partes (ruta pública). */
function EnlaceFormato({ formato, texto }: { formato: FormatoPublicoDTO; texto: string }) {
  return (
    <a
      className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-navy-800 shadow-sm hover:bg-slate-100"
      download={formato.nombreArchivo}
      href={formatoMesaDePartesUrl(formato)}
    >
      <Download size={12} className="text-blue-600" />
      {texto}
    </a>
  );
}

/** Consulta del campo «Correo Institucional UNSA» (Paso 2: Participantes). */
function GuiaCorreoInstitucional() {
  return (
    <>
      <div className="flex items-start gap-1.5">
        <Info size={14} className="mt-0.5 shrink-0 text-navy-800" />
        <span className="leading-relaxed">
          Registre su correo <strong>@unsa.edu.pe</strong>: a él llegarán los avisos del trámite. Su
          cuenta en SITUNSA la activa el área de titulación al revisar su solicitud; no necesita
          crearla.
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 pl-5 text-[11px] font-semibold text-slate-800">
        <Mail size={13} className="text-blue-700" />
        <span>¿Aún no tiene correo institucional o no puede activarlo? Escriba a:</span>
        <a href={`mailto:${CORREO_SOPORTE_UNSA}`} className="underline hover:text-navy-950">
          {CORREO_SOPORTE_UNSA}
        </a>
      </div>
    </>
  );
}

/**
 * Guía de formato, enlaces y soporte de un requisito documental. Si el área
 * publicó el formato en «Gestión de formatos», su descarga reemplaza al
 * enlace externo de Google Docs.
 */
function GuiaDocumento({
  doc,
  formato = null,
}: {
  doc: RequisitoDoc;
  formato?: FormatoPublicoDTO | null;
}) {
  const enlaces = formato
    ? doc.guiaEnlaces?.filter((e) => !e.url.includes("docs.google.com"))
    : doc.guiaEnlaces;
  return (
    <>
      {doc.guiaTexto && (
        <div className="flex items-start gap-1.5">
          <Info size={14} className="mt-0.5 shrink-0 text-navy-800" />
          <span className="leading-relaxed">{doc.guiaTexto}</span>
        </div>
      )}

      {(formato || (enlaces && enlaces.length > 0)) && (
        <div className="flex flex-wrap gap-2 pt-0.5 pl-5">
          {formato && <EnlaceFormato formato={formato} texto="Descargar formato oficial (Word)" />}
          {enlaces?.map((enl) => (
            <a
              key={enl.url}
              href={enl.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-navy-800 shadow-sm hover:bg-slate-100"
            >
              <ExternalLink size={12} className="text-blue-600" />
              {enl.texto}
            </a>
          ))}
        </div>
      )}

      {doc.guiaCorreo && (
        <div className="flex items-center gap-1.5 pl-5 text-[11px] font-semibold text-slate-800">
          <Mail size={13} className="text-blue-700" />
          <span>Solicitar a: </span>
          <a href={`mailto:${doc.guiaCorreo}`} className="underline hover:text-navy-950">
            {doc.guiaCorreo}
          </a>
        </div>
      )}

      {doc.guiaManual && (
        <div className="space-y-1 border-t border-slate-200/60 pt-1.5 pl-5 text-[11px]">
          <p className="font-semibold text-slate-800">{doc.guiaManual.texto}</p>
          <a
            href={doc.guiaManual.enlace.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-bold text-navy-800 underline hover:text-navy-950"
          >
            <ExternalLink size={12} className="text-blue-600" />
            {doc.guiaManual.enlace.texto}
          </a>
          <p className="text-slate-600 italic">{doc.guiaManual.correoSoporte}</p>
        </div>
      )}
    </>
  );
}
