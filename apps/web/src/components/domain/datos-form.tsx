import type { ActualizarDatosInput, ExpedienteDetalleDTO } from "@pis/contracts";
import { horaLimpia } from "@pis/domain/dist/documentos/etiquetas.js";
import {
  ETIQUETAS_MODALIDAD,
  ETIQUETAS_MODALIDAD_FINAL,
  modalidadAEtiqueta,
} from "@pis/domain/dist/expediente/modalidades.js";
import { Link } from "@tanstack/react-router";
import { ClipboardList, ExternalLink, FileSignature, FileText, Info, Users } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useProgramas } from "../../api/catalogos.js";
import { type GuardadoEstado, useActualizarDatos } from "../../api/expedientes.js";
import { cn } from "../../utils/cn.js";
import { controlClase, Field, ReadonlyField } from "../ui/field.js";
import { FormSection } from "../ui/form-section.js";
import { InputFechaLatina } from "../ui/input-fecha-latina.js";
import { Select } from "../ui/select.js";
import { NumeracionExpediente } from "./numeracion-expediente.js";
import { SelectorAutoridad, type TipoAutoridad } from "./selector-autoridad.js";

type Clave = keyof ActualizarDatosInput;

interface DefCampo {
  clave: Clave | null;
  label: string;
  /** doble: el campo ocupa 2 columnas (títulos de tesis). */
  ancho?: "doble";
  control:
    | "texto"
    | "email"
    | "fecha"
    | "hora"
    | "area"
    | "modalidad"
    | "modalidad-final"
    | "programas"
    | "select-presidente"
    | "select-asesor"
    | "select-secretario"
    | "select-coasesor"
    | "select-suplente";
  lectura?: string;
}

/** Controles que eligen una autoridad: modal con buscador (no combobox). */
const AUTORIDAD_DE_CONTROL: Partial<
  Record<DefCampo["control"], { tipo: TipoAutoridad; opcional: boolean }>
> = {
  "select-presidente": { tipo: "PRESIDENTE", opcional: false },
  "select-asesor": { tipo: "ASESOR", opcional: false },
  "select-secretario": { tipo: "SECRETARIO", opcional: false },
  "select-coasesor": { tipo: "CO_ASESOR", opcional: true },
  "select-suplente": { tipo: "TODOS", opcional: true },
};

