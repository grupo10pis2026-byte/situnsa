import { describe, expect, it } from "vitest";
import { posicionTarjeta } from "./recorrido-posicion.js";

const vista = { ancho: 1280, alto: 800 };
const tarjeta = { ancho: 352, alto: 240 };

describe("posicionTarjeta (recorrido guiado)", () => {
  it("sin elemento resaltado: centrada", () => {
    expect(posicionTarjeta(null, vista, tarjeta)).toEqual({ top: 280, left: 464, lado: "centro" });
  });

  it("menú lateral: a la derecha del elemento, alineada con su borde superior", () => {
    const r = posicionTarjeta({ top: 200, left: 8, width: 224, height: 120 }, vista, tarjeta);
    expect(r).toEqual({ top: 200, left: 244, lado: "derecha" });
  });

  it("a la derecha pero sin salirse por abajo", () => {
    const r = posicionTarjeta({ top: 700, left: 8, width: 224, height: 60 }, vista, tarjeta);
    expect(r.lado).toBe("derecha");
    expect(r.top).toBe(800 - 240 - 8);
  });

  it("sin sitio a la derecha (móvil): debajo, dentro de la ventana", () => {
    const movil = { ancho: 390, alto: 844 };
    const r = posicionTarjeta({ top: 100, left: 16, width: 230, height: 40 }, movil, tarjeta);
    expect(r).toEqual({ top: 152, left: 16, lado: "abajo" });
  });

  it("sin sitio debajo: encima", () => {
    const movil = { ancho: 390, alto: 844 };
    const r = posicionTarjeta({ top: 700, left: 200, width: 180, height: 120 }, movil, tarjeta);
    expect(r).toEqual({ top: 448, left: 30, lado: "arriba" });
  });

  it("elemento enorme en pantalla pequeña: centrada", () => {
    const pequena = { ancho: 360, alto: 400 };
    const r = posicionTarjeta({ top: 50, left: 0, width: 360, height: 300 }, pequena, tarjeta);
    expect(r.lado).toBe("centro");
    expect(r.left).toBe(8);
  });
});
