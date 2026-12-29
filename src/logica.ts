export interface ReglasJuego {
  anchoMapa: number;
  altoMapa: number;
  anchoZonaFertilInicial: number;
  arbolesMaximosPorCelda: number;
  arbolesPorClic: number;
  arbolesPorO2: number;
  arbolesMinimosParaPropagar: number;
  arbolesPropagadosPorSegundo: number;
  costoLimpiar: number;
  costoInicialRover: number;
  costoInicialDron: number;
  aumentoPrecioCompra: number;
  arbolesPorSegundoRover: number;
  bonoOxigenoPorDron: number;
  arbolesParaGanar: number;
  ticksPorSegundo: number;
}

export type AjustesDeBalance = Partial<
  Pick<
    ReglasJuego,
    | "arbolesPorSegundoRover"
    | "arbolesPropagadosPorSegundo"
    | "bonoOxigenoPorDron"
  >
>;

export const REGLAS: Readonly<ReglasJuego> = Object.freeze({
  anchoMapa: 50,
  altoMapa: 50,
  anchoZonaFertilInicial: 3,
  arbolesMaximosPorCelda: 400,
  arbolesPorClic: 5,
  arbolesPorO2: 100,
  arbolesMinimosParaPropagar: 200,
  arbolesPropagadosPorSegundo: 2,
  costoLimpiar: 20,
  costoInicialRover: 50,
  costoInicialDron: 200,
  aumentoPrecioCompra: 0.15,
  arbolesPorSegundoRover: 2,
  bonoOxigenoPorDron: 0.1,
  arbolesParaGanar: 1_000_000,
  ticksPorSegundo: 10,
});

export function combinarReglas(
  ajustes: AjustesDeBalance = {},
): Readonly<ReglasJuego> {
  for (const valor of Object.values(ajustes)) {
    if (!Number.isFinite(valor) || valor < 0) {
      throw new RangeError("Los ajustes de balance deben ser finitos y no negativos.");
    }
  }

  return Object.freeze({ ...REGLAS, ...ajustes });
}

export interface Celda {
  fertil: boolean;
  arboles: number;
}

export interface EstadoJuego {
  celdas: Celda[];
  oxigeno: number;
  rovers: number;
  drones: number;
  precioProximoRover: number;
  precioProximoDron: number;
  ticks: number;
  ganado: boolean;
}

const totalCeldas = REGLAS.anchoMapa * REGLAS.altoMapa;
const arbolesRoverPorTick =
  REGLAS.arbolesPorSegundoRover / REGLAS.ticksPorSegundo;

export function crearEstadoInicial(): EstadoJuego {
  const inicioZona = Math.floor(
    (REGLAS.anchoMapa - REGLAS.anchoZonaFertilInicial) / 2,
  );
  const finZona = inicioZona + REGLAS.anchoZonaFertilInicial;
  const celdas = Array.from({ length: totalCeldas }, (_, indice) => {
    const x = indice % REGLAS.anchoMapa;
    const y = Math.floor(indice / REGLAS.anchoMapa);
    const fertil =
      x >= inicioZona && x < finZona && y >= inicioZona && y < finZona;
    return { fertil, arboles: 0 };
  });

  return {
    celdas,
    oxigeno: 0,
    rovers: 0,
    drones: 0,
    precioProximoRover: REGLAS.costoInicialRover,
    precioProximoDron: REGLAS.costoInicialDron,
    ticks: 0,
    ganado: false,
  };
}

function indiceCelda(x: number, y: number): number | undefined {
  if (
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    x < 0 ||
    y < 0 ||
    x >= REGLAS.anchoMapa ||
    y >= REGLAS.altoMapa
  ) {
    return undefined;
  }

  return y * REGLAS.anchoMapa + x;
}

export function obtenerCelda(
  estado: EstadoJuego,
  x: number,
  y: number,
): Celda | undefined {
  const indice = indiceCelda(x, y);
  return indice === undefined ? undefined : estado.celdas[indice];
}

export function estaPropagando(
  celda: Celda,
  reglas: Readonly<ReglasJuego> = REGLAS,
): boolean {
  return celda.fertil && celda.arboles >= reglas.arbolesMinimosParaPropagar;
}

