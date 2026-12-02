import type { ConfigEncuestaDTO, NuevoLanzamientoInput } from "@pis/contracts";
import {
  type DbExecutor,
  db,
  encuestaLanzamientos,
  encuestaParticipaciones,
  encuestaPreguntas,
  encuestaPuntajes,
  proyectosTaller,
  proyectoTesistas,
  talleres,
  usuarios,
} from "@pis/db";
import {
  DomainError,
  estadoLanzamiento,
  fail,
  ok,
  type Result,
  validarLanzamiento,
  validarTextoPregunta,
} from "@pis/domain";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lte,
  ne,
  sql,
} from "drizzle-orm";
import { DrizzleUnitOfWork } from "../../../infra/db/unit-of-work.js";
import { enqueueCorreo } from "../../../infra/jobs/colas.js";
import { urlPortal } from "../../../infra/mail/correo.service.js";
import { crearNotificaciones } from "../../notificaciones/notificaciones.js";
import { leerParametrosTaller } from "../../taller-config/taller-config.repository.js";
import { hoyLima } from "../sesiones/sesiones.repository.js";
import { appendAuditoriaTaller } from "../taller-auditoria.js";

/**
 * Encuesta configurable (pedido del cliente): una sola encuesta para todos
 * los talleres, que el Administrador edita, y lanzamientos por taller con
 * fecha y plazo. El día del lanzamiento cada alumno recibe el aviso en la
 * campana y por correo; si no responde, no pasa nada.
 */

type Actor = { id: string; dni: string };
type Salida = Promise<Result<ConfigEncuestaDTO, DomainError>>;

const negar = (code: DomainError["code"], m: string) => fail(new DomainError(code, m));

function fechaCorta(iso: string): string {
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}

/** Alumnos del taller que reciben la encuesta: tesistas sin retiro. */
async function inscritos(
  tx: DbExecutor,
  tallerIds: readonly string[],
): Promise<Array<{ tallerId: string; alumnoId: string; email: string; nombres: string }>> {
  if (tallerIds.length === 0) return [];
  return tx
    .select({
      tallerId: proyectosTaller.tallerId,
      alumnoId: proyectoTesistas.alumnoId,
      email: usuarios.email,
      nombres: usuarios.nombres,
    })
    .from(proyectoTesistas)
    .innerJoin(proyectosTaller, eq(proyectosTaller.id, proyectoTesistas.proyectoId))
    .innerJoin(usuarios, eq(usuarios.id, proyectoTesistas.alumnoId))
    .where(
      and(
        inArray(proyectosTaller.tallerId, [...tallerIds]),
        ne(proyectoTesistas.estado, "RETIRADO"),
      ),
    );
}

export async function configEncuesta(
  tx: DbExecutor,
  hoy: string = hoyLima(),
): Promise<ConfigEncuestaDTO> {
  const parametros = await leerParametrosTaller(tx);
  const preguntas = await tx
    .select({
      id: encuestaPreguntas.id,
      texto: encuestaPreguntas.texto,
      orden: encuestaPreguntas.orden,
    })
    .from(encuestaPreguntas)
    .where(eq(encuestaPreguntas.activa, true))
    .orderBy(asc(encuestaPreguntas.orden));
  const usos = preguntas.length
    ? await tx
        .select({ preguntaId: encuestaPuntajes.preguntaId, n: count() })
        .from(encuestaPuntajes)
        .where(
          inArray(
            encuestaPuntajes.preguntaId,
            preguntas.map((p) => p.id),
          ),
        )
        .groupBy(encuestaPuntajes.preguntaId)
    : [];
  const lanzamientos = await tx
    .select({
      id: encuestaLanzamientos.id,
      tallerId: encuestaLanzamientos.tallerId,
      taller: talleres.nombre,
      fechaLanzamiento: encuestaLanzamientos.fechaLanzamiento,
      dias: encuestaLanzamientos.dias,
      fechaLimite: encuestaLanzamientos.fechaLimite,
      avisadoAt: encuestaLanzamientos.avisadoAt,
    })
    .from(encuestaLanzamientos)
    .innerJoin(talleres, eq(talleres.id, encuestaLanzamientos.tallerId))
    .orderBy(desc(encuestaLanzamientos.fechaLanzamiento));
  const alumnos = await inscritos(tx, [...new Set(lanzamientos.map((l) => l.tallerId))]);
  const respondidas = lanzamientos.length
    ? await tx
        .select({ lanzamientoId: encuestaParticipaciones.lanzamientoId, n: count() })
        .from(encuestaParticipaciones)
        .where(
          inArray(
            encuestaParticipaciones.lanzamientoId,
            lanzamientos.map((l) => l.id),
          ),
        )
        .groupBy(encuestaParticipaciones.lanzamientoId)
    : [];
  const lista = await tx
    .select({ id: talleres.id, nombre: talleres.nombre, estado: talleres.estado })
    .from(talleres)
    .where(ne(talleres.estado, "CANCELADO"))
    .orderBy(desc(talleres.fechaInicio));
  return {
    preguntas: preguntas.map((p) => ({
      ...p,
      usos: usos.find((u) => u.preguntaId === p.id)?.n ?? 0,
    })),
    lanzamientos: lanzamientos.map((l) => ({
      id: l.id,
      tallerId: l.tallerId,
      taller: l.taller,
      fechaLanzamiento: l.fechaLanzamiento,
      dias: l.dias,
      fechaLimite: l.fechaLimite,
      estado: estadoLanzamiento(l, hoy),
      invitados: alumnos.filter((a) => a.tallerId === l.tallerId).length,
      respondidas: respondidas.find((r) => r.lanzamientoId === l.id)?.n ?? 0,
      avisadoAt: l.avisadoAt ? l.avisadoAt.toISOString() : null,
    })),
    talleres: lista,
    diasPlazoDefecto: parametros.diasPlazoEncuesta,
    hoy,
  };
}

