import type { ConfigurarEtiquetasBody, EtiquetasFormatoDTO } from "@pis/contracts";
import { db, formatosEtiquetas } from "@pis/db";
import { DomainError, fail, ok, type Result } from "@pis/domain";
import { DrizzleUnitOfWork } from "../../../../infra/db/unit-of-work.js";
import { esDeMesaDePartes } from "../../catalogo-formatos.js";
import { etiquetasDTO } from "../../etiquetas-formato.js";
import {
  buscarFormatoVigente,
  etiquetasVigentes,
  mayusculasPorFormato,
} from "../../formatos.repository.js";
import { type Actor, bloquearFormato } from "../subir-formato/subir-formato.use-case.js";

export interface ConfigurarEtiquetasInput {
  tipo: string;
  variante: number;
  etiquetas: ConfigurarEtiquetasBody["etiquetas"];
  actor: Actor;
}

/**
 * Define, por etiqueta del formato, si su dato se imprime «Solo mayúsculas» o
 * en «Mayúsculas y minúsculas». Rige para los documentos que se generen desde
 * ahora y se conserva al subir otra versión. La elección de etiquetas que la
 * plantilla vigente ya no usa no se pierde (puede volver una versión anterior).
 */
export class ConfigurarEtiquetasUseCase {
  async execute(
    input: ConfigurarEtiquetasInput,
  ): Promise<Result<EtiquetasFormatoDTO, DomainError>> {
    const uow = new DrizzleUnitOfWork(db);
    return uow.run(async (tx) => {
      await bloquearFormato(tx, input.tipo, input.variante);
      const f = await buscarFormatoVigente(input.tipo, input.variante, tx);
      if (!f) return fail(new DomainError("NO_ENCONTRADO", "Formato no encontrado"));
      if (esDeMesaDePartes(f)) {
        return fail(
          new DomainError(
            "VALIDACION_FALLIDA",
            "Los formatos de Mesa de Partes se entregan en blanco: sus etiquetas no se rellenan",
          ),
        );
      }
      const vigentes = await etiquetasVigentes(f, tx);
      const ajenas = input.etiquetas.filter((e) => !vigentes.includes(e.clave));
      if (ajenas.length > 0) {
        return fail(
          new DomainError(
            "VALIDACION_FALLIDA",
            `La plantilla vigente no tiene estas etiquetas: ${ajenas.map((e) => `<<${e.clave}>>`).join(", ")}`,
          ),
        );
      }
      const previas = (await mayusculasPorFormato(f.variante, tx)).get(f.tipo) ?? {};
      const mayusculas = {
        ...previas,
        ...Object.fromEntries(input.etiquetas.map((e) => [e.clave, e.mayusculas])),
      };
      const valores = {
        mayusculas,
        actualizadoPor: input.actor.id || null,
        updatedAt: new Date(),
      };
      await tx
        .insert(formatosEtiquetas)
        .values({ tipo: f.tipo, variante: f.variante, ...valores })
        .onConflictDoUpdate({
          target: [formatosEtiquetas.tipo, formatosEtiquetas.variante],
          set: valores,
        });
      return ok(etiquetasDTO(f, vigentes, mayusculas));
    });
  }
}
