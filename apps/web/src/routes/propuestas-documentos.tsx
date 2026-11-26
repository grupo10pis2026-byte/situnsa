/**
 * /propuestas/documentos — comparación de presentaciones de los documentos del
 * expediente (tarjetas actuales, filas y tabla compacta) con datos de ejemplo,
 * para revisarlas con el cliente. No consulta la API ni modifica nada.
 */

import { Columns3, FileBadge, ListTodo, UserCheck } from "lucide-react";
import { type ReactNode, useState } from "react";
import {
  type AccionesDocumento,
  type AvisoDocumento,
  type ClaveAccionDocumento,
  type DocumentoVista,
  type ModoVistaDocumentos,
  NOMBRES_LISTADO_OFICIAL,
  type PermisosDocumento,
} from "../components/domain/documentos/documento-reglas.js";
import {
  DocumentoFila,
  DocumentoFilaTabla,
  DocumentoTarjeta,
  ENCABEZADOS_TABLA_DOCUMENTOS,
  ListaFilasDocumentos,
} from "../components/domain/documentos/documento-vistas.js";
import { OPCIONES_VISTA_DOCUMENTOS } from "../components/domain/documentos/lista-documentos.js";
import {
  ItemPanelDocumento,
  ListaPanelDocumentos,
  PanelDocumentos,
} from "../components/domain/documentos/panel-documentos.js";
import {
  VistaPorAtender,
  VistaTablero,
} from "../components/domain/documentos/vistas-exploratorias.js";
import { AppShell } from "../components/layout/app-shell.js";
import { Card, CardEncabezado } from "../components/ui/card.js";
import { ControlSegmentado, type OpcionSegmentada } from "../components/ui/control-segmentado.js";
import { PageHeader } from "../components/ui/page-header.js";
import { TablaCompacta } from "../components/ui/tabla-compacta.js";
import { useToast } from "../components/ui/toast.js";

// ── Datos de ejemplo ──────────────────────────────────────────────────────

const SIN_PERMISOS: PermisosDocumento = {
  ver: false,
  editar: false,
  cargar: false,
  cargaBloqueada: false,
  observaciones: false,
  visar: false,
  detalle: false,
  descargar: false,
};

const PERMISOS_PERSONAL: PermisosDocumento = {
  ...SIN_PERMISOS,
  cargar: true,
  observaciones: true,
  descargar: true,
};

interface Ejemplo {
  tipo: string;
  nombre: string;
  estado: string;
  version?: number;
  versionFormato?: number;
  firma?: boolean;
  aviso?: AvisoDocumento;
  observacionesPendientes?: number;
  permisos: Partial<PermisosDocumento>;
  /** Muestra el código técnico en el subtítulo (solo personal). */
  conCodigo?: boolean;
}

function vista(e: Ejemplo, base: PermisosDocumento): DocumentoVista {
  const oficial = NOMBRES_LISTADO_OFICIAL[e.tipo] ?? e.tipo;
  const version = e.versionFormato ?? e.version ?? null;
  return {
    tipo: e.tipo,
    nombre: e.nombre,
    subtitulo: [oficial, e.conCodigo ? e.tipo : null, version !== null ? `v${version}` : null]
      .filter(Boolean)
      .join(" · "),
    estado: e.estado,
    version: e.version ?? null,
    versionFormato: e.versionFormato ?? null,
    firma: e.firma ?? false,
    aviso: e.aviso ?? null,
    observacionesPendientes: e.observacionesPendientes ?? 0,
    etiquetaEtapa: null,
    error: null,
    permisos: { ...base, ...e.permisos },
    ocupado: { subiendo: false, visando: false, analizando: false },
  };
}

const CONFORME: AvisoDocumento = { tono: "exito", texto: "Todo conforme: sin datos faltantes" };
const FIRMAR: AvisoDocumento = {
  tono: "info",
  texto: "Descarga el formato, fírmalo y súbelo con Adjuntar.",
};

