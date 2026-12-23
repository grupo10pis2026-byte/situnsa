/**
 * Preparación de «Insertar datos en documentos»: qué formatos tocan, con qué
 * datos se rellenan y qué se guarda de lo corregido a mano. Lo comparten la
 * generación y la lista de campos de «Editar datos».
 */
import type { DestinoCampo } from "@pis/contracts";
import {
  db,
  jurados,
  juradosExpediente,
  sustentaciones,
  validacionesInstitucionales,
} from "@pis/db";
import {
  construirDatosDocumento,
  DomainError,
  datoDeAutoridad,
  ETIQUETAS_AUTORIDAD,
  ETIQUETAS_NOMBRE,
  type EtapaPlantilla,
  type ExpedienteDocumento,
  esEtiquetaFecha,
  esEtiquetaHora,
  esPorParticipante,
  fail,
  fechaIso,
  fechaLarga,
  formatoAutoridad,
  horaLimpia,
  numeroResolucionDecanal,
  ok,
  type PersonaRegistrada,
  type PlantillaDocumento,
  padronDeExpediente,
  partesFecha,
  plantillasDeModalidad,
  type Result,
  resolverEtiquetasNombre,
} from "@pis/domain";
import { and, eq } from "drizzle-orm";
import { padronDeAutoridades } from "../autoridades/autoridades.repository.js";
import { type DetalleRow, getDetalleById } from "../expedientes/expedientes.repository.js";
import {
  type EtapaExpediente,
  esDeMesaDePartes,
  type FormatoCatalogo,
  nombreElegido,
  tipoFormatoCanonico,
  type Variante,
} from "../formatos/catalogo-formatos.js";
import { catalogoVigente } from "../formatos/formatos.repository.js";

/** Detalle del expediente → datos de etiquetas (separado para pruebas). */
export function expedienteParaDocumentos(
  d: DetalleRow,
  sustentacion: NonNullable<ExpedienteDocumento["sustentacion"]> | null,
  extras: Pick<ExpedienteDocumento, "jurado" | "validaciones" | "padron"> = {},
): ExpedienteDocumento {
  const persona = (p: DetalleRow["participante1"]) =>
    p
      ? {
          nombres: p.nombres,
          apellidoPaterno: p.apellidoPaterno,
          apellidoMaterno: p.apellidoMaterno,
          dni: p.dni,
          cui: p.cui,
          grado: p.grado,
          email: p.email,
          telefono: p.telefono,
          direccion: p.direccion,
          ciudad: p.ciudad,
          nacionalidad: p.nacionalidad,
        }
      : null;
  return {
    codigo: d.codigo,
    titulo: d.titulo,
    programa: d.programa,
    modalidad: d.modalidad,
    participante1: persona(d.participante1),
    participante2: persona(d.participante2),
    asesor: persona(d.asesor),
    datosAdmin: d.datosAdmin,
    sustentacion,
    ...extras,
  };
}

/** Etiquetas del modal que fijarían el N° de oficio circular / decreto. */
const CLAVES_NUMERACION = {
  OFICIO: new Set(["OFICIO", "N° OFICIO", "N°_OFICIO", "NRO_OFICIO"]),
  DECRETO: new Set(["DECRETO", "N° DECRETO", "N°_DECRETO", "NRO_DECRETO"]),
} as const;

/**
 * Con vínculo en el registro de oficios y decretos, el número sale del
 * registro: se descartan los overrides del modal que intenten cambiarlo.
 */
export function descartarOverridesNumeracion(
  overrides: Record<string, string>,
  vinculados: ReadonlySet<string>,
): Record<string, string> {
  if (vinculados.size === 0) return overrides;
  const salida: Record<string, string> = {};
  for (const [k, v] of Object.entries(overrides)) {
    const clave = k.trim().toUpperCase().replace(/\s+/g, " ");
    const bloqueada = (["OFICIO", "DECRETO"] as const).some(
      (t) => vinculados.has(t) && CLAVES_NUMERACION[t].has(clave),
    );
    if (!bloqueada) salida[k] = v;
  }
  return salida;
}

