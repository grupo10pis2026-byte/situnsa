/**
 * Grado académico de una autoridad. Lista única para todos los padrones: así
 * los documentos imprimen siempre la misma abreviatura en <<GRADO …>>.
 */
import { GRADOS_ACADEMICOS, normalizarGrado } from "@pis/domain/dist/documentos/grados.js";
import { Select } from "../ui/select.js";

export function SelectorGrado({
  value,
  onChange,
  obligatorio = false,
  error,
}: {
  value: string;
  onChange: (grado: string) => void;
  obligatorio?: boolean;
  error?: string | undefined;
}) {
  // Un grado registrado antes («DR.», «Mgtr.») se muestra y se conserva.
  const actual = normalizarGrado(value) ?? "";
  const opciones: readonly string[] = GRADOS_ACADEMICOS;
  const lista = actual && !opciones.includes(actual) ? [...opciones, actual] : opciones;
  return (
    <div>
      <Select label={obligatorio ? "Grado *" : "Grado"} value={actual} onChange={onChange}>
        <option value="">{obligatorio ? "Seleccione el grado" : "Sin grado"}</option>
        {lista.map((g) => (
          <option key={g} value={g}>
            {g}
          </option>
        ))}
      </Select>
      {error && <p className="mt-1 text-xs font-medium text-red-700">{error}</p>}
    </div>
  );
}
