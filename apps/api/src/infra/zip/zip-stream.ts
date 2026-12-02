/**
 * ZIP "stored" (sin compresión) en streaming y sin dependencias, para
 * descargar grupos de documentos. A diferencia de `zipAlmacenado` (XLSX, en
 * memoria), nunca junta los archivos en un buffer: una primera pasada lee
 * cada archivo para calcular CRC-32 y tamaño, y la segunda los transmite.
 * Así el tamaño total se conoce de antemano (Content-Length) y la cabecera
 * local lleva CRC y tamaños reales (compatible con cualquier descompresor).
 * Los PDF ya vienen comprimidos: comprimir de nuevo no ahorra casi nada.
 */

export interface EntradaZipStream {
  /** Ruta dentro del ZIP (`/` separa carpetas). */
  readonly nombre: string;
  /** Abre el contenido; se llama dos veces (medición y envío). */
  readonly abrir: () => AsyncIterable<Uint8Array> | Iterable<Uint8Array>;
}

export interface ZipPreparado {
  readonly bytes: number;
  readonly stream: () => AsyncGenerator<Uint8Array>;
}

const LIMITE_ZIP32 = 0xffffffff;

const TABLA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

/** CRC-32 incremental: empezar con 0xffffffff y cerrar con `^ 0xffffffff`. */
function actualizarCrc(crc: number, datos: Uint8Array): number {
  let c = crc;
  for (const b of datos) c = (TABLA_CRC[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8);
  return c >>> 0;
}

async function medir(entrada: EntradaZipStream): Promise<{ crc: number; tamano: number }> {
  let crc = 0xffffffff;
  let tamano = 0;
  for await (const chunk of entrada.abrir()) {
    crc = actualizarCrc(crc, chunk);
    tamano += chunk.length;
  }
  return { crc: (crc ^ 0xffffffff) >>> 0, tamano };
}

function fechaDos(f: Date): { hora: number; dia: number } {
  return {
    hora: (f.getHours() << 11) | (f.getMinutes() << 5) | Math.floor(f.getSeconds() / 2),
    dia: ((Math.max(f.getFullYear(), 1980) - 1980) << 9) | ((f.getMonth() + 1) << 5) | f.getDate(),
  };
}

/**
 * Mide todas las entradas y devuelve el tamaño final y un generador de bytes.
 * `null` si el resultado excede ZIP32 (4 GB / 65 535 entradas).
 */
export async function prepararZip(
  entradas: readonly EntradaZipStream[],
  fecha: Date,
): Promise<ZipPreparado | null> {
  const enc = new TextEncoder();
  const { hora, dia } = fechaDos(fecha);
  const medidas: Array<{ nombre: Uint8Array; crc: number; tamano: number; offset: number }> = [];
  let offset = 0;
  for (const e of entradas) {
    const nombre = enc.encode(e.nombre);
    const { crc, tamano } = await medir(e);
    medidas.push({ nombre, crc, tamano, offset });
    offset += 30 + nombre.length + tamano;
  }
  const tamCentral = medidas.reduce((n, m) => n + 46 + m.nombre.length, 0);
  const total = offset + tamCentral + 22;
  if (entradas.length > 0xffff || offset > LIMITE_ZIP32 || total > LIMITE_ZIP32) return null;

  async function* stream(): AsyncGenerator<Uint8Array> {
    for (const [i, e] of entradas.entries()) {
      const m = medidas[i];
      if (!m) continue;
      const local = new Uint8Array(30 + m.nombre.length);
      const l = new DataView(local.buffer);
      l.setUint32(0, 0x04034b50, true);
      l.setUint16(4, 20, true); // versión mínima
      l.setUint16(6, 0x0800, true); // nombres UTF-8
      l.setUint16(8, 0, true); // sin compresión
      l.setUint16(10, hora, true);
      l.setUint16(12, dia, true);
      l.setUint32(14, m.crc, true);
      l.setUint32(18, m.tamano, true);
      l.setUint32(22, m.tamano, true);
      l.setUint16(26, m.nombre.length, true);
      local.set(m.nombre, 30);
      yield local;
      let enviados = 0;
      for await (const chunk of e.abrir()) {
        enviados += chunk.length;
        yield chunk;
      }
      // Si el archivo cambió entre pasadas el ZIP quedaría corrupto: cortar.
      if (enviados !== m.tamano) throw new Error(`ZIP: "${e.nombre}" cambió durante la descarga`);
    }
    for (const m of medidas) {
      const central = new Uint8Array(46 + m.nombre.length);
      const c = new DataView(central.buffer);
      c.setUint32(0, 0x02014b50, true);
      c.setUint16(4, 20, true);
      c.setUint16(6, 20, true);
      c.setUint16(8, 0x0800, true);
      c.setUint16(10, 0, true);
      c.setUint16(12, hora, true);
      c.setUint16(14, dia, true);
      c.setUint32(16, m.crc, true);
      c.setUint32(20, m.tamano, true);
      c.setUint32(24, m.tamano, true);
      c.setUint16(28, m.nombre.length, true);
      c.setUint32(42, m.offset, true);
      central.set(m.nombre, 46);
      yield central;
    }
    const fin = new Uint8Array(22);
    const f = new DataView(fin.buffer);
    f.setUint32(0, 0x06054b50, true);
    f.setUint16(8, medidas.length, true);
    f.setUint16(10, medidas.length, true);
    f.setUint32(12, tamCentral, true);
    f.setUint32(16, offset, true);
    yield fin;
  }

  return { bytes: total, stream };
}
