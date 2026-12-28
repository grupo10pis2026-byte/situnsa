import type { DatoCorreo, ListaCorreo, VarianteCorreo } from "../mail/plantilla-correo.js";
import { enqueue } from "./pg-boss.client.js";

/** Colas del sistema (pg-boss sobre Postgres, sin Redis — Lean). */
export const COLA_CORREOS = "correos";
export const COLA_RECORDATORIOS = "recordatorios";
export const COLA_REVISION_DOCUMENTOS = "revision-documentos";
export const COLA_SYNC_DRIVE = "sync-drive-institucional";
export const COLA_INBOUND_EMAIL = "inbound-email-check";
/** Taller de Tesis: cambios de estado por fecha (spec v1.0 §6). */
export const COLA_ESTADOS_TALLER = "estados-taller";
/** Borra los accesos fallidos que superan su plazo de conservación. */
export const COLA_LIMPIEZA_ACCESOS = "limpieza-accesos";

export const COLAS = {
  NOTIFICACIONES_CORREO: COLA_CORREOS,
  RECORDATORIOS: COLA_RECORDATORIOS,
  REVISION_DOCUMENTOS: COLA_REVISION_DOCUMENTOS,
  SYNC_DRIVE_INSTITUCIONAL: COLA_SYNC_DRIVE,
  INBOUND_EMAIL: COLA_INBOUND_EMAIL,
  ESTADOS_TALLER: COLA_ESTADOS_TALLER,
  LIMPIEZA_ACCESOS: COLA_LIMPIEZA_ACCESOS,
} as const;

/**
 * Correo a encolar (HU-0058/0061/0062). Los destinatarios del expediente se
 * resuelven al enviar (si un correo cambia entre el evento y el envío, se usa
 * el vigente). `codigo/estado` se leen del expediente.
 */
export interface CorreoPayload {
  asunto: string;
  titulo: string;
  texto: string;
  /** Correos explícitos (responsables, usuario que restablece su clave…). */
  para?: string[];
  /** Expediente del evento: aporta código, estado y (opcional) participantes. */
  expedienteId?: string;
  /** Incluir a los participantes del expediente como destinatarios (default true). */
  aParticipantes?: boolean;
  enlace?: string;
  textoEnlace?: string;
  /** Bloques estructurados de la plantilla (ver `plantilla-correo.ts`). */
  variante?: VarianteCorreo;
  etiqueta?: string;
  saludo?: string;
  datos?: DatoCorreo[];
  lista?: ListaCorreo;
  nota?: string;
}

export interface RecordatorioPayload {
  tipo: "revision-manual";
  notadoEn: string;
}
export interface RevisionDocumentoPayload {
  documentoId: string;
  expedienteId: string;
  rutaPdf?: string;
}

/**
 * Encola un correo (best-effort: si la cola cae, el flujo principal ya hizo
 * commit; el error queda en el log y el worker reintenta lo encolado).
 */
export async function enqueueCorreo(payload: CorreoPayload): Promise<void> {
  try {
    await enqueue(COLA_CORREOS, payload, { retryLimit: 3, retryDelay: 60 });
  } catch (err) {
    console.error("[colas] no se pudo encolar correo", err);
  }
}
/**
 * Encola la revisión automática de un documento (Tarea 3).
 * pg-boss reintenta hasta 3 veces con 60 segundos de espera si hay fallos transitorios.
 */
export async function enqueueRevisionDocumento(payload: RevisionDocumentoPayload): Promise<void> {
  try {
    await enqueue(COLA_REVISION_DOCUMENTOS, payload, { retryLimit: 3, retryDelay: 60 });
  } catch (err) {
    console.error("[colas] no se pudo encolar la revisión del documento", err);
  }
}
