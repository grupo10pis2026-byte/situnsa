/**
 * Proxies de confianza para Fastify (`trustProxy`), leídos de `TRUST_PROXY`.
 *
 * Detrás de Nginx la API solo ve `127.0.0.1`: sin esto, `req.ip` (límite de
 * peticiones, IP de auditoría) es la misma para todos los usuarios. Con la
 * lista de proxies, Fastify toma la IP real de `X-Forwarded-For` saltando solo
 * las direcciones de confianza, de modo que un cliente no puede falsificarla.
 *
 * Formato: direcciones, CIDR o nombres de `proxy-addr` separados por comas
 * (`loopback,10.100.100.93`). Vacío = sin proxies de confianza (por defecto).
 * No se admiten `true` ni números: `true` confía en cualquier cabecera
 * (falsificable) y Fastify 5 ignora el conteo de saltos.
 */
export function proxiesConfiables(valor: string | undefined): string | false {
  const lista = (valor ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter((v) => v.length > 0);
  if (lista.length === 0) return false;
  for (const v of lista) {
    if (v === "true" || /^\d+$/.test(v)) {
      throw new Error(
        `TRUST_PROXY inválido ("${v}"): usar direcciones de proxy, p. ej. "loopback,10.100.100.93"`,
      );
    }
  }
  return lista.join(",");
}
