import { autoridadesContract } from "@pis/contracts";
import { autoridades, db, usuarios } from "@pis/db";
import { DomainError } from "@pis/domain";
import { initServer } from "@ts-rest/fastify";
import { and, desc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { autorizar, denegado } from "../../infra/auth/autorizacion.js";
import { errorEnvelope } from "../../infra/http/errores.js";
import { OPCIONES_TS_REST } from "../../infra/http/manejador-errores.js";
import { requireAuth } from "../../middleware/require-auth.js";

const s = initServer();

export function registerAutoridadesRoutes(app: FastifyInstance): void {
  const router = s.router(autoridadesContract, {
    listar: async ({ query, request }) => {
      const a = await autorizar(request.actor, { permiso: ["expediente", "ver"] });
      if (!a.ok) return denegado(a);

      const conditions = [];
      if (query.tipo) {
        conditions.push(eq(autoridades.tipo, query.tipo));
      }
      if (query.activo !== undefined && query.activo !== "") {
        conditions.push(eq(autoridades.activo, query.activo === "true"));
      }

      const rows = await db
        .select()
        .from(autoridades)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(autoridades.createdAt));

      // Si se buscan asesores o coasesores o todas, y no hay aún en autoridades,
      // verificar si hay en usuarios para no perder retrocompatibilidad
      let items = rows.map((r) => ({
        id: r.id,
        tipo: r.tipo as "PRESIDENTE" | "SECRETARIO" | "ASESOR" | "CO_ASESOR",
        dni: r.dni,
        nombres: r.nombres,
        apellidos: r.apellidos,
        email: r.email,
        telefono: r.telefono,
        grado: r.grado,
        activo: r.activo,
        createdAt: r.createdAt.toISOString(),
      }));

      // Sincronizar asesores legacy desde usuarios si aplica
      if (!query.tipo || query.tipo === "ASESOR") {
        const dnisExistentes = new Set(items.map((i) => i.dni));
        const usuariosAsesores = await db
          .select()
          .from(usuarios)
          .where(eq(usuarios.rol, "ASESOR"));

        for (const u of usuariosAsesores) {
          if (!dnisExistentes.has(u.dni)) {
            // Guardar en autoridades para futuras consultas
            try {
              const [creado] = await db
                .insert(autoridades)
                .values({
                  tipo: "ASESOR",
                  dni: u.dni,
                  nombres: u.nombres,
                  apellidos: u.apellidos,
                  email: u.email,
                  telefono: u.telefono,
                  grado: u.grado,
                  activo: u.activo,
                })
                .returning();
              if (creado) {
                items.push({
                  id: creado.id,
                  tipo: "ASESOR",
                  dni: creado.dni,
                  nombres: creado.nombres,
                  apellidos: creado.apellidos,
                  email: creado.email,
                  telefono: creado.telefono,
                  grado: creado.grado,
                  activo: creado.activo,
                  createdAt: creado.createdAt.toISOString(),
                });
                dnisExistentes.add(u.dni);
              }
            } catch {
              // Si ya existe ignorar
            }
          }
        }
      }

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
          .insert(autoridades)
          .values({
            tipo: body.tipo,
            dni: body.dni,
            nombres: body.nombres.trim(),
            apellidos: body.apellidos.trim(),
            email: body.email.trim().toLowerCase(),
            telefono: body.telefono?.trim() ?? null,
            grado: body.grado?.trim() ?? null,
            activo: true,
          })
          .returning();

        if (!creado) {
          return {
            status: 400 as const,
            body: errorEnvelope("VALIDACION_FALLIDA", "No se pudo registrar la autoridad"),
          };
        }

        // Si es ASESOR o CO_ASESOR, asegurar que exista en usuarios con rol ASESOR para talleres
        const rolAsignar = body.tipo === "ASESOR" || body.tipo === "CO_ASESOR" ? "ASESOR" : "JURADO";
        const existeUsuario = await db
          .select({ id: usuarios.id })
          .from(usuarios)
          .where(eq(usuarios.dni, body.dni))
          .limit(1);

        if (!existeUsuario[0]) {
          try {
            await db.insert(usuarios).values({
              dni: body.dni,
              nombres: body.nombres.trim(),
              apellidos: body.apellidos.trim(),
              email: body.email.trim().toLowerCase(),
              telefono: body.telefono?.trim() ?? null,
              grado: body.grado?.trim() ?? null,
              rol: rolAsignar,
              activo: true,
              passwordHash: null,
            });
          } catch {
            // No bloquear si el correo coincide con otro rol
          }
        }

        return {
          status: 201 as const,
          body: {
            id: creado.id,
            tipo: creado.tipo as "PRESIDENTE" | "SECRETARIO" | "ASESOR" | "CO_ASESOR",
            dni: creado.dni,
            nombres: creado.nombres,
            apellidos: creado.apellidos,
            email: creado.email,
            telefono: creado.telefono,
            grado: creado.grado,
            activo: creado.activo,
            createdAt: creado.createdAt.toISOString(),
          },
        };
      } catch (err) {
        throw new DomainError("VALIDACION_FALLIDA", "Ya existe una autoridad con este DNI y tipo");
      }
    },

    actualizar: async ({ params, body, request }) => {
      const a = await autorizar(request.actor, { permiso: ["expediente", "editar"] });
      if (!a.ok) return denegado(a);

      const filas = await db
        .select()
        .from(autoridades)
        .where(eq(autoridades.id, params.id))
        .limit(1);

      const actual = filas[0];
      if (!actual) {
        return {
          status: 404 as const,
          body: errorEnvelope("NO_ENCONTRADO", "Autoridad no encontrada"),
        };
      }

      const updateData: Partial<typeof autoridades.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (body.tipo !== undefined) updateData.tipo = body.tipo;
      if (body.dni !== undefined) updateData.dni = body.dni;
      if (body.nombres !== undefined) updateData.nombres = body.nombres.trim();
      if (body.apellidos !== undefined) updateData.apellidos = body.apellidos.trim();
      if (body.email !== undefined) updateData.email = body.email.trim().toLowerCase();
      if (body.telefono !== undefined) updateData.telefono = body.telefono?.trim() ?? null;
      if (body.grado !== undefined) updateData.grado = body.grado?.trim() ?? null;
      if (body.activo !== undefined) updateData.activo = body.activo;

      const [modificado] = await db
        .update(autoridades)
        .set(updateData)
        .where(eq(autoridades.id, params.id))
        .returning();

      if (!modificado) {
        return {
          status: 400 as const,
          body: errorEnvelope("VALIDACION_FALLIDA", "No se pudo actualizar la autoridad"),
        };
      }

      // Sincronizar usuario correspondiente si existe
      try {
        await db
          .update(usuarios)
          .set({
            nombres: modificado.nombres,
            apellidos: modificado.apellidos,
            telefono: modificado.telefono,
            grado: modificado.grado,
            activo: modificado.activo,
          })
          .where(eq(usuarios.dni, actual.dni));
      } catch {
        // Ignorar si no existe usuario
      }

      return {
        status: 200 as const,
        body: {
          id: modificado.id,
          tipo: modificado.tipo as "PRESIDENTE" | "SECRETARIO" | "ASESOR" | "CO_ASESOR",
          dni: modificado.dni,
          nombres: modificado.nombres,
          apellidos: modificado.apellidos,
          email: modificado.email,
          telefono: modificado.telefono,
          grado: modificado.grado,
          activo: modificado.activo,
          createdAt: modificado.createdAt.toISOString(),
        },
      };
    },

    eliminar: async ({ params, request }) => {
      const a = await autorizar(request.actor, { permiso: ["expediente", "editar"] });
      if (!a.ok) return denegado(a);

      const filas = await db
        .select()
        .from(autoridades)
        .where(eq(autoridades.id, params.id))
        .limit(1);

      if (!filas[0]) {
        return {
          status: 404 as const,
          body: errorEnvelope("NO_ENCONTRADO", "Autoridad no encontrada"),
        };
      }

      await db.delete(autoridades).where(eq(autoridades.id, params.id));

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
