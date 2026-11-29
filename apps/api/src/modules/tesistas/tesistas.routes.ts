import { tesistasContract } from "@pis/contracts";
import { db, expedientes, usuarios } from "@pis/db";
import { DomainError } from "@pis/domain";
import { initServer } from "@ts-rest/fastify";
import { and, desc, eq, ilike, or } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { autorizar, denegado } from "../../infra/auth/autorizacion.js";
import { errorEnvelope } from "../../infra/http/errores.js";
import { OPCIONES_TS_REST } from "../../infra/http/manejador-errores.js";
import { requireAuth } from "../../middleware/require-auth.js";

const s = initServer();

export function registerTesistasRoutes(app: FastifyInstance): void {
  const router = s.router(tesistasContract, {
    listar: async ({ query, request }) => {
      const a = await autorizar(request.actor, { permiso: ["expediente", "ver"] });
      if (!a.ok) return denegado(a);

      const conditions = [eq(usuarios.rol, "TESISTA")];
      if (query.activo !== undefined && query.activo !== "") {
        conditions.push(eq(usuarios.activo, query.activo === "true"));
      }

      if (query.q && query.q.trim()) {
        const search = `%${query.q.trim()}%`;
        conditions.push(
          or(
            ilike(usuarios.dni, search),
            ilike(usuarios.cui, search),
            ilike(usuarios.nombres, search),
            ilike(usuarios.apellidos, search),
            ilike(usuarios.email, search),
          )!,
        );
      }

      const rows = await db
        .select()
        .from(usuarios)
        .where(and(...conditions))
        .orderBy(desc(usuarios.createdAt));

      // Consultar expedientes para asociar info de trámite
      const exps = await db
        .select({
          id: expedientes.id,
          codigo: expedientes.codigo,
          programa: expedientes.programa,
          modalidad: expedientes.modalidad,
          titulo: expedientes.titulo,
          participante1Id: expedientes.participante1Id,
          participante2Id: expedientes.participante2Id,
        })
        .from(expedientes);

      const expPorUsuario = new Map<
        string,
        { codigo: string; programa: string; modalidad: string; titulo: string }
      >();
      for (const e of exps) {
        if (e.participante1Id && !expPorUsuario.has(e.participante1Id)) {
          expPorUsuario.set(e.participante1Id, {
            codigo: e.codigo,
            programa: e.programa,
            modalidad: e.modalidad,
            titulo: e.titulo,
          });
        }
        if (e.participante2Id && !expPorUsuario.has(e.participante2Id)) {
          expPorUsuario.set(e.participante2Id, {
            codigo: e.codigo,
            programa: e.programa,
            modalidad: e.modalidad,
            titulo: e.titulo,
          });
        }
      }

      const items = rows.map((u) => {
        const exp = expPorUsuario.get(u.id);
        return {
          id: u.id,
          dni: u.dni,
          cui: u.cui,
          nombres: u.nombres,
          apellidos: u.apellidos,
          email: u.email,
          telefono: u.telefono,
          nacionalidad: u.nacionalidad,
          ciudad: u.ciudad,
          direccion: u.direccion,
          grado: u.grado,
          activo: u.activo,
          expedienteCodigo: exp?.codigo ?? null,
          programa: exp?.programa ?? null,
          modalidad: exp?.modalidad ?? null,
          titulo: exp?.titulo ?? null,
          createdAt: u.createdAt.toISOString(),
        };
      });

      return {
        status: 200 as const,
        body: { items },
      };
    },

    crear: async ({ body, request }) => {
      const a = await autorizar(request.actor, { permiso: ["expediente", "editar"] });
      if (!a.ok) return denegado(a);

      try {
        const [creado] = await db
          .insert(usuarios)
          .values({
            dni: body.dni,
            cui: body.cui?.trim() ?? null,
            nombres: body.nombres.trim(),
            apellidos: body.apellidos.trim(),
            email: body.email.trim().toLowerCase(),
            telefono: body.telefono?.trim() ?? null,
            nacionalidad: body.nacionalidad?.trim() ?? null,
            ciudad: body.ciudad?.trim() ?? null,
            direccion: body.direccion?.trim() ?? null,
            grado: body.grado?.trim() ?? null,
            rol: "TESISTA",
            activo: true,
            passwordHash: null,
          })
          .returning();

        if (!creado) {
          return {
            status: 400 as const,
            body: errorEnvelope("VALIDACION_FALLIDA", "No se pudo registrar el tesista"),
          };
        }

        return {
          status: 201 as const,
          body: {
            id: creado.id,
            dni: creado.dni,
            cui: creado.cui,
            nombres: creado.nombres,
            apellidos: creado.apellidos,
            email: creado.email,
            telefono: creado.telefono,
            nacionalidad: creado.nacionalidad,
            ciudad: creado.ciudad,
            direccion: creado.direccion,
            grado: creado.grado,
            activo: creado.activo,
            expedienteCodigo: null,
            programa: null,
            modalidad: null,
            titulo: null,
            createdAt: creado.createdAt.toISOString(),
          },
        };
      } catch (err) {
        throw new DomainError("VALIDACION_FALLIDA", "DNI o correo ya registrado para otro usuario");
      }
    },

    actualizar: async ({ params, body, request }) => {
      const a = await autorizar(request.actor, { permiso: ["expediente", "editar"] });
      if (!a.ok) return denegado(a);

      const filas = await db
        .select()
        .from(usuarios)
        .where(eq(usuarios.id, params.id))
        .limit(1);

      const actual = filas[0];
      if (!actual) {
        return {
          status: 404 as const,
          body: errorEnvelope("NO_ENCONTRADO", "Tesista no encontrado"),
        };
      }

      const updateData: Partial<typeof usuarios.$inferInsert> = {};
      if (body.dni !== undefined) updateData.dni = body.dni;
      if (body.cui !== undefined) updateData.cui = body.cui?.trim() ?? null;
      if (body.nombres !== undefined) updateData.nombres = body.nombres.trim();
      if (body.apellidos !== undefined) updateData.apellidos = body.apellidos.trim();
      if (body.email !== undefined) updateData.email = body.email.trim().toLowerCase();
      if (body.telefono !== undefined) updateData.telefono = body.telefono?.trim() ?? null;
      if (body.nacionalidad !== undefined) updateData.nacionalidad = body.nacionalidad?.trim() ?? null;
      if (body.ciudad !== undefined) updateData.ciudad = body.ciudad?.trim() ?? null;
      if (body.direccion !== undefined) updateData.direccion = body.direccion?.trim() ?? null;
      if (body.grado !== undefined) updateData.grado = body.grado?.trim() ?? null;
      if (body.activo !== undefined) updateData.activo = body.activo;

      try {
        const [modificado] = await db
          .update(usuarios)
          .set(updateData)
          .where(eq(usuarios.id, params.id))
          .returning();

        if (!modificado) {
          return {
            status: 400 as const,
            body: errorEnvelope("VALIDACION_FALLIDA", "No se pudo actualizar el tesista"),
          };
        }

        // Obtener expediente asociado si existe
        const expFilas = await db
          .select({
            codigo: expedientes.codigo,
            programa: expedientes.programa,
            modalidad: expedientes.modalidad,
            titulo: expedientes.titulo,
          })
          .from(expedientes)
          .where(
            or(
              eq(expedientes.participante1Id, modificado.id),
              eq(expedientes.participante2Id, modificado.id),
            ),
          )
          .limit(1);

        const exp = expFilas[0];

        return {
          status: 200 as const,
          body: {
            id: modificado.id,
            dni: modificado.dni,
            cui: modificado.cui,
            nombres: modificado.nombres,
            apellidos: modificado.apellidos,
            email: modificado.email,
            telefono: modificado.telefono,
            nacionalidad: modificado.nacionalidad,
            ciudad: modificado.ciudad,
            direccion: modificado.direccion,
            grado: modificado.grado,
            activo: modificado.activo,
            expedienteCodigo: exp?.codigo ?? null,
            programa: exp?.programa ?? null,
            modalidad: exp?.modalidad ?? null,
            titulo: exp?.titulo ?? null,
            createdAt: modificado.createdAt.toISOString(),
          },
        };
      } catch (err) {
        throw new DomainError("VALIDACION_FALLIDA", "DNI o correo duplicado");
      }
    },

    eliminar: async ({ params, request }) => {
      const a = await autorizar(request.actor, { permiso: ["expediente", "editar"] });
      if (!a.ok) return denegado(a);

      const filas = await db
        .select()
        .from(usuarios)
        .where(eq(usuarios.id, params.id))
        .limit(1);

      if (!filas[0]) {
        return {
          status: 404 as const,
          body: errorEnvelope("NO_ENCONTRADO", "Tesista no encontrado"),
        };
      }

      // Verificar si tiene expedientes asociados
      const vinculados = await db
        .select({ id: expedientes.id })
        .from(expedientes)
        .where(
          or(
            eq(expedientes.participante1Id, params.id),
            eq(expedientes.participante2Id, params.id),
          ),
        )
        .limit(1);

      if (vinculados.length > 0) {
        // Desactivar en lugar de borrar para mantener integridad referencial
        await db.update(usuarios).set({ activo: false }).where(eq(usuarios.id, params.id));
      } else {
        try {
          await db.delete(usuarios).where(eq(usuarios.id, params.id));
        } catch {
          await db.update(usuarios).set({ activo: false }).where(eq(usuarios.id, params.id));
        }
      }

      return {
        status: 200 as const,
        body: { ok: true as const, id: params.id },
      };
    },
  });

  void app.register(async (scoped) => {
    scoped.addHook("preHandler", requireAuth);
    await scoped.register(s.plugin(router), OPCIONES_TS_REST);
  });
}