/**
 * Formato a generar: una plantilla del sistema (con texto para el PDF) o un
 * formato agregado por el área (solo DOCX; el PDF sale de convertirlo).
 */
export interface ItemGeneracion {
  readonly tipo: string;
  readonly nombre: string;
  /** Etapa en la que se agrupa y guarda (la vigente en «Gestión de formatos»). */
  readonly etapa: EtapaPlantilla;
  /** Etapa de la plantilla base del repositorio (ubica el archivo DOCX). */
  readonly etapaBase: EtapaPlantilla;
  readonly plantilla: PlantillaDocumento | null;
}

/**
 * Formatos que «Insertar datos en documentos» genera en `etapa` para la
 * variante: plantillas del sistema en su etapa vigente (el área puede
 * moverlas) + formatos agregados por el área a esa etapa. Los formatos que
 * el área eliminó (`archivado`) no se generan. Puro.
 */
export function itemsDeEtapa(
  plantillas: readonly PlantillaDocumento[],
  catalogo: readonly FormatoCatalogo[],
  variante: Variante,
  etapa: EtapaPlantilla,
): ItemGeneracion[] {
  // Mesa de Partes = formatos en blanco del postulante: nunca se generan.
  const propios = catalogo.filter(
    (f): f is FormatoCatalogo & { readonly etapa: EtapaExpediente } =>
      f.variante === variante && !esDeMesaDePartes(f),
  );
  const etapaVigente = new Map(propios.map((f) => [f.tipo, f.etapa]));
  const eliminados = new Set(propios.filter((f) => f.archivado).map((f) => f.tipo));
  // ANEXO_18 y ANEXO_33 pertenecen a E1 aunque compartan plantilla física con tipos de E2.
  const ETAPA_PROPIA = new Set(["ANEXO_18", "ANEXO_33"]);
  const delSistema = plantillas
    .filter((p) =>
      variante === 1
        ? !p.tipo.endsWith("_P1") && !p.tipo.endsWith("_P2")
        : !esPorParticipante(p.tipo),
    )
    .filter((p) => !eliminados.has(tipoFormatoCanonico(p.tipo, variante)))
    .map((p): ItemGeneracion => {
      const canon = tipoFormatoCanonico(p.tipo, variante);
      const etapa = ETAPA_PROPIA.has(p.tipo)
        ? (etapaVigente.get(p.tipo) ?? p.etapa)
        : (etapaVigente.get(canon) ?? p.etapa);
      return {
        tipo: p.tipo,
        nombre: nombreElegido(catalogo, p.tipo, variante) ?? p.nombre,
        etapa,
        etapaBase: p.etapa,
        plantilla: p,
      };
    });
  const agregados = propios
    .filter((f) => f.agregado && !f.archivado)
    .map(
      (f): ItemGeneracion => ({
        tipo: f.tipo,
        nombre: f.nombre,
        etapa: f.etapa,
        etapaBase: f.etapa,
        plantilla: null,
      }),
    );
  return [...delSistema, ...agregados].filter((i) => i.etapa === etapa);
}

/** Estados en que se emite el informe para Secretaría (E6, HU-0045). */
const ESTADOS_E6 = new Set(["EN_APROBACION", "TITULO_EMITIDO"]);

/** Primera URL http(s) del detalle de la validación REPOSITORIO. */
export function urlDeDetalle(detalle: string | null): string | null {
  return /https?:\/\/\S+/i.exec(detalle ?? "")?.[0] ?? null;
}

/** Etiqueta del modal → número que se guarda con las fechas de documentos del expediente. */
const NUMERO_DE_ETIQUETA: Readonly<Record<string, string>> = {
  NUMERO_ACTA: "numeroActa",
  ACTA_NUMERO: "numeroActa",
  NUMERO_DE_ACTA: "numeroActa",
  "N°_DE_ACTA": "numeroActa",
  CONSTANCIA_NUM: "constanciaNum",
  INFORME_SA_NUM: "informeSaNum",
  INFORME_SIMILITUD_NUM: "informeSimilitudNum",
  OFICIO_OTI: "oficioOti",
  OFICIO_UGI: "oficioUgi",
};

