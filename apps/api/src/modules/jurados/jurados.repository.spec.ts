import type { SorteoJurado } from "@pis/db";
import { sortearJurado } from "@pis/domain";
import { describe, expect, it } from "vitest";
import { verificarSorteo } from "./jurados.repository.js";
import { rngDesdeSemilla } from "./rng-semilla.js";

const elegibles = [1, 2, 3, 4, 5, 6].map((n) => ({
  juradoId: `00000000-0000-4000-8000-00000000000${n}`,
  dni: String(40000000 + n),
  nombre: `Jurado ${n}`,
}));

function sorteoCompleto(semilla: string): SorteoJurado {
  const r = sortearJurado(elegibles, rngDesdeSemilla(semilla));
  if (!r.ok) throw new Error("fixture");
  return {
    id: "s",
    expedienteId: "e",
    tipo: "COMPLETO",
    estado: "VIGENTE",
    semilla,
    opciones: { excluirTerna: false, topeCarga: null },
    elegibles,
    excluidos: [],
    resultado: r.value.map((x) => ({ ...x.candidato, rol: x.rol, orden: x.orden })),
    modalidadActo: "PRESENCIAL",
    asistenciaTesista: true,
    justificacion: null,
    grabacionUrl: null,
    motivo: null,
    sorteadoPor: null,
    createdAt: new Date(),
    anuladoMotivo: null,
    anuladoPor: null,
    anuladoAt: null,
  };
}

describe("verificarSorteo", () => {
  it("un sorteo íntegro se reproduce desde su semilla", () => {
    expect(verificarSorteo(sorteoCompleto("12".repeat(32)))).toBe(true);
  });

  it("detecta un resultado alterado", () => {
    const s = sorteoCompleto("12".repeat(32));
    const [a, b, ...resto] = s.resultado;
    if (!a || !b) throw new Error("fixture");
    expect(verificarSorteo({ ...s, resultado: [b, a, ...resto] })).toBe(false);
  });

  it("detecta un padrón elegible alterado", () => {
    const s = sorteoCompleto("12".repeat(32));
    expect(verificarSorteo({ ...s, elegibles: [...elegibles].reverse() })).toBe(false);
  });
});
