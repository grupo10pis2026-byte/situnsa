import { useNavigate } from "@tanstack/react-router";
import { Bell, ClipboardList } from "lucide-react";
import { useLeerNotificacion, useNotificaciones } from "../../api/notificaciones.js";
import { cn } from "../../utils/cn.js";
import { EncabezadoMenu, MenuDesplegable, OpcionMenu } from "../ui/menu-desplegable.js";

function hace(iso: string): string {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (min < 1) return "ahora";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  return new Date(iso).toLocaleDateString("es-PE", { day: "2-digit", month: "short" });
}

/**
 * Campana de notificaciones (todas las pantallas). El número es lo no leído;
 * al abrir un aviso se marca leído y se va a su pantalla.
 */
export function CampanaNotificaciones({ tono = "claro" }: { tono?: "claro" | "oscuro" }) {
  const q = useNotificaciones();
  const leer = useLeerNotificacion();
  const navigate = useNavigate();
  const noLeidas = q.data?.noLeidas ?? 0;
  const items = q.data?.items ?? [];
  return (
    <MenuDesplegable
      disparador={
        <button
          aria-label={noLeidas ? `Notificaciones: ${noLeidas} sin leer` : "Notificaciones"}
          className={cn(
            "relative rounded-full p-2 transition-colors",
            tono === "oscuro" ? "text-white hover:bg-white/10" : "text-navy-800 hover:bg-slate-100",
          )}
          type="button"
        >
          <Bell size={19} />
          {noLeidas > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
              {noLeidas > 9 ? "9+" : noLeidas}
            </span>
          )}
        </button>
      }
    >
      <EncabezadoMenu>
        <span>Notificaciones</span>
        {noLeidas > 0 && (
          <button
            className="text-[11px] font-semibold tracking-normal text-navy-800 normal-case hover:underline"
            onClick={() => leer.mutate({ todas: true })}
            type="button"
          >
            Marcar todas como leídas
          </button>
        )}
      </EncabezadoMenu>
      {items.length === 0 ? (
        <p className="px-3 py-6 text-center text-sm text-grafito-600">No tienes notificaciones.</p>
      ) : (
        items.map((n) => (
          <OpcionMenu
            key={n.id}
            className={cn(!n.leida && "bg-blue-50/60")}
            onSelect={() => {
              if (!n.leida) leer.mutate({ id: n.id });
              if (n.enlace) void navigate({ to: n.enlace });
            }}
          >
            <span className="flex gap-2.5">
              <span className="mt-0.5 shrink-0 text-navy-800">
                <ClipboardList size={16} />
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 font-semibold text-navy-950">
                  {!n.leida && (
                    <span className="h-2 w-2 shrink-0 rounded-full bg-red-600" aria-hidden />
                  )}
                  {n.titulo}
                </span>
                <span className="block text-xs text-grafito-600">{n.texto}</span>
                <span className="block text-[11px] text-grafito-600">{hace(n.createdAt)}</span>
              </span>
            </span>
          </OpcionMenu>
        ))
      )}
    </MenuDesplegable>
  );
}