/** Etiqueta de fecha → fecha del menú «Fechas de Documentos» donde se guarda. */
const FECHA_DE_ETIQUETA: Readonly<Record<string, string>> = {
  FECHA_DECRETO: "fechaDecreto",
  FECHA_DE_DECRETO: "fechaDecreto",
  FECHA_CIRCULAR: "fechaCircular",
  FECHA_DE_OFICIO_CIRCULAR: "fechaCircular",
  FECHA_OBSERVACION: "fechaObservacion",
  FECHA_DE_OBSERVACIONES: "fechaObservacion",
  FECHA_SOLICITUD: "fechaSolicitud",
  FECHA_DE_SOLICITUD: "fechaSolicitud",
  FECHA_CONFORMIDAD: "fechaConformidad",
  FECHA_DE_CONFORMIDAD: "fechaConformidad",
  FECHA_DICTAMEN: "fechaDictamen",
  FECHA_DE_DICTAMEN: "fechaDictamen",
  FECHA_IMPRESION: "fechaImpresion",
  FECHA_DE_IMPRESION: "fechaImpresion",
  FECHA_PUBLICACION: "fechaPublicacion",
  FECHA_DE_PUBLICACION: "fechaPublicacion",
  FECHA_DE_OBSERVACIONES_02: "fechaObservacionesBorrador",
  FECHA_DE_SIMILITUD: "fechaSimilitud",
  FECHA_INVITACION: "fechaInvitacionPublica",
  FECHA_DE_INVITACION_PUBLICA: "fechaInvitacionPublica",
  FECHA_DE_INVITACIÓN_PÚBLICA: "fechaInvitacionPublica",
  FECHA_OFICIO_OTI: "fechaOficioOti",
  FECHA_OFICIO_UGI: "fechaOficioUgi",
  FECHA_DECANAL: "fechaDecanal",
  FECHA_JURADOS: "fechaNombramientoJurados",
  FECHA_DE_NOMBRAMIENTO_DE_JURADOS: "fechaNombramientoJurados",
};

