import { db, sesiones, usuarios } from "@pis/db";
import { DomainError, fail, ok, type Result } from "@pis/domain";
import { and, eq, isNull, ne } from "drizzle-orm";
import { DrizzleUnitOfWork } from "../../../../infra/db/unit-of-work.js";
import { hashearClave, verificarClave } from "../../hash.js";
import { estaBloqueado, hashRefresh, proximoEstadoIntento } from "../../sesiones.js";
import { type RepositorioCuentas, repositorioCuentasDb } from "../repositorios.js";

/** Guarda la clave nueva y revoca las demás sesiones (deja viva la actual). */
export type GuardarClave = (
  usuarioId: string,
  hash: string,
  refreshActualHash: string | null,
) => Promise<void>;

export const guardarClaveDb: GuardarClave = async (usuarioId, hash, refreshActualHash) => {
  await new DrizzleUnitOfWork(db).run(async (tx) => {
    await tx
      .update(usuarios)
      .set({ passwordHash: hash, intentosFallidos: 0, bloqueadoHasta: null })
      .where(eq(usuarios.id, usuarioId));
    await tx
      .update(sesiones)
      .set({ revocadaAt: new Date() })
      .where(
        and(
          eq(sesiones.usuarioId, usuarioId),
          isNull(sesiones.revocadaAt),
          ...(refreshActualHash ? [ne(sesiones.refreshHash, refreshActualHash)] : []),
        ),
      );
    return ok(undefined);
  });
};

/**
 * Cambio de la clave propia estando dentro del sistema: exige la actual, que
 * cuenta para el bloqueo 5×15 min como el login, y cierra las demás sesiones.
 * La política de la clave nueva la valida el contrato (ClaveNuevaSchema).
 */
export class CambiarClaveUseCase {
  constructor(
    private cuentas: RepositorioCuentas = repositorioCuentasDb,
    private guardar: GuardarClave = guardarClaveDb,
    private hashear: (clave: string) => string = hashearClave,
    private ahora: () => Date = () => new Date(),
  ) {}

  async execute(
    usuarioId: string,
    actual: string,
    nueva: string,
    refreshActual: string | null,
  ): Promise<Result<void, DomainError>> {
    if (actual === nueva)
      return fail(new DomainError("VALIDACION_FALLIDA", "La clave nueva debe ser distinta"));
    const cuenta = await this.cuentas.buscarPorId(usuarioId);
    if (!cuenta || !cuenta.activo)
      return fail(new DomainError("SESION_INVALIDA", "Sesión expirada o inválida"));
    if (estaBloqueado(cuenta.bloqueadoHasta, this.ahora()))
      return fail(
        new DomainError("CUENTA_BLOQUEADA", "Cuenta bloqueada por intentos fallidos (15 min)"),
      );
    const correcta = cuenta.passwordHash !== null && verificarClave(actual, cuenta.passwordHash);
    if (!correcta) {
      const e = proximoEstadoIntento(cuenta.intentosFallidos, false, this.ahora());
      await this.cuentas.guardarIntento(cuenta.id, e.fallidos, e.bloqueadoHasta);
      return fail(new DomainError("CREDENCIALES_INVALIDAS", "La clave actual no es correcta"));
    }
    await this.guardar(
      cuenta.id,
      this.hashear(nueva),
      refreshActual ? hashRefresh(refreshActual) : null,
    );
    console.log(
      JSON.stringify({
        canal: "auditoria-usuarios",
        actor: cuenta.dni,
        accion: "cambiar clave propia",
      }),
    );
    return ok(undefined);
  }
}