function Campo({
  def,
  value,
  onChange,
}: {
  def: DefCampo;
  value: string;
  onChange?: ((v: string) => void) | undefined;
}) {
  const ro = def.clave === null;
  const controlId = useId();
  const envoltura = def.ancho === "doble" ? "sm:col-span-2" : undefined;
  // Solo lectura → apariencia de dato (no de input): corrige la confusión lectura/edición.
  if (ro) {
    return (
      <ReadonlyField
        {...(envoltura ? { className: envoltura } : {})}
        etiqueta={def.label}
        valor={value || "—"}
      />
    );
  }
  return (
    <Field
      {...(envoltura ? { className: envoltura } : {})}
      etiqueta={def.label}
      htmlFor={controlId}
    >
      {def.control === "area" ? (
        <textarea
          id={controlId}
          className={cn(controlClase, "min-h-9 py-2")}
          rows={2}
          value={value}
          onChange={onChange ? (e) => onChange(e.target.value) : undefined}
        />
      ) : AUTORIDAD_DE_CONTROL[def.control] ? (
        <SelectorAutoridad
          id={controlId}
          label={def.label}
          tipo={AUTORIDAD_DE_CONTROL[def.control]?.tipo ?? "TODOS"}
          opcional={AUTORIDAD_DE_CONTROL[def.control]?.opcional ?? false}
          value={value}
          onChange={onChange}
        />
      ) : def.control === "modalidad" ? (
        <Select ariaLabel={def.label} value={value} onChange={onChange}>
          {ETIQUETAS_MODALIDAD.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </Select>
      ) : def.control === "modalidad-final" ? (
        <Select ariaLabel={def.label} value={value} onChange={onChange}>
          <option value="">—</option>
          {ETIQUETAS_MODALIDAD_FINAL.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </Select>
      ) : def.control === "programas" ? (
        <ProgramasSelect label={def.label} value={value} onChange={onChange} />
      ) : def.control === "fecha" ? (
        <InputFechaLatina id={controlId} value={value} onChange={onChange} ariaLabel={def.label} />
      ) : (
        <div>
          <input
            id={controlId}
            className={cn(controlClase, "h-9")}
            type={def.control === "hora" ? "time" : def.control === "email" ? "email" : "text"}
            value={def.control === "hora" ? horaLimpia(value) : value}
            onChange={onChange ? (e) => onChange(e.target.value) : undefined}
          />
          {def.control === "hora" && value ? (
            <p className="mt-1 text-[11px] font-medium text-navy-800">
              ⏰ Formato 24h: <span className="font-semibold">{horaLimpia(value)} hrs</span>
            </p>
          ) : null}
        </div>
      )}
    </Field>
  );
}

/**
 * Datos personales de un participante. Solo un administrador los edita (la API
 * lo exige); el resto del personal los ve como dato. Orden del formulario legacy.
 */
function datosPersona(n: 1 | 2, editable: boolean): DefCampo[] {
  const p = `participante${n}` as const;
  const suf = n === 2 ? " 02" : "";
  const campo = (
    clave: Clave,
    label: string,
    lectura: string,
    control: DefCampo["control"] = "texto",
  ): DefCampo =>
    editable
      ? { clave, label: label + suf, control }
      : { clave: null, label: label + suf, control, lectura };
  const nombre: DefCampo[] = editable
    ? [
        campo(`${p}Nombres`, "NOMBRES", ""),
        campo(`${p}ApellidoPaterno`, "APELLIDO PATERNO", ""),
        campo(`${p}ApellidoMaterno`, "APELLIDO MATERNO", ""),
      ]
    : [{ clave: null, label: `NOMBRES${suf}`, control: "texto", lectura: `p${n}nombre` }];
  const programaYTesis: DefCampo[] =
    n === 1
      ? [
          { clave: "programa", label: "PROGRAMAS", control: "programas" },
          { clave: "titulo", label: "TESIS", control: "area", ancho: "doble" },
        ]
      : [{ clave: null, label: "PROGRAMAS 02", control: "texto", lectura: "programa02" }];
  return [
    ...nombre,
    ...programaYTesis,
    campo(`${p}Dni`, "DNI", `p${n}dni`),
    {
      clave: n === 1 ? "modalidad" : "modalidad02",
      label: `MODALIDAD${suf}`,
      control: "modalidad",
    },
    campo(`${p}Email`, "CORREO", `p${n}email`, "email"),
    campo(`${p}Cui`, "CUI", `p${n}cui`),
    campo(`${p}Nacionalidad`, "NACIONALIDAD", `p${n}nacionalidad`),
    campo(`${p}Ciudad`, "CIUDAD", `p${n}ciudad`),
    campo(`${p}Telefono`, "TELÉFONO", `p${n}telefono`),
    campo(`${p}Direccion`, "DIRECCIÓN", `p${n}direccion`),
  ];
}

/** DNI: solo se envía completo (8 dígitos); la API también lo valida. */
const DNI_VALIDO = /^\d{8}$/;

/** N° DE OFICIO Y N° DE DECRETO (Valores únicos para cada expediente). */
const NUMERACION_EXPEDIENTE: DefCampo[] = [
  { clave: "nroOficio", label: "N° OFICIO", control: "texto" },
  { clave: "nroDecreto", label: "N° DECRETO", control: "texto" },
];

/** ETAPA 01 · DATOS DE DOCUMENTOS (terna y fechas). */
const DATOS_DOCUMENTOS: DefCampo[] = [
  { clave: "presidente", label: "PRESIDENTE", control: "select-presidente" },
  { clave: "asesorNombre", label: "ASESOR", control: "select-asesor" },
  { clave: "secretario", label: "SECRETARIO", control: "select-secretario" },
  { clave: "coAsesor", label: "CO ASESOR", control: "select-coasesor" },
  { clave: "fechaApertura", label: "FECHA APERTURA", control: "fecha" },
  { clave: "fechaPresentacion", label: "FECHA PRESENTACIÓN", control: "fecha" },
];

const ETAPA_02: DefCampo[] = [
  { clave: "integrante", label: "INTEGRANTE", control: "texto" },
  { clave: "presidenteE2", label: "PRESIDENTE ETAPA 02", control: "select-presidente" },
  { clave: "secretarioE2", label: "SECRETARIO ETAPA 02", control: "select-secretario" },
  { clave: "vocalE2", label: "VOCAL ETAPA 02", control: "select-suplente" },
  { clave: "suplenteE2", label: "SUPLENTE ETAPA 02", control: "select-suplente" },
  { clave: "decanal", label: "DECANAL", control: "texto" },
  { clave: "fechaSustentacion", label: "FECHA", control: "fecha" },
  { clave: "horaSustentacion", label: "HORA", control: "hora" },
  { clave: "lugarSustentacion", label: "LUGAR SUSTENTACIÓN", control: "texto" },
  { clave: "modalidadFinal", label: "MODALIDAD FINAL", control: "modalidad-final" },
];

/** N° que asigna cada oficina a sus documentos (solo el número: el resto va en el formato). */
const NUMEROS_DOCUMENTOS: DefCampo[] = [
  { clave: "numeroActa", label: "N° ACTA DE SUSTENTACIÓN", control: "texto" },
  { clave: "oficioOti", label: "N° OFICIO A OTI (SIMILITUD)", control: "texto" },
  { clave: "informeSimilitudNum", label: "N° INFORME DE SIMILITUD", control: "texto" },
  { clave: "oficioUgi", label: "N° OFICIO A UGI (REPOSITORIO)", control: "texto" },
  { clave: "constanciaNum", label: "N° CONSTANCIA INTERNA", control: "texto" },
  { clave: "informeSaNum", label: "N° INFORME DE SECRETARÍA ACADÉMICA", control: "texto" },
];

/** Programas desde el catálogo real (RN-L14, HU-0069), cache de sesión. */
function ProgramasSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange?: ((v: string) => void) | undefined;
}) {
  const programas = useProgramas();
  const items = programas.data ?? [];
  return (
    <Select ariaLabel={label} value={value} onChange={onChange}>
      <option value="Seleccione">Seleccione</option>
      {items.map((p) => (
        <option key={p.codigo} value={p.nombre}>
          {p.nombre}
        </option>
      ))}
      {!programas.isPending &&
        !items.some((p) => p.nombre === value) &&
        value !== "Seleccione" &&
        value !== "" && <option value={value}>{value} (no vigente)</option>}
    </Select>
  );
}

