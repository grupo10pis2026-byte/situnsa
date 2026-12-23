import { db, juradosExpediente, sorteosJurado } from "@pis/db";
import {
  DomainError,
  ETIQUETA_MOTIVO_EXCLUSION,
  fail,
  filtrarElegibles,
  type OpcionesSorteo,
  ok,
  type Result,
  sortearJurado,
} from "@pis/domain";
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

export type SortearJuradoInput = ActoSorteo & OpcionesSorteo;

/** Resumen legible del resultado para auditoría y correo. */
export function resumenResultado(r: ReadonlyArray<{ rol: string; nombre: string }>): string {
  return r.map((x) => `${x.rol}: ${x.nombre}`).join("; ");
}

/**
 * Sorteo público del jurado (RF-04, RN-04.1): extrae 3 titulares + 1 suplente
 * del padrón activo, con roles por orden de extracción, y los designa en la
 * misma transacción que el registro del sorteo y la auditoría. No hay vista
 * previa del resultado: el sorteo queda registrado en cuanto se ejecuta.
 */
export class SortearJuradoUseCase {
  constructor(private readonly semilla: () => string = nuevaSemilla) {}

  async execute(
    expedienteId: string,
    input: SortearJuradoInput,
    actor: Actor,
  ): Promise<Result<{ sorteoId: string }, DomainError>> {
    const acto = validarActo(input);
    if (!acto.ok) return acto;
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
      if (ctx.miembros.length > 0) {
        return fail(
          new DomainError(
            "VALIDACION_FALLIDA",
            `El expediente ya tiene ${ctx.miembros.length} miembro(s) del jurado: usa «Reemplazar» o anula el sorteo vigente`,
          ),
        );
      }
      const { elegibles, excluidos } = filtrarElegibles(ctx.candidatos, ctx.exclusion, opciones);
      const semilla = this.semilla();
      const sorteo = sortearJurado(elegibles, rngDesdeSemilla(semilla));
      if (!sorteo.ok) return sorteo;

      // Orden explícito de created_at = orden de extracción (la tabla del cierre ordena por él).
      const base = Date.now();
      await tx.insert(juradosExpediente).values(
        sorteo.value.map((x, i) => ({
          juradoId: x.candidato.id,
          expedienteId,
          instancia: "JURADO",
          rol: x.rol,
          createdAt: new Date(base + i),
        })),
      );
      const persona = (c: (typeof elegibles)[number]) => ({
        juradoId: c.id,
        dni: c.dni,
        nombre: nombreCompleto(c),
      });
      const resultado = sorteo.value.map((x) => ({
        ...persona(x.candidato),
        rol: x.rol,
        orden: x.orden,
      }));
      const fila = await tx
        .insert(sorteosJurado)
        .values({
          expedienteId,
          tipo: "COMPLETO",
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
          sorteadoPor: actorUuid(actor),
        })
        .returning({ id: sorteosJurado.id });
      const sorteoId = fila[0]?.id;
      if (!sorteoId) return fail(new DomainError("VALIDACION_FALLIDA", "No se pudo registrar"));
      // El jurado sorteado pasa a los datos del expediente (ETAPA 02).
      await escribirDatosJurado(tx, expedienteId, datosDeAsignaciones(resultado));

      await appendAuditoria(tx, {
        expedienteId,
        actorId: actorUuid(actor),
        actorDni: actor.dni,
        estadoAnterior: exp.estado,
        estadoNuevo: exp.estado,
        detalle: `Sorteo de jurado (${elegibles.length} elegibles, semilla ${semilla.slice(0, 12)}…): ${resumenResultado(resultado)}`,
      });
      const cierres = await avanzarAutomaticamente(
        tx,
        expedienteId,
        actor,
        new Date(),
        "sorteo de jurado",
      );
      return ok({ sorteoId, resultado, cierres, juradoIds: resultado.map((x) => x.juradoId) });
    });
    if (!r.ok) return r;

    // Solo tras el commit.
    await notificarCierres(r.value.cierres);
    const texto = `Se realizó el sorteo del jurado dictaminador. ${resumenResultado(r.value.resultado)}.`;
    await enqueueCorreo({
      expedienteId,
      asunto: "Resultado del sorteo de jurado",
      titulo: "Sorteo de jurado",
      texto,
    });
    const para = await correosDe(db, r.value.juradoIds);
    if (para.length > 0) {
      await enqueueCorreo({
        expedienteId,
        aParticipantes: false,
        para,
        asunto: "Ha sido sorteado como jurado dictaminador",
        titulo: "Designación por sorteo",
        texto: `${texto} La resolución decanal formalizará la designación.`,
      });
    }
    return ok({ sorteoId: r.value.sorteoId });
  }
}