/** Mapea overrides del modal in-situ a columnas de base de datos de expedientes y usuarios. */
export function extraerCambiosExpedienteYUsuarios(overrides: Record<string, string>): {
  expediente: Record<string, unknown>;
  participante1: Record<string, unknown>;
  participante2: Record<string, unknown>;
  /** Números de documentos (metadata.fechasDocumentos). */
  numeros: Record<string, string>;
  /** Fechas de documentos, en formato ISO (metadata.fechasDocumentos). */
  fechas: Record<string, string>;
} {
  const exp: Record<string, unknown> = {};
  const p1: Record<string, unknown> = {};
  const p2: Record<string, unknown> = {};
  const numeros: Record<string, string> = {};
  const fechas: Record<string, string> = {};

  for (const [rawK, rawV] of Object.entries(overrides)) {
    const k = rawK.trim().toUpperCase().replace(/\s+/g, "_");
    const v = rawV.trim();
    if (!v) continue;

    const numero = NUMERO_DE_ETIQUETA[k];
    if (numero) numeros[numero] = v;
    const fecha = FECHA_DE_ETIQUETA[k];
    if (fecha && fechaIso(v)) fechas[fecha] = fechaIso(v);

    // Expediente - Decretos, Oficios y Recomendación
    if (k === "DECRETO" || k === "N°_DECRETO" || k === "NRO_DECRETO") exp.nroDecreto = v;
    if (k === "OFICIO" || k === "N°_OFICIO" || k === "NRO_OFICIO") exp.nroOficio = v;
    if (k === "RECOMENDACION" || k === "RECOMENDACIÓN") exp.recomendacion = v;

    // Expediente - Autoridades
    if (k === "COASESOR" || k === "CO_ASESOR") exp.coAsesor = formatoAutoridad(v);
    if (k === "ASESOR") exp.asesorNombre = formatoAutoridad(v);
    if (k === "PRESIDENTE") exp.presidente = formatoAutoridad(v);
    if (k === "SECRETARIO") exp.secretario = formatoAutoridad(v);
    if (k === "INTEGRANTE") exp.integrante = formatoAutoridad(v);
    if (k === "PRESIDENTE_ETAPA_02" || k === "PRESIDENTE_E2")
      exp.presidenteE2 = formatoAutoridad(v);
    if (k === "SECRETARIO_ETAPA_02" || k === "SECRETARIO_E2")
      exp.secretarioE2 = formatoAutoridad(v);
    if (k === "VOCAL_ETAPA_02" || k === "VOCAL_E2" || k === "VOCAL")
      exp.vocalE2 = formatoAutoridad(v);
    if (k === "SUPLENTE_ETAPA_02" || k === "SUPLENTE_E2" || k === "SUPLENTE")
      exp.suplenteE2 = formatoAutoridad(v);
    if (k === "DECANAL" || k === "RESOLUCION_DECANAL") exp.decanal = v;

    // Expediente - Sustentación y Fechas
    if (k === "LUGAR_SUSTENTACION" || k === "LUGAR_SUSTENTACIÓN") exp.lugarSustentacion = v;
    if (k === "HORA" || k === "HORAS_DE_LA_SUSTENTACION" || k === "HORA_SUSTENTACION") {
      exp.horaSustentacion = horaLimpia(v) || v;
    }
    if (k === "FECHA_SUSTENTACION" || (k === "FECHA" && !exp.fechaSustentacion)) {
      const iso = fechaIso(v);
      if (iso) exp.fechaSustentacion = iso;
    }
    if (k === "FECHA_APERTURA") {
      const iso = fechaIso(v);
      if (iso) exp.fechaApertura = iso;
    }
    if (k === "FECHA_PRESENTACION" || k === "FECHA_DE_PRESENTACIÓN") {
      const iso = fechaIso(v);
      if (iso) exp.fechaPresentacion = iso;
    }

    // Participante 1
    if (k === "DIRECCION" || k === "DIRECCIÓN" || k === "DIRECCION_1" || k === "DIRECCION_01")
      p1.direccion = v;
    if (k === "TELEFONO" || k === "TELÉFONO" || k === "TELEFONO_1" || k === "TELEFONO_01")
      p1.telefono = v;
    if (k === "CIUDAD" || k === "CIUDAD_1" || k === "CIUDAD_01") p1.ciudad = v;
    if (k === "NACIONALIDAD" || k === "NACIONALIDAD_1" || k === "NACIONALIDAD_01")
      p1.nacionalidad = v;
    if (k === "CUI" || k === "CUI_1" || k === "CUI_01") p1.cui = v;
    if (k === "CORREO" || k === "CORREO_1" || k === "CORREO_01" || k === "EMAIL")
      p1.email = v.toLowerCase();

    // Participante 2
    if (k === "DIRECCION02" || k === "DIRECCION_2" || k === "DIRECCION_02" || k === "DIRECCIÓN02")
      p2.direccion = v;
    if (k === "TELEFONO02" || k === "TELEFONO_2" || k === "TELEFONO_02" || k === "TELÉFONO02")
      p2.telefono = v;
    if (k === "CIUDAD02" || k === "CIUDAD_2" || k === "CIUDAD_02") p2.ciudad = v;
    if (k === "NACIONALIDAD02" || k === "NACIONALIDAD_2" || k === "NACIONALIDAD_02")
      p2.nacionalidad = v;
    if (k === "CUI02" || k === "CUI_2" || k === "CUI_02") p2.cui = v;
    if (k === "CORREO02" || k === "CORREO_2" || k === "CORREO_02" || k === "EMAIL02")
      p2.email = v.toLowerCase();
  }

  return { expediente: exp, participante1: p1, participante2: p2, numeros, fechas };
}

/** En estos formatos <<FECHA>> es la fecha de sustentación. */
function fechaEsDeSustentacion(tipo: string): boolean {
  return tipo.includes("SUSTENTACION") || tipo.includes("SECRETARIA");
}

/**
 * Valor de <<FECHA>> según el formato. Solicitudes y declaraciones juradas se
 * fechan el día en que se emiten aunque el expediente ya tenga sustentación; en
 * las actas de sustentación y secretaría es siempre la de sustentación.
 */
