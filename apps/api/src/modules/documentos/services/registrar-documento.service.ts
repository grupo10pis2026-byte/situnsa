import { randomUUID } from "node:crypto";
import { db, documentos, expedientes } from "@pis/db";
import { fail, ok, type Result } from "@pis/domain";
import { and, desc, eq, sql } from "drizzle-orm";
import type PgBoss from "pg-boss";
import { DrizzleUnitOfWork } from "../../../infra/db/unit-of-work.js";
import { COLAS } from "../../../infra/jobs/colas.js";
import { getBoss } from "../../../infra/jobs/pg-boss.client.js";
import type { AlmacenamientoPort } from "../../../infra/storage/almacenamiento.port.js";
import { LocalStorageService } from "../../../infra/storage/local-storage.service.js";
import { appendAuditoria } from "../../expedientes/expedientes.auditoria.js";

export interface IngestaDocumentoInput {
  expedienteId: string;
  tipo: string;
  filenameOriginal: string;
  bytes: Uint8Array;
  origen: "WEB" | "CORREO" | "SISTEMA";
  origenMetadata?: string;
  /** `id` null = proceso del sistema (p. ej. el lector de correo); `dni` entra al hash. */
  actor: { id: string | null; dni: string };
  etapa?: string;
}

export interface DocumentoRegistradoOutput {
  id: string;
  rutaLocal: string;
  sha256: string;
  version: number;
}

const MAX_BYTES = 50 * 1024 * 1024;
/** El tipo forma parte del nombre del archivo: solo claves de catálogo. */
const TIPO_VALIDO = /^[A-Z0-9_]{1,64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Ingesta de documentos fuera del upload web (adjuntos de correo, sistema).
 * Mismas garantías que `SubirDocumentoUseCase`: versión por expediente y tipo
 * serializada con advisory lock, archivo dentro de `DOCS_VOLUME_PATH`, fila y
 * evento de custodia en la MISMA transacción, y el archivo se retira si la
 * transacción no confirma.
 */
export class RegistrarDocumentoService {
  constructor(
    private readonly boss?: PgBoss,
    private readonly storage: AlmacenamientoPort = new LocalStorageService(),
  ) {}

  async procesar(input: IngestaDocumentoInput): Promise<Result<DocumentoRegistradoOutput, string>> {
    // 1. Validaciones sin tocar disco ni BD.
    if (input.bytes.length < 5) {
      return fail("El archivo es demasiado pequeño o inválido.");
    }
    if (input.bytes.length > MAX_BYTES) {
      return fail("El archivo excede el límite de 50 MB.");
    }
    const header = String.fromCharCode(...input.bytes.slice(0, 5));
    if (!header.startsWith("%PDF-")) {
      return fail("El archivo no es un PDF válido (cabecera corrupta o formato incompatible).");
    }
    if (!TIPO_VALIDO.test(input.tipo)) {
      return fail(`Tipo de documento inválido: ${input.tipo}`);
    }
    if (!UUID.test(input.expedienteId)) {
      return fail("Expediente no encontrado.");
    }

    // 2. Fila + custodia en una transacción; el archivo se escribe dentro y se
    //    borra si no hay commit (Result fallido o excepción).
    let rutaEscrita: string | null = null;
    const uow = new DrizzleUnitOfWork(db);
    const r = await uow
      .run(async (tx) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtextextended(${`${input.expedienteId}:${input.tipo}`}, 0))`,
        );
        const [exp] = await tx
          .select({ estado: expedientes.estado })
          .from(expedientes)
          .where(eq(expedientes.id, input.expedienteId))
          .limit(1);
        if (!exp) return fail("Expediente no encontrado.");
        if (exp.estado === "ANULADO") return fail("El expediente está anulado.");

        const [ultimo] = await tx
          .select({ version: documentos.version })
          .from(documentos)
          .where(
            and(eq(documentos.expedienteId, input.expedienteId), eq(documentos.tipo, input.tipo)),
          )
          .orderBy(desc(documentos.version))
          .limit(1);
        const version = (ultimo?.version ?? 0) + 1;

        const { ruta, sha256 } = await this.storage.save(
          input.expedienteId,
          `${input.tipo}_v${version}_${randomUUID()}.pdf`,
          input.bytes,
        );
        rutaEscrita = ruta;

        const [nuevoDoc] = await tx
          .insert(documentos)
          .values({
            expedienteId: input.expedienteId,
            tipo: input.tipo,
            etapa: input.etapa ?? "E1",
            ruta,
            version,
            sha256,
            estado: "CARGADO",
            origen: input.origen,
            origenMetadata: input.origenMetadata,
            driveSyncEstado:
              process.env.GOOGLE_DRIVE_ENABLED === "true" ? "PENDIENTE" : "NO_APLICA",
          })
          .returning({ id: documentos.id });
        if (!nuevoDoc) return fail("Error al persistir el registro del documento.");

        await appendAuditoria(tx, {
          expedienteId: input.expedienteId,
          actorId: input.actor.id,
          actorDni: input.actor.dni,
          estadoAnterior: exp.estado,
          estadoNuevo: exp.estado,
          detalle: `Documento ${input.tipo} v${version} recibido por ${input.origen.toLowerCase()} (sha256 ${sha256.slice(0, 12)}…)`,
        });
        return ok({ id: nuevoDoc.id, rutaLocal: ruta, sha256, version });
      })
      .catch(async (err: unknown) => {
        if (rutaEscrita) await this.storage.delete?.(rutaEscrita)?.catch(() => undefined);
        throw err;
      });
    if (!r.ok) {
      if (rutaEscrita) await this.storage.delete?.(rutaEscrita)?.catch(() => undefined);
      return r;
    }

    // 3. Sincronización con Drive, solo tras el commit.
    if (process.env.GOOGLE_DRIVE_ENABLED === "true") {
      try {
        const bossClient = this.boss ?? (await getBoss());
        await bossClient.send(
          COLAS.SYNC_DRIVE_INSTITUCIONAL,
          { documentoId: r.value.id, expedienteId: input.expedienteId },
          { retryLimit: 5, retryDelay: 30, retryBackoff: true },
        );
      } catch (err) {
        console.error("[RegistrarDocumentoService] no se pudo encolar sync drive", err);
      }
    }
    return r;
  }
}
