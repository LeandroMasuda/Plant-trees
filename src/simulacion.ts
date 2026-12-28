import {
  comprarDron,
  comprarRover,
  crearEstadoInicial,
  limpiar,
  obtenerCelda,
  puedeLimpiar,
  plantar,
  REGLAS,
  tick,
  totalArboles,
} from "./logica.ts";

export const ESTRATEGIAS = ["priorizar-rovers", "priorizar-drones", "priorizar-limpieza"] as const;
export const RITMOS_DE_CLIC = [3, 1, 0] as const;

const DURACION_MAXIMA_SEGUNDOS = 3 * 60 * 60;
const TICKS_MAXIMOS = DURACION_MAXIMA_SEGUNDOS * REGLAS.ticksPorSegundo;
const TICKS_PARA_INACTIVIDAD = 2 * 60 * REGLAS.ticksPorSegundo;
const UMBRALES = [1_000, 10_000, 100_000, 1_000_000] as const;

export type Estrategia = (typeof ESTRATEGIAS)[number];
export type RitmoDeClic = (typeof RITMOS_DE_CLIC)[number];
export type Umbral = (typeof UMBRALES)[number];

export interface TramoInactivo {
  desdeTick: number;
  hastaTick: number;
}

export interface InformePartida {
  estrategia: Estrategia;
  clicsPorSegundo: RitmoDeClic;
  gano: boolean;
  ticksTotales: number;
  hitos: Record<Umbral, number | null>;
  rovers: number;
  drones: number;
  celdasLimpiadas: number;
  arbolesFinales: number;
  oxigenoFinal: number;
  tramosInactivos: TramoInactivo[];
}

interface OpcionesSimulacion {
  estrategia: Estrategia;
  clicsPorSegundo: RitmoDeClic;
  limiteTicks?: number;
}

function limpiarPrimeraCeldaDisponible(
  estado: ReturnType<typeof crearEstadoInicial>,
): boolean {
  if (estado.oxigeno < REGLAS.costoLimpiar) {
    return false;
  }

  for (let y = 0; y < REGLAS.altoMapa; y += 1) {
    for (let x = 0; x < REGLAS.anchoMapa; x += 1) {
      if (puedeLimpiar(estado, x, y)) {
        return limpiar(estado, x, y);
      }
    }
  }

  return false;
}

function ejecutarPoliticaDeCompras(
  estado: ReturnType<typeof crearEstadoInicial>,
  estrategia: Estrategia,
  puedeLimpiarMas: boolean,
): "compra" | "limpieza" | null {
  const comprar = (tipo: "rover" | "dron"): boolean =>
    tipo === "rover" ? comprarRover(estado) : comprarDron(estado);

  const prioridades: Record<Estrategia, readonly ("rover" | "dron" | "limpieza")[]> = {
    "priorizar-rovers": ["rover", "dron", "limpieza"],
    "priorizar-drones": ["dron", "rover", "limpieza"],
    "priorizar-limpieza": ["limpieza", "rover", "dron"],
  };

  for (const accion of prioridades[estrategia]) {
    if (accion === "limpieza") {
      if (puedeLimpiarMas && limpiarPrimeraCeldaDisponible(estado)) {
        return "limpieza";
      }
    } else if (comprar(accion)) {
      return "compra";
    }
  }

  return null;
}

function registrarInactividad(
  tramos: TramoInactivo[],
  desdeTick: number,
  hastaTick: number,
): void {
  if (hastaTick - desdeTick > TICKS_PARA_INACTIVIDAD) {
    tramos.push({ desdeTick, hastaTick });
  }
}

export function simularPartida(opciones: OpcionesSimulacion): InformePartida {
  const estado = crearEstadoInicial();
  const limiteTicks = opciones.limiteTicks ?? TICKS_MAXIMOS;
  const hitos: Record<Umbral, number | null> = {
    1_000: null,
    10_000: null,
    100_000: null,
    1_000_000: null,
  };
  const tramosInactivos: TramoInactivo[] = [];
  let acumuladorClics = 0;
  let celdasLimpiadas = 0;
  let ultimaIntervencionTick = 0;
  let destinoDePlantado: { x: number; y: number } | undefined;
  const maximoDeLimpiezas =
    REGLAS.anchoMapa * REGLAS.altoMapa -
    REGLAS.anchoZonaFertilInicial * REGLAS.anchoZonaFertilInicial;

  for (let tickActual = 1; tickActual <= limiteTicks; tickActual += 1) {
    const accion = ejecutarPoliticaDeCompras(
      estado,
      opciones.estrategia,
      celdasLimpiadas < maximoDeLimpiezas,
    );
    if (accion !== null) {
      registrarInactividad(
        tramosInactivos,
        ultimaIntervencionTick,
        tickActual,
      );
      ultimaIntervencionTick = tickActual;
      if (accion === "limpieza") {
        celdasLimpiadas += 1;
      }
    }

    const ritmoActual =
      opciones.clicsPorSegundo === 0 && estado.rovers > 0
        ? 0
        : opciones.clicsPorSegundo === 0
          ? 3
          : opciones.clicsPorSegundo;
    acumuladorClics += ritmoActual;
    if (acumuladorClics >= REGLAS.ticksPorSegundo) {
      acumuladorClics -= REGLAS.ticksPorSegundo;
      const celdaDestino =
        destinoDePlantado === undefined
          ? undefined
          : obtenerCelda(estado, destinoDePlantado.x, destinoDePlantado.y);
      if (
        celdaDestino === undefined ||
        !celdaDestino.fertil ||
        celdaDestino.arboles >= REGLAS.arbolesMaximosPorCelda
      ) {
        destinoDePlantado = buscarCeldaMasPoblada(estado);
      }
      if (destinoDePlantado !== undefined) {
        plantar(estado, destinoDePlantado.x, destinoDePlantado.y);
      }
    }

    const arboles = tick(estado);
    for (const umbral of UMBRALES) {
      if (hitos[umbral] === null && arboles >= umbral) {
        hitos[umbral] = estado.ticks;
      }
    }

    if (estado.ganado) {
      break;
    }
  }

  registrarInactividad(
    tramosInactivos,
    ultimaIntervencionTick,
    estado.ticks,
  );

  return {
    estrategia: opciones.estrategia,
    clicsPorSegundo: opciones.clicsPorSegundo,
    gano: estado.ganado,
    ticksTotales: estado.ticks,
    hitos,
    rovers: estado.rovers,
    drones: estado.drones,
    celdasLimpiadas,
    arbolesFinales: totalArboles(estado),
    oxigenoFinal: estado.oxigeno,
    tramosInactivos,
  };
}

