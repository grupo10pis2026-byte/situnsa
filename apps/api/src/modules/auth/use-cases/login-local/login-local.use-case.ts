import type { MotivoAccesoFallido } from "@pis/contracts";
import { DomainError, fail, ok, type Result } from "@pis/domain";
import { HASH_SENUELO, verificarClave } from "../../hash.js";
import {
  ACCESO_MINUTOS,
  estaBloqueado,
  expiracionRefresh,
  firmarAcceso,
  nuevoRefresh,
  proximoEstadoIntento,
} from "../../sesiones.js";
import {
  type RepositorioCuentas,
  type RepositorioIntentos,
  type RepositorioSesiones,
  repositorioCuentasDb,
  repositorioIntentosDb,
  repositorioSesionesDb,
} from "../repositorios.js";

export interface Credenciales {
  identificador: string;
  password: string;
  ip: string | null;
  agente: string | null;
}

export interface ParTokens {
  usuario: { userId: string; dni: string; nombres: string; email: string; rol: string };
  accessToken: string;
  refreshToken: string;
  expiraEn: number;
}

/** Único mensaje de rechazo: no delata si la cuenta existe, está bloqueada o no tiene clave. */
const MENSAJE_RECHAZO =
  "DNI, correo o clave incorrectos. Si es tu primer ingreso u olvidaste tu clave, pide un enlace en «¿Primera vez u olvidaste tu clave?». Tras 5 intentos fallidos la cuenta puede bloquearse 15 minutos.";

/**
 * Login local: DNI/CUI/correo + bcrypt, bloqueo 5×15min (S-FIPS).
 * Todo rechazo responde igual y tarda lo mismo (anti-enumeración); el motivo
 * real queda en `intentos_acceso`, que solo ve la administración.
 */
export class LoginLocalUseCase {
  constructor(
    private cuentas: RepositorioCuentas = repositorioCuentasDb,
    private sesiones: RepositorioSesiones = repositorioSesionesDb,
    private ahora: () => Date = () => new Date(),
    private intentos: RepositorioIntentos = repositorioIntentosDb,
  ) {}

  async execute(input: Credenciales): Promise<Result<ParTokens, DomainError>> {
    const rechazar = async (motivo: MotivoAccesoFallido, usuarioId: string | null) => {
      const { ip, agente } = input;
      await this.intentos.registrar({ usuarioId, via: "CLAVE", motivo, ip, agente });
      return fail(new DomainError("CREDENCIALES_INVALIDAS", MENSAJE_RECHAZO));
    };
    const cuenta = await this.cuentas.buscarPorIdentificador(input.identificador.trim());
    const okClave = verificarClave(input.password, cuenta?.passwordHash ?? HASH_SENUELO);
    if (!cuenta) return rechazar("SIN_CUENTA", null);
    if (!cuenta.activo) return rechazar("CUENTA_INACTIVA", cuenta.id);
    if (estaBloqueado(cuenta.bloqueadoHasta, this.ahora())) {
      return rechazar("CUENTA_BLOQUEADA", cuenta.id);
    }
    if (!cuenta.passwordHash) return rechazar("SIN_CLAVE", cuenta.id);
    const estado = proximoEstadoIntento(cuenta.intentosFallidos, okClave, this.ahora());
    await this.cuentas.guardarIntento(cuenta.id, estado.fallidos, estado.bloqueadoHasta);
    if (!okClave) return rechazar("CLAVE_INCORRECTA", cuenta.id);
    const refresh = nuevoRefresh();
    const expira = expiracionRefresh(this.ahora());
    await this.sesiones.crear(cuenta.id, refresh.hash, expira, input.ip, input.agente);
    return ok({
      usuario: {
        userId: cuenta.id,
        dni: cuenta.dni,
        nombres: `${cuenta.nombres} ${cuenta.apellidos}`,
        email: cuenta.email,
        rol: cuenta.rol,
      },
      accessToken: firmarAcceso({ sub: cuenta.id, dni: cuenta.dni, rol: cuenta.rol }),
      refreshToken: refresh.token,
      expiraEn: ACCESO_MINUTOS * 60,
    });
  }
}
