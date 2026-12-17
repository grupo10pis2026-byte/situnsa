import { describe, expect, it } from "vitest";
import {
  type Almacen,
  abrirAlEntrar,
  claveTutorial,
  marcarTutorialVisto,
  tutorialVisto,
} from "./estado-tutorial.js";
import { ANCLA, PASOS_ADMINISTRACION, PREGUNTAS_FRECUENTES } from "./pasos-administracion.js";

function almacenFalso(): Almacen & { datos: Map<string, string> } {
  const datos = new Map<string, string>();
  return {
    datos,
    getItem: (k) => datos.get(k) ?? null,
    setItem: (k, v) => void datos.set(k, v),
  };
}

describe("estado del tutorial", () => {
  it("se guarda por usuario: otra persona en el mismo navegador lo vuelve a ver", () => {
    const a = almacenFalso();
    expect(tutorialVisto("00000001", a)).toBe(false);
    marcarTutorialVisto("00000001", a);
    expect(tutorialVisto("00000001", a)).toBe(true);
    expect(tutorialVisto("70000001", a)).toBe(false);
    expect(a.datos.has(claveTutorial("00000001"))).toBe(true);
  });

  it("sin almacenamiento (o si falla) se da por visto y no rompe", () => {
    expect(tutorialVisto("1", null)).toBe(true);
    const roto: Almacen = {
      getItem: () => {
        throw new Error("bloqueado");
      },
      setItem: () => {
        throw new Error("bloqueado");
      },
    };
    expect(tutorialVisto("1", roto)).toBe(true);
    expect(() => marcarTutorialVisto("1", roto)).not.toThrow();
  });

  it("se abre solo para la administración, la primera vez y fuera de pruebas automáticas", () => {
    expect(abrirAlEntrar({ esAdmin: true, visto: false, automatizado: false })).toBe(true);
    expect(abrirAlEntrar({ esAdmin: true, visto: true, automatizado: false })).toBe(false);
    expect(abrirAlEntrar({ esAdmin: false, visto: false, automatizado: false })).toBe(false);
    expect(abrirAlEntrar({ esAdmin: true, visto: false, automatizado: true })).toBe(false);
  });
});

describe("contenido del tutorial de la administración", () => {
  it("empieza con la bienvenida centrada y termina señalando Ayuda", () => {
    expect(PASOS_ADMINISTRACION[0]?.ancla).toBeUndefined();
    expect(PASOS_ADMINISTRACION.at(-1)?.ancla).toBe(ANCLA.ayuda);
  });

  it("ids y títulos únicos, textos no vacíos y anclas conocidas", () => {
    const ids = PASOS_ADMINISTRACION.map((p) => p.id);
    const titulos = PASOS_ADMINISTRACION.map((p) => p.titulo);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(titulos).size).toBe(titulos.length);
    const anclas = new Set<string>(Object.values(ANCLA));
    for (const p of PASOS_ADMINISTRACION) {
      expect(p.resumen.trim().length).toBeGreaterThan(10);
      if (p.ancla) expect(anclas.has(p.ancla)).toBe(true);
    }
  });

  it("cada sección del menú de la administración tiene su paso", () => {
    const usadas = new Set(PASOS_ADMINISTRACION.map((p) => p.ancla));
    for (const a of Object.values(ANCLA)) expect(usadas.has(a)).toBe(true);
  });

  it("preguntas frecuentes con respuesta", () => {
    for (const f of PREGUNTAS_FRECUENTES) expect(f.respuesta.length).toBeGreaterThan(20);
  });
});
