import { DomainError } from "../shared/domain-error.base.js";
import { fail, ok, type Result } from "../shared/result.js";

/**
 * Gestión de cuentas (página Usuarios). Reglas puras: quién puede darse de
 * alta desde la interfaz, qué cambios se permiten y cómo se ve el estado.
 */

/** Personal que se da de alta desde Usuarios (el resto nace en su flujo). */
export const ROLES_PERSONAL = ["ADMIN_FIPS", "SECRETARIA", "DECANO"] as const;
export type RolPersonal = (typeof ROLES_PERSONAL)[number];

/** Administración del sistema: mismos permisos (ADMIN_SISTEMA). */
export const ROLES_ADMINISTRACION = ["ADMIN_FIPS", "SECRETARIA"] as const;

export function esRolPersonal(rol: string): rol is RolPersonal {
  return (ROLES_PERSONAL as readonly string[]).includes(rol);
}

export function esRolAdministracion(rol: string): boolean {
  return (ROLES_ADMINISTRACION as readonly string[]).includes(rol);
}

export type EstadoCuenta = "ACTIVA" | "SIN_ACTIVAR" | "BLOQUEADA" | "DESACTIVADA";

/** Estado visible: desactivada > bloqueada (por intentos) > sin clave > activa. */
export function estadoCuenta(
  c: { activo: boolean; tieneClave: boolean; bloqueadoHasta: Date | null },
  ahora: Date,
): EstadoCuenta {
  if (!c.activo) return "DESACTIVADA";
  if (c.bloqueadoHasta && c.bloqueadoHasta.getTime() > ahora.getTime()) return "BLOQUEADA";
  if (!c.tieneClave) return "SIN_ACTIVAR";
  return "ACTIVA";
}

export interface DatosPersonal {
  dni: string;
  nombres: string;
  apellidoPaterno: string;
  /** Vacío si registra un solo apellido. */
  apellidoMaterno: string;
  email: string;
  rol: string;
}

export interface ErrorCampoCuenta {
  campo: "dni" | "nombres" | "apellidoPaterno" | "apellidoMaterno" | "email" | "rol";
  mensaje: string;
}

const CORREO_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Correo en minúsculas y sin espacios alrededor, o null si no es válido. */
export function normalizarCorreo(t: string): string | null {
  const email = t.trim().toLowerCase();
  return CORREO_RE.test(email) && email.length <= 255 ? email : null;
}

function normalizar(t: string): string {
  return t.trim().replace(/\s+/g, " ");
}

/** Alta de personal: datos normalizados o todos los errores, con su campo. */
export function validarAltaPersonal(
  input: DatosPersonal,
): Result<DatosPersonal & { rol: RolPersonal }, DomainError & { errores: ErrorCampoCuenta[] }> {
  const errores: ErrorCampoCuenta[] = [];
  const dni = input.dni.trim();
  const nombres = normalizar(input.nombres);
  const apellidoPaterno = normalizar(input.apellidoPaterno);
  const apellidoMaterno = normalizar(input.apellidoMaterno);
  const email = normalizarCorreo(input.email);
  if (!/^\d{8}$/.test(dni)) errores.push({ campo: "dni", mensaje: "El DNI tiene 8 dígitos" });
  if (nombres.length < 2) errores.push({ campo: "nombres", mensaje: "Escribe los nombres" });
  if (apellidoPaterno.length < 2)
    errores.push({ campo: "apellidoPaterno", mensaje: "Escribe el apellido paterno" });
  if (nombres.length > 160 || apellidoPaterno.length + apellidoMaterno.length > 160)
    errores.push({ campo: "nombres", mensaje: "El nombre es demasiado largo" });
  if (email === null) errores.push({ campo: "email", mensaje: "Escribe un correo válido" });
  if (!esRolPersonal(input.rol))
    errores.push({ campo: "rol", mensaje: "Elige Administración, Secretaría o Decanato" });
  if (errores.length > 0 || email === null || !esRolPersonal(input.rol)) {
    return fail(
      Object.assign(new DomainError("VALIDACION_FALLIDA", errores[0]?.mensaje ?? ""), {
        errores,
      }),
    );
  }
  return ok({ dni, nombres, apellidoPaterno, apellidoMaterno, email, rol: input.rol });
}

export interface CambioCuenta {
  activo?: boolean;
  rol?: string;
  email?: string;
}

/**
 * ¿Se puede aplicar el cambio? Protege contra quedarse fuera del sistema:
 * nadie se desactiva ni se cambia el rol a sí mismo, y siempre queda al menos
 * una cuenta de administración activa. El rol solo cambia entre roles del
 * personal (un tesista no se convierte en administrador). El correo también se
 * corrige solo en el personal, incluido el propio; se devuelve normalizado.
 */
export function validarCambioCuenta(o: {
  actorId: string;
  objetivo: { id: string; rol: string; activo: boolean; email: string };
  cambio: CambioCuenta;
  /** Cuentas de administración activas en total, incluida la objetivo. */
  administracionActivas: number;
}): Result<CambioCuenta, DomainError> {
  const { objetivo, cambio } = o;
  const cambiaActivo = cambio.activo !== undefined && cambio.activo !== objetivo.activo;
  const cambiaRol = cambio.rol !== undefined && cambio.rol !== objetivo.rol;
  const email = cambio.email === undefined ? undefined : normalizarCorreo(cambio.email);
  if (email === null)
    return fail(
      Object.assign(new DomainError("VALIDACION_FALLIDA", "Escribe un correo válido"), {
        errores: [{ campo: "email", mensaje: "Escribe un correo válido" }],
      }),
    );
  const cambiaEmail = email !== undefined && email !== objetivo.email;
  if (!cambiaActivo && !cambiaRol && !cambiaEmail)
    return fail(new DomainError("VALIDACION_FALLIDA", "No hay cambios que guardar"));

  if (o.actorId === objetivo.id) {
    if (cambiaActivo)
      return fail(new DomainError("SIN_PERMISO", "No puedes desactivar tu propia cuenta"));
    if (cambiaRol) return fail(new DomainError("SIN_PERMISO", "No puedes cambiar tu propio rol"));
  }

  if (cambiaRol) {
    if (!esRolPersonal(objetivo.rol))
      return fail(
        new DomainError(
          "VALIDACION_FALLIDA",
          "Solo se cambia el rol del personal (Administración, Secretaría o Decanato)",
        ),
      );
    if (!cambio.rol || !esRolPersonal(cambio.rol))
      return fail(
        new DomainError("VALIDACION_FALLIDA", "Elige Administración, Secretaría o Decanato"),
      );
  }

  if (cambiaEmail && !esRolPersonal(objetivo.rol))
    return fail(
      new DomainError(
        "VALIDACION_FALLIDA",
        "Aquí solo se cambia el correo del personal (Administración, Secretaría o Decanato)",
      ),
    );

  const dejaDeAdministrar =
    objetivo.activo &&
    esRolAdministracion(objetivo.rol) &&
    ((cambiaActivo && cambio.activo === false) ||
      (cambiaRol && cambio.rol !== undefined && !esRolAdministracion(cambio.rol)));
  if (dejaDeAdministrar && o.administracionActivas <= 1)
    return fail(
      new DomainError(
        "REQUISITO_PENDIENTE",
        "Es la única cuenta de administración activa: crea o activa otra antes",
      ),
    );

  return ok({
    ...(cambiaActivo ? { activo: cambio.activo } : {}),
    ...(cambiaRol ? { rol: cambio.rol } : {}),
    ...(cambiaEmail ? { email } : {}),
  });
}
