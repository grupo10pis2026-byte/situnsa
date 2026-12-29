import { db, TOKEN_ACCESO_HORAS, tokensAcceso, usuarios } from "@pis/db";
import { and, count, eq, gt, inArray, isNull } from "drizzle-orm";
import { DrizzleUnitOfWork } from "../../../../infra/db/unit-of-work.js";
import { type CorreoPayload, enqueueCorreo } from "../../../../infra/jobs/colas.js";
import { urlPortal } from "../../../../infra/mail/correo.service.js";
import { nuevoTokenAcceso, type PropositoToken } from "./tokens-acceso.js";

export interface AccesoEmitido {
  usuarioId: string;
  email: string;
}

/** Destinatario de un enlace recién emitido. */
export interface DestinatarioAcceso {
  usuarioId: string;
  email: string;
  nombres: string;
  dni: string;
  /** Enlace de un solo uso a `/activar`. */
  enlace: string;
}

/** Contexto opcional del correo. */
export interface ContextoAcceso {
  /** Alta de cuenta al aprobar una solicitud. */
  codigoExpediente?: string;
  /**
   * Correo propio del evento que incluye el enlace (p. ej. la observación de
   * una solicitud), en lugar del correo genérico de activación.
   */
  correo?: (d: DestinatarioAcceso) => CorreoPayload;
  /** Taller de Tesis: el asesor recibe su propio texto de activación. */
  perfil?: PerfilAcceso;
  /**
   * Tope de enlaces del mismo propósito por cuenta en la última hora. Lo fija
   * la solicitud pública, para que nadie llene de correos la bandeja de otro;
   * la cuenta que lo alcanza se omite y conserva su último enlace.
   */
  maximoPorHora?: number;
}

/**
 * Emite enlaces de un solo uso (activación del portal o restablecimiento de
 * clave) y los envía por correo. Invalida los enlaces anteriores sin usar del
 * mismo propósito. Solo usuarios activos.
 */
/** Texto de bienvenida de la activación según a quién se le crea la cuenta. */
export type PerfilAcceso = "TESISTA" | "ASESOR";

export class EmitirAccesoUseCase {
  async execute(
    usuarioIds: readonly string[],
    proposito: PropositoToken,
    ahora: Date = new Date(),
    contexto: ContextoAcceso = {},
  ): Promise<AccesoEmitido[]> {
    if (usuarioIds.length === 0) return [];
    const { maximoPorHora } = contexto;
    const uow = new DrizzleUnitOfWork(db);
    const emitidos = await uow.run(async (tx) => {
      const consulta = tx
        .select({
          id: usuarios.id,
          email: usuarios.email,
          nombres: usuarios.nombres,
          dni: usuarios.dni,
        })
        .from(usuarios)
        .where(and(inArray(usuarios.id, [...usuarioIds]), eq(usuarios.activo, true)));
      // Con tope se bloquea la cuenta: dos solicitudes a la vez no lo superan.
      const gente = await (maximoPorHora === undefined ? consulta : consulta.for("update"));
      const out: Array<AccesoEmitido & { token: string; nombres: string; dni: string }> = [];
      for (const u of gente) {
        if (maximoPorHora !== undefined) {
          const [recientes] = await tx
            .select({ n: count() })
            .from(tokensAcceso)
            .where(
              and(
                eq(tokensAcceso.usuarioId, u.id),
                eq(tokensAcceso.proposito, proposito),
                gt(tokensAcceso.createdAt, new Date(ahora.getTime() - 3_600_000)),
              ),
            );
          if ((recientes?.n ?? 0) >= maximoPorHora) continue;
        }
        await tx
          .update(tokensAcceso)
          .set({ usadoAt: ahora })
          .where(
            and(
              eq(tokensAcceso.usuarioId, u.id),
              eq(tokensAcceso.proposito, proposito),
              isNull(tokensAcceso.usadoAt),
            ),
          );
        const t = nuevoTokenAcceso(ahora);
        await tx
          .insert(tokensAcceso)
          .values({ usuarioId: u.id, hash: t.hash, proposito, expiraAt: t.expiraAt });
        out.push({
          usuarioId: u.id,
          email: u.email,
          token: t.token,
          nombres: u.nombres,
          dni: u.dni,
        });
      }
      return out;
    });
    for (const e of emitidos) {
      await enqueueCorreo(
        contexto.correo
          ? contexto.correo({ ...e, enlace: enlaceActivacion(e.token) })
          : correoAcceso(proposito, e, contexto),
      );
    }
    return emitidos.map(({ usuarioId, email }) => ({ usuarioId, email }));
  }
}