export function totalArboles(estado: EstadoJuego): number {
  return estado.celdas.reduce((total, celda) => total + celda.arboles, 0);
}

export function arbolesEnterosVisibles(estado: EstadoJuego): number {
  return Math.floor(totalArboles(estado));
}

export function produccionOxigenoPorSegundo(
  estado: EstadoJuego,
  reglas: Readonly<ReglasJuego> = REGLAS,
): number {
  return (
    (totalArboles(estado) / reglas.arbolesPorO2) *
    (1 + reglas.bonoOxigenoPorDron * estado.drones)
  );
}

function actualizarVictoria(estado: EstadoJuego): void {
  estado.ganado = totalArboles(estado) >= REGLAS.arbolesParaGanar;
}

export function puedePlantar(
  estado: EstadoJuego,
  x: number,
  y: number,
): boolean {
  if (estado.ganado) {
    return false;
  }

  const celda = obtenerCelda(estado, x, y);
  return (
    celda !== undefined &&
    celda.fertil &&
    celda.arboles < REGLAS.arbolesMaximosPorCelda
  );
}

export function plantar(estado: EstadoJuego, x: number, y: number): boolean {
  if (!puedePlantar(estado, x, y)) {
    return false;
  }

  const celda = obtenerCelda(estado, x, y);
  if (celda === undefined) {
    return false;
  }

  celda.arboles = Math.min(
    REGLAS.arbolesMaximosPorCelda,
    celda.arboles + REGLAS.arbolesPorClic,
  );
  actualizarVictoria(estado);
  return true;
}

function tieneVecinaFertil(estado: EstadoJuego, x: number, y: number): boolean {
  const vecinas = [
    [x - 1, y],
    [x + 1, y],
    [x, y - 1],
    [x, y + 1],
  ];

  return vecinas.some(([vecinaX, vecinaY]) => {
    if (vecinaX === undefined || vecinaY === undefined) {
      return false;
    }

    return obtenerCelda(estado, vecinaX, vecinaY)?.fertil === true;
  });
}

export function esObjetivoDeLimpieza(
  estado: EstadoJuego,
  x: number,
  y: number,
): boolean {
  if (estado.ganado) {
    return false;
  }

  const celda = obtenerCelda(estado, x, y);
  return (
    celda !== undefined &&
    !celda.fertil &&
    tieneVecinaFertil(estado, x, y)
  );
}

export function puedeLimpiar(
  estado: EstadoJuego,
  x: number,
  y: number,
): boolean {
  return (
    esObjetivoDeLimpieza(estado, x, y) &&
    estado.oxigeno >= REGLAS.costoLimpiar
  );
}

export function limpiar(estado: EstadoJuego, x: number, y: number): boolean {
  if (!puedeLimpiar(estado, x, y)) {
    return false;
  }

  const celda = obtenerCelda(estado, x, y);
  if (celda === undefined) {
    return false;
  }

  estado.oxigeno -= REGLAS.costoLimpiar;
  celda.fertil = true;
  return true;
}

export function comprarRover(estado: EstadoJuego): boolean {
  if (estado.ganado || estado.oxigeno < estado.precioProximoRover) {
    return false;
  }

  estado.oxigeno -= estado.precioProximoRover;
  estado.rovers += 1;
  estado.precioProximoRover = Math.ceil(
    estado.precioProximoRover * (1 + REGLAS.aumentoPrecioCompra),
  );
  return true;
}

export function comprarDron(estado: EstadoJuego): boolean {
  if (estado.ganado || estado.oxigeno < estado.precioProximoDron) {
    return false;
  }

  estado.oxigeno -= estado.precioProximoDron;
  estado.drones += 1;
  estado.precioProximoDron = Math.ceil(
    estado.precioProximoDron * (1 + REGLAS.aumentoPrecioCompra),
  );
  return true;
}

