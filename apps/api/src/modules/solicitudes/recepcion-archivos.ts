import { LIMITES_SOLICITUD } from "@pis/contracts";
import type { FastifyReply, FastifyRequest } from "fastify";
import { errorEnvelope } from "../../infra/http/errores.js";

/**
 * Lectura acotada del multipart de Mesa de Partes (registro y subsanación).
 * Los archivos se validan en memoria antes de escribirse, así que se limita el
 * peso por archivo, por envío y los envíos que se leen a la vez.
 */
const MB = 1024 * 1024;
const BYTES_ENVIO = LIMITES_SOLICITUD.mbPorEnvio * MB;
/** Cabeceras y separadores del multipart, aparte de los archivos. */
const MARGEN_MULTIPART = MB;
const BYTES_DATOS = 64 * 1024;
const ENVIOS_SIMULTANEOS = 5;

export interface ArchivoRecibido {
  /** Nombre del campo sin el prefijo `archivo_`. */
  campo: string;
  filename: string;
  bytes: Uint8Array;
  mimeType: string;
}

export interface EnvioRecibido {
  datos: string | undefined;
  archivos: ArchivoRecibido[];
}

const MENSAJE_ENVIO = `Los archivos suman más de ${LIMITES_SOLICITUD.mbPorEnvio} MB. Reduzca el peso de los PDF y vuelva a intentarlo.`;

/** Errores de los límites de @fastify/multipart → mensaje para el usuario. */
const MENSAJES_LIMITE: Readonly<Record<string, string>> = {
  FST_REQ_FILE_TOO_LARGE: `Cada archivo puede pesar como máximo ${LIMITES_SOLICITUD.mbPorArchivo} MB.`,
  FST_FILES_LIMIT: `Solo se admiten ${LIMITES_SOLICITUD.archivos} archivos por envío.`,
  FST_PARTS_LIMIT: "El formulario tiene demasiados campos.",
  FST_FIELDS_LIMIT: "El formulario tiene demasiados campos.",
};

let enCurso = 0;

/**
 * Lee el envío y lo entrega a `procesar`. Si supera algún límite responde el
 * error (413, o 503 con demasiados envíos a la vez) y no lo procesa.
 */
export async function conEnvio(
  req: FastifyRequest,
  reply: FastifyReply,
  procesar: (envio: EnvioRecibido) => Promise<void>,
): Promise<void> {
  if (Number(req.headers["content-length"] ?? 0) > BYTES_ENVIO + MARGEN_MULTIPART) {
    await reply.status(413).send(errorEnvelope("ENVIO_MUY_GRANDE", MENSAJE_ENVIO));
    return;
  }
  if (enCurso >= ENVIOS_SIMULTANEOS) {
    await reply
      .status(503)
      .header("retry-after", "60")
      .send(
        errorEnvelope(
          "SISTEMA_OCUPADO",
          "Se están recibiendo muchos envíos a la vez. Espere un minuto y vuelva a intentarlo.",
        ),
      );
    return;
  }
  enCurso++;
  try {
    const envio = await leer(req);
    if (typeof envio === "string") {
      await reply.status(413).send(errorEnvelope("ENVIO_MUY_GRANDE", envio));
      return;
    }
    await procesar(envio);
  } finally {
    enCurso--;
  }
}

/** El envío leído, o el mensaje del límite superado. */
async function leer(req: FastifyRequest): Promise<EnvioRecibido | string> {
  const envio: EnvioRecibido = { datos: undefined, archivos: [] };
  let total = 0;
  try {
    const partes = req.parts({
      limits: {
        fileSize: LIMITES_SOLICITUD.mbPorArchivo * MB,
        files: LIMITES_SOLICITUD.archivos,
        fields: 5,
        fieldSize: BYTES_DATOS,
        parts: LIMITES_SOLICITUD.archivos + 5,
      },
    });
    for await (const parte of partes) {
      if (parte.type === "file") {
        const bytes = await parte.toBuffer();
        total += bytes.length;
        if (total > BYTES_ENVIO) return MENSAJE_ENVIO;
        envio.archivos.push({
          campo: parte.fieldname.replace(/^archivo_/, ""),
          filename: nombreAcotado(parte.filename),
          bytes,
          mimeType: parte.mimetype,
        });
      } else if (parte.fieldname === "datos") {
        if (parte.valueTruncated) return "Los datos del formulario son demasiado largos.";
        envio.datos = String(parte.value);
      }
    }
    return envio;
  } catch (err: unknown) {
    const mensaje = MENSAJES_LIMITE[(err as { code?: string }).code ?? ""];
    if (!mensaje) throw err;
    return mensaje;
  }
}

/** Nombre original recortado conservando la extensión (la columna admite 255). */
export function nombreAcotado(filename: string | undefined): string {
  const nombre = filename?.trim() || "documento";
  if (nombre.length <= 200) return nombre;
  const ext = /\.[A-Za-z0-9]{1,8}$/.exec(nombre)?.[0] ?? "";
  return nombre.slice(0, 200 - ext.length) + ext;
}
