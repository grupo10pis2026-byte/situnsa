/**
 * Bandeja del sorteo de jurados (RF-04): qué expedientes falta sortear y
 * cuáles ya tienen jurado. El reemplazo y la anulación están en el trámite.
 */
import { Link } from "@tanstack/react-router";
import { Dices, Search, Users } from "lucide-react";
import { useState } from "react";
import { type ExpedienteSorteoDTO, useExpedientesSorteo } from "../api/jurados.js";
import { DialogoSorteoJurado } from "../components/domain/sorteo-jurado.js";
import { AppShell } from "../components/layout/app-shell.js";
import { Aviso } from "../components/ui/aviso.js";
import { Button, botonClases } from "../components/ui/button.js";
import { Card, CardEncabezado } from "../components/ui/card.js";
import { DataTable } from "../components/ui/data-table.js";
import { controlClase } from "../components/ui/field.js";
import { PageHeader } from "../components/ui/page-header.js";
import { cn } from "../utils/cn.js";

const fecha = (iso: string) =>
  new Date(iso).toLocaleDateString("es-PE", { timeZone: "America/Lima", dateStyle: "medium" });

/** Celda del expediente: código, título y tesista. */
function Expediente({ e }: { e: ExpedienteSorteoDTO }) {
  return (
    <div className="max-w-xl">
      <span className="font-semibold text-navy-950">{e.codigo}</span>
      {e.tesista && <span className="text-grafito-600"> · {e.tesista}</span>}
      <span className="block truncate text-xs text-grafito-600">{e.titulo}</span>
    </div>
  );
}

function enlaceTramite(e: ExpedienteSorteoDTO) {
  return (
    <Link
      className={cn(botonClases({ variante: "contorno", tamano: "sm" }))}
      to="/expedientes/$id"
      params={{ id: e.expedienteId }}
    >
      Ver trámite
    </Link>
  );
}

export function SorteosPage() {
  const query = useExpedientesSorteo();
  const [q, setQ] = useState("");
  const [sorteando, setSorteando] = useState<ExpedienteSorteoDTO | null>(null);

  const t = q.trim().toLowerCase();
  const filtrados = (query.data ?? [])
    .filter((e) =>
      !t ? true : [e.codigo, e.titulo, e.tesista ?? ""].some((v) => v.toLowerCase().includes(t)),
    )
    .map((e) => ({ ...e, id: e.expedienteId }));
  const porSortear = filtrados.filter((e) => e.miembros === 0);
  const conJurado = filtrados.filter((e) => e.miembros > 0);

  return (
    <AppShell activo="/sorteos">
      <PageHeader
        titulo="Sorteo de jurados"
        descripcion="Elige un expediente y sortea su jurado."
        acciones={
          <Link
            className={cn(botonClases({ variante: "contorno" }))}
            to="/autoridades"
            search={{ vista: "jurados" }}
          >
            <Users size={16} />
            Padrón de jurados
          </Link>
        }
      />

      <div className="relative max-w-md">
        <Search
          size={16}
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-grafito-600"
          aria-hidden
        />
        <input
          aria-label="Buscar expediente"
          className={cn(controlClase, "h-10 pl-9")}
          placeholder="Buscar por código, título o tesista…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      {query.isError && <Aviso tono="peligro">{query.error.message}</Aviso>}

      <Card>
        <CardEncabezado titulo={`Por sortear (${porSortear.length})`} />
        <div className="p-4 md:p-5">
          <DataTable
            cargando={query.isPending}
            vacio="No hay expedientes por sortear."
            columnas={[
              { encabezado: "Expediente", celda: (e) => <Expediente e={e} /> },
              {
                encabezado: "",
                clase: "text-right",
                celda: (e) => (
                  <Button tamano="sm" onClick={() => setSorteando(e)} type="button">
                    <Dices size={14} />
                    Sortear
                  </Button>
                ),
              },
            ]}
            filas={porSortear}
          />
        </div>
      </Card>

      <Card>
        <CardEncabezado
          titulo={`Con jurado (${conJurado.length})`}
          descripcion="Para reemplazar a un miembro o anular el sorteo, abre el trámite."
        />
        <div className="p-4 md:p-5">
          <DataTable
            cargando={query.isPending}
            vacio="Aún no hay expedientes con jurado."
            columnas={[
              { encabezado: "Expediente", celda: (e) => <Expediente e={e} /> },
              {
                encabezado: "Sorteado",
                celda: (e) => (
                  <span className="text-xs text-grafito-600">
                    {e.ultimoSorteo ? fecha(e.ultimoSorteo) : "Designación manual"}
                  </span>
                ),
              },
              { encabezado: "", clase: "text-right", celda: (e) => enlaceTramite(e) },
            ]}
            filas={conJurado}
          />
        </div>
      </Card>

      {sorteando && (
        <DialogoSorteoJurado
          expedienteId={sorteando.expedienteId}
          codigo={sorteando.codigo}
          modo={{ modo: "COMPLETO" }}
          onCerrar={() => setSorteando(null)}
        />
      )}
    </AppShell>
  );
}
