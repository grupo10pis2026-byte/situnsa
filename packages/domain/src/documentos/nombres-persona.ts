/**
 * Nombres, apellido paterno y apellido materno para las etiquetas <<NOMBRES>>,
 * <<APELLIDOP>> y <<APELLIDOM>>. Los apellidos se registran por separado; uno
 * compuesto va entero en el paterno («Ponce de León»). Puro.
 */
import { separarGrado } from "./grados.js";

export interface NombreSeparado {
  /** Todos los nombres de pila («Juan Carlos»). */
  readonly nombres: string;
  readonly paterno: string;
  /** Vacío si la persona registra un solo apellido. */
  readonly materno: string;
}

export interface ApellidosPersona {
  readonly apellidoPaterno: string;
  readonly apellidoMaterno: string;
}

function palabras(s: string): string[] {
  return s.trim().split(/\s+/).filter(Boolean);
}

/** «Paterno Materno», sin espacios sobrantes si falta el materno. */
export function unirApellidos(p: ApellidosPersona): string {
  return palabras(`${p.apellidoPaterno} ${p.apellidoMaterno}`).join(" ");
}

/**
 * Reparte `completo` («Nombres Paterno Materno», ya formateado) según cuántas
 * palabras tiene cada campo registrado: las tres partes juntas dan exactamente
 * el mismo texto que el nombre completo.
 */
export function separarNombreCompleto(
  completo: string,
  persona: { readonly nombres: string; readonly apellidoPaterno: string },
): NombreSeparado {
  const todas = palabras(completo);
  const n = palabras(persona.nombres).length;
  const p = n + palabras(persona.apellidoPaterno).length;
  return {
    nombres: todas.slice(0, n).join(" "),
    paterno: todas.slice(n, p).join(" "),
    materno: todas.slice(p).join(" "),
  };
}

/** Persona del padrón (asesores, autoridades, jurados) con sus apellidos separados. */
export interface PersonaRegistrada extends ApellidosPersona {
  readonly nombres: string;
  readonly grado?: string | null;
}

export interface AutoridadSeparada extends NombreSeparado {
  readonly grado: string;
  /** Nombre completo sin el grado. */
  readonly nombre: string;
}

/** Minúsculas y sin tildes: «PÉREZ» coincide con «Perez». */
function comparable(s: string): string {
  return palabras(s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()).join(" ");
}

/** ¿Es la misma persona? Ignora mayúsculas, tildes y espacios de más. */
export function mismaPersona(
  a: ApellidosPersona & { readonly nombres: string },
  b: ApellidosPersona & { readonly nombres: string },
): boolean {
  return (
    comparable(`${a.nombres} ${unirApellidos(a)}`) ===
    comparable(`${b.nombres} ${unirApellidos(b)}`)
  );
}

/**
 * En cuántos expedientes figura cada persona. El expediente guarda a sus
 * autoridades como texto («DR. LUIS SOTO VERA»): se compara el nombre completo,
 * con o sin grado. `expedientes` trae, por expediente, todos esos textos.
 */
export function contarExpedientes<P extends PersonaRegistrada>(
  personas: readonly P[],
  expedientes: ReadonlyArray<ReadonlyArray<string | null>>,
): Map<P, number> {
  const porClave = new Map<string, Set<number>>();
  expedientes.forEach((textos, i) => {
    for (const texto of textos) {
      if (!texto?.trim()) continue;
      for (const clave of [comparable(texto), comparable(separarGrado(texto).nombre)]) {
        const vistos = porClave.get(clave) ?? new Set<number>();
        porClave.set(clave, vistos.add(i));
      }
    }
  });
  return new Map(
    personas.map((p) => {
      const nombre = comparable(`${p.nombres} ${unirApellidos(p)}`);
      const conGrado = comparable(`${p.grado ?? ""} ${nombre}`);
      return [
        p,
        new Set([...(porClave.get(nombre) ?? []), ...(porClave.get(conGrado) ?? [])]).size,
      ];
    }),
  );
}

/**
 * «Dr. Luis Soto Vera» → grado, nombres y apellidos por separado. El expediente
 * guarda a la autoridad como un solo texto: los apellidos se separan buscando a
 * esa persona en el padrón. Si no figura no se adivinan: `nombres` lleva el
 * nombre completo, así el documento nunca sale sin apellidos ni con unos falsos.
 */
export function separarAutoridad(
  texto: string,
  padron: readonly PersonaRegistrada[] = [],
): AutoridadSeparada {
  const { grado, nombre } = separarGrado(texto);
  for (const p of padron) {
    const completo = comparable(`${p.nombres} ${unirApellidos(p)}`);
    if (!completo) continue;
    if (comparable(nombre) === completo) {
      return { grado, nombre, ...separarNombreCompleto(nombre, p) };
    }
    // Grado que no está en la lista de abreviaturas («Esp. Luis Soto Vera»).
    const n = palabras(p.grado ?? "").length;
    if (n > 0 && comparable(texto) === `${comparable(p.grado ?? "")} ${completo}`) {
      const todas = palabras(texto);
      const sinGrado = todas.slice(n).join(" ");
      return {
        grado: todas.slice(0, n).join(" "),
        nombre: sinGrado,
        ...separarNombreCompleto(sinGrado, p),
      };
    }
  }
  return { grado, nombre, nombres: nombre, paterno: "", materno: "" };
}
