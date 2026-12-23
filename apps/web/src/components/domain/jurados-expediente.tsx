/**
 * Secciones propias de la terna (E1, revisión del plan) y del jurado
 * dictaminador (E3, sorteo), separadas del cierre del trámite.
 * Solo lectura para tesista/asesor; acciones solo staff (la API revalida).
 */
import { Dices, Scale, Users } from "lucide-react";
import { useState } from "react";
import {
  type JuradoCierre,
  useCierre,
  useDesignarJurado,
  useDictaminar,
} from "../../api/seguimiento.js";
import { useSession } from "../../api/session.js";
import { cn } from "../../utils/cn.js";
import { Acordeon, AcordeonItem } from "../ui/accordion.js";
import { Button } from "../ui/button.js";
import { Card, CardEncabezado } from "../ui/card.js";
import { DataTable } from "../ui/data-table.js";
import { EmptyState } from "../ui/empty-state.js";
import { controlClase } from "../ui/field.js";
import { Select } from "../ui/select.js";
import { StatusBadge } from "../ui/status-badge.js";
import { useToast } from "../ui/toast.js";
import { DialogoSorteoJurado, HistorialSorteos, type ModoSorteo } from "./sorteo-jurado.js";

type Instancia = "TERNA" | "JURADO";

/** E1: se designa la terna (el API revalida con el estado efectivo). */
const ESTADOS_TERNA = new Set(["REGISTRADO", "EN_PLAN", "OBSERVADO"]);
/** E2–E4: se sortea o reemplaza el jurado. */
const ESTADOS_JURADO = new Set([
  "PLAN_APROBADO",
  "EN_BORRADOR",
  "EN_DICTAMEN",
  "APTO_SUSTENTACION",
  "OBSERVADO",
]);

function useEsStaff(): boolean {
  const { sesion } = useSession();
  return !!sesion && ["ADMIN_FIPS", "SECRETARIA", "DECANO"].includes(sesion.rol);
}

/** Miembros con su dictamen; el staff registra Favorable/Observado (registro delegado). */
function TablaMiembros({
  expedienteId,
  miembros,
  cargando,
  vacio,
  esStaff,
  onReemplazar,
}: {
  expedienteId: string;
  miembros: JuradoCierre[];
  cargando: boolean;
  vacio: string;
  esStaff: boolean;
  onReemplazar?: (m: JuradoCierre) => void;
}) {
  const avisar = useToast();
  const dictaminar = useDictaminar(expedienteId);
  const [comentario, setComentario] = useState<Record<string, string>>({});

  async function onDictaminar(vinculoId: string, dictamen: "FAVORABLE" | "OBSERVADO") {
    const c = dictamen === "OBSERVADO" ? (comentario[vinculoId] ?? "").trim() : undefined;
    if (dictamen === "OBSERVADO" && !c) {
      avisar("Para observar escribe el motivo", "aviso");
      return;
    }
    try {
      await dictaminar.mutateAsync({ vinculoId, dictamen, ...(c ? { comentario: c } : {}) });
      avisar(dictamen === "FAVORABLE" ? "Dictamen favorable registrado" : "Observación registrada");
    } catch (e) {
      avisar(e instanceof Error ? e.message : "No se pudo registrar el dictamen", "error");
    }
  }

  return (
    <DataTable
      cargando={cargando}
      vacio={vacio}
      columnas={[
        {
          encabezado: "Miembro",
          celda: (x) => (
            <span>
              <span className="font-medium text-navy-950">{x.nombres}</span>
              <span className="block text-xs tabular-nums text-grafito-600">
                {x.grado ? `${x.grado} · ` : ""}DNI {x.dni}
              </span>
            </span>
          ),
        },
        {
          encabezado: "Rol",
          celda: (x) => <span className="text-xs font-semibold uppercase">{x.rol}</span>,
        },
        {
          encabezado: "Dictamen",
          celda: (x) => (
            <span>
              <StatusBadge estado={x.dictamen} compacto />
              {x.comentario && (
                <span className="mt-1 block max-w-56 text-xs text-grafito-600">{x.comentario}</span>
              )}
            </span>
          ),
        },
        ...(esStaff
          ? [
              {
                encabezado: "",
                clase: "text-right",
                celda: (x: JuradoCierre & { id: string }) =>
                  x.dictamen === "FAVORABLE" ? null : (
                    <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      <Button
                        tamano="xs"
                        variante="exito"
                        disabled={dictaminar.isPending}
                        onClick={() => void onDictaminar(x.id, "FAVORABLE")}
                        type="button"
                      >
                        Favorable
                      </Button>
                      <input
                        aria-label={`Motivo de observación para ${x.nombres}`}
                        className={cn(controlClase, "h-7 w-36 text-xs")}
                        placeholder="Motivo si observa…"
                        value={comentario[x.id] ?? ""}
                        onChange={(e) => setComentario((p) => ({ ...p, [x.id]: e.target.value }))}
                      />
                      <Button
                        tamano="xs"
                        variante="contorno"
                        disabled={dictaminar.isPending}
                        onClick={() => void onDictaminar(x.id, "OBSERVADO")}
                        type="button"
                      >
                        Observar
                      </Button>
                      {onReemplazar && x.dictamen === "PENDIENTE" && (
                        <Button
                          tamano="xs"
                          variante="fantasma"
                          onClick={() => onReemplazar(x)}
                          type="button"
                          title="Sortear un reemplazo para este miembro"
                        >
                          <Dices size={13} />
                          Reemplazar
                        </Button>
                      )}
                    </span>
                  ),
              },
            ]
          : []),
      ]}
      filas={miembros}
    />
  );
}

