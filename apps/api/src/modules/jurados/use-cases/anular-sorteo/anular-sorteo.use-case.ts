import { db, jurados, juradosExpediente, sorteosJurado } from "@pis/db";
import { DomainError, type EstadoExpediente, fail, ok, type Result } from "@pis/domain";
import { and, eq } from "drizzle-orm";
import { DrizzleUnitOfWork } from "../../../../infra/db/unit-of-work.js";
import { enqueueCorreo } from "../../../../infra/jobs/colas.js";
import { efectivo } from "../../../cierre/use-cases/cierre.use-cases.js";
import { appendAuditoria } from "../../../expedientes/expedientes.auditoria.js";
import { datosAlRetirar, escribirDatosJurado, leerDatosJurado } from "../../datos-expediente.js";
import { contextoSorteo, expedienteParaSorteo, nombreCompleto } from "../../jurados.repository.js";
import { type Actor, actorUuid } from "../acto-sorteo.js";
import { validarMotivo } from "../reemplazar-jurado/reemplazar-jurado.use-case.js";

/** Antes de pasar a dictamen: aún no corre el plazo de revisión del jurado. */
const ESTADOS_ANULABLES: ReadonlySet<EstadoExpediente> = new Set(["PLAN_APROBADO", "EN_BORRADOR"]);

/** Puro: ¿se puede anular el sorteo en este estado y con estos dictámenes? */
export function puedeAnular(
  estadoEfectivo: EstadoExpediente,
  dictamenes: readonly string[],
): string | null {
  if (!ESTADOS_ANULABLES.has(estadoEfectivo)) {
    return `En ${estadoEfectivo} el jurado ya está en funciones: usa «Reemplazar»`;
  }
  if (dictamenes.some((d) => d !== "PENDIENTE")) {
    return "Algún miembro ya emitió dictamen: no se puede anular el sorteo";
  }
  return null;
}

/**
 * Anula el sorteo completo vigente (error en el acto, impugnación…): libera
 * las designaciones del jurado y marca como ANULADOS ese sorteo y sus
 * reemplazos. No borra nada del historial; habilita un sorteo nuevo.
 */
export class AnularSorteoUseCase {
  async execute(
    expedienteId: string,
    sorteoId: string,
    motivoTexto: string,
    actor: Actor,
  ): Promise<Result<{ sorteoId: string }, DomainError>> {
    const motivo = validarMotivo(motivoTexto);
    if (!motivo.ok) return motivo;

    const uow = new DrizzleUnitOfWork(db);
    const r = await uow.run(async (tx) => {
      const exp = await expedienteParaSorteo(tx, expedienteId);
      if (!exp) return fail(new DomainError("NO_ENCONTRADO", "Expediente no encontrado"));
      const sorteo = (
        await tx
          .select()
          .from(sorteosJurado)
          .where(and(eq(sorteosJurado.id, sorteoId), eq(sorteosJurado.expedienteId, expedienteId)))
          .limit(1)
      )[0];
      if (!sorteo) return fail(new DomainError("NO_ENCONTRADO", "Sorteo no encontrado"));
      if (sorteo.tipo !== "COMPLETO" || sorteo.estado !== "VIGENTE") {
        return fail(
          new DomainError("VALIDACION_FALLIDA", "Solo se anula el sorteo completo vigente"),
        );
      }
      const ctx = await contextoSorteo(tx, exp);
      const bloqueo = puedeAnular(
        efectivo(exp),
        ctx.miembros.map((m) => m.dictamen),
      );
      if (bloqueo) return fail(new DomainError("VALIDACION_FALLIDA", bloqueo));

      // Quita de los datos del expediente los nombres que puso el sorteo.
      const salientes = await tx
        .select({
          rol: juradosExpediente.rol,
          nombres: jurados.nombres,
          apellidos: jurados.apellidos,
          grado: jurados.grado,
        })
        .from(juradosExpediente)
        .innerJoin(jurados, eq(jurados.id, juradosExpediente.juradoId))
        .where(
          and(
            eq(juradosExpediente.expedienteId, expedienteId),
            eq(juradosExpediente.instancia, "JURADO"),
          ),
        );
      await escribirDatosJurado(
        tx,
        expedienteId,
        datosAlRetirar(
          await leerDatosJurado(tx, expedienteId),
          salientes.map((m) => ({ rol: m.rol, nombre: nombreCompleto(m) })),
        ),
      );

      await tx
        .delete(juradosExpediente)
        .where(
          and(
            eq(juradosExpediente.expedienteId, expedienteId),
            eq(juradosExpediente.instancia, "JURADO"),
          ),
        );
      await tx
        .update(sorteosJurado)
        .set({
          estado: "ANULADO",
          anuladoMotivo: motivo.value,
          anuladoPor: actorUuid(actor),
          anuladoAt: new Date(),
        })
        .where(
          and(eq(sorteosJurado.expedienteId, expedienteId), eq(sorteosJurado.estado, "VIGENTE")),
        );
      await appendAuditoria(tx, {
        expedienteId,
        actorId: actorUuid(actor),
        actorDni: actor.dni,
        estadoAnterior: exp.estado,
        estadoNuevo: exp.estado,
        detalle: `Sorteo de jurado anulado (${ctx.miembros.length} designaciones liberadas). Motivo: ${motivo.value}`,
      });
      return ok({ sorteoId });
    });
    if (!r.ok) return r;
    await enqueueCorreo({
      expedienteId,
      asunto: "Sorteo de jurado anulado",
      titulo: "Sorteo anulado",
      texto: `El sorteo del jurado fue anulado. Motivo: ${motivo.value}. Se realizará un nuevo sorteo.`,
    });
    return r;
  }
}
