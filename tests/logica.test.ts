import { describe, expect, it } from "vitest";
import {
  capacidadSemillas,
  comprarMejora,
  crearEstadoInicial,
  crecimientoTotalTicks,
  intervaloRecargaTicks,
  plantarSemilla,
  puedePlantarSemilla,
  precioSiguienteMejora,
  PRECIOS_MEJORAS,
  REGLAS,
  tick,
  totalArbolesAdultos,
  type Semilla,
} from "../src/logica";

describe("estado inicial", () => {
  it("empieza con diez cargas, cero monedas y ninguna plantación", () => {
    const estado = crearEstadoInicial();

    expect(estado.semillasDisponibles).toBe(10);
    expect(capacidadSemillas(estado)).toBe(10);
    expect(estado.monedas).toBe(0);
    expect(estado.semillas).toHaveLength(0);
    expect(estado.ganado).toBe(false);
  });
});

describe("plantar y recargar", () => {
  it("planta en el punto indicado, consume una carga y paga la moneda manual", () => {
    const estado = crearEstadoInicial();

    expect(plantarSemilla(estado, 0, 0)).toBe(true);
    expect(estado.semillasDisponibles).toBe(9);
    expect(estado.monedas).toBe(1);
    expect(estado.semillas[0]).toMatchObject({
      x: 0,
      z: 0,
      edadTicks: 0,
      etapa: 1,
      adulta: false,
    });
  });

  it("rechaza el exceso de cargas, puntos fuera de zona y árboles demasiado cercanos", () => {
    const estado = crearEstadoInicial();

    expect(plantarSemilla(estado, 0, 0)).toBe(true);
    expect(puedePlantarSemilla(estado, 2.49, 0)).toBe(false);
    expect(puedePlantarSemilla(estado, 2.5, 0)).toBe(true);
    expect(plantarSemilla(estado, 25, 0)).toBe(false);
    expect(puedePlantarSemilla(estado, Number.NaN, 0)).toBe(false);

    const cargaCompleta = crearEstadoInicial();
    const puntos = [
      [0, 0],
      [3, 0],
      [6, 0],
      [9, 0],
      [12, 0],
      [15, 0],
      [18, 0],
      [21, 0],
      [0, 3],
      [3, 3],
    ];
    for (const [x, z] of puntos) {
      expect(plantarSemilla(cargaCompleta, x!, z!)).toBe(true);
    }

    expect(cargaCompleta.semillasDisponibles).toBe(0);
    expect(plantarSemilla(cargaCompleta, 6, 3)).toBe(false);
    expect(cargaCompleta.monedas).toBe(10);
  });

  it("repone una carga cada dos segundos de ticks", () => {
    const estado = crearEstadoInicial();
    plantarSemilla(estado, 0, 0);

    for (let indice = 0; indice < REGLAS.intervaloRecargaInicialTicks - 1; indice += 1) {
      tick(estado);
    }
    expect(estado.semillasDisponibles).toBe(9);

    tick(estado);
    expect(estado.semillasDisponibles).toBe(10);
    expect(estado.ticksRecarga).toBe(0);
  });
});

describe("crecimiento y recompensa", () => {
  it("avanza por tres etapas y paga cinco monedas una sola vez al madurar", () => {
    const estado = crearEstadoInicial();
    plantarSemilla(estado, 0, 0);

    for (let indice = 0; indice < 66; indice += 1) {
      tick(estado);
    }
    expect(estado.semillas[0]?.etapa).toBe(1);

    tick(estado);
    expect(estado.semillas[0]?.etapa).toBe(2);
    for (let indice = 0; indice < 66; indice += 1) {
      tick(estado);
    }
    expect(estado.semillas[0]?.etapa).toBe(2);

    tick(estado);
    expect(estado.semillas[0]?.etapa).toBe(3);
    for (let indice = 0; indice < 65; indice += 1) {
      tick(estado);
    }
    expect(estado.semillas[0]?.adulta).toBe(false);
    expect(estado.monedas).toBe(1);

    const maduracion = tick(estado);
    expect(estado.semillas[0]?.adulta).toBe(true);
    expect(totalArbolesAdultos(estado)).toBe(1);
    expect(estado.monedas).toBe(6);
    expect(maduracion.monedasGanadas).toBe(5);
    expect(maduracion.arbolesAdultosNuevos).toEqual([{ x: 0, z: 0 }]);

    expect(tick(estado).monedasGanadas).toBe(0);
    expect(estado.monedas).toBe(6);
  });
});

