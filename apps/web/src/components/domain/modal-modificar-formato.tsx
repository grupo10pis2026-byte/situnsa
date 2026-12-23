import {
  esEtiquetaFecha,
  esEtiquetaHora,
  horaLimpia,
} from "@pis/domain/dist/documentos/etiquetas.js";
import { AlertCircle, CheckCircle2, RefreshCw, RotateCcw } from "lucide-react";
import { useMemo, useState } from "react";
import { useCamposDocumento, useGenerarDocumentos } from "../../api/expedientes.js";
import { cn } from "../../utils/cn.js";
import { Button } from "../ui/button.js";
import { Dialogo } from "../ui/dialog.js";
import { controlClase } from "../ui/field.js";
import { InputFechaLatina } from "../ui/input-fecha-latina.js";
import { useToast } from "../ui/toast.js";
import {
  agruparCampos,
  type CampoEditable,
  cambiosDeCampos,
  esFechaIncompleta,
} from "./campos-formato.js";

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  expedienteId: string;
  etapa: "E1" | "E2" | "E6";
  formato: {
    tipo: string;
    nombre: string;
    version: number;
    pendientes: string[];
  } | null;
}

const VEREDICTOS = [
  "APROBADO POR UNANIMIDAD",
  "APROBADO POR MAYORÍA",
  "APROBADO CON FELICITACIÓN PÚBLICA",
  "DESAPROBADO",
];

/** Textos que necesitan más de una línea. */
function esLargo({ clave, valor }: CampoEditable): boolean {
  return /RECOMENDACION|^TESIS|^TITULO/.test(clave) || valor.length > 60 || valor.includes("\n");
}

