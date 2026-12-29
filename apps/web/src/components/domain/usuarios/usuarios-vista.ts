import type { MotivoAccesoFallido, UsuarioDTO } from "@pis/contracts";
import { esRolPersonal as esPersonal } from "@pis/domain/dist/seguridad/cuentas.js";

export { esPersonal };

/** Reglas de presentación de la página Usuarios (puras, testeables). */

export const ETIQUETA_ROL: Record<UsuarioDTO["rol"], string> = {
  ADMIN_FIPS: "Administración",
  SECRETARIA: "Secretaría",
  DECANO: "Decanato",
  TESISTA: "Tesista",
  ASESOR: "Asesor",
  JURADO: "Jurado",
  INVITADO: "Invitado",
};

export const ETIQUETA_ESTADO: Record<UsuarioDTO["estado"], string> = {
  ACTIVA: "Activa",
  SIN_ACTIVAR: "Sin activar",
  BLOQUEADA: "Bloqueada",
  DESACTIVADA: "Desactivada",
};

export const ETIQUETA_MOTIVO: Record<MotivoAccesoFallido, string> = {
  SIN_CUENTA: "No existe la cuenta",
  CLAVE_INCORRECTA: "Clave incorrecta",
  CUENTA_BLOQUEADA: "Cuenta bloqueada",
  CUENTA_INACTIVA: "Cuenta desactivada",
  SIN_CLAVE: "Aún no creó su clave",
  GOOGLE_INVALIDO: "Google no confirmó la identidad",
  DOMINIO_NO_PERMITIDO: "Correo que no es institucional",
};

export interface FiltroUsuarios {
  texto: string;
  /** "" = todos; "PERSONAL" = Administración + Secretaría + Decanato. */
  rol: string;
  /** "" = todos. */
  estado: string;
}

function sinTildes(t: string): string {
  return t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function filtrarUsuarios(items: readonly UsuarioDTO[], f: FiltroUsuarios): UsuarioDTO[] {
  const q = sinTildes(f.texto.trim());
  return items.filter((u) => {
    if (f.rol === "PERSONAL" ? !esPersonal(u.rol) : f.rol !== "" && u.rol !== f.rol) return false;
    if (f.estado !== "" && u.estado !== f.estado) return false;
    if (q === "") return true;
    return sinTildes(`${u.nombres} ${u.apellidos} ${u.dni} ${u.email}`).includes(q);
  });
}

/** Qué puede hacer el administrador con cada cuenta (el servidor revalida). */
export interface AccionesCuenta {
  enviarAcceso: { visible: boolean; etiqueta: string; motivo: string | null };
  desbloquear: boolean;
  alternarActivo: { etiqueta: "Activar" | "Desactivar"; motivo: string | null };
  cambiarRol: { visible: boolean; motivo: string | null };
  /** Solo el personal (incluida la cuenta propia); el resto, en su ficha. */
  cambiarCorreo: boolean;
}

export function accionesCuenta(u: UsuarioDTO, actorId: string): AccionesCuenta {
  const propia = u.id === actorId;
  return {
    enviarAcceso: {
      visible: true,
      etiqueta: u.tieneClave
        ? "Enviar enlace para restablecer la clave"
        : "Reenviar enlace de activación",
      motivo: u.activo ? null : "La cuenta está desactivada: actívala primero",
    },
    desbloquear: u.estado === "BLOQUEADA",
    alternarActivo: {
      etiqueta: u.activo ? "Desactivar" : "Activar",
      motivo: propia
        ? "No puedes desactivar tu propia cuenta"
        : u.activo && u.rol === "ASESOR"
          ? "Los asesores se desactivan desde la página Asesores"
          : null,
    },
    cambiarRol: {
      visible: esPersonal(u.rol),
      motivo: propia ? "No puedes cambiar tu propio rol" : null,
    },
    cambiarCorreo: esPersonal(u.rol),
  };
}

/** "hace 3 días" / fecha corta; null → "Nunca". */
export function textoUltimoAcceso(iso: string | null, ahora: Date = new Date()): string {
  if (!iso) return "Nunca";
  const d = new Date(iso);
  const dias = Math.floor((ahora.getTime() - d.getTime()) / 86_400_000);
  if (dias <= 0) return "Hoy";
  if (dias === 1) return "Ayer";
  if (dias < 30) return `Hace ${dias} días`;
  return d.toLocaleDateString("es-PE", { day: "2-digit", month: "short", year: "numeric" });
}
