import { Link, useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ClipboardCheck,
  Dices,
  FileText,
  FolderArchive,
  GraduationCap,
  Hash,
  Inbox,
  KeyRound,
  LayoutList,
  Library,
  LifeBuoy,
  LogOut,
  Menu,
  MessageSquareHeart,
  PanelLeftClose,
  PanelLeftOpen,
  Settings2,
  UserCog,
  Users,
  Wallet,
  X,
} from "lucide-react";
import type { ReactNode } from "react";
import { createContext, useContext, useEffect, useState } from "react";
import { esAdministrador } from "../../api/guard.js";
import { useSession } from "../../api/session.js";
import { cn } from "../../utils/cn.js";
import { CambiarClaveDialogo } from "../domain/cambiar-clave-dialogo.js";
import { CampanaNotificaciones } from "../domain/campana-notificaciones.js";
import { ANCLA, type Ancla } from "../domain/tutorial/pasos-administracion.js";
import { ProveedorTutorial, useTutorial } from "../domain/tutorial/tutorial.js";
import { BuscadorGlobal } from "./buscador-global.js";

interface Item {
  to: string;
  etiqueta: string;
  icono: ReactNode;
}

/** Sección del menú del personal (título + opciones). */
interface Seccion {
  titulo: string;
  /** Elemento que resalta el tutorial de la administración. */
  ancla?: Ancla;
  items: Item[];
}

/**
 * Menú por rol. El personal lo ve en secciones según el tipo de trabajo;
 * Documentos y Sistema solo los ve la administración (administrador y Secretaría).
 */
function navPorRol(rol: string | undefined): Seccion[] {
  if (rol === "TESISTA") {
    return [
      {
        titulo: "",
        items: [
          { to: "/mi-tramite", etiqueta: "Mi Trámite", icono: <LayoutList size={18} /> },
          { to: "/mi-taller", etiqueta: "Mi Taller", icono: <GraduationCap size={18} /> },
          { to: "/mis-pagos", etiqueta: "Mis Pagos", icono: <ClipboardCheck size={18} /> },
          { to: "/encuesta", etiqueta: "Encuesta", icono: <MessageSquareHeart size={18} /> },
        ],
      },
    ];
  }
  if (rol === "ASESOR" || rol === "JURADO") {
    return [
      {
        titulo: "",
        items: [
          { to: "/asesor", etiqueta: "Mis Alumnos", icono: <GraduationCap size={18} /> },
          { to: "/asesor/taller", etiqueta: "Mi Taller", icono: <LayoutList size={18} /> },
          {
            to: "/encuestas-resultados",
            etiqueta: "Mis Encuestas",
            icono: <MessageSquareHeart size={18} />,
          },
        ],
      },
    ];
  }
  const esAdmin = esAdministrador(rol);
  return [
    {
      titulo: "Trámite",
      ancla: ANCLA.tramite,
      items: [
        { to: "/solicitudes", etiqueta: "Bandeja de solicitudes", icono: <Inbox size={18} /> },
        { to: "/admin", etiqueta: "Expedientes", icono: <LayoutList size={18} /> },
        { to: "/sorteos", etiqueta: "Sorteo de jurados", icono: <Dices size={18} /> },
        {
          to: "/inscripciones",
          etiqueta: "Validación de inscripciones",
          icono: <ClipboardCheck size={18} />,
        },
      ],
    },
    {
      titulo: "Taller de tesis",
      ancla: ANCLA.taller,
      items: [
        { to: "/talleres", etiqueta: "Talleres", icono: <BookOpen size={18} /> },
        { to: "/pagos-taller", etiqueta: "Pagos", icono: <Wallet size={18} /> },
        {
          to: "/reportes-taller",
          etiqueta: "Reportes y alertas",
          icono: <AlertTriangle size={18} />,
        },
        {
          to: "/encuestas-resultados",
          etiqueta: "Encuestas",
          icono: <MessageSquareHeart size={18} />,
        },
      ],
    },
    {
      titulo: "Padrones",
      ancla: ANCLA.padrones,
      items: [
        { to: "/tesistas", etiqueta: "Tesistas", icono: <GraduationCap size={18} /> },
        { to: "/autoridades", etiqueta: "Autoridades", icono: <Users size={18} /> },
      ],
    },
    ...(esAdmin
      ? [
          {
            titulo: "Documentos",
            ancla: ANCLA.documentos,
            items: [
              {
                to: "/registro-oficios",
                etiqueta: "Oficios y decretos",
                icono: <Hash size={18} />,
              },
              { to: "/formatos", etiqueta: "Formatos", icono: <FileText size={18} /> },
              {
                to: "/grupos-documentos",
                etiqueta: "Grupos de documentos",
                icono: <FolderArchive size={18} />,
              },
            ],
          },
          // HU-0052: el proceso configurable es solo de administración del sistema.
          {
            titulo: "Sistema",
            ancla: ANCLA.sistema,
            items: [
              { to: "/usuarios", etiqueta: "Usuarios", icono: <UserCog size={18} /> },
              {
                to: "/programas",
                etiqueta: "Segundas especialidades",
                icono: <Library size={18} />,
              },
              { to: "/configuracion", etiqueta: "Configuración", icono: <Settings2 size={18} /> },
            ],
          },
          // Tutorial guiado y guía de uso de la administración.
          {
            titulo: "Ayuda",
            ancla: ANCLA.ayuda,
            items: [{ to: "/ayuda", etiqueta: "Ayuda y tutorial", icono: <LifeBuoy size={18} /> }],
          },
        ]
      : []),
  ];
}