function registrar(actor: Actor, accion: string): void {
  // Las preguntas no pertenecen a un taller: log estructurado, como P16.
  console.log(JSON.stringify({ canal: "auditoria-encuesta", actor: actor.dni, accion }));
}

async function despues(r: Result<unknown, DomainError>, hoy: string): Salida {
  if (!r.ok) return r;
  return ok(await configEncuesta(db, hoy));
}

export async function crearPregunta(texto: string, actor: Actor): Salida {
  const v = validarTextoPregunta(texto);
  if (!v.ok) return v;
  const r = await new DrizzleUnitOfWork(db).run(async (tx) => {
    const [m] = await tx
      .select({ max: sql<number>`coalesce(max(${encuestaPreguntas.orden}), 0)` })
      .from(encuestaPreguntas)
      .where(eq(encuestaPreguntas.activa, true));
    await tx
      .insert(encuestaPreguntas)
      .values({ texto: v.value, orden: Number(m?.max ?? 0) + 1, creadoPor: actor.id || null });
    registrar(actor, `Agregó la pregunta «${v.value}»`);
    return ok(true);
  });
  return despues(r, hoyLima());
}

export async function editarPregunta(id: string, texto: string, actor: Actor): Salida {
  const v = validarTextoPregunta(texto);
  if (!v.ok) return v;
  const r = await db
    .update(encuestaPreguntas)
    .set({ texto: v.value, updatedAt: new Date() })
    .where(and(eq(encuestaPreguntas.id, id), eq(encuestaPreguntas.activa, true)))
    .returning({ id: encuestaPreguntas.id });
  if (r.length === 0) return negar("NO_ENCONTRADO", "Pregunta no encontrada");
  registrar(actor, `Editó una pregunta: «${v.value}»`);
  return ok(await configEncuesta(db));
}

/** Sin respuestas se borra; con respuestas se retira (los resultados anteriores se conservan). */
export async function eliminarPregunta(id: string, actor: Actor): Salida {
  const r = await new DrizzleUnitOfWork(db).run(async (tx) => {
    const activas = await tx
      .select({ id: encuestaPreguntas.id, texto: encuestaPreguntas.texto })
      .from(encuestaPreguntas)
      .where(eq(encuestaPreguntas.activa, true));
    const p = activas.find((a) => a.id === id);
    if (!p) return negar("NO_ENCONTRADO", "Pregunta no encontrada");
    if (activas.length === 1)
      return negar("REQUISITO_PENDIENTE", "La encuesta necesita al menos una pregunta");
    const [u] = await tx
      .select({ n: count() })
      .from(encuestaPuntajes)
      .where(eq(encuestaPuntajes.preguntaId, id));
    if ((u?.n ?? 0) > 0)
      await tx
        .update(encuestaPreguntas)
        .set({ activa: false, updatedAt: new Date() })
        .where(eq(encuestaPreguntas.id, id));
    else await tx.delete(encuestaPreguntas).where(eq(encuestaPreguntas.id, id));
    registrar(actor, `Quitó la pregunta «${p.texto}»`);
    return ok(true);
  });
  return despues(r, hoyLima());
}

export async function ordenarPreguntas(ids: readonly string[], actor: Actor): Salida {
  const r = await new DrizzleUnitOfWork(db).run(async (tx) => {
    const activas = await tx
      .select({ id: encuestaPreguntas.id })
      .from(encuestaPreguntas)
      .where(eq(encuestaPreguntas.activa, true));
    const iguales =
      ids.length === activas.length &&
      new Set(ids).size === ids.length &&
      activas.every((a) => ids.includes(a.id));
    if (!iguales)
      return negar("VALIDACION_FALLIDA", "El orden debe incluir todas las preguntas una vez");
    for (const [i, id] of ids.entries())
      await tx
        .update(encuestaPreguntas)
        .set({ orden: i + 1, updatedAt: new Date() })
        .where(eq(encuestaPreguntas.id, id));
    registrar(actor, "Cambió el orden de las preguntas");
    return ok(true);
  });
  return despues(r, hoyLima());
}

