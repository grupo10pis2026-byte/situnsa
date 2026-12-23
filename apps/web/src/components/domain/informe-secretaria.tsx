import { Eye, FileText, Pencil } from "lucide-react";
import { useState } from "react";
import {
  descargarArchivoProtegido,
  formatoDescargaUrl,
  useExpedienteDetalle,
  useGenerarDocumentos,
} from "../../api/expedientes.js";
import { Button } from "../ui/button.js";
import { useToast } from "../ui/toast.js";
import { ModalModificarFormato } from "./modal-modificar-formato.js";

const INFORME_AREA = {
  tipo: "INFORME_SECRETARIA",
  nombre: "Informe para Secretaría Académica",
} as const;

/** Informe a la Comisión de Grados: tesis y trabajo académico son procesos distintos. */
export function informesDeCierre(modalidad: string | undefined) {
  if (!modalidad) return [INFORME_AREA];
  return [
    INFORME_AREA,
    modalidad === "TRABAJO_ACADEMICO"
      ? {
          tipo: "INFORME_SA_TRABAJO_ACADEMICO",
          nombre: "Informe de Secretaría Académica a la Comisión (Trabajo Académico)",
        }
      : {
          tipo: "INFORME_SA_TESIS",
          nombre: "Informe de Secretaría Académica a la Comisión (Tesis)",
        },
  ];
}

/**
 * Informes de la etapa 6: el del área para Secretaría Académica (HU-0045) y el
 * de Secretaría a la Comisión de Grados y Títulos. Se generan por separado con
 * los datos vigentes; los campos sin dato se informan como pendientes.
 */
export function InformeSecretaria({ expedienteId }: { expedienteId: string }) {
  const detalle = useExpedienteDetalle(expedienteId);
  const generar = useGenerarDocumentos(expedienteId);
  const avisar = useToast();
  const [enEdicion, setEnEdicion] = useState<string | null>(null);
  const generados = detalle.data?.generados ?? [];
  const formatoEnEdicion = generados.find((g) => g.tipo === enEdicion) ?? null;

  async function onGenerar(tipo: string): Promise<void> {
    try {
      const r = await generar.mutateAsync({ etapa: "E6", tipo });
      const pendientes = r.generados[0]?.pendientes.length ?? 0;
      avisar(
        pendientes > 0
          ? `Informe generado con ${pendientes} campo(s) pendiente(s)`
          : "Informe generado",
        pendientes > 0 ? "error" : "ok",
      );
    } catch (e) {
      avisar(e instanceof Error ? e.message : "No se pudo generar el informe", "error");
    }
  }

  async function onVer(id: string, nombre: string): Promise<void> {
    try {
      const codigo = detalle.data?.codigo ?? "EXP";
      await descargarArchivoProtegido(formatoDescargaUrl(id), `${codigo} - ${nombre}.docx`);
    } catch (e) {
      avisar(e instanceof Error ? e.message : "No se pudo descargar el informe", "error");
    }
  }

  return (
    <section>
      <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold tracking-wider text-grafito-600 uppercase">
        <FileText size={14} />
        Informes de Secretaría Académica
      </h3>
      <ul className="space-y-2">
        {informesDeCierre(detalle.data?.modalidad).map(({ tipo, nombre }) => {
          const informe = generados.find((g) => g.tipo === tipo) ?? null;
          return (
            <li
              className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-100/70 px-3 py-2 text-sm"
              key={tipo}
            >
              <div className="mr-auto">
                <p className="font-semibold text-navy-950">{nombre}</p>
                <p className="text-xs text-grafito-600">
                  {informe
                    ? `Versión ${informe.version} · ${
                        informe.pendientes.length > 0
                          ? `pendiente: ${informe.pendientes.join(", ").toLowerCase()}`
                          : "datos completos"
                      }`
                    : "Aún no generado."}
                </p>
              </div>
              {informe && (
                <>
                  <Button
                    onClick={() => void onVer(informe.id, nombre)}
                    type="button"
                    variante="contorno"
                  >
                    <Eye size={15} />
                    VER
                  </Button>
                  <Button onClick={() => setEnEdicion(tipo)} type="button" variante="contorno">
                    <Pencil size={15} />
                    EDITAR DATOS
                  </Button>
                </>
              )}
              <Button
                disabled={generar.isPending}
                onClick={() => void onGenerar(tipo)}
                type="button"
              >
                <FileText size={15} />
                {generar.isPending ? "Generando…" : informe ? "ACTUALIZAR" : "GENERAR"}
              </Button>
            </li>
          );
        })}
      </ul>
      {formatoEnEdicion && (
        <ModalModificarFormato
          abierto
          etapa="E6"
          expedienteId={expedienteId}
          formato={formatoEnEdicion}
          onCerrar={() => setEnEdicion(null)}
        />
      )}
    </section>
  );
}