export function fechaDelFormato(
  tipo: string,
  datos: Readonly<Record<string, string>>,
  escritaAMano?: string,
): string {
  const emision = datos.FECHA_EMISION ?? "";
  if (/^(SOLICITUD_INSCRIPCION|ANEXO_17|ANEXO_0[12]_DJ)/.test(tipo)) return escritaAMano || emision;
  if (fechaEsDeSustentacion(tipo)) return datos.FECHA ?? "";
  return datos.FECHA || emision;
}

/** Etiquetas sin sufijo que la copia `_P2` de un anexo individual toma del participante 2. */
const ETIQUETAS_PERSONA = [
  ...ETIQUETAS_NOMBRE,
  "DNI",
  "CUI",
  "CORREO",
  "NACIONALIDAD",
  "DIRECCION",
  "CIUDAD",
  "TELEFONO",
] as const;

const esCopiaParticipante2 = (tipo: string | undefined): boolean => tipo?.endsWith("_P2") ?? false;

const normalizarClave = (clave: string): string => clave.trim().toUpperCase().replace(/\s+/g, " ");

/** Lo escrito en «Editar datos», con las fechas y horas en el formato del documento. */
export function normalizarOverrides(
  overrides: Readonly<Record<string, string>> | undefined,
  anio: string,
): Record<string, string> {
  const salida: Record<string, string> = {};
  for (const [k, v] of Object.entries(overrides ?? {})) {
    if (!v?.trim()) continue;
    const clave = normalizarClave(k);
    if (esEtiquetaFecha(clave)) {
      salida[clave] = fechaLarga(v);
      // «a los 5 días del mes de junio» sigue a la fecha de emisión corregida.
      if (clave === "FECHA_EMISION") Object.assign(salida, partesFecha(v));
    } else if (esEtiquetaHora(clave)) {
      const hora = horaLimpia(v) || v.trim();
      salida[clave] = hora;
      if (clave === "HORA") salida["HORAS DE LA SUSTENTACION"] = hora;
      if (clave === "HORAS DE LA SUSTENTACION") salida.HORA = hora;
    } else {
      salida[clave] = v.trim();
    }
    if (clave === "DECANAL" || clave === "RESOLUCION_DECANAL") {
      salida.RESOLUCION_DECANAL = numeroResolucionDecanal(v, anio);
    }
  }
  return salida;
}

/**
 * Autoridades corregidas por partes (<<NOMBRES PRESIDENTE>>, <<APELLIDOP
 * PRESIDENTE>>…): completa con lo que ya tenía el expediente y arma el nombre
 * entero, que es como se guarda. Si la plantilla no separa los apellidos,
 * <<NOMBRES X>> ya los incluye.
 */
export function autoridadesCompletas(
  overrides: Readonly<Record<string, string>>,
  datosBase: Readonly<Record<string, string>>,
  etiquetas: ReadonlySet<string>,
): Record<string, string> {
  const salida: Record<string, string> = {};
  for (const autoridad of ETIQUETAS_AUTORIDAD) {
    const partes = ["GRADO", "NOMBRES", "APELLIDOP", "APELLIDOM"].map((d) => `${d} ${autoridad}`);
    const [grado, nombres, paterno, materno] = partes as [string, string, string, string];
    if (overrides[autoridad] || !partes.some((p) => overrides[p])) continue;
    const separa = [paterno, materno].some((p) => etiquetas.has(p) || overrides[p]);
    const usadas = separa || !overrides[nombres] ? partes : [grado, nombres];
    const valores = usadas.map((p): [string, string] => [p, overrides[p] ?? datosBase[p] ?? ""]);
    if (separa) Object.assign(salida, Object.fromEntries(valores));
    salida[autoridad] = valores
      .map(([, v]) => v.trim())
      .filter(Boolean)
      .join(" ");
  }
  return salida;
}

/**
 * Datos con los que se rellena un formato, por etiqueta. `overrides` = lo
 * escrito a mano, ya normalizado; `tipoPedido` = formato que se está editando.
 */