export async function lanzarEncuesta(
  input: NuevoLanzamientoInput,
  actor: Actor,
  hoy: string = hoyLima(),
): Salida {
  const r = await new DrizzleUnitOfWork(db).run(async (tx) => {
    const [t] = await tx
      .select({
        id: talleres.id,
        nombre: talleres.nombre,
        estado: talleres.estado,
        asesorId: talleres.asesorId,
      })
      .from(talleres)
      .where(eq(talleres.id, input.tallerId))
      .limit(1);
    if (!t) return negar("NO_ENCONTRADO", "Taller no encontrado");
    if (t.estado === "CANCELADO") return negar("REQUISITO_PENDIENTE", "El taller está cancelado");
    if (!t.asesorId)
      return negar(
        "REQUISITO_PENDIENTE",
        "El taller no tiene asesor: la encuesta es sobre el asesor",
      );
    // Un lanzamiento a la vez por taller (bloqueo del taller durante la validación).
    await tx.execute(sql`select 1 from ${talleres} where ${talleres.id} = ${t.id} for update`);
    const existentes = await tx
      .select({
        fechaLanzamiento: encuestaLanzamientos.fechaLanzamiento,
        fechaLimite: encuestaLanzamientos.fechaLimite,
      })
      .from(encuestaLanzamientos)
      .where(eq(encuestaLanzamientos.tallerId, t.id));
    const v = validarLanzamiento({ fecha: input.fecha, dias: input.dias }, hoy, existentes);
    if (!v.ok) return v;
    const [nuevo] = await tx
      .insert(encuestaLanzamientos)
      .values({
        tallerId: t.id,
        fechaLanzamiento: input.fecha,
        dias: input.dias,
        fechaLimite: v.value.fechaLimite,
        creadoPor: actor.id || null,
      })
      .returning({ id: encuestaLanzamientos.id });
    await appendAuditoriaTaller(tx, {
      tallerId: t.id,
      actorId: actor.id || null,
      actorDni: actor.dni,
      accion: "LANZAR_ENCUESTA",
      detalle: `Encuesta del ${fechaCorta(input.fecha)} al ${fechaCorta(v.value.fechaLimite)} (${input.dias} días)`,
    });
    return ok(nuevo?.id ?? "");
  });
  if (!r.ok) return r;
  // Si se lanza hoy, el aviso sale ya (el proceso diario cubre las fechas futuras).
  if (input.fecha <= hoy) await avisarLanzamiento(r.value, hoy);
  return ok(await configEncuesta(db, hoy));
}

export async function cancelarLanzamiento(
  id: string,
  actor: Actor,
  hoy: string = hoyLima(),
): Salida {
  const r = await new DrizzleUnitOfWork(db).run(async (tx) => {
    const [l] = await tx
      .select()
      .from(encuestaLanzamientos)
      .where(eq(encuestaLanzamientos.id, id))
      .limit(1);
    if (!l) return negar("NO_ENCONTRADO", "Lanzamiento no encontrado");
    if (estadoLanzamiento(l, hoy) !== "PROGRAMADA")
      return negar(
        "TRANSICION_INVALIDA",
        "Solo se cancela un lanzamiento que aún no se abre (ya se avisó a los alumnos)",
      );
    await tx.delete(encuestaLanzamientos).where(eq(encuestaLanzamientos.id, id));
    await appendAuditoriaTaller(tx, {
      tallerId: l.tallerId,
      actorId: actor.id || null,
      actorDni: actor.dni,
      accion: "CANCELAR_ENCUESTA",
      detalle: `Se canceló la encuesta programada para el ${fechaCorta(l.fechaLanzamiento)}`,
    });
    return ok(true);
  });
  return despues(r, hoy);
}

/**
 * Avisa a los inscritos (campana + correo) una sola vez por lanzamiento:
 * `avisado_at` se marca en la misma transacción que crea las notificaciones.
 */
