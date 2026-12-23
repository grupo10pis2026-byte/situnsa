import { createHmac, randomBytes } from "node:crypto";
import type { Rng } from "@pis/domain";

/** Semilla nueva: 32 bytes del CSPRNG del sistema, en hex. */
export function nuevaSemilla(): string {
  return randomBytes(32).toString("hex");
}

/**
 * Generador determinista a partir de la semilla (HMAC-SHA256 en modo
 * contador). La misma semilla produce siempre la misma secuencia: con ella y
 * la lista de elegibles guardada, cualquiera puede reproducir el sorteo.
 * Usa muestreo por rechazo para que cada entero de [0, max) sea equiprobable.
 */
export function rngDesdeSemilla(semillaHex: string): Rng {
  const clave = Buffer.from(semillaHex, "hex");
  let contador = 0n;
  let bloque: Buffer = Buffer.alloc(0);
  let pos = 0;

  function siguienteUint32(): number {
    if (pos + 4 > bloque.length) {
      const msg = Buffer.alloc(8);
      msg.writeBigUInt64BE(contador++);
      bloque = createHmac("sha256", clave).update(msg).digest();
      pos = 0;
    }
    const v = bloque.readUInt32BE(pos);
    pos += 4;
    return v;
  }

  return (max: number) => {
    if (!Number.isInteger(max) || max < 1 || max > 0xffffffff) return -1;
    const limite = Math.floor(0x100000000 / max) * max;
    for (;;) {
      const v = siguienteUint32();
      if (v < limite) return v % max;
    }
  };
}
