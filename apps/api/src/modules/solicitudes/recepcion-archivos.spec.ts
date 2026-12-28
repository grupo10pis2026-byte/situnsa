import multipart from "@fastify/multipart";
import Fastify from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { conEnvio, nombreAcotado } from "./recepcion-archivos.js";

const MB = 1024 * 1024;
const app = Fastify();
let soltar: () => void = () => {};
let base = "";

beforeAll(async () => {
  await app.register(multipart);
  app.post("/envio", (req, reply) =>
    conEnvio(req, reply, async ({ datos, archivos }) => {
      await reply.send({ datos, archivos: archivos.map((a) => [a.campo, a.bytes.length]) });
    }),
  );
  const espera = new Promise<void>((r) => {
    soltar = r;
  });
  app.post("/lento", (req, reply) =>
    conEnvio(req, reply, async () => {
      await espera;
      await reply.send({});
    }),
  );
  base = await app.listen({ port: 0, host: "127.0.0.1" });
});
afterAll(() => app.close());

function formulario(pesos: number[], datos = "{}"): FormData {
  const fd = new FormData();
  fd.append("datos", datos);
  pesos.forEach((p, i) => {
    fd.append(`archivo_DOC${i}_1`, new Blob([new Uint8Array(p)]), "a.pdf");
  });
  return fd;
}

async function enviar(fd: FormData, ruta = "/envio") {
  const r = await fetch(base + ruta, { method: "POST", body: fd });
  return { status: r.status, cuerpo: await r.text() };
}

describe("conEnvio", () => {
  it("entrega los datos y los archivos, hasta 40 MB cada uno", async () => {
    const r = await enviar(formulario([40 * MB, 10], '{"a":1}'));
    expect(r.status).toBe(200);
    expect(JSON.parse(r.cuerpo)).toEqual({
      datos: '{"a":1}',
      archivos: [
        ["DOC0_1", 40 * MB],
        ["DOC1_1", 10],
      ],
    });
  });

  it("rechaza con 413 un archivo, un total, una cantidad o unos datos excesivos", async () => {
    const casos: Array<[FormData, string]> = [
      [formulario([40 * MB + 1]), "40 MB"],
      [formulario([30 * MB, 30 * MB + 1]), "60 MB"],
      [formulario(Array.from({ length: 21 }, () => 1)), "20 archivos"],
      [formulario([], "x".repeat(65 * 1024)), "demasiado largos"],
    ];
    for (const [fd, texto] of casos) {
      const r = await enviar(fd);
      expect(r.status, texto).toBe(413);
      expect(r.cuerpo).toContain(texto);
    }
  });

  it("atiende cinco envíos a la vez, avisa al sexto y luego vuelve a aceptar", async () => {
    const cinco = Array.from({ length: 5 }, () => enviar(formulario([1]), "/lento"));
    await expect.poll(async () => (await enviar(formulario([1]))).status).toBe(503);
    soltar();
    expect((await Promise.all(cinco)).map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
    expect((await enviar(formulario([1]))).status).toBe(200);
  });
});

describe("nombreAcotado", () => {
  it("recorta sin perder la extensión", () => {
    expect(nombreAcotado("plan.pdf")).toBe("plan.pdf");
    const largo = nombreAcotado(`${"a".repeat(400)}.pdf`);
    expect(largo).toHaveLength(200);
    expect(largo.endsWith(".pdf")).toBe(true);
    expect(nombreAcotado(undefined)).toBe("documento");
  });
});
