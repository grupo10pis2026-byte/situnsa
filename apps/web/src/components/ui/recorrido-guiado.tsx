import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "../../utils/cn.js";
import { Button } from "./button.js";
import { type Caja, posicionTarjeta } from "./recorrido-posicion.js";

/** Un paso del recorrido: texto breve y, si aplica, las opciones que explica. */
export interface PasoRecorrido {
  /** Valor de `data-tutorial` del elemento a resaltar; sin él, la tarjeta va centrada. */
  ancla?: string;
  titulo: string;
  resumen: string;
  puntos?: ReadonlyArray<{ nombre: string; detalle: string }>;
}

/** Cuerpo de un paso; lo comparten el recorrido y la página de Ayuda. */
export function ContenidoPaso({ paso }: { paso: Pick<PasoRecorrido, "resumen" | "puntos"> }) {
  return (
    <div className="space-y-2 text-sm leading-relaxed text-grafito-600">
      <p>{paso.resumen}</p>
      {paso.puntos && paso.puntos.length > 0 && (
        <ul className="space-y-1.5">
          {paso.puntos.map((p) => (
            <li className="flex gap-2" key={p.nombre}>
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-dorado-500" aria-hidden />
              <span>
                <strong className="font-semibold text-navy-950">{p.nombre}.</strong> {p.detalle}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Primer elemento visible con `data-tutorial="<ancla>"` (móvil y escritorio pueden repetirlo). */
function buscarAncla(ancla: string | undefined): HTMLElement | null {
  if (!ancla) return null;
  for (const el of document.querySelectorAll<HTMLElement>(`[data-tutorial="${ancla}"]`)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
}

/** Aire entre el elemento y el borde del resaltado. */
const HOLGURA = 6;

/**
 * Recorrido guiado: oscurece la página, resalta un elemento por paso y muestra
 * una tarjeta con Anterior / Siguiente. Teclado: ← → para navegar, Esc para
 * salir. Mientras está abierto bloquea la interacción con la página.
 */
export function RecorridoGuiado({
  pasos,
  abierto,
  onCerrar,
}: {
  pasos: readonly PasoRecorrido[];
  abierto: boolean;
  /** `completado` = llegó a «Finalizar» (false si lo omitió o cerró). */
  onCerrar: (completado: boolean) => void;
}) {
  const [indice, setIndice] = useState(0);
  const [caja, setCaja] = useState<Caja | null>(null);
  const [tamTarjeta, setTamTarjeta] = useState({ ancho: 352, alto: 240 });
  const tarjetaRef = useRef<HTMLDivElement>(null);
  const idTitulo = useId();
  const paso = pasos[indice];
  const ultimo = indice === pasos.length - 1;

  // Cada apertura empieza por el primer paso y devuelve el foco al salir.
  useEffect(() => {
    if (!abierto) return;
    setIndice(0);
    const previo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => previo?.focus();
  }, [abierto]);

  // Medir el elemento resaltado; volver a medir si la ventana cambia, el menú
  // se desplaza o termina su animación (cajón del menú en móvil).
  useLayoutEffect(() => {
    if (!abierto || !paso) return;
    buscarAncla(paso.ancla)?.scrollIntoView({ block: "nearest" });
    const medir = () => {
      const el = buscarAncla(paso.ancla);
      if (!el) {
        setCaja(null);
        return;
      }
      const r = el.getBoundingClientRect();
      setCaja({ top: r.top, left: r.left, width: r.width, height: r.height });
    };
    medir();
    const t = window.setTimeout(medir, 250);
    window.addEventListener("resize", medir);
    window.addEventListener("scroll", medir, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("resize", medir);
      window.removeEventListener("scroll", medir, true);
    };
  }, [abierto, paso]);

  // Tamaño real de la tarjeta (depende del texto del paso) para colocarla.
  useLayoutEffect(() => {
    const t = tarjetaRef.current;
    if (!abierto || !t) return;
    const r = t.getBoundingClientRect();
    setTamTarjeta((prev) =>
      prev.ancho === r.width && prev.alto === r.height ? prev : { ancho: r.width, alto: r.height },
    );
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: vuelve a enfocar «Siguiente» en cada paso.
  useEffect(() => {
    if (abierto) tarjetaRef.current?.querySelector<HTMLElement>("[data-principal]")?.focus();
  }, [abierto, indice]);

  const avanzar = useCallback(() => {
    if (ultimo) onCerrar(true);
    else setIndice((i) => i + 1);
  }, [ultimo, onCerrar]);
  const retroceder = useCallback(() => setIndice((i) => Math.max(0, i - 1)), []);

  useEffect(() => {
    if (!abierto) return;
    function tecla(e: KeyboardEvent): void {
      if (e.key === "Escape") onCerrar(false);
      else if (e.key === "ArrowRight") avanzar();
      else if (e.key === "ArrowLeft") retroceder();
      else if (e.key === "Tab") {
        // El foco no sale de la tarjeta mientras dura el recorrido.
        const enfocables =
          tarjetaRef.current?.querySelectorAll<HTMLElement>("button:not([disabled])");
        if (!enfocables || enfocables.length === 0) return;
        const primero = enfocables[0];
        const final = enfocables[enfocables.length - 1];
        const dentro = tarjetaRef.current?.contains(document.activeElement) ?? false;
        if (e.shiftKey && (!dentro || document.activeElement === primero)) {
          e.preventDefault();
          final?.focus();
        } else if (!e.shiftKey && (!dentro || document.activeElement === final)) {
          e.preventDefault();
          primero?.focus();
        }
      }
    }
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [abierto, avanzar, retroceder, onCerrar]);

  if (!abierto || !paso) return null;

  const resaltado = caja && {
    top: caja.top - HOLGURA,
    left: caja.left - HOLGURA,
    width: caja.width + HOLGURA * 2,
    height: caja.height + HOLGURA * 2,
  };
  const pos = posicionTarjeta(
    resaltado,
    { ancho: window.innerWidth, alto: window.innerHeight },
    tamTarjeta,
  );

  return createPortal(
    <div className="fixed inset-0 z-[70] print:hidden">
      {/* Capa que bloquea la página; con elemento resaltado, la sombra la oscurece. */}
      <div aria-hidden className={cn("absolute inset-0", !resaltado && "bg-navy-950/60")} />
      {resaltado && (
        <div
          aria-hidden
          className="pointer-events-none absolute rounded-lg shadow-[0_0_0_9999px_rgb(11_31_48/0.6)] ring-2 ring-dorado-500 transition-all duration-200 motion-reduce:transition-none"
          style={resaltado}
        />
      )}
      <div
        aria-labelledby={idTitulo}
        aria-modal="true"
        className="absolute w-[22rem] max-w-[calc(100vw-1rem)] rounded-xl border border-slate-200/80 bg-white p-4 shadow-flotante"
        ref={tarjetaRef}
        role="dialog"
        style={{ top: pos.top, left: pos.left }}
      >
        <div className="flex items-start justify-between gap-2">
          <p className="text-[11px] font-bold tracking-wider text-guinda-800 uppercase">
            Paso {indice + 1} de {pasos.length}
          </p>
          <button
            aria-label="Cerrar tutorial"
            className="-m-1 rounded p-1 text-grafito-600 hover:bg-slate-100 hover:text-navy-950"
            onClick={() => onCerrar(false)}
            type="button"
          >
            <X size={16} />
          </button>
        </div>
        <h2 className="mt-1 text-base font-bold text-navy-950" id={idTitulo}>
          {paso.titulo}
        </h2>
        <div className="mt-2 max-h-[45vh] overflow-y-auto">
          <ContenidoPaso paso={paso} />
        </div>
        <div className="mt-3 flex items-center gap-1" aria-hidden>
          {pasos.map((p, i) => (
            <span
              className={cn(
                "h-1.5 rounded-full transition-all",
                i === indice ? "w-4 bg-guinda-800" : "w-1.5 bg-slate-300",
              )}
              key={p.titulo}
            />
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          {ultimo ? (
            <span />
          ) : (
            <Button onClick={() => onCerrar(false)} tamano="sm" variante="fantasma">
              Omitir
            </Button>
          )}
          <div className="flex gap-2">
            <Button disabled={indice === 0} onClick={retroceder} tamano="sm" variante="contorno">
              <ArrowLeft size={14} /> Anterior
            </Button>
            <Button data-principal onClick={avanzar} tamano="sm">
              {ultimo ? (
                "Finalizar"
              ) : (
                <>
                  Siguiente <ArrowRight size={14} />
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