export function datosDelFormato(
  tipo: string,
  etiquetas: readonly string[],
  datosBase: Readonly<Record<string, string>>,
  padron: readonly PersonaRegistrada[],
  overrides: Readonly<Record<string, string>> = {},
  tipoPedido?: string,
): Record<string, string> {
  const datos: Record<string, string> = { ...datosBase, ...overrides };
  if (esCopiaParticipante2(tipo)) {
    // La copia del participante 2 nunca toma datos del 1: si falta uno, queda pendiente.
    for (const e of ETIQUETAS_PERSONA) {
      const escrita = tipoPedido === tipo ? overrides[e] : undefined;
      if ((ETIQUETAS_NOMBRE as readonly string[]).includes(e) && !datos.NOMBRES02) continue;
      datos[e] = escrita ?? datos[`${e}02`] ?? "";
    }
  }
  datos.FECHA = fechaDelFormato(tipo, datos, overrides.FECHA);
  return resolverEtiquetasNombre(datos, etiquetas, new Set(Object.keys(overrides)), padron);
}

export interface ContextoGuardado {
  /** Formato que se está editando. */
  readonly tipo?: string | undefined;
  /** Solo un administrador cambia los datos personales de los participantes. */
  readonly esAdmin?: boolean | undefined;
  /** Oficio o decreto vinculados al registro: su número y su fecha salen de allí. */
  readonly vinculados: ReadonlySet<string>;
}

/**
 * Qué parte de lo escrito en «Editar datos» se guarda en el expediente. El
 * resto solo cambia el documento que se genera.
 */
export function cambiosAGuardar(
  overrides: Readonly<Record<string, string>>,
  contexto: ContextoGuardado,
): ReturnType<typeof extraerCambiosExpedienteYUsuarios> {
  const { tipo, esAdmin, vinculados } = contexto;
  const propios = Object.entries(overrides)
    .map(([k, v]): [string, string] => [normalizarClave(k), v])
    // <<FECHA>> solo es la de sustentación en las actas; en los demás, la del documento.
    .filter(([k]) => k !== "FECHA" || !tipo || fechaEsDeSustentacion(tipo))
    .map(([k, v]): [string, string] =>
      esCopiaParticipante2(tipo) && (ETIQUETAS_PERSONA as readonly string[]).includes(k)
        ? [`${k}02`, v]
        : [k, v],
    );
  const cambios = extraerCambiosExpedienteYUsuarios(
    descartarOverridesNumeracion(Object.fromEntries(propios), vinculados),
  );
  if (vinculados.has("OFICIO")) delete cambios.fechas.fechaCircular;
  if (vinculados.has("DECRETO")) delete cambios.fechas.fechaDecreto;
  return esAdmin ? cambios : { ...cambios, participante1: {}, participante2: {} };
}

/** Dónde queda lo que se escriba en una etiqueta desde «Editar datos». */
export function destinoDeEtiqueta(
  clave: string,
  contexto: ContextoGuardado & {
    /** Con sustentación programada, la hora y el lugar salen de ella. */
    readonly sustentacionProgramada: boolean;
  },
): DestinoCampo {
  const vinculada = Object.keys(
    descartarOverridesNumeracion({ [clave]: "1" }, contexto.vinculados),
  );
  if (vinculada.length === 0) return "BLOQUEADO";
  if (contexto.sustentacionProgramada && /^(HORA|LUGAR)/.test(clave)) return "DOCUMENTO";
  const cambios = cambiosAGuardar(
    // Una fecha sirve de muestra para cualquier etiqueta: solo importa si se guarda.
    { [datoDeAutoridad(clave)?.autoridad ?? clave]: "2026-01-01" },
    contexto,
  );
  return Object.values(cambios).some((c) => Object.keys(c).length > 0) ? "EXPEDIENTE" : "DOCUMENTO";
}

export interface GeneracionPreparada {
  readonly detalle: DetalleRow;
  readonly numTesistas: 1 | 2;
  readonly datosBase: Record<string, string>;
  readonly padron: PersonaRegistrada[];
  readonly sustentacionProgramada: boolean;
  readonly items: ItemGeneracion[];
}