/** Ejemplo 1: la Secretaría revisa la Etapa 01 de un expediente en curso. */
const SECRETARIA_E1 = {
  requisitos: [
    {
      tipo: "SOLICITUD_INSCRIPCION",
      nombre: "Solicitud de inscripción",
      estado: "APROBADO",
      version: 2,
      firma: true,
      aviso: CONFORME,
      permisos: { ver: true },
    },
    {
      tipo: "ACEPTACION_ASESORIA",
      nombre: "Aceptación de asesoría",
      estado: "CARGADO",
      version: 1,
      firma: true,
      aviso: CONFORME,
      permisos: { ver: true, visar: true },
    },
    {
      tipo: "PLAN_ESTRUCTURADO",
      nombre: "Plan de tesis",
      estado: "OBSERVADO",
      version: 3,
      aviso: { tono: "peligro", texto: "2 observaciones por corregir" },
      observacionesPendientes: 2,
      permisos: { ver: true, visar: true, detalle: true },
    },
    {
      tipo: "DJ_CONFIDENCIALIDAD",
      nombre: "DJ de confidencialidad",
      estado: "PENDIENTE",
      firma: true,
      aviso: FIRMAR,
      permisos: {},
    },
  ],
  institucionales: [
    {
      tipo: "CARATULA_PLAN",
      nombre: "Carátula del plan",
      estado: "PENDIENTE",
      versionFormato: 1,
      aviso: {
        tono: "aviso",
        texto: "3 campos por completar",
        detalle: ["Fecha de aprobación", "N.° de decreto", "Asesor (grado)"],
      },
      permisos: { ver: true, editar: true, detalle: true },
    },
    {
      tipo: "DECRETO_APROBACION",
      nombre: "Decreto de aprobación",
      estado: "PENDIENTE",
      versionFormato: 1,
      aviso: CONFORME,
      permisos: { ver: true, editar: true },
    },
    {
      tipo: "OFICIO_CIRCULAR",
      nombre: "Oficio circular de terna",
      estado: "PENDIENTE",
      permisos: { editar: true },
    },
    {
      tipo: "ETIQUETAS",
      nombre: "Etiquetas de plan y empastado",
      estado: "APROBADO",
      versionFormato: 2,
      aviso: CONFORME,
      permisos: { ver: true, editar: true },
    },
  ],
} satisfies Record<string, Ejemplo[]>;

/** Ejemplo 2: el tesista ve su Etapa 02 con una observación por corregir. */
const TESISTA_E2 = {
  requisitos: [
    {
      tipo: "ANEXO_27",
      nombre: "Solicitud de titulación (Anexo 27)",
      estado: "OBSERVADO",
      version: 1,
      firma: true,
      aviso: { tono: "peligro", texto: "1 observación por corregir" },
      observacionesPendientes: 1,
      permisos: { ver: true, cargar: true, observaciones: true },
    },
    {
      tipo: "ANEXO_01_DJ",
      nombre: "Autorización de publicación (Anexo 1)",
      estado: "PENDIENTE",
      firma: true,
      aviso: FIRMAR,
      permisos: { cargar: true },
    },
    {
      tipo: "ANEXO_02_DJ",
      nombre: "DJ de no antecedentes (Anexo 2)",
      estado: "CARGADO",
      version: 1,
      firma: true,
      aviso: CONFORME,
      permisos: { ver: true, cargar: true },
    },
    {
      tipo: "ANEXO_32_VERACIDAD",
      nombre: "DJ de autenticidad (Anexo 32)",
      estado: "PENDIENTE",
      firma: true,
      permisos: { cargaBloqueada: true },
    },
    {
      tipo: "AUTORIZACION_PUBLICACION",
      nombre: "Autorización de publicación de tesis",
      estado: "APROBADO",
      version: 1,
      aviso: CONFORME,
      permisos: { ver: true },
    },
  ],
} satisfies Record<string, Ejemplo[]>;

// ── Página ────────────────────────────────────────────────────────────────

const ACCION_EJEMPLO: Record<ClaveAccionDocumento, string> = {
  ver: "Ver",
  editar: "Editar datos",
  adjuntar: "Adjuntar",
  observaciones: "Observaciones",
  visar: "Dar V°B°",
  detalle: "Ver campos pendientes",
  descargar: "Descargar",
};

