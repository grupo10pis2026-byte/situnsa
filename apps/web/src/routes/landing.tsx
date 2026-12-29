import { LIMITES_SOLICITUD } from "@pis/contracts";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Download,
  ExternalLink,
  GraduationCap,
  KeyRound,
  LogIn,
  Mail,
  Send,
} from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { destinoPorRol, destinoTallerPorRol } from "../api/auth.js";
import { useProgramas } from "../api/catalogos.js";
import { formatoMesaDePartesUrl, useFormatosMesaDePartes } from "../api/formatos.js";
import { useSession } from "../api/session.js";
import { IlustracionArequipa } from "../components/domain/ilustracion-arequipa.js";
import {
  CORREO_SOPORTE_UNSA,
  type Modalidad,
  REQUISITOS_POR_MODALIDAD,
  type RequisitoDoc,
  requisitosFoto,
} from "../components/domain/solicitudes/requisitos.js";
import { Acordeon, AcordeonItem } from "../components/ui/accordion.js";
import { botonClases } from "../components/ui/button.js";
import { ControlSegmentado } from "../components/ui/control-segmentado.js";
import { Tab, TabPanel, Tabs, TabsLista } from "../components/ui/tabs.js";
import { cn } from "../utils/cn.js";
import { nombreEspecialidad } from "../utils/nombre-especialidad.js";
import { TITULO_SITIO } from "../utils/titulo-pagina.js";

const MODALIDADES: ReadonlyArray<{ valor: Modalidad; nombre: string; descripcion: string }> = [
  {
    valor: "TESIS",
    nombre: "Tesis",
    descripcion:
      "Un proyecto de investigación original, con la asesoría de un docente. Se presenta de forma individual o en pareja.",
  },
  {
    valor: "TRABAJO_ACADEMICO",
    nombre: "Trabajo académico",
    descripcion:
      "Para quienes acreditan al menos 2 años de experiencia profesional desde su egreso. Es individual.",
  },
  {
    valor: "ARTICULO",
    nombre: "Artículo en revista",
    descripcion:
      "Para quienes ya publicaron un artículo en una revista indexada en Scopus o Web of Science, con filiación a la UNSA.",
  },
];

const PASOS = [
  {
    titulo: "Envía tu solicitud",
    texto: "Llena el formulario en línea y adjunta tus documentos. No necesitas una cuenta.",
  },
  {
    titulo: "La Secretaría la revisa",
    texto:
      "Recibes el resultado en tu correo institucional. Si hay algo que corregir, te decimos qué.",
  },
  {
    titulo: "Crea tu clave",
    texto: "El mismo correo trae un enlace para crear tu clave y entrar al portal.",
  },
  {
    titulo: "Sigue tu trámite",
    texto: "En «Mi Trámite» ves en qué etapa estás, qué falta y los mensajes del área.",
  },
];

/** Las siete etapas del expediente, con las palabras del manual del tesista. */
const ETAPAS = [
  ["Verificación de documentos", "Decreto de aprobación del plan"],
  ["Borrador de tesis", "Expediente validado"],
  ["Evaluación", "Conformidad de los jurados"],
  ["Sustentación", "Acta de sustentación"],
  ["Validaciones", "Similitud y repositorio"],
  ["Aprobaciones", "Resolución y Consejo Universitario"],
  ["Título", "Emisión y registro en SUNEDU"],
] as const;

const SECCIONES = [
  ["como-funciona", "Cómo funciona"],
  ["requisitos", "Requisitos"],
  ["especialidades", "Especialidades"],
  ["preguntas", "Preguntas"],
] as const;

const enlaceTexto = "font-semibold text-navy-800 underline underline-offset-2 hover:text-navy-950";
const contenedor = "mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8";

/**
 * Página principal: presenta el trámite a quien llega por primera vez y lleva
 * a cada persona a lo que vino a hacer. `onIniciarTramite` la usa la Mesa de
 * Partes para volver al formulario sin perder lo escrito.
 */
export function LandingPage({ onIniciarTramite }: { onIniciarTramite?: () => void }) {
  useEffect(() => {
    document.title = TITULO_SITIO;
  }, []);

  return (
    <div className="min-h-screen bg-white text-grafito-900">
      <Cabecera />
      <main>
        <Portada {...(onIniciarTramite ? { onIniciarTramite } : {})} />
        <Accesos {...(onIniciarTramite ? { onIniciarTramite } : {})} />
        <AccesoTaller />
        <ComoFunciona />
        <Requisitos />
        <Especialidades />
        <Preguntas />
      </main>
      <Pie />
    </div>
  );
}