const CLAVE_SECCIONES = "pis-menu-plegadas";

/** Secciones plegadas por el usuario (preferencia de interfaz en este navegador). */
function usePlegadas(): [Set<string>, (titulo: string) => void] {
  const [plegadas, setPlegadas] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(CLAVE_SECCIONES) ?? "[]") as string[]);
    } catch {
      return new Set();
    }
  });
  function alternar(titulo: string): void {
    setPlegadas((prev) => {
      const sig = new Set(prev);
      if (sig.has(titulo)) sig.delete(titulo);
      else sig.add(titulo);
      try {
        localStorage.setItem(CLAVE_SECCIONES, JSON.stringify([...sig]));
      } catch {
        // Sin almacenamiento: la preferencia dura lo que la página.
      }
      return sig;
    });
  }
  return [plegadas, alternar];
}

/**
 * Dentro de un AppShell, otro AppShell solo pinta su contenido: permite reunir
 * páginas completas como pestañas de otra (p. ej. Autoridades) sin duplicar el menú.
 */
const DentroDeShell = createContext(false);

/** AppShell §14.1: sidebar navy fijo + colapsable, drawer en móvil. */
export function AppShell({ children, activo }: { children: ReactNode; activo: string }) {
  if (useContext(DentroDeShell)) return <>{children}</>;
  return <Marco activo={activo}>{children}</Marco>;
}

type SesionActiva = NonNullable<ReturnType<typeof useSession>["sesion"]>;

function Marco({ children, activo }: { children: ReactNode; activo: string }) {
  const { sesion } = useSession();
  if (!sesion) {
    return (
      <main className="mx-auto max-w-md p-8 text-center">
        <p className="text-sm text-grafito-600">Debes iniciar sesión.</p>
        <Link className="text-sm text-navy-800 underline" to="/login">
          Ir al login
        </Link>
      </main>
    );
  }
  return (
    <ProveedorTutorial dni={sesion.dni} rol={sesion.rol}>
      <MarcoConSesion activo={activo} sesion={sesion}>
        {children}
      </MarcoConSesion>
    </ProveedorTutorial>
  );
}

