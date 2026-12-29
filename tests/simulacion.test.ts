import { describe, expect, it } from "vitest";
import {
  formatearTiempo,
  simularPartida,
} from "../src/simulacion.ts";

describe("simulador determinista", () => {
  it("limita el ritmo a tres clics por segundo usando los ticks reales", () => {
    const informe = simularPartida({
      estrategia: "priorizar-rovers",
      clicsPorSegundo: 3,
      limiteTicks: 100,
    });

    expect(informe.ticksTotales).toBe(100);
    expect(informe.arbolesFinales).toBe(150);
    expect(informe.gano).toBe(false);
  });

  it("en modo cero hace el bootstrap de clics hasta el primer rover", () => {
    const informe = simularPartida({
      estrategia: "priorizar-rovers",
      clicsPorSegundo: 0,
      limiteTicks: 20,
    });

    expect(informe.arbolesFinales).toBe(30);
    expect(informe.rovers).toBe(0);
  });

  it("produce el mismo informe al repetir una partida", () => {
    const opciones = {
      estrategia: "priorizar-drones" as const,
      clicsPorSegundo: 1 as const,
      limiteTicks: 100,
    };

    expect(simularPartida(opciones)).toEqual(simularPartida(opciones));
  });

  it("ahorra para la compra prioritaria en vez de comprar un producto secundario", () => {
    const rovers = simularPartida({
      estrategia: "priorizar-rovers",
      clicsPorSegundo: 3,
      limiteTicks: 4_000,
    });
    const drones = simularPartida({
      estrategia: "priorizar-drones",
      clicsPorSegundo: 3,
      limiteTicks: 4_000,
    });

    expect(rovers.accionesIniciales[0]?.tipo).toBe("rover");
    expect(rovers.drones).toBe(0);
    expect(drones.accionesIniciales[0]?.tipo).toBe("dron");
  });

  it("mantiene la limpieza como prioridad hasta despejar el mapa", () => {
    const informe = simularPartida({
      estrategia: "priorizar-limpieza",
      clicsPorSegundo: 3,
      limiteTicks: 1_000,
    });

    expect(informe.accionesIniciales.length).toBeGreaterThan(0);
    expect(informe.accionesIniciales.every((accion) => accion.tipo === "limpieza")).toBe(true);
  });

  it("el control sin drones nunca compra drones", () => {
    const informe = simularPartida({
      estrategia: "sin-drones",
      clicsPorSegundo: 3,
      limiteTicks: 4_000,
    });

    expect(informe.drones).toBe(0);
    expect(informe.accionesIniciales.every((accion) => accion.tipo !== "dron")).toBe(true);
  });

  it("recibe ajustes alternativos sin modificar el balance base", () => {
    const informe = simularPartida({
      estrategia: "anterior-rovers",
      clicsPorSegundo: 3,
      limiteTicks: 100,
      ajustesDeBalance: { arbolesPorSegundoRover: 3 },
    });

    expect(informe.arbolesFinales).toBe(150);
    expect(informe.balance).toBe("Alternativo");
  });

  it("reserva para el rover y limpia con el excedente en la política mixta", () => {
    const informe = simularPartida({
      estrategia: "mixta",
      clicsPorSegundo: 3,
      limiteTicks: 5_000,
    });

    expect(informe.accionesIniciales[0]?.tipo).toBe("rover");
    expect(informe.accionesIniciales[1]?.tipo).toBe("limpieza");
    expect(informe.accionesIniciales[2]?.tipo).toBe("rover");
  });

  it("formatea el tiempo con décimas de segundo", () => {
    expect(formatearTiempo(36_123)).toBe("01:00:12.3");
  });
});