type Avisar = ReturnType<typeof useToast>;

function accionesEjemplo(avisar: Avisar, nombre: string): AccionesDocumento {
  const accion = (k: ClaveAccionDocumento) => () =>
    avisar(`Ejemplo: «${ACCION_EJEMPLO[k]}» en ${nombre} (sin efecto)`, "aviso");
  return {
    ver: accion("ver"),
    editar: accion("editar"),
    adjuntar: accion("adjuntar"),
    observaciones: accion("observaciones"),
    visar: accion("visar"),
    detalle: accion("detalle"),
    descargar: accion("descargar"),
  };
}

function ItemEjemplo({ modo, v }: { modo: ModoVistaDocumentos; v: DocumentoVista }) {
  const acciones = accionesEjemplo(useToast(), v.nombre);
  if (modo === "panel") return <ItemPanelDocumento acciones={acciones} vista={v} />;
  const Vista =
    modo === "tabla" ? DocumentoFilaTabla : modo === "filas" ? DocumentoFila : DocumentoTarjeta;
  return <Vista acciones={acciones} vista={v} />;
}

function Lista({ modo, docs }: { modo: ModoVistaDocumentos; docs: DocumentoVista[] }) {
  const items = docs.map((v) => <ItemEjemplo key={v.tipo} modo={modo} v={v} />);
  if (modo === "tabla") {
    return <TablaCompacta encabezados={ENCABEZADOS_TABLA_DOCUMENTOS}>{items}</TablaCompacta>;
  }
  if (modo === "filas") return <ListaFilasDocumentos>{items}</ListaFilasDocumentos>;
  if (modo === "panel") return <ListaPanelDocumentos>{items}</ListaPanelDocumentos>;
  return <div className="grid grid-cols-1 gap-3 md:grid-cols-2">{items}</div>;
}

function Seccion({
  icono,
  titulo,
  descripcion,
  modo,
  docs,
}: {
  icono: ReactNode;
  titulo: string;
  descripcion: string;
  modo: ModoVistaDocumentos;
  docs: DocumentoVista[];
}) {
  const completos = docs.filter((d) => d.estado === "APROBADO").length;
  return (
    <section className="space-y-2.5">
      <div className="border-b border-slate-200/80 pb-2">
        <h3 className="flex items-center gap-2 text-sm font-bold text-navy-950">
          {icono}
          {titulo} ({completos}/{docs.length})
        </h3>
        {/* En filas y tabla la explicación sobra: el estado de cada documento la reemplaza. */}
        {modo === "tarjetas" && <p className="text-xs text-grafito-600">{descripcion}</p>}
      </div>
      <Lista docs={docs} modo={modo} />
    </section>
  );
}

/** Las 4 vistas propuestas + 2 exploratorias que por ahora solo viven aquí. */
type ModoEjemplo = ModoVistaDocumentos | "atender" | "tablero";

const OPCIONES_EJEMPLO: ReadonlyArray<OpcionSegmentada<ModoEjemplo>> = [
  ...OPCIONES_VISTA_DOCUMENTOS,
  { valor: "atender", etiqueta: "Por atender", icono: <ListTodo size={13} /> },
  { valor: "tablero", etiqueta: "Tablero", icono: <Columns3 size={13} /> },
];

function Caso({
  titulo,
  contexto,
  secciones,
}: {
  titulo: string;
  contexto: string;
  secciones: Array<{
    icono: ReactNode;
    titulo: string;
    descripcion: string;
    docs: DocumentoVista[];
  }>;
}) {
  const [modo, setModo] = useState<ModoEjemplo>("filas");
  const avisar = useToast();
  const todos = secciones.flatMap((s) =>
    s.docs.map((vista) => ({ vista, acciones: accionesEjemplo(avisar, vista.nombre) })),
  );
  const total = secciones.reduce((n, s) => n + s.docs.length, 0);
  const completos = secciones.reduce(
    (n, s) => n + s.docs.filter((d) => d.estado === "APROBADO").length,
    0,
  );
  return (
    <Card>
      <CardEncabezado
        accion={
          <ControlSegmentado
            etiqueta="Vista de ejemplo"
            onCambio={setModo}
            opciones={OPCIONES_EJEMPLO}
            valor={modo}
          />
        }
        descripcion={`${contexto} · ${completos}/${total} documentos aprobados`}
        titulo={titulo}
      />
      <div className="space-y-5 p-4 md:p-5">
        {modo === "atender" ? (
          <VistaPorAtender items={todos} />
        ) : modo === "tablero" ? (
          <VistaTablero items={todos} />
        ) : (
          <PanelDocumentos activo={modo === "panel"}>
            {secciones.map((s) => (
              <Seccion key={s.titulo} modo={modo} {...s} />
            ))}
          </PanelDocumentos>
        )}
      </div>
    </Card>
  );
}

