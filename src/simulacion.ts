import {
  combinarReglas,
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
import type { AjustesDeBalance, ReglasJuego } from "./logica.ts";

export const ESTRATEGIAS = [
  "anterior-rovers",
  "anterior-drones",
  "anterior-limpieza",
  "mixta",
  "priorizar-rovers",
  "priorizar-drones",
  "priorizar-limpieza",
  "sin-drones",
  "recuperacion-rapida",
] as const;
export const RITMOS_DE_CLIC = [3, 1, 0] as const;

export const ESCENARIOS_BALANCE = [
  { nombre: "Base", ajustes: {} },
  {
    nombre: "A: Rover 3 árboles/s",
    ajustes: { arbolesPorSegundoRover: 3 },
  },
  {
    nombre: "B: Propagación 2/s (confirmación)",
    ajustes: { arbolesPropagadosPorSegundo: 2 },
  },
  { nombre: "C: Dron +25%", ajustes: { bonoOxigenoPorDron: 0.25 } },
] as const;

const DURACION_MAXIMA_SEGUNDOS = 3 * 60 * 60;
const TICKS_MAXIMOS = DURACION_MAXIMA_SEGUNDOS * REGLAS.ticksPorSegundo;
const TICKS_PARA_INACTIVIDAD = 2 * 60 * REGLAS.ticksPorSegundo;
const UMBRALES = [
  1_000,
  10_000,
  100_000,
  250_000,
  500_000,
  750_000,
  1_000_000,
] as const;
const POLITICAS_COMPARADAS = [
  "anterior-rovers",
  "anterior-drones",
  "anterior-limpieza",
  "mixta",
] as const;

export type Estrategia = (typeof ESTRATEGIAS)[number];
export type RitmoDeClic = (typeof RITMOS_DE_CLIC)[number];
export type Umbral = (typeof UMBRALES)[number];
export type TipoAccion = "rover" | "dron" | "limpieza";

export interface TramoInactivo {
  desdeTick: number;
  hastaTick: number;
}

export interface AccionRegistrada {
  tick: number;
  tipo: TipoAccion;
  costo: number;
  oxigenoRestante: number;
}

export interface InformePartida {
  estrategia: Estrategia;
  balance: string;
  clicsPorSegundo: RitmoDeClic;
  gano: boolean;
  ticksTotales: number;
  hitos: Record<Umbral, number | null>;
  tickLimpiezaCompleta: number | null;
  rovers: number;
  drones: number;
  celdasLimpiadas: number;
  arbolesFinales: number;
  oxigenoFinal: number;
  accionesIniciales: AccionRegistrada[];
  tramosInactivos: TramoInactivo[];
}

export interface OpcionesSimulacion {
  estrategia: Estrategia;
  clicsPorSegundo: RitmoDeClic;
  ajustesDeBalance?: AjustesDeBalance;
  nombreBalance?: string;
  limiteTicks?: number;
}

interface ResultadoAccion {
  tipo: TipoAccion;
  costo: number;
}

interface MemoriaPolitica {
  comproPrioridad: boolean;
  siguienteAccionMixta: "limpieza" | "compra";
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

function limpiarAccion(
  estado: ReturnType<typeof crearEstadoInicial>,
): ResultadoAccion | null {
  return limpiarPrimeraCeldaDisponible(estado)
    ? { tipo: "limpieza", costo: REGLAS.costoLimpiar }
    : null;
}

function comprar(
  estado: ReturnType<typeof crearEstadoInicial>,
  tipo: "rover" | "dron",
): ResultadoAccion | null {
  const costo =
    tipo === "rover" ? estado.precioProximoRover : estado.precioProximoDron;
  const seCompro =
    tipo === "rover" ? comprarRover(estado) : comprarDron(estado);

  return seCompro ? { tipo, costo } : null;
}

function compraDeRecuperacionMasRapida(
  estado: ReturnType<typeof crearEstadoInicial>,
  arboles: number,
  hayEspacioFertil: boolean,
  reglas: Readonly<ReglasJuego>,
): "rover" | "dron" {
  const produccionRover = hayEspacioFertil
    ? (reglas.arbolesPorSegundoRover / reglas.arbolesPorO2) *
      (1 + reglas.bonoOxigenoPorDron * estado.drones)
    : 0;
  const beneficioDron =
    (arboles / reglas.arbolesPorO2) * reglas.bonoOxigenoPorDron;
  const recuperacionRover =
    produccionRover === 0
      ? Number.POSITIVE_INFINITY
      : estado.precioProximoRover / produccionRover;
  const recuperacionDron =
    beneficioDron === 0
      ? Number.POSITIVE_INFINITY
      : estado.precioProximoDron / beneficioDron;

  return recuperacionDron < recuperacionRover ? "dron" : "rover";
}

function ejecutarPoliticaAnterior(
  estado: ReturnType<typeof crearEstadoInicial>,
  estrategia: "anterior-rovers" | "anterior-drones" | "anterior-limpieza",
): ResultadoAccion | null {
  const prioridades: Record<
    typeof estrategia,
    readonly ("rover" | "dron" | "limpieza")[]
  > = {
    "anterior-rovers": ["rover", "dron", "limpieza"],
    "anterior-drones": ["dron", "rover", "limpieza"],
    "anterior-limpieza": ["limpieza", "rover", "dron"],
  };

  for (const prioridad of prioridades[estrategia]) {
    const accion =
      prioridad === "limpieza"
        ? limpiarAccion(estado)
        : comprar(estado, prioridad);
    if (accion !== null) {
      return accion;
    }
  }

  return null;
}

function ejecutarPoliticaMixta(
  estado: ReturnType<typeof crearEstadoInicial>,
  memoria: MemoriaPolitica,
  mapaLimpio: boolean,
): ResultadoAccion | null {
  if (memoria.siguienteAccionMixta === "limpieza" && !mapaLimpio) {
    if (
      estado.oxigeno <
      estado.precioProximoRover + REGLAS.costoLimpiar
    ) {
      return null;
    }

    const accionLimpieza = limpiarAccion(estado);
    if (accionLimpieza !== null) {
      memoria.siguienteAccionMixta =
        estado.oxigeno - REGLAS.costoLimpiar >=
        estado.precioProximoRover + REGLAS.costoLimpiar
          ? "limpieza"
          : "compra";
      return accionLimpieza;
    }
  }

  memoria.siguienteAccionMixta = "compra";
  const compraSiguiente =
    estado.precioProximoDron < estado.precioProximoRover
      ? "dron"
      : "rover";
  const costoCompraSiguiente =
    compraSiguiente === "dron"
      ? estado.precioProximoDron
      : estado.precioProximoRover;
  const reservaRover =
    compraSiguiente === "dron" ? estado.precioProximoRover : 0;
  if (estado.oxigeno < costoCompraSiguiente + reservaRover) {
    return null;
  }

  const accionCompra = comprar(estado, compraSiguiente);
  if (accionCompra !== null && !mapaLimpio) {
    memoria.siguienteAccionMixta = "limpieza";
  }

  return accionCompra;
}

function ejecutarPolitica(
  estado: ReturnType<typeof crearEstadoInicial>,
  estrategia: Estrategia,
  arboles: number,
  hayEspacioFertil: boolean,
  mapaLimpio: boolean,
  memoria: MemoriaPolitica,
  reglas: Readonly<ReglasJuego>,
): ResultadoAccion | null {
  if (
    estrategia === "anterior-rovers" ||
    estrategia === "anterior-drones" ||
    estrategia === "anterior-limpieza"
  ) {
    return ejecutarPoliticaAnterior(estado, estrategia);
  }

  if (estrategia === "mixta") {
    return ejecutarPoliticaMixta(estado, memoria, mapaLimpio);
  }

  if (estrategia === "priorizar-rovers") {
    if (memoria.comproPrioridad && !hayEspacioFertil) {
      const accionLimpieza = limpiarAccion(estado);
      if (accionLimpieza !== null) {
        return accionLimpieza;
      }
    }

    return comprar(estado, "rover");
  }

  if (estrategia === "priorizar-drones") {
    if (memoria.comproPrioridad && estado.rovers === 0) {
      return comprar(estado, "rover");
    }

    if (memoria.comproPrioridad && !hayEspacioFertil) {
      const accionLimpieza = limpiarAccion(estado);
      if (accionLimpieza !== null) {
        return accionLimpieza;
      }
    }

    return comprar(estado, "dron");
  }

  if (estrategia === "priorizar-limpieza") {
    if (!mapaLimpio) {
      return limpiarAccion(estado);
    }

    const objetivo = compraDeRecuperacionMasRapida(
      estado,
      arboles,
      hayEspacioFertil,
      reglas,
    );
    return comprar(estado, objetivo);
  }

  if (estrategia === "sin-drones") {
    return comprar(estado, "rover") ?? limpiarAccion(estado);
  }

  const objetivo = compraDeRecuperacionMasRapida(
    estado,
    arboles,
    hayEspacioFertil,
    reglas,
  );
  const compraObjetivo = comprar(estado, objetivo);
  if (compraObjetivo !== null) {
    return compraObjetivo;
  }

  return hayEspacioFertil ? null : limpiarAccion(estado);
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
  const reglas = combinarReglas(opciones.ajustesDeBalance);
  const limiteTicks = opciones.limiteTicks ?? TICKS_MAXIMOS;
  const hitos: Record<Umbral, number | null> = {
    1_000: null,
    10_000: null,
    100_000: null,
    250_000: null,
    500_000: null,
    750_000: null,
    1_000_000: null,
  };
  const memoria: MemoriaPolitica = {
    comproPrioridad: false,
    siguienteAccionMixta: "limpieza",
  };
  const tramosInactivos: TramoInactivo[] = [];
  const accionesIniciales: AccionRegistrada[] = [];
  const maximoDeLimpiezas =
    REGLAS.anchoMapa * REGLAS.altoMapa -
    REGLAS.anchoZonaFertilInicial * REGLAS.anchoZonaFertilInicial;
  let acumuladorClics = 0;
  let celdasLimpiadas = 0;
  let celdasFertiles =
    REGLAS.anchoZonaFertilInicial * REGLAS.anchoZonaFertilInicial;
  let tickLimpiezaCompleta: number | null = null;
  let ultimaIntervencionTick = 0;
  let arboles = 0;
  let destinoDePlantado: { x: number; y: number } | undefined;
  memoria.siguienteAccionMixta = "compra";

  for (let tickActual = 1; tickActual <= limiteTicks; tickActual += 1) {
    const hayEspacioFertil =
      arboles < celdasFertiles * REGLAS.arbolesMaximosPorCelda;
    const mapaLimpio = celdasLimpiadas === maximoDeLimpiezas;
    const accion = ejecutarPolitica(
      estado,
      opciones.estrategia,
      arboles,
      hayEspacioFertil,
      mapaLimpio,
      memoria,
      reglas,
    );

    if (accion !== null) {
      registrarInactividad(
        tramosInactivos,
        ultimaIntervencionTick,
        tickActual,
      );
      ultimaIntervencionTick = tickActual;
      if (accionesIniciales.length < 30) {
        accionesIniciales.push({
          tick: tickActual,
          tipo: accion.tipo,
          costo: accion.costo,
          oxigenoRestante: estado.oxigeno,
        });
      }

      if (accion.tipo === "limpieza") {
        celdasLimpiadas += 1;
        celdasFertiles += 1;
        if (celdasLimpiadas === maximoDeLimpiezas) {
          tickLimpiezaCompleta = tickActual;
        }
      } else if (
        (opciones.estrategia === "priorizar-rovers" &&
          accion.tipo === "rover") ||
        (opciones.estrategia === "priorizar-drones" &&
          accion.tipo === "dron")
      ) {
        memoria.comproPrioridad = true;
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

    arboles = tick(estado, reglas);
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
    balance:
      opciones.nombreBalance ??
      (opciones.ajustesDeBalance === undefined ? "Base" : "Alternativo"),
    clicsPorSegundo: opciones.clicsPorSegundo,
    gano: estado.ganado,
    ticksTotales: estado.ticks,
    hitos,
    tickLimpiezaCompleta,
    rovers: estado.rovers,
    drones: estado.drones,
    celdasLimpiadas,
    arbolesFinales: totalArboles(estado),
    oxigenoFinal: estado.oxigeno,
    accionesIniciales,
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

export function simularComparativa(): InformePartida[] {
  const informes: InformePartida[] = [];

  for (const escenario of ESCENARIOS_BALANCE) {
    for (const estrategia of POLITICAS_COMPARADAS) {
      for (const clicsPorSegundo of [3, 1] as const) {
        informes.push(
          simularPartida({
            estrategia,
            clicsPorSegundo,
            ajustesDeBalance: escenario.ajustes,
            nombreBalance: escenario.nombre,
          }),
        );
      }
    }
  }

  for (const estrategia of [
    "sin-drones",
    "recuperacion-rapida",
    "priorizar-rovers",
    "priorizar-drones",
    "priorizar-limpieza",
  ] as const) {
    for (const clicsPorSegundo of [3, 1] as const) {
      informes.push(
        simularPartida({
          estrategia,
          clicsPorSegundo,
          nombreBalance: "Control base",
        }),
      );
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

function etiquetaEstrategia(estrategia: Estrategia): string {
  const etiquetas: Record<Estrategia, string> = {
    "anterior-rovers": "Anterior: rovers > drones > limpiar",
    "anterior-drones": "Anterior: drones > rovers > limpiar",
    "anterior-limpieza": "Anterior: limpiar > rovers > drones",
    mixta: "Mixta",
    "priorizar-rovers": "Extrema: solo rovers",
    "priorizar-drones": "Extrema: drones",
    "priorizar-limpieza": "Extrema: limpieza",
    "sin-drones": "Control: sin drones",
    "recuperacion-rapida": "Control: ROI más rápido",
  };

  return etiquetas[estrategia];
}

function mostrarHito(tickHito: number | null): string {
  return tickHito === null ? "no alcanzado" : formatearTiempo(tickHito);
}

function describirTramos(tramos: TramoInactivo[]): string {
  if (tramos.length === 0) {
    return "ninguno";
  }

  return tramos
    .map(
      ({ desdeTick, hastaTick }) =>
        `${formatearTiempo(desdeTick)}–${formatearTiempo(hastaTick)} (${formatearTiempo(hastaTick - desdeTick)})`,
    )
    .join("; ");
}

function describirAcciones(acciones: AccionRegistrada[]): string {
  if (acciones.length === 0) {
    return "sin compras ni limpiezas";
  }

  return acciones
    .map(
      ({ tick: tickAccion, tipo, costo, oxigenoRestante }, indice) =>
        `${indice + 1}) ${formatearTiempo(tickAccion)} ${tipo} -${costo} O2 (saldo ${oxigenoRestante.toFixed(1)})`,
    )
    .join("\n");
}

export function formatearInforme(informes: InformePartida[]): string {
  const lineas = [
    "| Balance | Política | Clics/s | Tiempo / límite | 250.000 | 500.000 | 750.000 | 1.000.000 | Rovers | Drones | Celdas limpias | Mapa limpio |",
    "|---|---|---:|---|---|---|---|---|---:|---:|---:|---|",
  ];

  for (const informe of informes) {
    const ritmo =
      informe.clicsPorSegundo === 0
        ? "0*"
        : String(informe.clicsPorSegundo);
    const tiempo = `${formatearTiempo(informe.ticksTotales)}${informe.gano ? "" : " (límite)"}`;
    const mapaLimpio =
      informe.tickLimpiezaCompleta === null
        ? "no alcanzado"
        : formatearTiempo(informe.tickLimpiezaCompleta);
    lineas.push(
      `| ${informe.balance} | ${etiquetaEstrategia(informe.estrategia)} | ${ritmo} | ${tiempo} | ${mostrarHito(informe.hitos[250_000])} | ${mostrarHito(informe.hitos[500_000])} | ${mostrarHito(informe.hitos[750_000])} | ${mostrarHito(informe.hitos[1_000_000])} | ${informe.rovers} | ${informe.drones} | ${informe.celdasLimpiadas} | ${mapaLimpio} |`,
    );
  }

  lineas.push(
    "",
    "Cada simulación recibe un objeto de reglas alternativo y no modifica REGLAS.",
    `- Base vigente: rover ${REGLAS.arbolesPorSegundoRover}/s, propagación ${REGLAS.arbolesPropagadosPorSegundo}/s, dron +${Math.round(REGLAS.bonoOxigenoPorDron * 100)}%.`,
    "- A: rover 3/s sobre el balance base vigente.",
    "- B: confirma el resultado con override de propagación 2/s, igual al balance base vigente.",
    "- C: dron +25% sobre el balance base vigente.",
    "",
    "La política anterior intenta su primera compra preferida, luego la secundaria y al final limpia; compra la primera acción asequible.",
    "La mixta reserva el precio del próximo rover, usa el excedente para limpiar y compra el rover cuando alcanza la reserva. Compra un dron solo si cuesta menos que el rover y puede pagarlo sin gastar esa reserva.",
    "",
    "Primeras 30 acciones con reglas base y 3 clics/s:",
  );

  for (const estrategia of [
    "anterior-rovers",
    "anterior-drones",
    "anterior-limpieza",
    "mixta",
  ] as const) {
    const informe = informes.find(
      (partida) =>
        partida.estrategia === estrategia &&
        partida.balance === "Base" &&
        partida.clicsPorSegundo === 3,
    );
    if (informe !== undefined) {
      lineas.push(
        "",
        etiquetaEstrategia(estrategia),
        describirAcciones(informe.accionesIniciales),
      );
    }
  }

  lineas.push(
    "",
    "ROI del control: costo de rover / (árboles por segundo del rover convertidos a O2); costo del dron / (O2/s adicional que produce). No incluye el valor futuro de la propagación ni costos/tiempo de expansión.",
    "",
    "Tramos sin compras ni limpieza de más de 2 minutos:",
  );
  for (const informe of informes) {
    lineas.push(
      `- ${informe.balance}, ${etiquetaEstrategia(informe.estrategia)}, ${informe.clicsPorSegundo} clics/s: ${describirTramos(informe.tramosInactivos)}`,
    );
  }

  return lineas.join("\n");
}
