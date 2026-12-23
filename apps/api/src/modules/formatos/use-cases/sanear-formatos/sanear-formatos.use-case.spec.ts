import PizZip from "pizzip";
import { beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({ activa: true }));
const repo = vi.hoisted(() => ({
  catalogoVigente: vi.fn(),
  listarVersiones: vi.fn(),
  tieneBase: vi.fn(() => false),
}));
const subir = vi.hoisted(() => ({
  advertenciasDeFormato: vi.fn(() => []),
  bloquearFormato: vi.fn(async () => undefined),
  registrarVersionFormato: vi.fn(),
}));
vi.mock("../../formatos.repository.js", () => repo);
vi.mock("../subir-formato/subir-formato.use-case.js", () => subir);
vi.mock("../../../../infra/db/unit-of-work.js", () => ({
  DrizzleUnitOfWork: class {
    run<T>(fn: (t: unknown) => Promise<T>): Promise<T> {
      return fn({
        select: () => ({ from: () => ({ where: async () => [{ activa: estado.activa }] }) }),
      });
    }
  },
}));

const { SanearFormatosUseCase } = await import("./sanear-formatos.use-case.js");

function docx(texto: string): Buffer {
  const zip = new PizZip();
  zip.file(
    "word/document.xml",
    `<w:document><w:body><w:p><w:r><w:t>${texto}</w:t></w:r></w:p></w:body></w:document>`,
  );
  return zip.generate({ type: "nodebuffer" });
}
const almacen = (bytes: Buffer | null) =>
  ({ leer: vi.fn(async () => bytes), delete: vi.fn(async () => undefined) }) as never;
const version = { id: "1", tipo: "AREA_X", variante: 1, version: 3, activa: true, ruta: "/x.docx" };

describe("SanearFormatosUseCase", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    estado.activa = true;
    repo.listarVersiones.mockResolvedValue([version, { ...version, version: 2, activa: false }]);
    repo.catalogoVigente.mockResolvedValue([
      { tipo: "AREA_X", variante: 1, etapa: "E1", etapaBase: null, nombre: "X" },
    ]);
    subir.registrarVersionFormato.mockResolvedValue({ ok: true, value: { version: 4 } });
  });

  it("solo informa si no se pide aplicar, y solo mira la versión activa", async () => {
    const r = await new SanearFormatosUseCase(almacen(docx("con un X"))).execute({
      aplicar: false,
    });
    expect(r.map((f) => f.estado)).toEqual(["PENDIENTE"]);
    expect(subir.registrarVersionFormato).not.toHaveBeenCalled();
  });

  it("al aplicar registra una versión nueva", async () => {
    const r = await new SanearFormatosUseCase(almacen(docx("con un X"))).execute({ aplicar: true });
    expect(r[0]).toMatchObject({ estado: "SANEADO", version: 3, versionNueva: 4 });
  });

  it("no crea versión si ya cumple", async () => {
    const r = await new SanearFormatosUseCase(almacen(docx("Hola"))).execute({ aplicar: true });
    expect(r[0]?.estado).toBe("CUMPLE");
    expect(subir.registrarVersionFormato).not.toHaveBeenCalled();
  });

  it("no pisa una versión que cambió mientras tanto", async () => {
    estado.activa = false;
    const r = await new SanearFormatosUseCase(almacen(docx("con un X"))).execute({ aplicar: true });
    expect(r[0]?.estado).toBe("ERROR");
    expect(subir.registrarVersionFormato).not.toHaveBeenCalled();
  });

  it("informa el error si falta el archivo", async () => {
    const r = await new SanearFormatosUseCase(almacen(null)).execute({ aplicar: true });
    expect(r[0]?.estado).toBe("ERROR");
  });
});
