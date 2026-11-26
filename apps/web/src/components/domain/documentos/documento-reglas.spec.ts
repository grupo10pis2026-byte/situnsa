import { describe, expect, it } from "vitest";
import {
  accionesDisponibles,
  accionesOrdenadas,
  accionPrincipal,
  avisoAbreviado,
  columnaTablero,
  type DocumentoVista,
  etiquetaAccion,
  grupoAtencion,
  motivoEspera,
  type PermisosDocumento,
  pasoSiguiente,
  textoAvisoCompleto,
  unirLista,
} from "./documento-reglas.js";

const NINGUNO: PermisosDocumento = {
  ver: false,
  editar: false,
  cargar: false,
  cargaBloqueada: false,
  observaciones: false,
  visar: false,
  detalle: false,
  descargar: false,
};

function vista(
  over: Omit<Partial<DocumentoVista>, "permisos"> & { permisos?: Partial<PermisosDocumento> },
) {
  const { permisos, ...resto } = over;
  return {
    tipo: "ANEXO_17",
    nombre: "Solicitud",
    subtitulo: "",
    estado: "PENDIENTE",
    version: null,
    versionFormato: null,
    firma: false,
    aviso: null,
    observacionesPendientes: 0,
    etiquetaEtapa: null,
    error: null,
    ocupado: { subiendo: false, visando: false, analizando: false },
    ...resto,
    permisos: { ...NINGUNO, ...permisos },
  } satisfies DocumentoVista;
}

describe("accionPrincipal: la siguiente acción visible en filas y tabla", () => {
  it("con observaciones pendientes y carga permitida, pide volver a subir", () => {
    const v = vista({
      version: 2,
      observacionesPendientes: 1,
      permisos: { ver: true, cargar: true, visar: true },
    });
    expect(accionPrincipal(v)).toBe("adjuntar");
    expect(etiquetaAccion("adjuntar", v)).toBe("Volver a subir");
  });

  it("si puede visar (y no hay observaciones), el V°B° va primero", () => {
    expect(
      accionPrincipal(vista({ version: 1, permisos: { ver: true, cargar: true, visar: true } })),
    ).toBe("visar");
  });

  it("sin archivo ni nada que ver, adjuntar; con algo que ver, ver", () => {
    expect(accionPrincipal(vista({ permisos: { cargar: true } }))).toBe("adjuntar");
    expect(
      accionPrincipal(vista({ versionFormato: 1, permisos: { cargar: true, ver: true } })),
    ).toBe("ver");
  });

  it("sin permisos no hay acción principal", () => {
    expect(accionPrincipal(vista({}))).toBeNull();
  });
});

describe("accionesDisponibles", () => {
  it("respeta permisos y solo ofrece el detalle cuando hay campos por completar", () => {
    const permisos = { ver: true, detalle: true, descargar: true };
    expect(accionesDisponibles(vista({ permisos }))).toEqual(["ver", "descargar"]);
    expect(
      accionesDisponibles(
        vista({
          permisos,
          aviso: { tono: "aviso", texto: "2 campos por completar", detalle: ["a", "b"] },
        }),
      ),
    ).toEqual(["ver", "detalle", "descargar"]);
  });
});

describe("avisoAbreviado", () => {
  it("resume cada tono en una o dos palabras", () => {
    expect(avisoAbreviado({ tono: "peligro", texto: "2 observaciones por corregir" })).toBe(
      "2 obs.",
    );
    expect(
      avisoAbreviado({ tono: "aviso", texto: "1 campo por completar", detalle: ["Fecha"] }),
    ).toBe("1 campo");
    expect(avisoAbreviado({ tono: "aviso", texto: "3 campos por completar" })).toBe("3 campos");
    expect(avisoAbreviado({ tono: "exito", texto: "Todo conforme" })).toBe("Conforme");
    expect(avisoAbreviado({ tono: "info", texto: "Descarga el formato…" })).toBe("Por adjuntar");
    expect(avisoAbreviado(null)).toBeNull();
  });

  it("el texto completo incluye el detalle para el tooltip", () => {
    expect(
      textoAvisoCompleto({ tono: "aviso", texto: "2 campos por completar", detalle: ["A", "B"] }),
    ).toBe("2 campos por completar: A, B");
  });
});

describe("accionesOrdenadas (panel lateral)", () => {
  it("pone la acción principal primero y conserva el orden del resto", () => {
    const v = vista({
      version: 1,
      permisos: { ver: true, cargar: true, observaciones: true, visar: true, descargar: true },
    });
    expect(accionesOrdenadas(v)).toEqual([
      "visar",
      "ver",
      "adjuntar",
      "observaciones",
      "descargar",
    ]);
  });
});

describe("Por atender: frases en lenguaje natural", () => {
  it("une listas en castellano", () => {
    expect(unirLista([])).toBe("");
    expect(unirLista(["A"])).toBe("A");
    expect(unirLista(["A", "B", "C"])).toBe("A, B y C");
  });

  it("dice qué hacer según lo pendiente y lo agrupa como 'atencion'", () => {
    const obs = vista({ version: 1, observacionesPendientes: 2, permisos: { cargar: true } });
    expect(pasoSiguiente(obs)).toMatchObject({
      texto: "Corrige 2 observaciones y vuelve a subirlo.",
      accion: "adjuntar",
    });
    const campos = vista({
      versionFormato: 1,
      aviso: { tono: "aviso", texto: "2 campos", detalle: ["Fecha", "Decreto"] },
      permisos: { ver: true, editar: true },
    });
    expect(pasoSiguiente(campos)?.texto).toBe("Completa 2 datos: Fecha y Decreto.");
    expect(pasoSiguiente(vista({ firma: true, permisos: { cargar: true } }))?.texto).toBe(
      "Descarga el formato, fírmalo y adjúntalo.",
    );
    expect(grupoAtencion(obs)).toBe("atencion");
  });

  it("sin nada que hacer: aprobado → listo; si no, en espera con su motivo", () => {
    expect(grupoAtencion(vista({ estado: "APROBADO", version: 1, permisos: { ver: true } }))).toBe(
      "listo",
    );
    const bloqueado = vista({ permisos: { cargaBloqueada: true } });
    expect(grupoAtencion(bloqueado)).toBe("espera");
    expect(motivoEspera(bloqueado)).toMatch(/subetapa/);
  });
});

describe("Tablero", () => {
  it("ubica por estado y manda estados desconocidos a Pendientes", () => {
    expect(columnaTablero(vista({ estado: "OBSERVADO" }))).toBe("OBSERVADO");
    expect(columnaTablero(vista({ estado: "RECHAZADO" }))).toBe("PENDIENTE");
  });
});