export function PropuestasDocumentosPage() {
  const personal = (e: Ejemplo) => vista({ ...e, conCodigo: true }, PERMISOS_PERSONAL);
  const tesista = (e: Ejemplo) => vista(e, SIN_PERMISOS);
  return (
    <AppShell activo="/propuestas/documentos">
      <div className="space-y-5">
        <PageHeader
          descripcion="Seis formas de mostrar los documentos de una etapa con los mismos datos de ejemplo: cuatro propuestas y dos exploratorias de lectura fácil (Por atender y Tablero). Cambie de vista en cada caso para comparar. Las acciones no tienen efecto."
          migas={[{ etiqueta: "Inicio", href: "/admin" }, { etiqueta: "Propuestas de diseño" }]}
          titulo="Propuesta: documentos del expediente"
        />
        <Card className="p-4 text-xs text-grafito-700 md:px-5">
          <p className="mb-1.5 font-bold text-navy-950">Qué cambia en cada propuesta</p>
          <ul className="list-disc space-y-0.5 pl-4">
            <li>Una línea por documento: nombre, estado y lo que falta, sin cuadros de aviso.</li>
            <li>
              Avisos abreviados («2 obs.», «3 campos»); el detalle aparece al pasar el cursor o al
              hacer clic.
            </li>
            <li>
              Una sola acción visible (la siguiente que toca hacer); las demás en el menú «⋯».
            </li>
            <li>Nombre oficial y código técnico en el tooltip del nombre, no en un subtítulo.</li>
            <li>
              Panel: la lista solo dice qué falta; al elegir un documento, a la derecha aparecen su
              detalle y todas sus acciones.
            </li>
            <li>
              Por atender: agrupa por lo que hay que hacer y lo dice en una frase («Corrige 2
              observaciones y vuelve a subirlo»), sin estados técnicos.
            </li>
            <li>Tablero: columnas por estado para ver el avance de la etapa de un vistazo.</li>
          </ul>
        </Card>
        <Caso
          contexto="Vista de la Secretaría · Etapa 01, plan en revisión"
          secciones={[
            {
              icono: <UserCheck className="text-navy-700" size={16} />,
              titulo: "Requisitos cargados por el postulante",
              descripcion:
                "Documentos de autoría, declaraciones juradas y requisitos que el tesista entrega formalmente.",
              docs: SECRETARIA_E1.requisitos.map(personal),
            },
            {
              icono: <FileBadge className="text-dorado-600" size={16} />,
              titulo: "Formatos institucionales emitidos por la facultad",
              descripcion:
                "Actas, decretos y oficios oficiales generados con las plantillas oficiales de la facultad.",
              docs: SECRETARIA_E1.institucionales.map(personal),
            },
          ]}
          titulo="Ejemplo 1 · Secretaría revisando un expediente"
        />
        <Caso
          contexto="Vista del tesista · Etapa 02, con una observación por corregir"
          secciones={[
            {
              icono: <UserCheck className="text-navy-700" size={16} />,
              titulo: "Documentos a presentar por el alumno",
              descripcion:
                "Archivos de tu autoría, solicitudes y declaraciones juradas que debes firmar y adjuntar en PDF.",
              docs: TESISTA_E2.requisitos.map(tesista),
            },
          ]}
          titulo="Ejemplo 2 · Tesista con observaciones"
        />
      </div>
    </AppShell>
  );
}
