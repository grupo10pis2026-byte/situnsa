/**
 * Etiquetas de un formato para la pantalla «Gestión de formatos»: cuáles
 * reconoce el sistema, cómo se imprimen y un dato de ejemplo. Puro.
 */
import type { EtiquetasFormatoDTO } from "@pis/contracts";
import {
  construirDatosDocumento,
  type MayusculasPorEtiqueta,
  mayusculasDeFormato,
  presentarValor,
  resolverEtiquetasNombre,
  vaEnMayusculas,
} from "@pis/domain";
import { esDeMesaDePartes, type FormatoCatalogo, type Variante } from "./catalogo-formatos.js";

const ASESOR_DE_EJEMPLO = {
  nombres: "Ana",
  apellidoPaterno: "Ruiz",
  apellidoMaterno: "Soto",
  dni: "00000003",
  grado: "Dra.",
};

/** Autoridades ficticias: sus apellidos también se muestran por separado en los ejemplos. */
const PADRON_DE_EJEMPLO = [
  ASESOR_DE_EJEMPLO,
  { nombres: "Luis", apellidoPaterno: "Soto", apellidoMaterno: "Vera" },
  { nombres: "Rosa", apellidoPaterno: "Díaz", apellidoMaterno: "Paz" },
  { nombres: "Pedro", apellidoPaterno: "Luna", apellidoMaterno: "Ríos" },
];

/** Datos ficticios con los que se arman los ejemplos de cada etiqueta. */
function datosDeEjemplo(variante: Variante): Record<string, string> {
  return construirDatosDocumento(
    {
      codigo: "SET000",
      titulo: "Sistema de Gestión de Expedientes para la FIPS",
      programa: "SEGUNDA ESPECIALIDAD EN INGENIERÍA DE SISTEMAS",
      modalidad: "TESIS",
      participante1: {
        nombres: "Juan Carlos",
        apellidoPaterno: "Quispe",
        apellidoMaterno: "Mamani",
        dni: "00000001",
        cui: "20260001",
        email: "tesista1@ejemplo.pe",
        telefono: "900000001",
      },
      participante2:
        variante === 2
          ? {
              nombres: "María Elena",
              apellidoPaterno: "Flores",
              apellidoMaterno: "Rojas",
              dni: "00000002",
              cui: "20260002",
              email: "tesista2@ejemplo.pe",
              telefono: "900000002",
            }
          : null,
      asesor: ASESOR_DE_EJEMPLO,
      padron: PADRON_DE_EJEMPLO,
      datosAdmin: {
        nroDecreto: "0012",
        nroOficio: "0034",
        decanal: "RD-0056-2026",
        recomendacion: "Precisar los objetivos",
        presidente: "Dr. Luis Soto Vera",
        secretario: "Mg. Rosa Díaz Paz",
        vocalE2: "Ing. Pedro Luna Ríos",
        fechaApertura: "2026-03-02",
        fechaPresentacion: "2026-03-02",
      },
      sustentacion: {
        fecha: "2026-11-20",
        hora: "10:00",
        lugar: "Auditorio de la FIPS",
        actaVeredicto: "UNANIMIDAD",
      },
      validaciones: { similitud: 12, urlRepositorio: null },
    },
    new Date("2026-12-01T15:00:00Z"),
  );
}

/** Etiquetas que el sistema sabe rellenar (las demás quedan resaltadas como pendientes). */
let conocidas: Set<string> | null = null;
export function etiquetasConocidas(): Set<string> {
  conocidas ??= new Set(Object.keys(datosDeEjemplo(2)).map((k) => k.toUpperCase()));
  return conocidas;
}

export function etiquetasDTO(
  formato: FormatoCatalogo,
  claves: readonly string[],
  elegidas: MayusculasPorEtiqueta,
): EtiquetasFormatoDTO {
  const eleccion = mayusculasDeFormato(formato.tipo, elegidas);
  const ejemplos = resolverEtiquetasNombre(
    datosDeEjemplo(formato.variante),
    claves,
    new Set(),
    PADRON_DE_EJEMPLO,
  );
  return {
    configurable: !esDeMesaDePartes(formato),
    etiquetas: claves.map((clave) => {
      const valor = (ejemplos[clave] ?? "").replace(/\n/g, " / ");
      return {
        clave,
        mayusculas: vaEnMayusculas(clave, eleccion),
        reconocida: etiquetasConocidas().has(clave),
        ejemplo: presentarValor(clave, valor, false),
        ejemploMayusculas: presentarValor(clave, valor, true),
      };
    }),
  };
}
