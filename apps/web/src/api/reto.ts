// En JS y no `crypto.subtle`: el navegador solo ofrece esa API bajo HTTPS.
import { sha256 } from "@noble/hashes/sha2.js";
import type { RetoSolicitud } from "@pis/contracts";
import { cumpleDificultad, textoReto } from "@pis/domain/dist/seguridad/reto.js";

/** Tiempo de cálculo seguido antes de ceder el hilo, para no congelar la página. */
const TRAMO_MS = 40;

/** Busca el número que resuelve el reto (alrededor de un segundo en un equipo normal). */
export async function resolverReto({ reto, dificultad }: RetoSolicitud): Promise<number> {
  const codificador = new TextEncoder();
  let hasta = performance.now() + TRAMO_MS;
  for (let n = 0; ; n++) {
    if (cumpleDificultad(sha256(codificador.encode(textoReto(reto, n))), dificultad)) return n;
    if (n % 256 === 255 && performance.now() > hasta) {
      await new Promise((seguir) => setTimeout(seguir));
      hasta = performance.now() + TRAMO_MS;
    }
  }
}
