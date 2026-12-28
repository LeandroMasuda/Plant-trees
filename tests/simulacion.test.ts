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

  it("formatea el tiempo con décimas de segundo", () => {
    expect(formatearTiempo(36_123)).toBe("01:00:12.3");
  });
});
