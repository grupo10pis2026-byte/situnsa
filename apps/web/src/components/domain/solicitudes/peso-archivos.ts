import { LIMITES_SOLICITUD } from "@pis/contracts";

/** Límites de peso de Mesa de Partes en la web (el servidor los vuelve a aplicar). */
const MB = 1024 * 1024;
const { mbPorArchivo, mbPorEnvio } = LIMITES_SOLICITUD;

export const TEXTO_PESO_MAXIMO = `máx. ${mbPorArchivo} MB`;

export function errorPesoArchivo(file: Pick<File, "name" | "size">): string | null {
  return file.size > mbPorArchivo * MB
    ? `"${file.name}" supera el límite de ${mbPorArchivo} MB.`
    : null;
}

export function errorPesoEnvio(archivos: Iterable<Pick<File, "size">>): string | null {
  let total = 0;
  for (const a of archivos) total += a.size;
  return total > mbPorEnvio * MB
    ? `Los archivos suman ${Math.ceil(total / MB)} MB y el máximo por envío es ${mbPorEnvio} MB. Reduzca el peso de los PDF más grandes.`
    : null;
}