function aplicarPropagacion(
  estado: EstadoJuego,
  fuentes: number[],
  celdasFertiles: number[],
  reglas: Readonly<ReglasJuego>,
): number {
  if (fuentes.length === 0) {
    return 0;
  }

  const envios = new Float64Array(totalCeldas);
  const arbolesPropagadosPorTick =
    reglas.arbolesPropagadosPorSegundo / reglas.ticksPorSegundo;

  for (const indice of fuentes) {
    const x = indice % REGLAS.anchoMapa;
    const y = Math.floor(indice / REGLAS.anchoMapa);
    const vecinas = [
      indiceCelda(x - 1, y),
      indiceCelda(x + 1, y),
      indiceCelda(x, y - 1),
      indiceCelda(x, y + 1),
    ];

    for (const vecina of vecinas) {
      if (vecina === undefined || !estado.celdas[vecina]?.fertil) {
        continue;
      }

      const envioActual = envios[vecina];
      if (envioActual !== undefined) {
        envios[vecina] = envioActual + arbolesPropagadosPorTick;
      }
    }
  }

  let arbolesAgregados = 0;
  for (const indice of celdasFertiles) {
    const celda = estado.celdas[indice];
    const envio = envios[indice];
    if (celda === undefined || envio === undefined || envio === 0) {
      continue;
    }

    const arbolesPrevios = celda.arboles;
    celda.arboles = Math.min(
      REGLAS.arbolesMaximosPorCelda,
      celda.arboles + envio,
    );
    arbolesAgregados += celda.arboles - arbolesPrevios;
  }

  return arbolesAgregados;
}

function buscarCeldaParaRover(
  estado: EstadoJuego,
  celdasFertiles: number[],
  reglas: Readonly<ReglasJuego>,
): number {
  let destino = -1;
  let maximoActual = -1;

  for (const indice of celdasFertiles) {
    const celda = estado.celdas[indice];
    if (
      celda !== undefined &&
      celda.arboles < reglas.arbolesMaximosPorCelda &&
      celda.arboles > maximoActual
    ) {
      destino = indice;
      maximoActual = celda.arboles;
    }
  }

  return destino;
}

function asignarTrabajoRovers(
  estado: EstadoJuego,
  celdasFertiles: number[],
  reglas: Readonly<ReglasJuego>,
): number {
  let arbolesAgregados = 0;
  const arbolesRoverPorTick =
    reglas.arbolesPorSegundoRover / reglas.ticksPorSegundo;
  let destino = buscarCeldaParaRover(estado, celdasFertiles, reglas);

  for (let rover = 0; rover < estado.rovers && destino !== -1; rover += 1) {
    const celda = estado.celdas[destino];
    if (celda === undefined) {
      break;
    }

    const arbolesPrevios = celda.arboles;
    celda.arboles = Math.min(
      reglas.arbolesMaximosPorCelda,
      celda.arboles + arbolesRoverPorTick,
    );
    arbolesAgregados += celda.arboles - arbolesPrevios;

    if (celda.arboles >= reglas.arbolesMaximosPorCelda) {
      destino = buscarCeldaParaRover(estado, celdasFertiles, reglas);
    }
  }

  return arbolesAgregados;
}

export function tick(
  estado: EstadoJuego,
  reglas: Readonly<ReglasJuego> = REGLAS,
): number {
  if (estado.ganado) {
    return totalArboles(estado);
  }

  const fuentes: number[] = [];
  const celdasFertiles: number[] = [];
  let arbolesAlInicio = 0;

  for (let indice = 0; indice < estado.celdas.length; indice += 1) {
    const celda = estado.celdas[indice];
    if (celda === undefined) {
      continue;
    }

    arbolesAlInicio += celda.arboles;
    if (celda.fertil) {
      celdasFertiles.push(indice);
      if (estaPropagando(celda, reglas)) {
        fuentes.push(indice);
      }
    }
  }

  estado.oxigeno +=
    ((arbolesAlInicio / reglas.arbolesPorO2) *
      (1 + reglas.bonoOxigenoPorDron * estado.drones)) /
    reglas.ticksPorSegundo;

  const arbolesAlFinal =
    arbolesAlInicio +
    aplicarPropagacion(estado, fuentes, celdasFertiles, reglas) +
    asignarTrabajoRovers(estado, celdasFertiles, reglas);
  estado.ticks += 1;
  estado.ganado = arbolesAlFinal >= reglas.arbolesParaGanar;
  return arbolesAlFinal;
}