/** Designación manual de un miembro en la instancia indicada. */
function FormDesignar({ expedienteId, instancia }: { expedienteId: string; instancia: Instancia }) {
  const avisar = useToast();
  const designar = useDesignarJurado(expedienteId);
  const vacio = {
    dni: "",
    nombres: "",
    apellidoPaterno: "",
    apellidoMaterno: "",
    grado: "",
    rol: "PRESIDENTE",
  };
  const [f, setF] = useState(vacio);

  async function onDesignar(): Promise<void> {
    if (
      !/^\d{8}$/.test(f.dni) ||
      f.nombres.trim().length < 2 ||
      f.apellidoPaterno.trim().length < 2
    ) {
      avisar("Completa DNI (8 dígitos), nombres y apellido paterno", "aviso");
      return;
    }
    try {
      await designar.mutateAsync({
        dni: f.dni,
        nombres: f.nombres.trim(),
        apellidoPaterno: f.apellidoPaterno.trim(),
        apellidoMaterno: f.apellidoMaterno.trim(),
        ...(f.grado.trim() ? { grado: f.grado.trim() } : {}),
        rol: f.rol,
        instancia,
      });
      setF(vacio);
      avisar("Miembro designado");
    } catch (e) {
      avisar(e instanceof Error ? e.message : "No se pudo designar", "error");
    }
  }

  return (
    <div className="grid grid-cols-2 gap-2 md:grid-cols-[110px_1fr_1fr_1fr_80px_140px_auto]">
      <input
        aria-label="DNI"
        className={cn(controlClase, "h-9")}
        placeholder="DNI"
        maxLength={8}
        value={f.dni}
        onChange={(e) => setF({ ...f, dni: e.target.value.replace(/\D/g, "") })}
      />
      <input
        aria-label="Nombres"
        className={cn(controlClase, "h-9")}
        placeholder="Nombres"
        value={f.nombres}
        onChange={(e) => setF({ ...f, nombres: e.target.value })}
      />
      <input
        aria-label="Apellido paterno"
        className={cn(controlClase, "h-9")}
        placeholder="Apellido paterno"
        value={f.apellidoPaterno}
        onChange={(e) => setF({ ...f, apellidoPaterno: e.target.value })}
      />
      <input
        aria-label="Apellido materno"
        className={cn(controlClase, "h-9")}
        placeholder="Apellido materno"
        value={f.apellidoMaterno}
        onChange={(e) => setF({ ...f, apellidoMaterno: e.target.value })}
      />
      <input
        aria-label="Grado"
        className={cn(controlClase, "h-9")}
        placeholder="Grado"
        value={f.grado}
        onChange={(e) => setF({ ...f, grado: e.target.value })}
      />
      <Select ariaLabel="Rol" value={f.rol} onChange={(rol) => setF({ ...f, rol })}>
        {["PRESIDENTE", "SECRETARIO", "VOCAL", "SUPLENTE"].map((r) => (
          <option key={r} value={r}>
            {r.charAt(0) + r.slice(1).toLowerCase()}
          </option>
        ))}
      </Select>
      <Button
        variante="contorno"
        disabled={designar.isPending}
        onClick={() => void onDesignar()}
        type="button"
      >
        Designar
      </Button>
    </div>
  );
}

