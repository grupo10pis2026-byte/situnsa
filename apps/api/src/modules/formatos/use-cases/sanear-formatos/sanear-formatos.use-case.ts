import { db, plantillasFormato } from "@pis/db";
import { DomainError, fail, ok, type Result } from "@pis/domain";
import { eq } from "drizzle-orm";
import { DrizzleUnitOfWork } from "../../../../infra/db/unit-of-work.js";
import { etiquetasDeDocx } from "../../../../infra/docx/analizar-plantilla.js";
import { obtenerPlantillaDocx } from "../../../../infra/docx/render-docx.js";
import { sanearPlantilla } from "../../../../infra/docx/sanear-plantilla.js";
import { LocalStorageService } from "../../../../infra/storage/local-storage.service.js";
import { esDeMesaDePartes } from "../../catalogo-formatos.js";
import {
  catalogoVigente,
  listarVersiones,
  tieneBase,
  type VersionRow,
} from "../../formatos.repository.js";
import {
  advertenciasDeFormato,
  bloquearFormato,
  registrarVersionFormato,
} from "../subir-formato/subir-formato.use-case.js";

export type EstadoSaneamiento = "CUMPLE" | "PENDIENTE" | "SANEADO" | "ERROR";

export interface FormatoSaneado {
  readonly tipo: string;
  readonly variante: number;
  readonly nombre: string;
  readonly version: number;
  readonly versionNueva: number | null;
  readonly estado: EstadoSaneamiento;
  readonly cambios: readonly string[];
  readonly revisar: readonly string[];
  readonly error: string | null;
  /** El sistema trae una plantilla base corregida para este formato. */
  readonly tieneBase: boolean;
}

/**
 * Lleva a las normas la versión activa de cada formato subido por el área.
 * `aplicar = false` solo informa. Al aplicar crea una versión nueva y la activa:
 * la anterior queda en el historial (nada se borra). Repetirlo no cambia nada.
 */
export class SanearFormatosUseCase {
  constructor(private readonly storage = new LocalStorageService()) {}

  async execute(opciones: { aplicar: boolean }): Promise<FormatoSaneado[]> {
    const activas = (await listarVersiones())
      .filter((v) => v.activa)
      .sort((a, b) => a.tipo.localeCompare(b.tipo) || a.variante - b.variante);
    const informe: FormatoSaneado[] = [];
    for (const v of activas) informe.push(await this.sanear(v, opciones.aplicar));
    return informe;
  }

  private async sanear(v: VersionRow, aplicar: boolean): Promise<FormatoSaneado> {
    const formato = (await catalogoVigente(undefined, { incluirArchivados: true })).find(
      (f) => f.tipo === v.tipo && f.variante === v.variante,
    );
    const fila = {
      tipo: v.tipo,
      variante: v.variante,
      nombre: formato?.nombre ?? v.nombreArchivo,
      version: v.version,
      versionNueva: null,
      cambios: [],
      revisar: [],
      error: null,
      tieneBase: formato ? tieneBase(formato) : false,
    };
    if (!formato) {
      return { ...fila, estado: "ERROR", error: "El formato ya no está en el catálogo" };
    }
    const bytes = await this.storage.leer(v.ruta);
    if (!bytes) return { ...fila, estado: "ERROR", error: `Falta el archivo ${v.ruta}` };
    const s = sanearPlantilla(bytes, {
      tipo: v.tipo,
      variante: v.variante,
      mesaDePartes: esDeMesaDePartes(formato),
    });
    if (!s) return { ...fila, estado: "ERROR", error: "El archivo no es un DOCX válido" };
    const informe = { ...fila, cambios: s.cambios, revisar: s.revisar };
    if (s.cambios.length === 0) return { ...informe, estado: "CUMPLE" };
    if (!aplicar) return { ...informe, estado: "PENDIENTE" };

    const base = formato.etapaBase
      ? obtenerPlantillaDocx(formato.tipo, formato.etapaBase, formato.variante)
      : null;
    let rutaGuardada: string | null = null;
    let r: Result<VersionRow, DomainError>;
    try {
      r = await new DrizzleUnitOfWork(db).run(async (tx) => {
        await bloquearFormato(tx, v.tipo, v.variante);
        const [actual] = await tx
          .select({ activa: plantillasFormato.activa })
          .from(plantillasFormato)
          .where(eq(plantillasFormato.id, v.id));
        if (!actual?.activa) {
          return fail(
            new DomainError("VALIDACION_FALLIDA", "Cambió mientras se saneaba: vuelva a ejecutar"),
          );
        }
        const nueva = await registrarVersionFormato(
          tx,
          this.storage,
          {
            tipo: v.tipo,
            variante: v.variante,
            nombreArchivo: v.nombreArchivo,
            analisis: {
              buffer: s.buffer,
              etiquetas: s.etiquetas,
              reparadas: 0,
              apellidos: [],
              autoridades: [],
            },
            advertencias: advertenciasDeFormato(
              formato.etapa,
              s.etiquetas,
              base ? etiquetasDeDocx(base) : [],
              0,
            ),
            nota: `Saneamiento automático de la v${v.version}: ${s.cambios.join("; ")}`,
            actor: { id: "", dni: "" },
          },
          (ruta) => {
            rutaGuardada = ruta;
          },
        );
        return nueva.ok ? ok(nueva.value) : nueva;
      });
    } catch (err) {
      if (rutaGuardada) await this.storage.delete(rutaGuardada);
      return {
        ...informe,
        estado: "ERROR",
        error: err instanceof Error ? err.message : String(err),
      };
    }
    if (!r.ok) {
      if (rutaGuardada) await this.storage.delete(rutaGuardada);
      return { ...informe, estado: "ERROR", error: r.error.message };
    }
    return { ...informe, estado: "SANEADO", versionNueva: r.value.version };
  }
}
