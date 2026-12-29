import { describe, expect, it } from "vitest";
import {
  arbolesEnterosVisibles,
  comprarDron,
  comprarRover,
  combinarReglas,
  crearEstadoInicial,
  esObjetivoDeLimpieza,
  estaPropagando,
  limpiar,
  obtenerCelda,
  puedeLimpiar,
  plantar,
  produccionOxigenoPorSegundo,
  REGLAS,
  tick,
  totalArboles,
} from "../src/logica";

describe("estado inicial", () => {
  it("crea un mapa árido de 50x50 con una zona fértil central de 3x3", () => {
    const estado = crearEstadoInicial();

    expect(estado.celdas).toHaveLength(2500);
    expect(estado.celdas.filter((celda) => celda.fertil)).toHaveLength(9);
    expect(estado.celdas.every((celda) => celda.arboles === 0)).toBe(true);
    expect(obtenerCelda(estado, 24, 24)?.fertil).toBe(true);
    expect(obtenerCelda(estado, 22, 24)?.fertil).toBe(false);
  });
});

describe("acciones sobre celdas", () => {
  it("planta cinco árboles por clic y limita la celda a 400", () => {
    const estado = crearEstadoInicial();

    expect(plantar(estado, 24, 24)).toBe(true);
    expect(obtenerCelda(estado, 24, 24)?.arboles).toBe(5);

    const celda = obtenerCelda(estado, 24, 24);
    if (celda === undefined) {
      throw new Error("No se encontró la celda fértil central.");
    }
    celda.arboles = 398;

    expect(plantar(estado, 24, 24)).toBe(true);
    expect(celda.arboles).toBe(REGLAS.arbolesMaximosPorCelda);
    expect(plantar(estado, 24, 24)).toBe(false);
    expect(plantar(estado, 22, 24)).toBe(false);
  });

  it("limpia solo celdas áridas vecinas a una fértil y cobra 20 O2", () => {
    const estado = crearEstadoInicial();

    estado.oxigeno = 19.99;
    expect(puedeLimpiar(estado, 22, 24)).toBe(false);
    expect(limpiar(estado, 22, 24)).toBe(false);

    estado.oxigeno = 20;
    expect(puedeLimpiar(estado, 22, 24)).toBe(true);
    expect(limpiar(estado, 22, 24)).toBe(true);
    expect(estado.oxigeno).toBe(0);
    expect(obtenerCelda(estado, 22, 24)?.fertil).toBe(true);
    expect(limpiar(estado, 22, 24)).toBe(false);
    expect(limpiar(estado, 0, 0)).toBe(false);
  });

  it("identifica objetivos de limpieza aunque todavía no alcance el O2", () => {
    const estado = crearEstadoInicial();

    expect(esObjetivoDeLimpieza(estado, 22, 24)).toBe(true);
    expect(puedeLimpiar(estado, 22, 24)).toBe(false);
    expect(esObjetivoDeLimpieza(estado, 21, 24)).toBe(false);
  });

  it("expone árboles fraccionarios, pero muestra el total redondeado hacia abajo", () => {
    const estado = crearEstadoInicial();
    const celda = obtenerCelda(estado, 24, 24);

    if (celda === undefined) {
      throw new Error("No se encontró la celda fértil central.");
    }
    celda.arboles = 5.9;

    expect(totalArboles(estado)).toBe(5.9);
    expect(arbolesEnterosVisibles(estado)).toBe(5);
  });
});

describe("economía y compras", () => {
  it("genera O2 según árboles y bonificación aditiva de drones", () => {
    const estado = crearEstadoInicial();
    estado.celdas[0]!.arboles = 100;
    estado.drones = 5;

    expect(produccionOxigenoPorSegundo(estado)).toBe(1.5);
    tick(estado);
    expect(estado.oxigeno).toBeCloseTo(0.15);
  });

  it("cobra las compras y aumenta cada precio en 15% compuesto, redondeando hacia arriba", () => {
    const estado = crearEstadoInicial();

    expect(comprarRover(estado)).toBe(false);
    estado.oxigeno = 1000;
    expect(comprarRover(estado)).toBe(true);
    expect(estado.rovers).toBe(1);
    expect(estado.precioProximoRover).toBe(58);

    expect(comprarDron(estado)).toBe(true);
    expect(estado.drones).toBe(1);
    expect(estado.precioProximoDron).toBe(230);
    expect(estado.oxigeno).toBe(750);
  });

  it("cada rover trabaja en la celda fértil más poblada que no esté llena", () => {
    const estado = crearEstadoInicial();
    const masPoblada = obtenerCelda(estado, 24, 24);
    const menosPoblada = obtenerCelda(estado, 23, 24);

    if (masPoblada === undefined || menosPoblada === undefined) {
      throw new Error("No se encontraron las celdas fértiles de prueba.");
    }
    masPoblada.arboles = 150;
    menosPoblada.arboles = 100;
    estado.rovers = 1;

    tick(estado);

    expect(masPoblada.arboles).toBeCloseTo(150.2);
    expect(menosPoblada.arboles).toBe(100);
  });
});