/**
 * Pestaña Datos §6 con la estructura legacy exacta:
 * grupo 1 → una card ETAPA 01; grupo 2 → DATOS PERSONALES + DATOS DE DOCUMENTOS.
 * Autoguardado 650ms con los estados del legacy (activarAutoguardadoAdminV4).
 */
export function DatosForm({
  detalle,
  setEstado,
  onConflicto,
}: {
  detalle: ExpedienteDetalleDTO;
  setEstado: (e: GuardadoEstado) => void;
  onConflicto: (msg: string) => void;
}) {
  const grupo2 = detalle.participante2 !== null;
  const editaPersonales = detalle.puedeEditarDatosPersonales === true;
  const persona1 = datosPersona(1, editaPersonales);
  const persona2 = datosPersona(2, editaPersonales);
  const [valores, setValores] = useState<Record<string, string>>(() => extraer(detalle));
  const tokenRef = useRef(detalle.updatedAt);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mutate = useActualizarDatos(detalle.id);

  useEffect(() => {
    setValores(extraer(detalle));
    tokenRef.current = detalle.updatedAt;
  }, [detalle]);

  function lectura(key: string): string {
    const p1 = detalle.participante1;
    const p2 = detalle.participante2;
    switch (key) {
      case "p1nombre":
        return `${p1?.nombres ?? ""} ${p1?.apellidos ?? ""}`.trim() || "—";
      case "p1dni":
        return p1?.dni ?? "—";
      case "p1email":
        return p1?.email ?? "—";
      case "p1cui":
        return p1?.cui ?? "—";
      case "p1nacionalidad":
        return p1?.nacionalidad ?? "—";
      case "p1ciudad":
        return p1?.ciudad ?? "—";
      case "p1telefono":
        return p1?.telefono ?? "—";
      case "p1direccion":
        return p1?.direccion ?? "—";
      case "p2nombre":
        return p2 ? `${p2.nombres} ${p2.apellidos}`.trim() : "—";
      case "p2dni":
        return p2?.dni ?? "—";
      case "p2email":
        return p2?.email ?? "—";
      case "p2cui":
        return p2?.cui ?? "—";
      case "p2nacionalidad":
        return p2?.nacionalidad ?? "—";
      case "p2ciudad":
        return p2?.ciudad ?? "—";
      case "p2telefono":
        return p2?.telefono ?? "—";
      case "p2direccion":
        return p2?.direccion ?? "—";
      case "programa02":
        return detalle.programa;
      default:
        return "";
    }
  }

  function editar(clave: Clave, v: string): void {
    setValores((prev) => ({ ...prev, [clave]: v }));
    if (timer.current) clearTimeout(timer.current);
    setEstado("editando");
    if (clave.endsWith("Dni") && !DNI_VALIDO.test(v.trim())) return;
    timer.current = setTimeout(() => {
      setEstado("guardando");
      mutate.mutate({ [clave]: v, expectedUpdatedAt: tokenRef.current } as ActualizarDatosInput, {
        onSuccess: (data) => {
          tokenRef.current = data.updatedAt;
          setEstado("guardado");
        },
        onError: (e) => {
          if ((e as Error & { conflicto?: boolean }).conflicto) {
            setEstado("conflicto");
            onConflicto(e.message);
          } else {
            setEstado("error");
          }
        },
      });
    }, 650);
  }

  function campos(campos: DefCampo[]) {
    return campos.map((c) => (
      <Campo
        def={c}
        key={c.label}
        value={c.clave === null ? lectura(c.lectura ?? "") : (valores[c.clave] ?? "")}
        onChange={c.clave === null ? undefined : (v) => editar(c.clave as Clave, v)}
      />
    ));
  }

  const subtitulo = "mb-1 text-xs font-bold tracking-wider text-grafito-600 uppercase";

  return (
    <div className="space-y-4">
      {/* Sección única para N° de Oficio y N° de Decreto antes de Etapa 01 */}
      <FormSection
        icono={<FileSignature size={16} />}
        titulo="N° DE OFICIO Y N° DE DECRETO"
        ayuda="Valores únicos para este expediente, aplicables a todas sus etapas. Salen del registro de oficios y decretos."
        gridClassName="grid grid-cols-1 gap-4 p-3 max-w-3xl sm:grid-cols-2 md:p-4"
      >
        <NumeracionExpediente expedienteId={detalle.id} manual={campos(NUMERACION_EXPEDIENTE)} />
      </FormSection>

      {!grupo2 && (
        <FormSection
          icono={<Users size={16} />}
          titulo="ETAPA 01"
          ayuda="Datos del participante y de los documentos de la terna."
        >
          <AvisoDatosPersonales editable={editaPersonales} />
          {campos(persona1)}
          <h3 className={cn(subtitulo, "col-span-full mt-2 border-t border-slate-200/70 pt-4")}>
            DATOS DE DOCUMENTOS
          </h3>
          {campos(DATOS_DOCUMENTOS)}
        </FormSection>
      )}
      {grupo2 && (
        <>
          <FormSection
            icono={<Users size={16} />}
            titulo="ETAPA 01 · DATOS PERSONALES"
            ayuda="Dos participantes: complete los datos de cada uno."
          >
            <AvisoDatosPersonales editable={editaPersonales} />
            <h3 className={cn(subtitulo, "col-span-full")}>PARTICIPANTE 01</h3>
            {campos(persona1)}
            <h3 className={cn(subtitulo, "col-span-full mt-2 border-t border-slate-200/70 pt-4")}>
              PARTICIPANTE 02
            </h3>
            {campos(persona2)}
          </FormSection>
          <FormSection
            icono={<FileText size={16} />}
            titulo="ETAPA 01 · DATOS DE DOCUMENTOS"
            ayuda="Terna y fechas de apertura y presentación."
          >
            {campos(DATOS_DOCUMENTOS)}
          </FormSection>
        </>
      )}
      <FormSection
        icono={<ClipboardList size={16} />}
        titulo="ETAPA 02"
        ayuda="Jurado, sustentación, modalidad final y números de sus documentos."
      >
        {campos(ETAPA_02)}
        <h3 className={cn(subtitulo, "col-span-full mt-2 border-t border-slate-200/70 pt-4")}>
          NÚMEROS DE DOCUMENTOS
        </h3>
        {campos(NUMEROS_DOCUMENTOS)}
      </FormSection>
    </div>
  );
}

