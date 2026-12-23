import {
  construirDatosDocumento,
  DomainError,
  fail,
  ok,
  type PlantillaDocumento,
  plantillaDe,
} from "@pis/domain";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { etiquetasDeDocx } from "../../../../infra/docx/analizar-plantilla.js";
import { obtenerPlantillaDocx } from "../../../../infra/docx/render-docx.js";
import { resolverPlantillaDocx } from "../../../formatos/formatos.repository.js";
import { tiposVinculados } from "../../../numeracion/numeracion.repository.js";
import { prepararGeneracion } from "../../preparar-generacion.js";
import { ListarCamposUseCase } from "./listar-campos.use-case.js";

vi.mock("../../../formatos/formatos.repository.js", () => ({
  catalogoVigente: vi.fn(),
  resolverPlantillaDocx: vi.fn(),
}));
vi.mock("../../../numeracion/numeracion.repository.js", () => ({ tiposVinculados: vi.fn() }));
vi.mock("../../preparar-generacion.js", async (original) => ({
  ...(await original<typeof import("../../preparar-generacion.js")>()),
  prepararGeneracion: vi.fn(),
}));

const TIPO = "DECRETO_APROBACION";

function preparar(nroDecreto: string | null, plantilla: PlantillaDocumento | null = null) {
  const datosBase = construirDatosDocumento(
    {
      codigo: "SET000",
      titulo: "Título de prueba",
      programa: "SEGUNDA ESPECIALIDAD",
      modalidad: "TESIS",
      participante1: {
        nombres: "Ana",
        apellidoPaterno: "Ruiz",
        apellidoMaterno: "Soto",
        dni: "00000001",
        cui: null,
        email: null,
        telefono: null,
      },
      participante2: null,
      asesor: null,
      datosAdmin: { nroDecreto },
      sustentacion: null,
    },
    new Date("2026-12-01T15:00:00Z"),
  );
  vi.mocked(prepararGeneracion).mockResolvedValue(
    ok({
      detalle: {} as never,
      numTesistas: 1,
      datosBase,
      padron: [],
      sustentacionProgramada: false,
      items: [{ tipo: TIPO, nombre: "Decreto", etapa: "E1", etapaBase: "E1", plantilla }],
    }),
  );
}

const ejecutar = () =>
  new ListarCamposUseCase().execute("exp-1", "E1", TIPO, { esAdmin: false }, new Date());

describe("ListarCamposUseCase", () => {
  beforeEach(() => {
    vi.mocked(tiposVinculados).mockResolvedValue(new Set());
    vi.mocked(resolverPlantillaDocx).mockResolvedValue(null);
  });

  it("lista todas las etiquetas de la plantilla Word, completas y pendientes", async () => {
    const buffer = obtenerPlantillaDocx(TIPO, "E1", 1);
    if (!buffer) throw new Error("Falta la plantilla base");
    vi.mocked(resolverPlantillaDocx).mockResolvedValue({ buffer, versionPlantilla: "v1" });
    preparar("118");
    const r = await ejecutar();
    if (!r.ok) throw r.error;
    const porClave = new Map(r.value.campos.map((c) => [c.clave, c]));
    expect([...porClave.keys()]).toEqual(etiquetasDeDocx(buffer));
    expect(porClave.get("DECRETO")).toMatchObject({ valor: "118", pendiente: false });
    expect(porClave.get("NOMBRES")).toMatchObject({ valor: "Ana", pendiente: false });
    expect(porClave.get("NOMBRES PRESIDENTE")).toMatchObject({ valor: "", pendiente: true });
  });

  it("bloquea el número que sale del registro de oficios y decretos", async () => {
    vi.mocked(tiposVinculados).mockResolvedValue(new Set(["DECRETO"]));
    preparar("118", plantillaDe(TIPO));
    const r = await ejecutar();
    if (!r.ok) throw r.error;
    expect(r.value.campos.find((c) => c.clave === "DECRETO")?.destino).toBe("BLOQUEADO");
  });

  it("sin plantilla Word usa las etiquetas del texto del formato", async () => {
    preparar(null, plantillaDe(TIPO));
    const r = await ejecutar();
    if (!r.ok) throw r.error;
    expect(r.value.campos.length).toBeGreaterThan(0);
    expect(r.value.campos.find((c) => c.clave === "DECRETO")?.pendiente).toBe(true);
  });

  it("devuelve el error si el expediente o el formato no existen", async () => {
    vi.mocked(prepararGeneracion).mockResolvedValue(
      fail(new DomainError("NO_ENCONTRADO", "Expediente no encontrado")),
    );
    expect((await ejecutar()).ok).toBe(false);
  });
});