describe("mejoras", () => {
  it("centraliza precios y aplica capacidad, recarga y crecimiento", () => {
    const estado = crearEstadoInicial();

    expect(precioSiguienteMejora(estado, "capacidad")).toBe(25);
    expect(precioSiguienteMejora(estado, "recarga")).toBe(30);
    expect(precioSiguienteMejora(estado, "crecimiento")).toBe(40);
    expect(precioSiguienteMejora(estado, "robotSembrador")).toBe(120);
    expect(comprarMejora(estado, "capacidad")).toBe(false);

    estado.monedas = 25;
    expect(comprarMejora(estado, "capacidad")).toBe(true);
    expect(capacidadSemillas(estado)).toBe(15);
    expect(precioSiguienteMejora(estado, "capacidad")).toBe(60);

    estado.monedas = 30;
    expect(comprarMejora(estado, "recarga")).toBe(true);
    expect(intervaloRecargaTicks(estado)).toBe(15);

    estado.monedas = 40;
    expect(comprarMejora(estado, "crecimiento")).toBe(true);
    expect(crecimientoTotalTicks(estado)).toBe(160);
  });

  it("deja de ofrecer una mejora al agotar sus niveles", () => {
    const estado = crearEstadoInicial();
    estado.monedas = 255;

    expect(comprarMejora(estado, "capacidad")).toBe(true);
    expect(comprarMejora(estado, "capacidad")).toBe(true);
    expect(comprarMejora(estado, "capacidad")).toBe(true);
    expect(precioSiguienteMejora(estado, "capacidad")).toBeNull();
    expect(comprarMejora(estado, "capacidad")).toBe(false);
  });
});

describe("robot sembrador", () => {
  it("siembra cada ocho segundos, consume carga y no cobra la moneda del clic", () => {
    const estado = crearEstadoInicial();
    estado.monedas = PRECIOS_MEJORAS.robotSembrador + 20;
    expect(comprarMejora(estado, "robotSembrador")).toBe(true);
    expect(estado.monedas).toBe(20);

    for (let indice = 0; indice < REGLAS.intervaloRobotTicks - 1; indice += 1) {
      expect(tick(estado, { x: 0, z: 0 }).semillasDelRobot).toHaveLength(0);
    }
    expect(estado.semillas).toHaveLength(0);

    const resultado = tick(estado, { x: 0, z: 0 });
    expect(resultado.semillasDelRobot).toHaveLength(1);
    expect(estado.semillas).toHaveLength(1);
    expect(estado.semillasDisponibles).toBe(9);
    expect(estado.monedas).toBe(20);
    expect(
      Math.hypot(
        estado.semillas[0]!.x,
        estado.semillas[0]!.z,
      ),
    ).toBeLessThanOrEqual(REGLAS.radioRobot);
  });
});

describe("victoria", () => {
  it("gana al llegar a cien árboles adultos y detiene el tick", () => {
    const estado = crearEstadoInicial();
    const maduras: Semilla[] = Array.from({ length: 99 }, (_, indice) => ({
      id: indice + 1,
      x: indice * 3,
      z: 0,
      edadTicks: REGLAS.crecimientoInicialTicks,
      etapa: 3,
      adulta: true,
    }));
    estado.semillas = [
      ...maduras,
      {
        id: 100,
        x: 0,
        z: 1,
        edadTicks: REGLAS.crecimientoInicialTicks - 1,
        etapa: 3,
        adulta: false,
      },
    ];
    estado.siguienteIdSemilla = 101;

    const victoria = tick(estado);
    expect(totalArbolesAdultos(estado)).toBe(100);
    expect(estado.ganado).toBe(true);
    expect(victoria.victoriaNueva).toBe(true);
    expect(victoria.monedasGanadas).toBe(5);

    const ticksAlGanar = estado.ticksTranscurridos;
    expect(tick(estado).victoriaNueva).toBe(false);
    expect(estado.ticksTranscurridos).toBe(ticksAlGanar);
  });
});