/** Aviso sobre quién modifica los datos personales (se mantiene el enlace a Gestión de Tesistas). */
function AvisoDatosPersonales({ editable }: { editable: boolean }) {
  return (
    <div className="col-span-full rounded-lg bg-blue-50/80 border border-blue-200/80 p-3 text-xs text-blue-900 flex items-center justify-between">
      <span className="flex items-center gap-1.5 font-medium">
        <Info size={15} className="text-blue-700 shrink-0" />
        {editable
          ? "Como administrador puedes modificar los datos personales; el cambio también se ve en Gestión de Tesistas."
          : "Los datos personales del tesista solo los modifica un administrador."}
      </span>
      <Link
        to="/tesistas"
        className="inline-flex items-center gap-1 font-semibold text-blue-800 hover:text-blue-950 underline shrink-0"
      >
        Gestión de Tesistas <ExternalLink size={12} />
      </Link>
    </div>
  );
}

function extraer(d: ExpedienteDetalleDTO): Record<string, string> {
  const p1 = d.participante1;
  const p2 = d.participante2;
  const admin = d.datosAdmin as unknown as Record<string, string | null>;
  const get = (v: string | null | undefined): string => v ?? "";
  return {
    programa: d.programa,
    titulo: d.titulo,
    modalidad: modalidadAEtiqueta(d.modalidad),
    modalidad02: get(admin.modalidad02) || modalidadAEtiqueta(d.modalidad),
    // La misma que se imprime: los registros antiguos la tienen en `modalidadVirtual`.
    modalidadFinal: get(admin.modalidadFinal) || get(admin.modalidadVirtual),
    asesorNombre:
      get(admin.asesorNombre) || (d.asesor ? `${d.asesor.nombres} ${d.asesor.apellidos}` : ""),
    participante1Nombres: get(p1?.nombres),
    participante1ApellidoPaterno: get(p1?.apellidoPaterno),
    participante1ApellidoMaterno: get(p1?.apellidoMaterno),
    participante1Dni: get(p1?.dni),
    participante1Email: get(p1?.email),
    participante1Cui: get(p1?.cui),
    participante1Nacionalidad: get(p1?.nacionalidad),
    participante1Ciudad: get(p1?.ciudad),
    participante1Telefono: get(p1?.telefono),
    participante1Direccion: get(p1?.direccion),
    participante2Nombres: get(p2?.nombres),
    participante2ApellidoPaterno: get(p2?.apellidoPaterno),
    participante2ApellidoMaterno: get(p2?.apellidoMaterno),
    participante2Dni: get(p2?.dni),
    participante2Email: get(p2?.email),
    participante2Cui: get(p2?.cui),
    participante2Nacionalidad: get(p2?.nacionalidad),
    participante2Ciudad: get(p2?.ciudad),
    participante2Telefono: get(p2?.telefono),
    participante2Direccion: get(p2?.direccion),
    ...Object.fromEntries(Object.entries(admin).map(([k, v]) => [k, get(v)])),
  };
}
