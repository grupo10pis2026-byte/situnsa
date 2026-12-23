import { db, juradosExpediente, sorteosJurado } from "@pis/db";
import {
  DomainError,
  ETIQUETA_MOTIVO_EXCLUSION,
  esRolSorteo,
  fail,
  filtrarElegibles,
  type OpcionesSorteo,
  ok,
  type Result,
  sortearReemplazo,
} from "@pis/domain";
import { eq } from "drizzle-orm";
import { DrizzleUnitOfWork } from "../../../../infra/db/unit-of-work.js";
import { enqueueCorreo } from "../../../../infra/jobs/colas.js";
import { appendAuditoria } from "../../../expedientes/expedientes.auditoria.js";
import { avanzarAutomaticamente, notificarCierres } from "../../../seguimiento/avance.js";
import { datosDeAsignaciones, escribirDatosJurado } from "../../datos-expediente.js";
import {
  contextoSorteo,
  correosDe,
  expedienteParaSorteo,
  nombreCompleto,
} from "../../jurados.repository.js";
import { nuevaSemilla, rngDesdeSemilla } from "../../rng-semilla.js";
import {
  type Actor,
  type ActoSorteo,
  actorUuid,
  validarActo,
  validarEtapaJurado,
} from "../acto-sorteo.js";

export type ReemplazarJuradoInput = ActoSorteo &
  OpcionesSorteo & {
    vinculoId: string;
    motivo: string;
  };

/** Puro: el motivo del reemplazo es obligatorio (queda en el expediente). */
export function validarMotivo(motivo: string): Result<string, DomainError> {
  const m = motivo.trim();
  if (m.length < 5) {
    return fail(new DomainError("VALIDACION_FALLIDA", "Indica el motivo (mínimo 5 caracteres)"));
  }
  return ok(m);
}

/**
 * Reemplazo de un miembro del jurado (p. ej. se excusa): se sortea una sola
 * persona entre los elegibles (excluye a todo el jurado actual, incluido el
 * saliente) y hereda el rol de la vacante. Solo mientras ese miembro no haya
 * emitido dictamen.
 */
export class ReemplazarJuradoUseCase {
  constructor(private readonly semilla: () => string = nuevaSemilla) {}

  async execute(
    expedienteId: string,
    input: ReemplazarJuradoInput,
    actor: Actor,
  ): Promise<Result<{ sorteoId: string }, DomainError>> {
    const acto = validarActo(input);
    if (!acto.ok) return acto;
    const motivo = validarMotivo(input.motivo);
    if (!motivo.ok) return motivo;
    const opciones: OpcionesSorteo = {
      excluirTerna: input.excluirTerna,
      topeCarga: input.topeCarga,
      excluir: [...(input.excluir ?? [])],
    };

    const uow = new DrizzleUnitOfWork(db);
    const r = await uow.run(async (tx) => {
      const exp = await expedienteParaSorteo(tx, expedienteId);
      if (!exp) return fail(new DomainError("NO_ENCONTRADO", "Expediente no encontrado"));
      const etapa = validarEtapaJurado(exp);
      if (!etapa.ok) return etapa;

      const ctx = await contextoSorteo(tx, exp);
      const vacante = ctx.miembros.find((m) => m.vinculoId === input.vinculoId);
      if (!vacante) {
        return fail(new DomainError("NO_ENCONTRADO", "Ese miembro no integra el jurado"));
      }
      if (vacante.dictamen !== "PENDIENTE") {
        return fail(
          new DomainError(
            "VALIDACION_FALLIDA",
            "Ese miembro ya emitió dictamen: no se reemplaza por sorteo",
          ),
        );
      }
      const rol = vacante.rol;
      if (!esRolSorteo(rol)) {
        return fail(new DomainError("VALIDACION_FALLIDA", `Rol no sorteable: ${rol}`));
      }
      const saliente = ctx.candidatos.find((c) => c.id === vacante.juradoId);

      const { elegibles, excluidos } = filtrarElegibles(ctx.candidatos, ctx.exclusion, opciones);
      const semilla = this.semilla();
      const sorteo = sortearReemplazo(elegibles, rol, rngDesdeSemilla(semilla));
      if (!sorteo.ok) return sorteo;
      const elegido = sorteo.value.candidato;

      await tx.delete(juradosExpediente).where(eq(juradosExpediente.id, vacante.vinculoId));
      await tx.insert(juradosExpediente).values({
        juradoId: elegido.id,
        expedienteId,
        instancia: "JURADO",
        rol,
        // Conserva la posición del saliente en la tabla del cierre.
        createdAt: vacante.createdAt,
      });
      const persona = (c: (typeof elegibles)[number]) => ({
        juradoId: c.id,
        dni: c.dni,
        nombre: nombreCompleto(c),
      });
      const resultado = [{ ...persona(elegido), rol, orden: 1 }];
      const fila = await tx
        .insert(sorteosJurado)
        .values({
          expedienteId,
          tipo: "REEMPLAZO",
          semilla,
          opciones: { ...opciones, excluir: [...(opciones.excluir ?? [])] },
          elegibles: elegibles.map(persona),
          excluidos: excluidos.map((x) => ({
            ...persona(x),
            motivo: ETIQUETA_MOTIVO_EXCLUSION[x.motivo],
          })),
          resultado,
          modalidadActo: input.modalidadActo,
          asistenciaTesista: input.asistenciaTesista,
          justificacion: input.justificacion?.trim() || null,
          grabacionUrl: input.grabacionUrl?.trim() || null,
          motivo: motivo.value,
          sorteadoPor: actorUuid(actor),
        })
        .returning({ id: sorteosJurado.id });
      const sorteoId = fila[0]?.id;
      if (!sorteoId) return fail(new DomainError("VALIDACION_FALLIDA", "No se pudo registrar"));
      await escribirDatosJurado(tx, expedienteId, datosDeAsignaciones(resultado));

      const nombreSaliente = saliente ? nombreCompleto(saliente) : "miembro saliente";
      const detalle = `Reemplazo por sorteo (${rol}): sale ${nombreSaliente}, entra ${nombreCompleto(elegido)}. Motivo: ${motivo.value}`;
      await appendAuditoria(tx, {
        expedienteId,
        actorId: actorUuid(actor),
        actorDni: actor.dni,
        estadoAnterior: exp.estado,
        estadoNuevo: exp.estado,
        detalle,
      });
      const cierres = await avanzarAutomaticamente(
        tx,
        expedienteId,
        actor,
        new Date(),
        "reemplazo de jurado",
      );
      return ok({ sorteoId, cierres, detalle, juradoId: elegido.id });
    });
    if (!r.ok) return r;

    await notificarCierres(r.value.cierres);
    await enqueueCorreo({
      expedienteId,
      asunto: "Reemplazo en el jurado",
      titulo: "Reemplazo de jurado",
      texto: r.value.detalle,
    });
    const para = await correosDe(db, [r.value.juradoId]);
    if (para.length > 0) {
      await enqueueCorreo({
        expedienteId,
        aParticipantes: false,
        para,
        asunto: "Ha sido sorteado como jurado dictaminador",
        titulo: "Designación por sorteo (reemplazo)",
        texto: r.value.detalle,
      });
    }
    return ok({ sorteoId: r.value.sorteoId });
  }
}
