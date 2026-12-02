import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { crc32 } from "../xlsx/escribir-xlsx.js";
import { prepararZip } from "./zip-stream.js";

async function juntar(gen: AsyncGenerator<Uint8Array>): Promise<Buffer> {
  const partes: Uint8Array[] = [];
  for await (const p of gen) partes.push(p);
  return Buffer.concat(partes);
}

/** prepararZip sin el caso null (los tests no rozan el límite ZIP32). */
async function preparar(...args: Parameters<typeof prepararZip>) {
  const zip = await prepararZip(...args);
  if (!zip) throw new Error("ZIP fuera de límite");
  return zip;
}

function tieneUnzip(): boolean {
  try {
    execFileSync("unzip", ["-v"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

describe("prepararZip", () => {
  const a = new TextEncoder().encode("%PDF-1.7 hola");
  const b = new Uint8Array(70_000).map((_, i) => i % 251);

  it("anuncia el tamaño exacto y escribe CRC y tamaño en las cabeceras", async () => {
    const zip = await preparar(
      [
        // Contenido en varios trozos: el CRC incremental debe coincidir con el completo.
        { nombre: "Grupo/01 - Ñandú.pdf", abrir: () => [a.subarray(0, 4), a.subarray(4)] },
        {
          nombre: "Grupo/02 - b.bin",
          abrir: async function* () {
            yield b;
          },
        },
      ],
      new Date(2026, 11, 1, 10, 30),
    );
    const bytes = await juntar(zip.stream());
    expect(bytes.length).toBe(zip.bytes);
    expect(bytes.readUInt32LE(0)).toBe(0x04034b50);
    expect(bytes.readUInt32LE(14)).toBe(crc32(a));
    expect(bytes.readUInt32LE(18)).toBe(a.length);
    expect(bytes.readUInt32LE(bytes.length - 22)).toBe(0x06054b50);
    expect(bytes.readUInt16LE(bytes.length - 12)).toBe(2);
  });

  it.skipIf(!tieneUnzip())("produce un ZIP que unzip valida y extrae", async () => {
    const zip = await preparar(
      [
        { nombre: "A/uno.pdf", abrir: () => [a] },
        { nombre: "B/dos.bin", abrir: () => [b] },
      ],
      new Date(),
    );
    const dir = mkdtempSync(join(tmpdir(), "zip-stream-"));
    try {
      const ruta = join(dir, "g.zip");
      writeFileSync(ruta, await juntar(zip.stream()));
      execFileSync("unzip", ["-tq", ruta]);
      execFileSync("unzip", ["-q", ruta, "-d", join(dir, "x")]);
      expect(readFileSync(join(dir, "x", "B", "dos.bin")).equals(Buffer.from(b))).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("corta el envío si un archivo cambió entre la medición y el envío", async () => {
    let llamadas = 0;
    const zip = await preparar(
      [{ nombre: "x", abrir: () => [llamadas++ === 0 ? a : a.subarray(1)] }],
      new Date(),
    );
    await expect(juntar(zip.stream())).rejects.toThrow(/cambió/);
  });
});
