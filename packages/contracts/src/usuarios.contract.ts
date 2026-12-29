import { initContract } from "@ts-rest/core";
import { z } from "zod";
import { ErrorEnvelopeSchema } from "./api-conventions.js";
import { RolUsuarioSchema } from "./enums.js";
import { ApellidosDTO } from "./persona.schema.js";

/**
 * Gestión de cuentas (página Usuarios, solo administración: `seguridad.*`).
 * El personal (Administración, Secretaría, Decanato) se da de alta aquí; tesistas
 * y asesores nacen en sus flujos, pero aquí se activan, desactivan, desbloquean
 * y reciben su enlace de acceso. Nunca se borra una cuenta: se desactiva.
 */

export const RolPersonalSchema = z.enum(["ADMIN_FIPS", "SECRETARIA", "DECANO"]);
export const EstadoCuentaSchema = z.enum(["ACTIVA", "SIN_ACTIVAR", "BLOQUEADA", "DESACTIVADA"]);

export const UsuarioDTOSchema = z.object({
  id: z.string().uuid(),
  dni: z.string(),
  nombres: z.string(),
  ...ApellidosDTO,
  email: z.string(),
  rol: RolUsuarioSchema,
  activo: z.boolean(),
  /** Ya fijó su clave (si no, solo entra con un enlace de activación). */
  tieneClave: z.boolean(),
  bloqueadoHasta: z.string().nullable(),
  estado: EstadoCuentaSchema,
  /** Último inicio de sesión (ISO) o null si nunca entró. */
  ultimoAcceso: z.string().nullable(),
  creadoEn: z.string(),
});

export const CrearUsuarioSchema = z.object({
  dni: z.string().max(20),
  nombres: z.string().max(200),
  apellidoPaterno: z.string().max(200),
  apellidoMaterno: z.string().max(200).default(""),
  email: z.string().max(255),
  rol: RolPersonalSchema,
});

export const EditarUsuarioSchema = z.object({
  activo: z.boolean().optional(),
  rol: RolPersonalSchema.optional(),
  /** Solo del personal: tesistas y asesores lo corrigen en su propia ficha. */
  email: z.string().max(255).optional(),
});

export const AccesoEnviadoSchema = z.object({
  /** ACTIVACION si aún no tiene clave; RESTABLECER si ya la tenía. */
  tipo: z.enum(["ACTIVACION", "RESTABLECER"]),
  email: z.string(),
});

/** Por qué se rechazó un ingreso (solo lo ve la administración). */
export const MotivoAccesoFallidoSchema = z.enum([
  "SIN_CUENTA",
  "CLAVE_INCORRECTA",
  "CUENTA_BLOQUEADA",
  "CUENTA_INACTIVA",
  "SIN_CLAVE",
  "GOOGLE_INVALIDO",
  "DOMINIO_NO_PERMITIDO",
]);

export const AccesoFallidoDTOSchema = z.object({
  id: z.string().uuid(),
  fecha: z.string(),
  via: z.enum(["CLAVE", "GOOGLE"]),
  motivo: MotivoAccesoFallidoSchema,
  ip: z.string().nullable(),
  agente: z.string().nullable(),
  /** Cuenta afectada; null si lo escrito no corresponde a ninguna. */
  usuario: z.object({ id: z.string().uuid(), nombre: z.string(), dni: z.string() }).nullable(),
});

export const AccesosFallidosDTOSchema = z.object({
  /** Los más recientes primero, hasta 200. */
  items: z.array(AccesoFallidoDTOSchema),
  /** Total del periodo, aunque no quepa en `items`. */
  total: z.number().int(),
});

const c = initContract();

const errores = {
  400: ErrorEnvelopeSchema,
  401: ErrorEnvelopeSchema,
  403: ErrorEnvelopeSchema,
  404: ErrorEnvelopeSchema,
  409: ErrorEnvelopeSchema,
} as const;

const idUsuario = z.object({ id: z.string().uuid() });

export const usuariosContract = c.router({
  listar: {
    method: "GET",
    path: "/api/usuarios",
    responses: { 200: z.object({ items: z.array(UsuarioDTOSchema) }), ...errores },
    summary: "Todas las cuentas con su rol y estado",
  },
  accesosFallidos: {
    method: "GET",
    path: "/api/usuarios/accesos-fallidos",
    query: z.object({ dias: z.coerce.number().int().min(1).max(90).default(7) }),
    responses: { 200: AccesosFallidosDTOSchema, ...errores },
    summary: "Ingresos rechazados de los últimos días (se conservan 90)",
  },
  crear: {
    method: "POST",
    path: "/api/usuarios",
    body: CrearUsuarioSchema,
    responses: { 201: UsuarioDTOSchema, ...errores },
    summary: "Alta de personal; recibe por correo el enlace para crear su clave",
  },
  editar: {
    method: "PATCH",
    path: "/api/usuarios/:id",
    pathParams: idUsuario,
    body: EditarUsuarioSchema,
    responses: { 200: UsuarioDTOSchema, ...errores },
    summary: "Activar/desactivar (cierra sus sesiones) o cambiar el rol o el correo del personal",
  },
  desbloquear: {
    method: "POST",
    path: "/api/usuarios/:id/desbloquear",
    pathParams: idUsuario,
    body: z.object({}).optional(),
    responses: { 200: UsuarioDTOSchema, ...errores },
    summary: "Quita el bloqueo por intentos fallidos",
  },
  enviarAcceso: {
    method: "POST",
    path: "/api/usuarios/:id/enviar-acceso",
    pathParams: idUsuario,
    body: z.object({}).optional(),
    responses: { 200: AccesoEnviadoSchema, ...errores },
    summary: "Envía un enlace de activación (sin clave) o de restablecimiento (con clave)",
  },
});

export type MotivoAccesoFallido = z.infer<typeof MotivoAccesoFallidoSchema>;
export type AccesoFallidoDTO = z.infer<typeof AccesoFallidoDTOSchema>;
export type AccesosFallidosDTO = z.infer<typeof AccesosFallidosDTOSchema>;
export type UsuarioDTO = z.infer<typeof UsuarioDTOSchema>;
export type CrearUsuarioInput = z.infer<typeof CrearUsuarioSchema>;
export type EditarUsuarioInput = z.infer<typeof EditarUsuarioSchema>;
export type RolPersonal = z.infer<typeof RolPersonalSchema>;
export type EstadoCuentaDTO = z.infer<typeof EstadoCuentaSchema>;