export async function avisarLanzamiento(id: string, hoy: string = hoyLima()): Promise<number> {
  const correos: Array<{ email: string; nombres: string }> = [];
  let taller = "";
  let limite = "";
  await new DrizzleUnitOfWork(db).run(async (tx) => {
    const [l] = await tx
      .update(encuestaLanzamientos)
      .set({ avisadoAt: new Date() })
      .where(
        and(
          eq(encuestaLanzamientos.id, id),
          isNull(encuestaLanzamientos.avisadoAt),
          lte(encuestaLanzamientos.fechaLanzamiento, hoy),
          gte(encuestaLanzamientos.fechaLimite, hoy),
        ),
      )
      .returning();
    if (!l) return ok(0);
    const [t] = await tx
      .select({ nombre: talleres.nombre })
      .from(talleres)
      .where(eq(talleres.id, l.tallerId))
      .limit(1);
    taller = t?.nombre ?? "tu taller";
    limite = fechaCorta(l.fechaLimite);
    const alumnos = await inscritos(tx, [l.tallerId]);
    const avisados = await crearNotificaciones(
      tx,
      alumnos.map((a) => ({
        usuarioId: a.alumnoId,
        tipo: "ENCUESTA",
        titulo: "Tienes una encuesta del taller",
        texto: `Cuéntanos cómo va ${taller}. Puedes responderla hasta el ${limite}. Es anónima.`,
        enlace: "/encuesta",
        clave: `encuesta:${l.id}`,
      })),
    );
    for (const a of alumnos)
      if (avisados.includes(a.alumnoId)) correos.push({ email: a.email, nombres: a.nombres });
    await appendAuditoriaTaller(tx, {
      tallerId: l.tallerId,
      actorId: null,
      actorDni: "SISTEMA",
      accion: "AVISO_ENCUESTA",
      detalle: `Encuesta abierta hasta el ${limite}: aviso a ${avisados.length} alumno(s)`,
    });
    return ok(avisados.length);
  });
  // Después del commit (AGENTS.md §3).
  for (const c of correos)
    await enqueueCorreo({
      para: [c.email],
      aParticipantes: false,
      asunto: `Encuesta de satisfacción · ${taller}`,
      titulo: "Tienes una encuesta del Taller de Tesis",
      etiqueta: "Encuesta",
      variante: "informativo",
      saludo: `Hola, ${c.nombres}:`,
      texto:
        "Queremos saber cómo va tu taller. La encuesta es anónima, tiene preguntas del 1 al 5 y toma un par de minutos.",
      datos: [
        { etiqueta: "Taller", valor: taller },
        { etiqueta: "Responder hasta", valor: limite },
      ],
      enlace: urlPortal("/encuesta"),
      textoEnlace: "Responder la encuesta",
      nota: "Si no la respondes no pasa nada: es solo un aviso.",
    });
  return correos.length;
}

/** Proceso diario: lanzamientos que se abren hoy (o se abrieron con el servidor apagado). */
export async function avisarLanzamientosPendientes(hoy: string = hoyLima()): Promise<number> {
  const pendientes = await db
    .select({ id: encuestaLanzamientos.id })
    .from(encuestaLanzamientos)
    .where(
      and(
        isNull(encuestaLanzamientos.avisadoAt),
        lte(encuestaLanzamientos.fechaLanzamiento, hoy),
        gte(encuestaLanzamientos.fechaLimite, hoy),
      ),
    );
  let n = 0;
  for (const p of pendientes) n += await avisarLanzamiento(p.id, hoy);
  return n;
}

/** Lanzamiento abierto del taller hoy (o null). */
export async function lanzamientoAbierto(
  tx: DbExecutor,
  tallerId: string,
  hoy: string,
): Promise<{ id: string; fechaLimite: string } | null> {
  const [l] = await tx
    .select({ id: encuestaLanzamientos.id, fechaLimite: encuestaLanzamientos.fechaLimite })
    .from(encuestaLanzamientos)
    .where(
      and(
        eq(encuestaLanzamientos.tallerId, tallerId),
        lte(encuestaLanzamientos.fechaLanzamiento, hoy),
        gte(encuestaLanzamientos.fechaLimite, hoy),
      ),
    )
    .limit(1);
  return l ?? null;
}

/** Próximo lanzamiento o el último cerrado, para explicar por qué no hay encuesta. */
export async function motivoSinLanzamiento(
  tx: DbExecutor,
  tallerId: string,
  hoy: string,
): Promise<string> {
  const lanzamientos = await tx
    .select({
      fechaLanzamiento: encuestaLanzamientos.fechaLanzamiento,
      fechaLimite: encuestaLanzamientos.fechaLimite,
    })
    .from(encuestaLanzamientos)
    .where(and(eq(encuestaLanzamientos.tallerId, tallerId), isNotNull(encuestaLanzamientos.id)))
    .orderBy(asc(encuestaLanzamientos.fechaLanzamiento));
  const proximo = lanzamientos.find((l) => l.fechaLanzamiento > hoy);
  if (proximo) return `La encuesta se abre el ${fechaCorta(proximo.fechaLanzamiento)}`;
  const ultimo = lanzamientos.at(-1);
  if (ultimo) return `La encuesta cerró el ${fechaCorta(ultimo.fechaLimite)}`;
  return "No hay una encuesta abierta para tu taller";
}