export function enlaceActivacion(token: string): string {
  return urlPortal(`/activar?token=${encodeURIComponent(token)}`);
}

/** Correo de activación / restablecimiento (bloques estructurados, sin HTML). */
export function correoAcceso(
  proposito: PropositoToken,
  e: { email: string; token: string; nombres: string; dni: string },
  contexto: ContextoAcceso = {},
): CorreoPayload {
  const enlace = enlaceActivacion(e.token);
  const vigencia = `El enlace es personal, vence en ${TOKEN_ACCESO_HORAS} horas y solo puede usarse una vez. Si vence, solicita uno nuevo con la opción "¿Primera vez u olvidaste tu clave?" del inicio de sesión.`;
  if (proposito === "RESTABLECER") {
    return {
      para: [e.email],
      aParticipantes: false,
      asunto: "Restablece tu clave del Sistema de Titulación FIPS",
      titulo: "Restablecimiento de clave",
      etiqueta: "Seguridad de la cuenta",
      variante: "informativo",
      saludo: `Hola, ${e.nombres}:`,
      texto:
        "Recibimos una solicitud para restablecer tu clave. Si no la hiciste, ignora este mensaje: tu clave actual sigue vigente.",
      enlace,
      textoEnlace: "Restablecer mi clave",
      nota: vigencia,
    };
  }
  const { codigoExpediente } = contexto;
  if (contexto.perfil === "ASESOR") {
    return {
      para: [e.email],
      aParticipantes: false,
      asunto: "Activa tu acceso al Sistema de Titulación FIPS",
      titulo: "Tu acceso como asesor está listo",
      etiqueta: "Activación de cuenta",
      variante: "exito",
      saludo: `Hola, ${e.nombres}:`,
      texto:
        "La Secretaría del Taller de Tesis te registró como asesor. Crea tu clave para gestionar tu taller, registrar la asistencia y revisar los avances de tus tesistas.",
      datos: [{ etiqueta: "Usuario (DNI)", valor: e.dni }],
      enlace,
      textoEnlace: "Crear mi clave",
      nota: vigencia,
    };
  }
  return {
    para: [e.email],
    aParticipantes: false,
    asunto: codigoExpediente
      ? `¡Solicitud aprobada! Activa tu acceso – Expediente ${codigoExpediente}`
      : "Activa tu acceso al Sistema de Titulación FIPS",
    titulo: codigoExpediente
      ? "Bienvenido(a) al Sistema de Titulación"
      : "Tu portal de titulación está listo",
    etiqueta: codigoExpediente ? "Cuenta creada" : "Activación de cuenta",
    variante: "exito",
    saludo: `Hola, ${e.nombres}:`,
    texto: codigoExpediente
      ? `Tu solicitud fue aprobada y se registró tu expediente de titulación con el código **${codigoExpediente}**. También creamos tu cuenta en el portal.\n\nPara ingresar, crea tu clave con el botón de abajo. Desde el portal podrás seguir tu trámite, cargar documentos y recibir notificaciones.`
      : "Tu cuenta en el portal de titulación está lista. Crea tu clave para consultar tu trámite, cargar tus documentos y recibir notificaciones.",
    datos: [
      ...(codigoExpediente ? [{ etiqueta: "Expediente", valor: codigoExpediente }] : []),
      { etiqueta: "Usuario (DNI)", valor: e.dni },
    ],
    enlace,
    textoEnlace: "Crear mi clave",
    nota: vigencia,
  };
}