/** Control de un campo según su etiqueta: fecha, hora, veredicto, texto largo o corto. */
function ControlCampo({
  campo,
  nombre,
  valor,
  onCambio,
}: {
  campo: CampoEditable;
  nombre: string;
  valor: string;
  onCambio: (valor: string) => void;
}) {
  const id = `campo-${campo.clave}`;
  if (campo.destino === "BLOQUEADO") {
    return (
      <input
        aria-label={nombre}
        className={cn(controlClase, "h-9 w-full text-xs")}
        disabled
        id={id}
        value={valor}
      />
    );
  }
  if (esEtiquetaFecha(campo.clave)) {
    return <InputFechaLatina ariaLabel={nombre} id={id} onChange={onCambio} value={valor} />;
  }
  if (esEtiquetaHora(campo.clave)) {
    return (
      <input
        aria-label={nombre}
        className={cn(controlClase, "h-9 w-36 bg-white")}
        id={id}
        onChange={(e) => onCambio(e.target.value)}
        type="time"
        value={horaLimpia(valor)}
      />
    );
  }
  if (esLargo(campo)) {
    return (
      <textarea
        aria-label={nombre}
        className={cn(controlClase, "min-h-[56px] w-full bg-white py-1.5 text-xs")}
        id={id}
        onChange={(e) => onCambio(e.target.value)}
        rows={2}
        value={valor}
      />
    );
  }
  const texto = (
    <input
      aria-label={nombre}
      className={cn(controlClase, "h-9 w-full bg-white text-xs")}
      id={id}
      onChange={(e) => onCambio(e.target.value)}
      value={valor}
    />
  );
  if (campo.clave !== "VEREDICTO" && campo.clave !== "VERREDICTO") return texto;
  return (
    <div className="space-y-1.5">
      <select
        aria-label={`${nombre}: opciones`}
        className={cn(controlClase, "h-9 w-full bg-white text-xs")}
        onChange={(e) => e.target.value && onCambio(e.target.value)}
        value={VEREDICTOS.includes(valor) ? valor : ""}
      >
        <option value="">Otro (escríbalo abajo)</option>
        {VEREDICTOS.map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </select>
      {texto}
    </div>
  );
}

/** Un campo con su nombre, su etiqueta y su estado (pendiente o modificado). */
function CampoFormato({
  campo,
  grupo,
  escrito,
  modificado,
  onCambio,
  onRestaurar,
}: {
  campo: CampoEditable;
  grupo: string;
  escrito: string | undefined;
  modificado: boolean;
  onCambio: (valor: string) => void;
  onRestaurar: () => void;
}) {
  const vaciado = escrito !== undefined && !escrito.trim() && Boolean(campo.valor);
  return (
    <div
      className={cn(
        "space-y-1.5 rounded-lg border p-3 transition",
        modificado
          ? "border-sky-300 bg-sky-50/30"
          : campo.pendiente
            ? "border-amber-300 bg-amber-50/40"
            : "border-slate-200 bg-slate-50/50 hover:bg-slate-50",
        (esLargo(campo) || campo.clave.startsWith("VER")) && "sm:col-span-2",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <label className="text-xs font-bold text-navy-900" htmlFor={`campo-${campo.clave}`}>
          {campo.rotulo}
          <span className="block font-mono text-[10px] font-normal text-slate-500">
            {campo.clave}
          </span>
        </label>
        <div className="flex shrink-0 items-center gap-1.5">
          {campo.pendiente && !modificado && (
            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
              Pendiente
            </span>
          )}
          {modificado && (
            <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-800">
              Modificado
            </span>
          )}
          {escrito !== undefined && (
            <button
              aria-label={`Restablecer ${campo.rotulo}, ${grupo}`}
              className="text-slate-500 hover:text-slate-700"
              onClick={onRestaurar}
              title="Volver al valor actual"
              type="button"
            >
              <RotateCcw size={13} />
            </button>
          )}
        </div>
      </div>
      <ControlCampo
        campo={campo}
        nombre={`${campo.rotulo}, ${grupo}`}
        onCambio={onCambio}
        valor={escrito ?? campo.valor}
      />
      {vaciado && (
        <p className="text-[11px] text-slate-600">Si lo deja vacío, se conserva el dato actual.</p>
      )}
      {campo.destino === "DOCUMENTO" && (
        <p className="text-[11px] text-slate-500">Solo cambia en este documento</p>
      )}
      {campo.destino === "BLOQUEADO" && (
        <p className="text-[11px] text-slate-500">
          Sale del registro de oficios y decretos: se cambia allí.
        </p>
      )}
    </div>
  );
}

/**
 * «Editar datos» de un formato: muestra todas las etiquetas de su plantilla
 * vigente con el valor actual, también las que ya están completas, y regenera el
 * documento con lo corregido.
 */
export function ModalModificarFormato({ abierto, onCerrar, expedienteId, etapa, formato }: Props) {
  const avisar = useToast();
  const generar = useGenerarDocumentos(expedienteId);
  const consulta = useCamposDocumento(expedienteId, etapa, abierto ? formato?.tipo : undefined);
  /** Lo escrito por el usuario: { ETIQUETA: texto }. */
  const [escritos, setEscritos] = useState<Record<string, string>>({});

  const tipo = formato?.tipo ?? "";
  const campos = consulta.data?.campos;
  const grupos = useMemo(() => agruparCampos(tipo, campos ?? []), [tipo, campos]);
  const cambios = useMemo(() => cambiosDeCampos(campos ?? [], escritos), [campos, escritos]);

  if (!formato) return null;

  function cerrar(): void {
    setEscritos({});
    onCerrar();
  }

  function restaurar(clave: string): void {
    setEscritos((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => k !== clave)));
  }

  async function onGuardar(): Promise<void> {
    if (!formato) return;
    const incompleta = grupos
      .flatMap((g) => g.campos)
      .find((c) => esFechaIncompleta(c.clave, escritos[c.clave] ?? ""));
    if (incompleta) {
      avisar(`Complete «${incompleta.rotulo}» con día, mes y año (DD/MM/AAAA)`, "error");
      return;
    }
    try {
      await generar.mutateAsync({
        etapa,
        tipo: formato.tipo,
        overrides: Object.keys(cambios).length > 0 ? cambios : undefined,
      });
      avisar(`${formato.nombre} actualizado a v${formato.version + 1} en el expediente`, "ok");
      cerrar();
    } catch (e) {
      avisar(e instanceof Error ? e.message : "Error al regenerar documento", "error");
    }
  }

  const cantidad = Object.keys(cambios).length;
  const pendientes = campos?.filter((c) => c.pendiente).length ?? 0;

  return (
    <Dialogo
      abierto={abierto}
      ancho="max-w-3xl"
      descripcion={`Cambie lo que necesite, también lo que ya está completo. Se generará una nueva versión (v${formato.version + 1}).`}
      onAbierto={(v) => {
        if (!v) cerrar();
      }}
      titulo={`Editar datos: ${formato.nombre}`}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {!campos ? null : pendientes === 0 ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">
              <CheckCircle2 size={13} />
              Completo (v{formato.version})
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
              <AlertCircle size={13} />
              {pendientes} campo(s) pendiente(s)
            </span>
          )}
          {Object.keys(escritos).length > 0 && (
            <button
              className="cursor-pointer text-xs font-semibold text-sky-700 underline hover:text-sky-950"
              onClick={() => setEscritos({})}
              type="button"
            >
              Deshacer todos los cambios
            </button>
          )}
        </div>

        {consulta.isPending && (
          <p className="py-8 text-center text-sm text-slate-600">Cargando los datos del formato…</p>
        )}
        {consulta.isError && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
            <span>{consulta.error.message}</span>
            <Button
              onClick={() => void consulta.refetch()}
              tamano="sm"
              type="button"
              variante="contorno"
            >
              Reintentar
            </Button>
          </div>
        )}
        {campos?.length === 0 && (
          <p className="py-8 text-center text-sm text-slate-600">
            Este formato no tiene etiquetas: no hay datos que cambiar.
          </p>
        )}

        {campos?.some((c) => c.destino === "DOCUMENTO") && (
          <p className="text-xs text-slate-600">
            Los campos con «Solo cambia en este documento» no modifican el expediente: la próxima
            vez que genere el formato saldrán de nuevo con el dato del expediente.
          </p>
        )}

        {grupos.map((g) => (
          <fieldset className="space-y-2" key={g.titulo}>
            <legend className="text-sm font-bold text-navy-950">{g.titulo}</legend>
            {g.nota && <p className="text-xs text-slate-600">{g.nota}</p>}
            <div className="grid gap-2 sm:grid-cols-2">
              {g.campos.map((c) => (
                <CampoFormato
                  campo={c}
                  escrito={escritos[c.clave]}
                  grupo={g.titulo}
                  key={c.clave}
                  modificado={c.clave in cambios}
                  onCambio={(v) => setEscritos((prev) => ({ ...prev, [c.clave]: v }))}
                  onRestaurar={() => restaurar(c.clave)}
                />
              ))}
            </div>
          </fieldset>
        ))}

        <div className="sticky bottom-0 flex items-center justify-end gap-2 border-t border-slate-200 bg-white pt-3">
          <Button onClick={cerrar} tamano="sm" type="button" variante="contorno">
            Cancelar
          </Button>
          <Button
            disabled={generar.isPending || !campos}
            onClick={() => void onGuardar()}
            tamano="sm"
            type="button"
            variante="primario"
          >
            <RefreshCw className={generar.isPending ? "animate-spin" : ""} size={14} />
            {generar.isPending
              ? "Generando documento…"
              : cantidad > 0
                ? `Guardar y generar (${cantidad} ${cantidad === 1 ? "cambio" : "cambios"} · v${formato.version + 1})`
                : `Generar de nuevo (v${formato.version + 1})`}
          </Button>
        </div>
      </div>
    </Dialogo>
  );
}