function buscarCeldaMasPoblada(
  estado: ReturnType<typeof crearEstadoInicial>,
): { x: number; y: number } | undefined {
  let mejorX = -1;
  let mejorY = -1;
  let maximoActual = -1;

  for (let y = 0; y < REGLAS.altoMapa; y += 1) {
    for (let x = 0; x < REGLAS.anchoMapa; x += 1) {
      const celda = obtenerCelda(estado, x, y);
      if (
        celda?.fertil &&
        celda.arboles < REGLAS.arbolesMaximosPorCelda &&
        celda.arboles > maximoActual
      ) {
        mejorX = x;
        mejorY = y;
        maximoActual = celda.arboles;
      }
    }
  }

  return mejorX === -1 ? undefined : { x: mejorX, y: mejorY };
}

export function simularTodasLasPartidas(): InformePartida[] {
  const informes: InformePartida[] = [];

  for (const estrategia of ESTRATEGIAS) {
    for (const clicsPorSegundo of RITMOS_DE_CLIC) {
      informes.push(simularPartida({ estrategia, clicsPorSegundo }));
    }
  }

  return informes;
}

export function formatearTiempo(ticks: number): string {
  const decimas = ticks % REGLAS.ticksPorSegundo;
  const segundosTotales = Math.floor(ticks / REGLAS.ticksPorSegundo);
  const segundos = segundosTotales % 60;
  const minutosTotales = Math.floor(segundosTotales / 60);
  const minutos = minutosTotales % 60;
  const horas = Math.floor(minutosTotales / 60);

  return `${String(horas).padStart(2, "0")}:${String(minutos).padStart(2, "0")}:${String(segundos).padStart(2, "0")}.${decimas}`;
}

function mostrarHito(tickHito: number | null): string {
  return tickHito === null ? "no alcanzado" : formatearTiempo(tickHito);
}

function describirTramos(tramos: TramoInactivo[]): string {
  if (tramos.length === 0) {
    return "—";
  }

  return tramos
    .map(
      ({ desdeTick, hastaTick }) =>
        `${formatearTiempo(desdeTick)}–${formatearTiempo(hastaTick)} (${formatearTiempo(hastaTick - desdeTick)})`,
    )
    .join("; ");
}

export function formatearInforme(informes: InformePartida[]): string {
  const lineas = [
    "| Estrategia | Clics/s | Tiempo / límite | 1.000 árboles | 10.000 | 100.000 | 1.000.000 | Rovers | Drones | Celdas limpiadas | Árboles finales | O2 final |",
    "|---|---:|---|---|---|---|---|---:|---:|---:|---:|---:|",
  ];

  for (const informe of informes) {
    const ritmo =
      informe.clicsPorSegundo === 0
        ? "0*"
        : String(informe.clicsPorSegundo);
    const tiempo = `${formatearTiempo(informe.ticksTotales)}${informe.gano ? "" : " (límite)"}`;
    lineas.push(
      `| ${informe.estrategia} | ${ritmo} | ${tiempo} | ${mostrarHito(informe.hitos[1_000])} | ${mostrarHito(informe.hitos[10_000])} | ${mostrarHito(informe.hitos[100_000])} | ${mostrarHito(informe.hitos[1_000_000])} | ${informe.rovers} | ${informe.drones} | ${informe.celdasLimpiadas} | ${Math.floor(informe.arbolesFinales)} | ${informe.oxigenoFinal.toFixed(1)} |`,
    );
  }

  lineas.push(
    "",
    "* En modo 0 clics/s, el bot planta a 3 clics/s solo hasta comprar su primer rover; después deja de plantar manualmente.",
    "",
    "Tramos de más de 2 minutos sin compras ni limpieza:",
  );

  for (const informe of informes) {
    const ritmo =
      informe.clicsPorSegundo === 0
        ? "0 clics/s tras el primer rover"
        : `${informe.clicsPorSegundo} clics/s`;
    lineas.push(
      `- ${informe.estrategia}, ${ritmo}: ${describirTramos(informe.tramosInactivos)}`,
    );
  }

  return lineas.join("\n");
}