function Marca({ clara = false }: { clara?: boolean }) {
  return (
    <span className="flex items-center gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-navy-950 text-dorado-500">
        <GraduationCap aria-hidden size={22} />
      </span>
      <span className="leading-tight">
        <span
          className={cn(
            "block text-sm font-bold sm:text-base",
            clara ? "text-white" : "text-navy-950",
          )}
        >
          Segunda Especialidad
        </span>
        <span className={cn("block text-xs", clara ? "text-navy-100" : "text-grafito-600")}>
          FIPS – UNSA
        </span>
      </span>
    </span>
  );
}

function Cabecera() {
  const { sesion } = useSession();
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
      <div className={cn(contenedor, "flex h-16 items-center justify-between gap-4")}>
        <Link to="/">
          <Marca />
        </Link>
        <nav aria-label="Secciones" className="hidden gap-7 lg:flex">
          {SECCIONES.map(([id, texto]) => (
            <a
              className="text-sm font-medium text-grafito-600 hover:text-navy-950"
              href={`#${id}`}
              key={id}
            >
              {texto}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Link
            className={cn(botonClases({ variante: "dorado" }), "hidden sm:inline-flex")}
            to={sesion ? destinoTallerPorRol(sesion.rol) : "/ingreso-taller"}
          >
            Taller de Titulación
          </Link>
          {sesion ? (
            <Link className={botonClases({ variante: "oscuro" })} to={destinoPorRol(sesion.rol)}>
              Ir a mi panel
            </Link>
          ) : (
            <Link className={botonClases({ variante: "contorno" })} to="/login">
              Iniciar sesión
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

function Portada({ onIniciarTramite }: { onIniciarTramite?: () => void }) {
  const claseBoton = cn(
    botonClases({ variante: "dorado", tamano: "lg" }),
    "h-12 px-6 text-base focus-visible:ring-dorado-500",
  );
  return (
    <section className="relative isolate overflow-hidden bg-navy-950 text-white">
      <IlustracionArequipa className="absolute inset-x-0 bottom-0 -z-10 h-60 w-full sm:h-72 lg:h-full" />
      <div
        className={cn(
          contenedor,
          "pt-12 pb-72 sm:pb-84 lg:flex lg:min-h-[38rem] lg:flex-col lg:justify-center lg:pt-14 lg:pb-52",
        )}
      >
        <div className="max-w-xl">
          <h1 className="text-4xl leading-[1.08] font-bold tracking-tight text-balance sm:text-5xl">
            Obtén tu título de Segunda Especialidad
          </h1>
          <p className="mt-5 max-w-lg text-lg leading-relaxed text-navy-100">
            Presenta tu solicitud en línea y sigue cada etapa, desde la inscripción de tu plan hasta
            la emisión del título. Facultad de Ingeniería de Producción y Servicios de la UNSA.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            {onIniciarTramite ? (
              <button className={claseBoton} onClick={onIniciarTramite} type="button">
                Continuar con mi solicitud <ArrowRight aria-hidden size={18} />
              </button>
            ) : (
              <Link className={claseBoton} to="/mesa-de-partes">
                Iniciar solicitud <ArrowRight aria-hidden size={18} />
              </Link>
            )}
            <a
              className="inline-flex h-12 items-center rounded-lg border border-white/40 px-5 font-semibold hover:bg-white/10"
              href="#requisitos"
            >
              Ver requisitos
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Tres motivos por los que alguien llega a la página. */
function Accesos({ onIniciarTramite }: { onIniciarTramite?: () => void }) {
  const accesos: ReadonlyArray<{
    icono: ReactNode;
    titulo: string;
    texto: string;
    a: "/mesa-de-partes" | "/login" | "/restablecer";
  }> = [
    {
      icono: <Send aria-hidden size={20} />,
      titulo: "Quiero empezar mi trámite",
      texto: "Presenta tu solicitud en la Mesa de Partes Virtual.",
      a: "/mesa-de-partes",
    },
    {
      icono: <LogIn aria-hidden size={20} />,
      titulo: "Ya tengo un trámite",
      texto: "Entra para ver tu avance o corregir documentos.",
      a: "/login",
    },
    {
      icono: <KeyRound aria-hidden size={20} />,
      titulo: "Olvidé mi clave",
      texto: "Pide un enlace nuevo para crear o cambiar tu clave.",
      a: "/restablecer",
    },
  ];
  return (
    <section aria-label="Accesos rápidos" className="border-b border-slate-200">
      <div
        className={cn(
          contenedor,
          "grid divide-y divide-slate-200 md:grid-cols-3 md:divide-x md:divide-y-0",
        )}
      >
        {accesos.map((x) => (
          <Link
            className="group flex items-start gap-4 py-6 md:px-6 md:first:pl-0 md:last:pr-0"
            key={x.a}
            onClick={x.a === "/mesa-de-partes" ? onIniciarTramite : undefined}
            to={x.a}
          >
            <span className="mt-0.5 text-guinda-800">{x.icono}</span>
            <span className="flex-1">
              <span className="block font-bold text-navy-950 group-hover:underline">
                {x.titulo}
              </span>
              <span className="mt-1 block text-sm text-grafito-600">{x.texto}</span>
            </span>
            <ArrowRight
              aria-hidden
              className="mt-1 text-slate-400 transition-transform group-hover:translate-x-1"
              size={18}
            />
          </Link>
        ))}
      </div>
    </section>
  );
}

/** Entrada propia del Taller de Titulación: misma cuenta, directo al taller. */
function AccesoTaller() {
  const { sesion } = useSession();
  return (
    <section aria-label="Taller de Titulación" className="border-b border-slate-200 bg-slate-100">
      <div
        className={cn(
          contenedor,
          "flex flex-col gap-5 py-8 md:flex-row md:items-center md:justify-between",
        )}
      >
        <div className="max-w-2xl">
          <h2 className="text-xl font-bold text-navy-950">Taller de Titulación</h2>
          <p className="mt-1.5 leading-relaxed text-grafito-600">
            Para participantes y asesores del taller: sesiones, asistencia, entregas y pagos. Se
            ingresa con la misma cuenta del portal.
          </p>
        </div>
        <Link
          className={cn(botonClases({ variante: "dorado", tamano: "lg" }), "shrink-0")}
          to={sesion ? destinoTallerPorRol(sesion.rol) : "/ingreso-taller"}
        >
          <GraduationCap aria-hidden size={18} />
          {sesion ? "Ir al Taller de Titulación" : "Ingresar al Taller de Titulación"}
        </Link>
      </div>
    </section>
  );
}

function Seccion({
  ancla,
  titulo,
  intro,
  className,
  children,
}: {
  /** Id de la sección, destino de los enlaces de la cabecera. */
  ancla: string;
  titulo: string;
  intro?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={`${ancla}-titulo`}
      className={cn("scroll-mt-16 py-16 lg:py-20", className)}
      id={ancla}
    >
      <div className={contenedor}>
        <h2
          className="text-3xl font-bold tracking-tight text-balance text-navy-950"
          id={`${ancla}-titulo`}
        >
          {titulo}
        </h2>
        {intro && <p className="mt-3 max-w-2xl leading-relaxed text-grafito-600">{intro}</p>}
        <div className="mt-9">{children}</div>
      </div>
    </section>
  );
}

function ComoFunciona() {
  return (
    <Seccion ancla="como-funciona" titulo="Cómo funciona el trámite">
      <ol className="grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
        {PASOS.map((p, i) => (
          <li className="border-t-2 border-guinda-800 pt-4" key={p.titulo}>
            <h3 className="text-lg font-bold text-navy-950">
              {i + 1}. {p.titulo}
            </h3>
            <p className="mt-2 leading-relaxed text-grafito-600">{p.texto}</p>
          </li>
        ))}
      </ol>
      <h3 className="mt-14 text-lg font-bold text-navy-950">
        Las 7 etapas después de aceptada tu solicitud
      </h3>
      <ol className="mt-5 grid overflow-hidden rounded-xl bg-navy-950 text-white sm:grid-cols-2 lg:grid-cols-7">
        {ETAPAS.map(([nombre, resultado], i) => (
          <li
            className={cn(
              "border-white/15 p-4 not-last:border-b lg:not-last:border-r lg:not-last:border-b-0",
              i === ETAPAS.length - 1 && "bg-guinda-800 sm:col-span-2 lg:col-span-1",
            )}
            key={nombre}
          >
            <span className="text-2xl font-bold text-dorado-500">{i + 1}</span>
            <p className="mt-1 text-sm leading-snug font-semibold">{nombre}</p>
            <p className="mt-1.5 text-xs leading-snug text-navy-100">{resultado}</p>
          </li>
        ))}
      </ol>
    </Seccion>
  );
}

function Requisitos() {
  const [modalidad, setModalidad] = useState<Modalidad>("TESIS");
  const [personas, setPersonas] = useState<"1" | "2">("1");
  const cantidad = modalidad !== "TRABAJO_ACADEMICO" && personas === "2" ? 2 : 1;
  const formatos = useFormatosMesaDePartes(cantidad);
  return (
    <Seccion
      className="bg-slate-100"
      ancla="requisitos"
      intro={
        <>
          Elige tu modalidad y reúne estos documentos antes de empezar: el formulario no guarda
          borradores. Van en PDF y la fotografía en JPG, hasta {LIMITES_SOLICITUD.mbPorArchivo} MB
          por archivo y {LIMITES_SOLICITUD.mbPorEnvio} MB en total.
        </>
      }
      titulo="Qué documentos necesitas"
    >
      <Tabs onValueChange={(v) => setModalidad(v as Modalidad)} value={modalidad}>
        <TabsLista>
          {MODALIDADES.map((m) => (
            <Tab key={m.valor} value={m.valor}>
              {m.nombre}
            </Tab>
          ))}
        </TabsLista>
        {MODALIDADES.map((m) => (
          <TabPanel key={m.valor} value={m.valor}>
            <div className="flex flex-wrap items-center justify-between gap-4 py-2">
              <p className="max-w-2xl leading-relaxed">{m.descripcion}</p>
              {m.valor !== "TRABAJO_ACADEMICO" && (
                <ControlSegmentado
                  etiqueta="Cantidad de participantes"
                  onCambio={setPersonas}
                  opciones={[
                    { valor: "1", etiqueta: "Una persona" },
                    { valor: "2", etiqueta: "Dos personas" },
                  ]}
                  valor={personas}
                />
              )}
            </div>
            <ul className="mt-4 divide-y divide-slate-200 rounded-xl bg-white px-5 shadow-card">
              {[...REQUISITOS_POR_MODALIDAD[m.valor], ...requisitosFoto(cantidad)].map((doc) => (
                <Requisito
                  doc={doc}
                  formato={formatos.data?.formatos.find((f) => f.requisito === doc.clave) ?? null}
                  key={doc.clave}
                />
              ))}
            </ul>
          </TabPanel>
        ))}
      </Tabs>
    </Seccion>
  );
}

function Requisito({
  doc,
  formato,
}: {
  doc: RequisitoDoc;
  formato: (Parameters<typeof formatoMesaDePartesUrl>[0] & { nombreArchivo: string }) | null;
}) {
  // El formato que publica el área reemplaza al documento de Google.
  const enlaces = (doc.guiaEnlaces ?? []).filter(
    (e) => !formato || !e.url.includes("docs.google.com"),
  );
  return (
    <li className="flex flex-col gap-3 py-4 md:flex-row md:items-center md:justify-between md:gap-8">
      <div className="max-w-2xl">
        <p className="font-semibold text-navy-950">
          {doc.nombre}
          {!doc.requerido && (
            <span className="ml-2 rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-grafito-600">
              Solo si aplica
            </span>
          )}
        </p>
        {doc.guiaTexto && (
          <p className="mt-1 text-sm leading-relaxed text-grafito-600">
            {doc.guiaTexto.replace(/:$/, ".")}
          </p>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {formato && (
          <a
            className={botonClases({ variante: "contorno" })}
            download={formato.nombreArchivo}
            href={formatoMesaDePartesUrl(formato)}
          >
            <Download aria-hidden size={16} /> Descargar formato
          </a>
        )}
        {enlaces.map((e) => (
          <a
            className={botonClases({ variante: "contorno" })}
            href={e.url}
            key={e.url}
            rel="noopener noreferrer"
            target="_blank"
          >
            <ExternalLink aria-hidden size={16} />
            {e.url.includes("unsapay") ? "Pagar en UNSAPay" : "Abrir formato"}
          </a>
        ))}
      </div>
    </li>
  );
}

/**
 * Programas vigentes según fips.unsa.edu.pe/usefc. Se muestran mientras no
 * responde el catálogo; también son los que leen los buscadores, que no
 * consultan la API (robots.txt).
 */
const PROGRAMAS_VIGENTES = [
  "Energías renovables",
  "Ingeniería de mantenimiento",
  "Ingeniería de producción",
  "Ingeniería de proyectos",
  "Ingeniería de seguridad industrial e higiene ocupacional",
  "Ingeniería de sistemas",
  "Ingeniería en telecomunicaciones",
  "Ingeniería financiera",
  "Ingeniería logística y comercio internacional",
];

function Especialidades() {
  const programas = useProgramas();
  const nombres = programas.data?.length
    ? programas.data
        .map((p) => nombreEspecialidad(p.nombre))
        .sort((a, b) => a.localeCompare(b, "es"))
    : PROGRAMAS_VIGENTES;
  return (
    <Seccion
      ancla="especialidades"
      intro="La Unidad de Segunda Especialidad forma a profesionales titulados en un área específica de la ingeniería y la gestión. Este trámite es para los egresados de sus segundas especialidades."
      titulo="Segundas especialidades"
    >
      <ul className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        {nombres.map((n) => (
          <li className="border-t border-slate-200 py-3 font-medium text-navy-950" key={n}>
            {n}
          </li>
        ))}
      </ul>
      <a
        className={cn(botonClases({ variante: "contorno" }), "mt-6")}
        href="https://fips.unsa.edu.pe/usefc/"
        rel="noopener noreferrer"
        target="_blank"
      >
        <ExternalLink aria-hidden size={16} /> Sitio oficial de la unidad
      </a>
    </Seccion>
  );
}

const PREGUNTAS: ReadonlyArray<{ pregunta: string; respuesta: ReactNode }> = [
  {
    pregunta: "¿Necesito una cuenta para presentar mi solicitud?",
    respuesta:
      "No. Solo necesitas tu DNI, tu correo institucional y tus documentos. La cuenta se crea después, cuando la Secretaría revisa tu solicitud.",
  },
  {
    pregunta: "¿Puedo usar mi correo personal?",
    respuesta: (
      <>
        No, el correo debe terminar en <strong>@unsa.edu.pe</strong> porque ahí llegan todos los
        avisos. Si no lo tienes activo, escribe desde tu correo personal a{" "}
        <a className={enlaceTexto} href={`mailto:${CORREO_SOPORTE_UNSA}`}>
          {CORREO_SOPORTE_UNSA}
        </a>{" "}
        con tu DNI, CUI, apellidos y nombres, o llama al 958 362 273 de lunes a viernes, de 8:00 a
        15:45.
      </>
    ),
  },
  {
    pregunta: "¿Qué pasa si mi solicitud tiene observaciones?",
    respuesta:
      "Te llega un correo con lo que debes corregir y un enlace para crear tu clave. Entra a «Mi Trámite», reemplaza solo los documentos observados y reenvíalos. No hay fecha límite, pero el trámite no avanza hasta que lo hagas.",
  },
  {
    pregunta: "El enlace para crear mi clave venció, ¿qué hago?",
    respuesta: (
      <>
        El enlace sirve una sola vez y dura 72 horas.{" "}
        <Link className={enlaceTexto} to="/restablecer">
          Pide uno nuevo
        </Link>{" "}
        con tu DNI, CUI o correo.
      </>
    ),
  },
  {
    pregunta: "¿Cómo pago el trámite documentario?",
    respuesta: (
      <>
        Son S/ 6.00 y se pagan por UNSAPay con tu correo institucional. El{" "}
        <a
          className={enlaceTexto}
          href="https://fips.unsa.edu.pe/usefc/pagos-unsapay/"
          rel="noopener noreferrer"
          target="_blank"
        >
          manual de pagos
        </a>{" "}
        explica cómo generar tu ticket.
      </>
    ),
  },
];

function Preguntas() {
  return (
    <Seccion className="bg-slate-100" ancla="preguntas" titulo="Preguntas frecuentes">
      <Acordeon abiertos={["0"]}>
        {PREGUNTAS.map((p, i) => (
          <AcordeonItem key={p.pregunta} titulo={p.pregunta} value={String(i)}>
            <p className="max-w-3xl leading-relaxed">{p.respuesta}</p>
          </AcordeonItem>
        ))}
      </Acordeon>
    </Seccion>
  );
}

function Pie() {
  return (
    <footer className="bg-navy-950 text-sm text-navy-100">
      <div className={cn(contenedor, "flex flex-col gap-8 py-10 md:flex-row md:justify-between")}>
        <div>
          <Marca clara />
          <p className="mt-4 max-w-sm leading-relaxed">
            Unidad de Segunda Especialidad. Facultad de Ingeniería de Producción y Servicios,
            Universidad Nacional de San Agustín de Arequipa.
          </p>
        </div>
        <ul className="space-y-2.5">
          <li>
            <Link className="hover:text-white hover:underline" to="/mesa-de-partes">
              Mesa de Partes Virtual
            </Link>
          </li>
          <li>
            <Link className="hover:text-white hover:underline" to="/login">
              Acceso para tesistas, asesores y personal
            </Link>
          </li>
          <li>
            <Link className="hover:text-white hover:underline" to="/ingreso-taller">
              Taller de Titulación
            </Link>
          </li>
          <li>
            <a
              className="inline-flex items-center gap-1.5 hover:text-white hover:underline"
              href={`mailto:${CORREO_SOPORTE_UNSA}`}
            >
              <Mail aria-hidden size={14} /> Soporte de correo institucional
            </a>
          </li>
        </ul>
      </div>
    </footer>
  );
}