function MarcoConSesion({
  children,
  activo,
  sesion,
}: {
  children: ReactNode;
  activo: string;
  sesion: SesionActiva;
}) {
  const { salir } = useSession();
  const tutorial = useTutorial();
  const [plegadas, alternarSeccion] = usePlegadas();
  const navigate = useNavigate();
  const [colapsado, setColapsado] = useState(
    () => localStorage.getItem("pis-sidebar") === "colapsado",
  );
  const [abierto, setAbierto] = useState(false);
  const [cambiandoClave, setCambiandoClave] = useState(false);

  // En móvil el menú es un cajón oculto: el tutorial lo abre para mostrarlo.
  useEffect(() => {
    setAbierto(tutorial.activo && window.matchMedia("(max-width: 767px)").matches);
  }, [tutorial.activo]);

  function alternar(): void {
    setColapsado((v) => {
      localStorage.setItem("pis-sidebar", v ? "expandido" : "colapsado");
      return !v;
    });
  }

  function cerrarSesion(): void {
    salir();
    void navigate({ to: "/login" });
  }

  const secciones = navPorRol(sesion.rol);
  const iniciales = sesion.nombres
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
  const marca = (
    <>
      <p className="text-sm font-bold tracking-wide">SISTEMA DE TITULACIÓN</p>
      {!colapsado && <p className="text-xs text-navy-100">Segunda Especialidad - FIPS UNSA</p>}
    </>
  );

  return (
    <div className="min-h-screen bg-[#eef1f4] md:flex">
      {abierto && (
        <button
          aria-label="Cerrar menú"
          className="fixed inset-0 z-40 bg-black/40 md:hidden"
          onClick={() => setAbierto(false)}
          type="button"
        />
      )}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-navy-950 text-white shadow-xl transition-all duration-150 print:hidden",
          "md:sticky md:top-0 md:h-screen md:shadow-none",
          colapsado && "md:w-16",
          !colapsado && "md:w-60",
          abierto ? "translate-x-0" : "-translate-x-full md:translate-x-0",
        )}
      >
        <div className="flex items-center justify-between gap-2 border-b border-white/10 p-4">
          <div className={cn("min-w-0", colapsado && "md:hidden")}>{marca}</div>
          <button
            aria-label={colapsado ? "Expandir menú" : "Colapsar menú"}
            className="hidden rounded p-1.5 hover:bg-white/10 md:block"
            onClick={alternar}
            type="button"
          >
            {colapsado ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
          <button
            aria-label="Cerrar menú"
            className="rounded p-1.5 hover:bg-white/10 md:hidden"
            onClick={() => setAbierto(false)}
            type="button"
          >
            <X size={18} />
          </button>
        </div>
        <div className={cn("px-2 pt-2", colapsado && "md:hidden")} data-tutorial={ANCLA.buscador}>
          <BuscadorGlobal />
        </div>
        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto p-2" aria-label="Menú principal">
          {secciones.map((sec) => {
            const contieneActivo = sec.items.some((i) => i.to === activo);
            // La sección de la página actual siempre queda abierta (y todas durante el tutorial).
            const abiertaSec =
              tutorial.activo || !sec.titulo || contieneActivo || !plegadas.has(sec.titulo);
            return (
              <div
                className="flex flex-col gap-1"
                data-tutorial={sec.ancla}
                key={sec.titulo || "principal"}
              >
                {sec.titulo && (
                  <>
                    <button
                      type="button"
                      aria-expanded={abiertaSec}
                      onClick={() => alternarSeccion(sec.titulo)}
                      disabled={contieneActivo}
                      className={cn(
                        "mt-2 flex items-center justify-between rounded px-3 py-1 text-[11px] font-bold tracking-wider text-navy-100/70 uppercase hover:text-white disabled:cursor-default disabled:hover:text-navy-100/70",
                        colapsado && "md:hidden",
                      )}
                    >
                      {sec.titulo}
                      {!contieneActivo && (
                        <ChevronDown
                          size={14}
                          aria-hidden
                          className={cn("transition-transform", !abiertaSec && "-rotate-90")}
                        />
                      )}
                    </button>
                    {/* Menú colapsado (solo íconos): una línea separa las secciones. */}
                    <hr
                      className={cn("mx-2 my-1 hidden border-white/10", colapsado && "md:block")}
                    />
                  </>
                )}
                {(abiertaSec || colapsado) &&
                  sec.items.map((i) => {
                    const esActivo = activo === i.to;
                    return (
                      <Link
                        className={cn(
                          "relative flex items-center gap-3 whitespace-nowrap rounded-md px-3 py-2 text-sm transition-colors",
                          esActivo
                            ? "bg-white/10 font-semibold"
                            : "text-white/80 hover:bg-white/5 hover:text-white",
                          colapsado && "md:justify-center md:px-0",
                          !abiertaSec && "md:flex hidden",
                        )}
                        key={i.to}
                        title={i.etiqueta}
                        to={i.to}
                        onClick={() => setAbierto(false)}
                      >
                        {esActivo && (
                          <span
                            className="absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r bg-dorado-500"
                            aria-hidden
                          />
                        )}
                        <span className="shrink-0">{i.icono}</span>
                        <span className={cn(colapsado && "md:hidden")}>{i.etiqueta}</span>
                      </Link>
                    );
                  })}
              </div>
            );
          })}
        </nav>
        <div
          className={cn("border-t border-white/10 p-3", colapsado && "md:hidden")}
          data-tutorial={ANCLA.cuenta}
          title={`${sesion.nombres} · DNI ${sesion.dni}`}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-dorado-500 text-xs font-bold text-navy-950"
              aria-hidden
            >
              {iniciales}
            </span>
            <span className="min-w-0 text-xs">
              <span className="block truncate font-semibold text-white">{sesion.nombres}</span>
              <span className="block truncate text-navy-100">
                DNI {sesion.dni} · {sesion.rol.replace("_", " ")}
              </span>
            </span>
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
            <button
              className="flex items-center justify-center gap-1.5 rounded-md bg-white/10 px-2 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/15 active:bg-white/20"
              onClick={() => setCambiandoClave(true)}
              type="button"
            >
              <KeyRound size={14} />
              Mi clave
            </button>
            <button
              className="flex items-center justify-center gap-1.5 rounded-md bg-white/10 px-2 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/15 active:bg-white/20"
              onClick={cerrarSesion}
              type="button"
            >
              <LogOut size={14} />
              Salir
            </button>
          </div>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        {/* Solo móvil: en desktop la identidad vive en el sidebar (sin duplicar). */}
        <div className="sticky top-0 z-30 flex items-center gap-2 border-b border-slate-200 bg-white/90 px-3 py-2 backdrop-blur md:hidden">
          <button
            aria-label="Abrir menú"
            className="rounded p-1.5 hover:bg-slate-100"
            onClick={() => setAbierto(true)}
            type="button"
          >
            <Menu size={20} />
          </button>
          <p className="truncate text-sm font-bold text-navy-950">SITUNSA · FIPS</p>
          <span className="ml-auto" data-tutorial={ANCLA.notificaciones}>
            <CampanaNotificaciones />
          </span>
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy-950 text-[11px] font-bold text-white"
            aria-hidden
          >
            {iniciales}
          </span>
          <button
            aria-label="Cambiar mi clave"
            title="Cambiar mi clave"
            className="rounded p-1.5 text-navy-800 hover:bg-slate-100"
            onClick={() => setCambiandoClave(true)}
            type="button"
          >
            <KeyRound size={18} />
          </button>
          <button
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
            className="rounded p-1.5 text-navy-800 hover:bg-slate-100"
            onClick={cerrarSesion}
            type="button"
          >
            <LogOut size={18} />
          </button>
        </div>
        {/* Desktop: la campana de notificaciones arriba a la derecha. */}
        <div className="sticky top-0 z-30 hidden items-center justify-end border-b border-slate-200 bg-white/90 px-6 py-1.5 backdrop-blur md:flex print:hidden">
          <span data-tutorial={ANCLA.notificaciones}>
            <CampanaNotificaciones />
          </span>
        </div>
        <div className="mx-auto max-w-6xl space-y-4 p-4 md:p-6">
          <DentroDeShell.Provider value={true}>{children}</DentroDeShell.Provider>
        </div>
      </div>
      <CambiarClaveDialogo abierto={cambiandoClave} onCerrar={() => setCambiandoClave(false)} />
    </div>
  );
}
