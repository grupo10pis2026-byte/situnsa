import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { RetoSolicitud } from "@pis/contracts";
import { cumpleDificultad, textoReto } from "@pis/domain";
import { secretoJwt } from "../auth/sesiones.js";

/**
 * Captcha propio de la Mesa de Partes (prueba de trabajo): sin servicios
 * externos ni datos del estudiante. Cada envío cuesta al navegador alrededor
 * de un segundo de cálculo; enviar miles en serie deja de salir gratis.
 *
 * El reto va firmado (`caduca.id.firma`), así que no se guarda nada al
 * emitirlo; solo se recuerdan los ya usados hasta que caducan.
 */
const VIGENCIA_MS = 10 * 60_000;
/** Bits en cero exigidos: unos 262 000 intentos de media. */
export const DIFICULTAD_RETO = 18;

export type VeredictoReto = "VALIDO" | "FALTA" | "INVALIDO" | "CADUCADO" | "USADO";

export class RetosSolicitud {
  private readonly usados = new Map<string, number>();

  constructor(
    private readonly secreto: () => string = secretoJwt,
    private readonly ahora: () => number = Date.now,
    private readonly dificultad: number = DIFICULTAD_RETO,
  ) {}

  emitir(): RetoSolicitud {
    const caduca = (this.ahora() + VIGENCIA_MS).toString(36);
    const cuerpo = `${caduca}.${randomBytes(9).toString("base64url")}`;
    return { reto: `${cuerpo}.${this.firmar(cuerpo)}`, dificultad: this.dificultad };
  }

  /** Comprueba la solución y gasta el reto: no sirve para un segundo envío. */
  consumir(reto: unknown, solucion: unknown): VeredictoReto {
    if (typeof reto !== "string" || typeof solucion !== "string") return "FALTA";
    const [caduca, id, firma, ...resto] = reto.split(".");
    if (!caduca || !id || !firma || resto.length > 0 || !/^\d{1,15}$/.test(solucion)) {
      return "INVALIDO";
    }
    const esperada = Buffer.from(this.firmar(`${caduca}.${id}`));
    const recibida = Buffer.from(firma);
    if (esperada.length !== recibida.length || !timingSafeEqual(esperada, recibida)) {
      return "INVALIDO";
    }
    const vence = Number.parseInt(caduca, 36);
    if (vence <= this.ahora()) return "CADUCADO";
    const resumen = createHash("sha256")
      .update(textoReto(reto, Number(solucion)))
      .digest();
    if (!cumpleDificultad(resumen, this.dificultad)) return "INVALIDO";
    this.olvidarCaducados();
    if (this.usados.has(id)) return "USADO";
    this.usados.set(id, vence);
    return "VALIDO";
  }

  private firmar(cuerpo: string): string {
    return createHmac("sha256", `reto-solicitud:${this.secreto()}`)
      .update(cuerpo)
      .digest()
      .subarray(0, 16)
      .toString("base64url");
  }

  private olvidarCaducados(): void {
    for (const [id, vence] of this.usados) if (vence <= this.ahora()) this.usados.delete(id);
  }
}