describe("tick y propagación", () => {
  it("identifica únicamente celdas fértiles que alcanzaron el umbral de propagación", () => {
    const celda = { fertil: true, arboles: 199.9 };

    expect(estaPropagando(celda)).toBe(false);
    celda.arboles = REGLAS.arbolesMinimosParaPropagar;
    expect(estaPropagando(celda)).toBe(true);
    expect(estaPropagando({ fertil: false, arboles: 400 })).toBe(false);
  });

  it("propaga 0,2 árboles por tick a cada vecina fértil sin restarlos al origen", () => {
    const estado = crearEstadoInicial();
    const origen = obtenerCelda(estado, 24, 24);
    if (origen === undefined) {
      throw new Error("No se encontró la celda central.");
    }
    origen.arboles = 200;

    tick(estado);

    expect(origen.arboles).toBe(200);
    expect(obtenerCelda(estado, 23, 24)?.arboles).toBeCloseTo(0.2);
    expect(obtenerCelda(estado, 25, 24)?.arboles).toBeCloseTo(0.2);
    expect(obtenerCelda(estado, 24, 23)?.arboles).toBeCloseTo(0.2);
    expect(obtenerCelda(estado, 24, 25)?.arboles).toBeCloseTo(0.2);
    expect(obtenerCelda(estado, 23, 23)?.arboles).toBe(0);
    expect(obtenerCelda(estado, 22, 24)?.arboles).toBe(0);
  });

  it("activa una nueva fuente de propagación recién en el tick siguiente", () => {
    const estado = crearEstadoInicial();
    const origen = obtenerCelda(estado, 24, 24);
    if (origen === undefined) {
      throw new Error("No se encontró la celda central.");
    }
    origen.arboles = 199.8;
    estado.rovers = 1;

    tick(estado);
    expect(origen.arboles).toBeCloseTo(200);
    expect(obtenerCelda(estado, 23, 24)?.arboles).toBe(0);

    tick(estado);
    expect(obtenerCelda(estado, 23, 24)?.arboles).toBeCloseTo(0.2);
  });

  it("suma los envíos de varias fuentes y descarta el excedente de una celda llena", () => {
    const estado = crearEstadoInicial();
    const destino = obtenerCelda(estado, 24, 24);
    const fuentes = [
      obtenerCelda(estado, 23, 24),
      obtenerCelda(estado, 25, 24),
      obtenerCelda(estado, 24, 23),
      obtenerCelda(estado, 24, 25),
    ];
    if (destino === undefined || fuentes.some((celda) => celda === undefined)) {
      throw new Error("No se encontraron las celdas fértiles de prueba.");
    }
    destino.arboles = 399.95;
    for (const fuente of fuentes) {
      fuente!.arboles = 200;
    }

    tick(estado);
    expect(destino.arboles).toBe(400);

    tick(estado);
    expect(destino.arboles).toBe(400);
  });

  it("acepta tasas alternativas por tick sin mutar REGLAS", () => {
    const estadoRover = crearEstadoInicial();
    estadoRover.rovers = 1;
    tick(estadoRover, combinarReglas({ arbolesPorSegundoRover: 3 }));
    expect(totalArboles(estadoRover)).toBeCloseTo(0.3);

    const estadoSemillas = crearEstadoInicial();
    const origen = obtenerCelda(estadoSemillas, 24, 24);
    if (origen === undefined) {
      throw new Error("No se encontró la celda central.");
    }
    origen.arboles = 200;
    tick(
      estadoSemillas,
      combinarReglas({ arbolesPropagadosPorSegundo: 1 }),
    );
    expect(obtenerCelda(estadoSemillas, 23, 24)?.arboles).toBeCloseTo(0.1);

    const estadoDron = crearEstadoInicial();
    estadoDron.celdas[0]!.arboles = 100;
    estadoDron.drones = 1;
    tick(estadoDron, combinarReglas({ bonoOxigenoPorDron: 0.25 }));
    expect(estadoDron.oxigeno).toBeCloseTo(0.125);
    expect(REGLAS.arbolesPorSegundoRover).toBe(2);
    expect(REGLAS.arbolesPropagadosPorSegundo).toBe(2);
    expect(REGLAS.bonoOxigenoPorDron).toBe(0.1);
  });

  it("rechaza ajustes de balance no finitos o negativos", () => {
    expect(() =>
      combinarReglas({ bonoOxigenoPorDron: Number.NaN }),
    ).toThrow(RangeError);
    expect(() =>
      combinarReglas({ arbolesPorSegundoRover: -1 }),
    ).toThrow(RangeError);
  });
});

describe("victoria", () => {
  it("declara la victoria al llegar al millón de árboles y detiene los ticks", () => {
    const estado = crearEstadoInicial();
    for (const celda of estado.celdas) {
      celda.fertil = true;
      celda.arboles = REGLAS.arbolesMaximosPorCelda;
    }

    tick(estado);
    expect(estado.ganado).toBe(true);
    expect(estado.ticks).toBe(1);
    expect(plantar(estado, 24, 24)).toBe(false);
    tick(estado);
    expect(estado.ticks).toBe(1);
  });
});