/** Terna revisora del plan de tesis (E1.3–E1.4). */
export function TernaCard({ expedienteId }: { expedienteId: string }) {
  const esStaff = useEsStaff();
  const cierre = useCierre(expedienteId);
  const datos = cierre.data;
  const terna = (datos?.jurados ?? []).filter((x) => x.instancia === "TERNA");
  const puedeDesignar = esStaff && !!datos && ESTADOS_TERNA.has(datos.estado);
  if (!cierre.isPending && terna.length === 0 && !puedeDesignar) return null;

  return (
    <Card>
      <CardEncabezado
        titulo={
          <span className="flex items-center gap-2">
            <Users size={16} className="text-navy-800" />
            Terna revisora del plan (E1)
          </span>
        }
        descripcion="Docentes que revisan y dan conformidad al plan de tesis."
      />
      <div className="space-y-3 p-4 md:p-5">
        <TablaMiembros
          expedienteId={expedienteId}
          miembros={terna}
          cargando={cierre.isPending}
          vacio="Aún no se designa la terna."
          esStaff={esStaff}
        />
        {puedeDesignar && terna.length < 4 && (
          <FormDesignar expedienteId={expedienteId} instancia="TERNA" />
        )}
      </div>
    </Card>
  );
}

/** Jurado dictaminador: sorteo, dictámenes y reemplazos (E3, RF-04). */
export function JuradoCard({ expedienteId }: { expedienteId: string }) {
  const esStaff = useEsStaff();
  const cierre = useCierre(expedienteId);
  const [sorteo, setSorteo] = useState<ModoSorteo | null>(null);
  const datos = cierre.data;
  const jurado = (datos?.jurados ?? []).filter((x) => x.instancia === "JURADO");
  const enEtapa = !!datos && ESTADOS_JURADO.has(datos.estado);
  const puedeSortear = esStaff && enEtapa && jurado.length === 0;
  if (!cierre.isPending && jurado.length === 0 && !(esStaff && enEtapa)) return null;

  return (
    <Card>
      <CardEncabezado
        titulo={
          <span className="flex items-center gap-2">
            <Scale size={16} className="text-navy-800" />
            Jurado dictaminador (E3)
          </span>
        }
        descripcion="Se sortea del padrón de jurados. El orden del sorteo decide el rol."
      />
      <div className="space-y-3 p-4 md:p-5">
        {jurado.length === 0 && !cierre.isPending ? (
          <EmptyState
            icono={<Dices size={22} />}
            titulo="Falta sortear el jurado"
            descripcion="Se sortean 4 docentes: presidente, secretario, vocal y suplente."
            accion={
              puedeSortear ? (
                <Button onClick={() => setSorteo({ modo: "COMPLETO" })} type="button">
                  <Dices size={16} />
                  Sortear jurado
                </Button>
              ) : undefined
            }
          />
        ) : (
          <TablaMiembros
            expedienteId={expedienteId}
            miembros={jurado}
            cargando={cierre.isPending}
            vacio="Sin jurado."
            esStaff={esStaff}
            onReemplazar={(m) =>
              setSorteo({ modo: "REEMPLAZO", vinculoId: m.id, nombre: m.nombres, rol: m.rol })
            }
          />
        )}

        <HistorialSorteos expedienteId={expedienteId} esStaff={esStaff} />

        {esStaff && enEtapa && jurado.length < 4 && (
          <Acordeon>
            <AcordeonItem value="manual" titulo="Designar sin sorteo">
              <FormDesignar expedienteId={expedienteId} instancia="JURADO" />
            </AcordeonItem>
          </Acordeon>
        )}
      </div>

      {sorteo && (
        <DialogoSorteoJurado
          expedienteId={expedienteId}
          modo={sorteo}
          onCerrar={() => setSorteo(null)}
        />
      )}
    </Card>
  );
}
