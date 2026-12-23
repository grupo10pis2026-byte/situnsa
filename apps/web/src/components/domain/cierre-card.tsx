import { CalendarRange, Gavel, ScrollText } from "lucide-react";
import { useState } from "react";
import {
  useCierre,
  useProgramarSustentacion,
  useRegistrarActa,
  useRegistrarValidacion,
} from "../../api/seguimiento.js";
import { useSession } from "../../api/session.js";
import { cn } from "../../utils/cn.js";
import { Button } from "../ui/button.js";
import { Card, CardEncabezado } from "../ui/card.js";
import { DataTable } from "../ui/data-table.js";
import { controlClase } from "../ui/field.js";
import { Select } from "../ui/select.js";
import { StatusBadge } from "../ui/status-badge.js";
import { useToast } from "../ui/toast.js";
import { InformeSecretaria } from "./informe-secretaria.js";

const INSTANCIAS = [
  "OTI_SIMILITUD",
  "REPOSITORIO",
  "SECRETARIA",
  "COMISION",
  "CONSEJO_FACULTAD",
  "RESOLUCION",
  "SISGRAD",
  "DECANO",
  "GRADOS_TITULOS",
  "CONSEJO_UNIVERSITARIO",
  "COLACION",
  "SUNEDU",
];

/**
 * Cierre del trámite (RF-05…RF-07): sustentación + acta (muta FSM) y
 * validaciones por instancia. La terna y el jurado tienen su propia sección
 * (`jurados-expediente.tsx`).
 * Solo lectura para tesista/asesor; formularios solo staff.
 */
