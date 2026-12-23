import { describe, expect, it } from "vitest";
import {
  type CandidatoSorteo,
  type ContextoExclusion,
  extraer,
  filtrarElegibles,
  mismoNombre,
  OPCIONES_SORTEO_POR_DEFECTO,
  type Rng,
  sortearJurado,
  sortearReemplazo,
} from "../src/jurados/sorteo-jurados.js";

function cand(n: number, extra: Partial<CandidatoSorteo> = {}): CandidatoSorteo {
  return {
    id: `id-${n}`,
    dni: String(40000000 + n),
    nombres: `Nombre${String.fromCharCode(64 + n)}`,
    apellidos: `Apellido${String.fromCharCode(64 + n)}`,
    carga: 0,
    ...extra,
  };
}

const ctxVacio: ContextoExclusion = {
  asesorDni: null,
  asesorNombre: null,
  terna: new Set(),
  yaDesignados: new Set(),
};

/** Rng fijo: siempre toma el primero de los restantes. */
const primero: Rng = () => 0;
/** Rng fijo: siempre toma el último de los restantes. */
const ultimo: Rng = (max) => max - 1;

describe("filtrarElegibles", () => {
  it("excluye al asesor por DNI", () => {
    const { elegibles, excluidos } = filtrarElegibles(
      [cand(1), cand(2)],
      { ...ctxVacio, asesorDni: "40000002" },
      OPCIONES_SORTEO_POR_DEFECTO,
    );
    expect(elegibles.map((e) => e.id)).toEqual(["id-1"]);
    expect(excluidos).toMatchObject([{ id: "id-2", motivo: "ASESOR" }]);
  });

  it("excluye al asesor por nombre legacy (sin tildes ni grado)", () => {
    const juan = cand(1, { nombres: "Juan Carlos", apellidos: "Pérez Gómez" });
    const { excluidos } = filtrarElegibles(
      [juan, cand(2)],
      { ...ctxVacio, asesorNombre: "DR. JUAN PEREZ" },
      OPCIONES_SORTEO_POR_DEFECTO,
    );
    expect(excluidos.map((e) => e.motivo)).toEqual(["ASESOR"]);
  });

  it("la terna y el tope de carga solo excluyen si la opción está activa", () => {
    const lista = [cand(1), cand(2, { carga: 3 })];
    const ctx = { ...ctxVacio, terna: new Set(["id-1"]) };
    expect(filtrarElegibles(lista, ctx, OPCIONES_SORTEO_POR_DEFECTO).excluidos).toHaveLength(0);
    const r = filtrarElegibles(lista, ctx, { excluirTerna: true, topeCarga: 3 });
    expect(r.excluidos.map((e) => e.motivo)).toEqual(["TERNA", "TOPE_CARGA"]);
    expect(r.elegibles).toHaveLength(0);
  });

  it("excluye a mano a los indicados, con motivo MANUAL", () => {
    const r = filtrarElegibles([cand(1), cand(2), cand(3)], ctxVacio, {
      ...OPCIONES_SORTEO_POR_DEFECTO,
      excluir: ["id-2"],
    });
    expect(r.elegibles.map((e) => e.id)).toEqual(["id-1", "id-3"]);
    expect(r.excluidos).toMatchObject([{ id: "id-2", motivo: "MANUAL" }]);
  });

  it("una regla prevalece sobre la exclusión manual (el motivo queda informativo)", () => {
    const r = filtrarElegibles(
      [cand(1)],
      { ...ctxVacio, asesorDni: "40000001" },
      { ...OPCIONES_SORTEO_POR_DEFECTO, excluir: ["id-1"] },
    );
    expect(r.excluidos[0]?.motivo).toBe("ASESOR");
  });

  it("quien ya integra el jurado no vuelve a entrar", () => {
    const r = filtrarElegibles(
      [cand(1)],
      { ...ctxVacio, yaDesignados: new Set(["id-1"]) },
      OPCIONES_SORTEO_POR_DEFECTO,
    );
    expect(r.excluidos[0]?.motivo).toBe("YA_DESIGNADO");
  });

  it("los elegibles quedan en orden canónico por DNI", () => {
    const r = filtrarElegibles([cand(3), cand(1), cand(2)], ctxVacio, OPCIONES_SORTEO_POR_DEFECTO);
    expect(r.elegibles.map((e) => e.id)).toEqual(["id-1", "id-2", "id-3"]);
  });
});

describe("mismoNombre", () => {
  it("no confunde personas con un solo apellido en común", () => {
    expect(mismoNombre("Ana Quispe", "Luis Quispe")).toBe(false);
    expect(mismoNombre("Quispe", "Quispe Mamani")).toBe(false);
  });
});

describe("sorteo", () => {
  const cinco = [1, 2, 3, 4, 5].map((n) => cand(n));

  it("asigna roles por orden de extracción", () => {
    const r = sortearJurado(cinco, ultimo);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.map((x) => [x.candidato.id, x.rol, x.orden])).toEqual([
      ["id-5", "PRESIDENTE", 1],
      ["id-1", "SECRETARIO", 2],
      ["id-2", "VOCAL", 3],
      ["id-3", "SUPLENTE", 4],
    ]);
  });

  it("es reproducible: el mismo rng da el mismo resultado", () => {
    const secuencia = [2, 0, 1, 1];
    const rngDe = (): Rng => {
      let i = 0;
      return (max) => (secuencia[i++] ?? 0) % max;
    };
    const a = sortearJurado(cinco, rngDe());
    const b = sortearJurado(cinco, rngDe());
    expect(a).toEqual(b);
  });

  it("no repite personas", () => {
    const r = extraer(cinco, 5, primero);
    expect(r.ok && new Set(r.value.map((x) => x.id)).size).toBe(5);
  });

  it("falla si no hay suficientes elegibles", () => {
    const r = sortearJurado(cinco.slice(0, 3), primero);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.message).toContain("requiere 4");
  });

  it("rechaza un rng fuera de rango", () => {
    const r = extraer(cinco, 2, (max) => max);
    expect(r.ok).toBe(false);
  });

  it("el reemplazo hereda el rol de la vacante", () => {
    const r = sortearReemplazo(cinco, "SECRETARIO", primero);
    expect(r.ok && r.value).toMatchObject({ rol: "SECRETARIO", candidato: { id: "id-1" } });
  });
});
