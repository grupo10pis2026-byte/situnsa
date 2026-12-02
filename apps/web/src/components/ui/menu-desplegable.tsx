import * as Menu from "@radix-ui/react-dropdown-menu";
import type { ReactNode } from "react";
import { cn } from "../../utils/cn.js";

/**
 * Menú desplegable (Radix): foco, teclado y cierre con Esc o clic fuera.
 * Lo usa la campana de notificaciones.
 */
export function MenuDesplegable({
  disparador,
  children,
  ancho = "w-80",
  alinear = "end",
}: {
  disparador: ReactNode;
  children: ReactNode;
  ancho?: string;
  alinear?: "start" | "end";
}) {
  return (
    <Menu.Root>
      <Menu.Trigger asChild>{disparador}</Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align={alinear}
          sideOffset={6}
          className={cn(
            "z-50 max-h-[70vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg",
            ancho,
          )}
        >
          {children}
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function OpcionMenu({
  children,
  onSelect,
  className,
}: {
  children: ReactNode;
  onSelect?: () => void;
  className?: string;
}) {
  return (
    <Menu.Item
      {...(onSelect ? { onSelect } : {})}
      className={cn(
        "cursor-pointer rounded-lg px-3 py-2 text-sm outline-none data-[highlighted]:bg-slate-100",
        className,
      )}
    >
      {children}
    </Menu.Item>
  );
}

export function EncabezadoMenu({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs font-bold tracking-wider text-grafito-600 uppercase">
      {children}
    </div>
  );
}
