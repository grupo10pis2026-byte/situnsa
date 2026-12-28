import { useState } from "react";
import { useAccesosFallidos } from "../../../api/usuarios.js";
import { DataTable } from "../../ui/data-table.js";
import { Dialogo } from "../../ui/dialog.js";
import { EmptyState } from "../../ui/empty-state.js";
import { Select } from "../../ui/select.js";
import { ETIQUETA_MOTIVO } from "./usuarios-vista.js";

/** Ingresos rechazados: muchos seguidos desde una IP o contra una cuenta son señal de ataque. */
export function AccesosFallidosDialogo({ onCerrar }: { onCerrar: () => void }) {
  const [dias, setDias] = useState(7);
  const query = useAccesosFallidos(dias);
  const items = query.data?.items ?? [];
  const total = query.data?.total ?? 0;

  return (
    <Dialogo
      abierto
      onAbierto={(v) => {
        if (!v) onCerrar();
      }}
      titulo="Accesos fallidos"
      descripcion="Intentos de ingreso rechazados. Se conservan 90 días; lo que se escribió no se guarda."
      ancho="max-w-4xl"
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <Select label="PERIODO" value={String(dias)} onChange={(v) => setDias(Number(v))}>
            <option value="1">Último día</option>
            <option value="7">Últimos 7 días</option>
            <option value="30">Últimos 30 días</option>
            <option value="90">Últimos 90 días</option>
          </Select>
          <p className="text-xs text-grafito-600">
            {total > items.length
              ? `${total} intentos; se muestran los ${items.length} más recientes`
              : `${total} intento(s)`}
          </p>
        </div>
        {query.isError ? (
          <EmptyState titulo="No se pudieron cargar los accesos fallidos." />
        ) : (
          <DataTable
            cargando={query.isPending}
            vacio="Sin accesos fallidos en este periodo."
            filas={items}
            columnas={[
              {
                encabezado: "Fecha",
                clase: "whitespace-nowrap",
                celda: (a) =>
                  new Date(a.fecha).toLocaleString("es-PE", {
                    dateStyle: "short",
                    timeStyle: "short",
                  }),
              },
              {
                encabezado: "Cuenta",
                celda: (a) =>
                  a.usuario ? (
                    <span>
                      <span className="font-medium">{a.usuario.nombre}</span>
                      <br />
                      <span className="text-xs tabular-nums text-grafito-600">
                        DNI {a.usuario.dni}
                      </span>
                    </span>
                  ) : (
                    <span className="text-grafito-600">Ninguna</span>
                  ),
              },
              {
                encabezado: "Motivo",
                celda: (a) => (
                  <span>
                    {ETIQUETA_MOTIVO[a.motivo]}
                    {a.via === "GOOGLE" && (
                      <span className="block text-xs text-grafito-600">Acceso con Google</span>
                    )}
                  </span>
                ),
              },
              {
                encabezado: "Origen",
                celda: (a) => (
                  <span title={a.agente ?? undefined} className="text-xs tabular-nums">
                    {a.ip ?? "—"}
                  </span>
                ),
              },
            ]}
          />
        )}
      </div>
    </Dialogo>
  );
}
