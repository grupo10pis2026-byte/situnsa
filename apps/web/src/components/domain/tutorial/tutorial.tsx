import type { ReactNode } from "react";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { esAdministrador } from "../../../api/guard.js";
import { RecorridoGuiado } from "../../ui/recorrido-guiado.js";
import {
  abrirAlEntrar,
  almacenNavegador,
  marcarTutorialVisto,
  tutorialVisto,
} from "./estado-tutorial.js";
import { PASOS_ADMINISTRACION } from "./pasos-administracion.js";

interface ValorTutorial {
  /** El recorrido está en pantalla (el menú abre todas sus secciones). */
  activo: boolean;
  iniciar: () => void;
}

const ContextoTutorial = createContext<ValorTutorial>({ activo: false, iniciar: () => {} });

export function useTutorial(): ValorTutorial {
  return useContext(ContextoTutorial);
}

/**
 * Tutorial de la administración: se abre solo en su primer acceso (por usuario
 * y navegador) y desde Ayuda con `iniciar()`. Otros roles no lo ven.
 */
export function ProveedorTutorial({
  dni,
  rol,
  children,
}: {
  dni: string;
  rol: string;
  children: ReactNode;
}) {
  const esAdmin = esAdministrador(rol);
  const [activo, setActivo] = useState(false);

  useEffect(() => {
    const visto = tutorialVisto(dni, almacenNavegador());
    if (abrirAlEntrar({ esAdmin, visto, automatizado: navigator.webdriver === true })) {
      setActivo(true);
    }
  }, [dni, esAdmin]);

  const iniciar = useCallback(() => setActivo(esAdmin), [esAdmin]);
  const cerrar = useCallback(() => {
    // Omitido o terminado cuenta como visto: no se vuelve a abrir solo.
    marcarTutorialVisto(dni, almacenNavegador());
    setActivo(false);
  }, [dni]);
  const valor = useMemo(() => ({ activo, iniciar }), [activo, iniciar]);

  return (
    <ContextoTutorial.Provider value={valor}>
      {children}
      <RecorridoGuiado abierto={activo} onCerrar={cerrar} pasos={PASOS_ADMINISTRACION} />
    </ContextoTutorial.Provider>
  );
}