/** Lee el expediente y elige los formatos de la etapa (o solo `tipo`) que se generan. */
export async function prepararGeneracion(
  expedienteId: string,
  etapa: EtapaPlantilla,
  ahora: Date,
  tipo?: string,
): Promise<Result<GeneracionPreparada, DomainError>> {
  const detalle = await getDetalleById(db, expedienteId, ahora);
  if (!detalle) return fail(new DomainError("NO_ENCONTRADO", "Expediente no encontrado"));
  if (detalle.estado === "ANULADO") {
    return fail(new DomainError("TRANSICION_INVALIDA", "El expediente está anulado"));
  }
  if (etapa === "E6" && !ESTADOS_E6.has(detalle.estado)) {
    return fail(
      new DomainError(
        "TRANSICION_INVALIDA",
        `El informe para Secretaría se emite con el expediente en aprobación institucional (actual: ${detalle.estado})`,
      ),
    );
  }
  const sust = await db
    .select({
      fecha: sustentaciones.fecha,
      hora: sustentaciones.hora,
      lugar: sustentaciones.lugar,
      actaVeredicto: sustentaciones.actaVeredicto,
    })
    .from(sustentaciones)
    .where(eq(sustentaciones.expedienteId, expedienteId))
    .limit(1);
  const designados = await db
    .select({
      rol: juradosExpediente.rol,
      grado: jurados.grado,
      nombres: jurados.nombres,
      apellidos: jurados.apellidos,
    })
    .from(juradosExpediente)
    .innerJoin(jurados, eq(jurados.id, juradosExpediente.juradoId))
    .where(
      and(
        eq(juradosExpediente.expedienteId, expedienteId),
        eq(juradosExpediente.instancia, "JURADO"),
      ),
    );
  const vals = await db
    .select({
      instancia: validacionesInstitucionales.instancia,
      porcentaje: validacionesInstitucionales.porcentaje,
      detalle: validacionesInstitucionales.detalle,
    })
    .from(validacionesInstitucionales)
    .where(eq(validacionesInstitucionales.expedienteId, expedienteId));
  const oti = vals.find((v) => v.instancia === "OTI_SIMILITUD");
  const repositorio = vals.find((v) => v.instancia === "REPOSITORIO");
  const expediente = expedienteParaDocumentos(detalle, sust[0] ?? null, {
    padron: await padronDeAutoridades(db),
    jurado: designados.map((j) => ({
      rol: j.rol,
      nombre: [j.grado, j.nombres, j.apellidos].filter(Boolean).join(" "),
    })),
    validaciones: {
      similitud: oti?.porcentaje ?? null,
      urlRepositorio: urlDeDetalle(repositorio?.detalle ?? null),
    },
  });
  const numTesistas: Variante = detalle.participante2 ? 2 : 1;
  const catalogo = await catalogoVigente(undefined, { incluirArchivados: true });
  const itemsEtapa = itemsDeEtapa(
    plantillasDeModalidad(detalle.modalidad),
    catalogo,
    numTesistas,
    etapa,
  );

  const items = tipo
    ? itemsEtapa.filter((p) =>
        numTesistas === 2 && esPorParticipante(tipo)
          ? p.tipo.startsWith(`${tipo}_P`)
          : p.tipo === tipo,
      )
    : itemsEtapa;

  if (items.length === 0) {
    const canon = tipoFormatoCanonico(tipo ?? "", numTesistas);
    if (catalogo.some((f) => f.archivado && f.tipo === canon && f.variante === numTesistas)) {
      return fail(
        new DomainError(
          "NO_ENCONTRADO",
          "Este formato se eliminó en «Formatos»: el documento ya generado se conserva, pero para cambiarlo hay que restaurar el formato.",
        ),
      );
    }
    return fail(
      new DomainError(
        "NO_ENCONTRADO",
        `No se encontraron plantillas para la etapa ${etapa}${tipo ? ` y tipo ${tipo}` : ""}`,
      ),
    );
  }
  return ok({
    detalle,
    numTesistas,
    datosBase: construirDatosDocumento(expediente, ahora),
    padron: padronDeExpediente(expediente),
    sustentacionProgramada: sust.length > 0,
    items,
  });
}