export function CierreCard({ expedienteId }: { expedienteId: string }) {
  const { sesion } = useSession();
  const avisar = useToast();
  const cierre = useCierre(expedienteId);
  const esStaff = !!sesion && ["ADMIN_FIPS", "SECRETARIA", "DECANO"].includes(sesion.rol);
  const programar = useProgramarSustentacion(expedienteId);
  const acta = useRegistrarActa(expedienteId);
  const validar = useRegistrarValidacion(expedienteId);

  const [s, setS] = useState({ fecha: "", hora: "", lugar: "", modalidad: "PRESENCIAL" });
  const [veredicto, setVeredicto] = useState("UNANIMIDAD");
  const [v, setV] = useState({
    instancia: "OTI_SIMILITUD",
    estado: "APROBADO",
    porcentaje: "",
    detalle: "",
  });
  const esSimilitud = v.instancia === "OTI_SIMILITUD";

  async function onProgramar(): Promise<void> {
    try {
      await programar.mutateAsync({ ...s, lugar: s.lugar.trim() });
      avisar("Sustentación programada");
    } catch (e) {
      avisar(e instanceof Error ? e.message : "No se pudo programar", "error");
    }
  }

  async function onActa(): Promise<void> {
    try {
      await acta.mutateAsync(veredicto);
      avisar(`Acta registrada: ${veredicto}`);
    } catch (e) {
      avisar(e instanceof Error ? e.message : "No se pudo registrar el acta", "error");
    }
  }

  async function onValidar(): Promise<void> {
    const porcentaje = Number.parseInt(v.porcentaje, 10);
    if (esSimilitud && (Number.isNaN(porcentaje) || porcentaje < 0 || porcentaje > 100)) {
      avisar("Ingresa el porcentaje de similitud (0–100)", "error");
      return;
    }
    try {
      const r = await validar.mutateAsync({
        instancia: v.instancia,
        estado: v.estado,
        ...(esSimilitud ? { porcentaje } : {}),
        ...(v.detalle.trim() ? { detalle: v.detalle.trim() } : {}),
      });
      avisar(`${v.instancia.replace(/_/g, " ")}: ${r.estado}`);
    } catch (e) {
      avisar(e instanceof Error ? e.message : "No se pudo registrar", "error");
    }
  }

  const datos = cierre.data;
  const tieneActa = !!datos?.sustentacion?.actaVeredicto;

  return (
    <Card>
      <CardEncabezado
        titulo={
          <span className="flex items-center gap-2">
            <Gavel size={16} className="text-navy-800" />
            Cierre del trámite
          </span>
        }
        descripcion="Sustentación, acta y validaciones institucionales."
      />
      <div className="space-y-4 p-4 md:p-5">
        <section>
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold tracking-wider text-grafito-600 uppercase">
            <ScrollText size={14} />
            Sustentación y acta
          </h3>
          {datos?.sustentacion ? (
            <p className="rounded-lg bg-slate-100/70 px-3 py-2 text-sm">
              {datos.sustentacion.fecha} · {datos.sustentacion.hora} · {datos.sustentacion.lugar} ·{" "}
              {datos.sustentacion.modalidad}
              {datos.sustentacion.actaVeredicto && (
                <strong> · Acta: {datos.sustentacion.actaVeredicto}</strong>
              )}
            </p>
          ) : (
            <p className="text-sm text-grafito-600">
              {cierre.isPending ? "Cargando…" : "Sin programar."}
            </p>
          )}
          {datos?.propuesta ? (
            <p className="mt-2 rounded-lg border border-navy-100 bg-white px-3 py-2 text-xs text-navy-950">
              <CalendarRange size={13} className="mr-1 inline" aria-hidden />
              Propuesta del tesista: del <strong>{datos.propuesta.desde}</strong> al{" "}
              <strong>{datos.propuesta.hasta}</strong>
              {datos.propuesta.comentario && <> · {datos.propuesta.comentario}</>}
              {datos.propuesta.propuestaPor && (
                <span className="text-grafito-600">
                  {" "}
                  · registrada por {datos.propuesta.propuestaPor}
                </span>
              )}
            </p>
          ) : (
            datos?.estado === "APTO_SUSTENTACION" &&
            !tieneActa && (
              <p className="mt-2 text-xs text-grafito-600">
                El tesista aún no propone su rango de fechas (E4.1).
              </p>
            )
          )}
          {esStaff && !tieneActa && (
            <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-[130px_100px_1fr_130px_auto_auto]">
              <input
                aria-label="Fecha"
                className={cn(controlClase, "h-9")}
                max={datos?.propuesta?.hasta}
                min={datos?.propuesta?.desde}
                type="date"
                value={s.fecha}
                onChange={(e) => setS({ ...s, fecha: e.target.value })}
              />
              <input
                aria-label="Hora"
                className={cn(controlClase, "h-9")}
                type="time"
                value={s.hora}
                onChange={(e) => setS({ ...s, hora: e.target.value })}
              />
              <input
                aria-label="Lugar"
                className={cn(controlClase, "h-9")}
                placeholder="Auditorio FIPS"
                value={s.lugar}
                onChange={(e) => setS({ ...s, lugar: e.target.value })}
              />
              <Select
                ariaLabel="Modalidad"
                value={s.modalidad}
                onChange={(modalidad) => setS({ ...s, modalidad })}
              >
                <option value="PRESENCIAL">PRESENCIAL</option>
                <option value="VIRTUAL">VIRTUAL</option>
              </Select>
              <Button
                variante="contorno"
                disabled={programar.isPending}
                onClick={() => void onProgramar()}
                type="button"
              >
                Programar
              </Button>
              <span className="flex gap-2">
                <Select ariaLabel="Veredicto" value={veredicto} onChange={setVeredicto}>
                  {["FELICITACION", "UNANIMIDAD", "MAYORIA", "DESAPROBACION"].map((x) => (
                    <option key={x} value={x}>
                      {x}
                    </option>
                  ))}
                </Select>
                <Button
                  variante="oscuro"
                  disabled={acta.isPending || !datos?.sustentacion}
                  onClick={() => void onActa()}
                  type="button"
                >
                  Acta
                </Button>
              </span>
            </div>
          )}
        </section>

        <section>
          <h3 className="mb-2 text-xs font-bold tracking-wider text-grafito-600 uppercase">
            Validaciones institucionales
          </h3>
          <DataTable
            cargando={cierre.isPending}
            vacio="Sin validaciones registradas."
            columnas={[
              { encabezado: "Instancia", celda: (x) => x.instancia.replace(/_/g, " ") },
              { encabezado: "Estado", celda: (x) => <StatusBadge estado={x.estado} /> },
              {
                encabezado: "%",
                celda: (x) => (x.porcentaje !== null ? `${x.porcentaje} %` : "—"),
              },
              {
                encabezado: "Detalle",
                celda: (x) => <span className="text-xs">{x.detalle ?? "—"}</span>,
              },
            ]}
            filas={(datos?.validaciones ?? []).map((x) => ({ ...x }))}
          />
          {esStaff && (
            <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-[220px_160px_1fr_auto]">
              <Select
                ariaLabel="Instancia"
                value={v.instancia}
                onChange={(instancia) => setV({ ...v, instancia })}
              >
                {INSTANCIAS.map((i) => (
                  <option key={i} value={i}>
                    {i.replace(/_/g, " ")}
                  </option>
                ))}
              </Select>
              {esSimilitud ? (
                <input
                  aria-label="Porcentaje de similitud"
                  className={cn(controlClase, "h-9")}
                  inputMode="numeric"
                  max={100}
                  min={0}
                  placeholder="% similitud"
                  title="Menor a 20 % es conforme (HU-0042)"
                  type="number"
                  value={v.porcentaje}
                  onChange={(e) => setV({ ...v, porcentaje: e.target.value })}
                />
              ) : (
                <Select
                  ariaLabel="Estado"
                  value={v.estado}
                  onChange={(estado) => setV({ ...v, estado })}
                >
                  {["PENDIENTE", "APROBADO", "OBSERVADO"].map((e) => (
                    <option key={e} value={e}>
                      {e}
                    </option>
                  ))}
                </Select>
              )}
              <input
                aria-label="Detalle"
                className={cn(controlClase, "h-9")}
                placeholder="Detalle (opcional)"
                value={v.detalle}
                onChange={(e) => setV({ ...v, detalle: e.target.value })}
              />
              <Button
                variante="contorno"
                disabled={validar.isPending}
                onClick={() => void onValidar()}
                type="button"
              >
                Registrar
              </Button>
            </div>
          )}
        </section>
        {esStaff && (datos?.estado === "EN_APROBACION" || datos?.estado === "TITULO_EMITIDO") && (
          <InformeSecretaria expedienteId={expedienteId} />
        )}
      </div>
    </Card>
  );
}
