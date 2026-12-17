import { useState } from "react";
import { problemaClave } from "../../api/clave.js";
import { cambiarClaveRequest } from "../../api/usuarios.js";
import { Button } from "../ui/button.js";
import { Dialogo } from "../ui/dialog.js";
import { controlClase, Field } from "../ui/field.js";
import { useToast } from "../ui/toast.js";

/**
 * Cambio de la clave propia (cualquier rol). Pide la actual —cuenta como
 * intento para el bloqueo— y cierra las demás sesiones abiertas.
 */
export function CambiarClaveDialogo({
  abierto,
  onCerrar,
}: {
  abierto: boolean;
  onCerrar: () => void;
}) {
  const avisar = useToast();
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  function cerrar(): void {
    setActual("");
    setNueva("");
    setConfirmacion("");
    setError(null);
    onCerrar();
  }

  async function guardar(): Promise<void> {
    const problema = actual === "" ? "Escribe tu clave actual" : problemaClave(nueva, confirmacion);
    setError(problema);
    if (problema) return;
    setEnviando(true);
    try {
      await cambiarClaveRequest(actual, nueva);
      avisar("Clave actualizada. Cerramos tus sesiones en otros equipos.");
      cerrar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cambiar la clave");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Dialogo
      abierto={abierto}
      onAbierto={(v) => {
        if (!v) cerrar();
      }}
      titulo="Cambiar mi clave"
      descripcion="Al menos 8 caracteres, con letras y números. Tus sesiones en otros equipos se cerrarán."
    >
      <form
        className="mt-4 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void guardar();
        }}
      >
        <Field etiqueta="Clave actual">
          <input
            aria-label="Clave actual"
            autoComplete="current-password"
            className={controlClase}
            type="password"
            value={actual}
            onChange={(e) => setActual(e.target.value)}
          />
        </Field>
        <Field etiqueta="Clave nueva">
          <input
            aria-label="Clave nueva"
            autoComplete="new-password"
            className={controlClase}
            type="password"
            value={nueva}
            onChange={(e) => setNueva(e.target.value)}
          />
        </Field>
        <Field etiqueta="Repite la clave nueva" error={error ?? undefined}>
          <input
            aria-label="Repite la clave nueva"
            autoComplete="new-password"
            className={controlClase}
            type="password"
            value={confirmacion}
            onChange={(e) => setConfirmacion(e.target.value)}
          />
        </Field>
        <div className="flex justify-end gap-2 pt-1">
          <Button variante="contorno" onClick={cerrar} type="button">
            Cancelar
          </Button>
          <Button variante="oscuro" disabled={enviando} type="submit">
            Guardar clave
          </Button>
        </div>
      </form>
    </Dialogo>
  );
}
