export const REGLAS = Object.freeze({
  ticksPorSegundo: 10,
  cargasIniciales: 10,
  capacidadInicial: 10,
  cargasExtraPorMejora: 5,
  intervaloRecargaInicialTicks: 20,
  intervalosRecargaPorNivelTicks: Object.freeze([15, 10, 5] as const),
  crecimientoInicialTicks: 200,
  crecimientoPorNivelTicks: Object.freeze([160, 120, 80] as const),
  etapasCrecimiento: 3,
  monedaPorPlantacionManual: 1,
  monedasPorArbolAdulto: 5,
  arbolesAdultosParaGanar: 100,
  distanciaMinimaArboles: 2.5,
  radioZonaSembrable: 24,
  intervaloRobotTicks: 80,
  radioRobot: 12,
});

export const PRECIOS_MEJORAS = Object.freeze({
  capacidad: Object.freeze([25, 60, 120] as const),
  recarga: Object.freeze([30, 70, 150] as const),
  crecimiento: Object.freeze([40, 90, 180] as const),
  robotSembrador: 120,
});

export type Mejora = keyof typeof PRECIOS_MEJORAS;
export type EtapaCrecimiento = 1 | 2 | 3;

export interface CoordenadaMundo {
  x: number;
  z: number;
}

export interface Semilla extends CoordenadaMundo {
  id: number;
  edadTicks: number;
  etapa: EtapaCrecimiento;
  adulta: boolean;
}

export interface EstadoJuego {
  monedas: number;
  semillasDisponibles: number;
  ticksRecarga: number;
  semillas: Semilla[];
  ticksTranscurridos: number;
  nivelCapacidad: number;
  nivelRecarga: number;
  nivelCrecimiento: number;
  robotSembrador: boolean;
  ticksRobot: number;
  intentosRobot: number;
  siguienteIdSemilla: number;
  ganado: boolean;
}

export interface EventosTick {
  monedasGanadas: number;
  arbolesAdultosNuevos: CoordenadaMundo[];
  semillasDelRobot: CoordenadaMundo[];
  victoriaNueva: boolean;
}

export function crearEstadoInicial(): EstadoJuego {
  return {
    monedas: 0,
    semillasDisponibles: REGLAS.cargasIniciales,
    ticksRecarga: 0,
    semillas: [],
    ticksTranscurridos: 0,
    nivelCapacidad: 0,
    nivelRecarga: 0,
    nivelCrecimiento: 0,
    robotSembrador: false,
    ticksRobot: 0,
    intentosRobot: 0,
    siguienteIdSemilla: 1,
    ganado: false,
  };
}

export function capacidadSemillas(estado: EstadoJuego): number {
  return (
    REGLAS.capacidadInicial +
    estado.nivelCapacidad * REGLAS.cargasExtraPorMejora
  );
}

export function intervaloRecargaTicks(estado: EstadoJuego): number {
  return (
    REGLAS.intervalosRecargaPorNivelTicks[estado.nivelRecarga - 1] ??
    REGLAS.intervaloRecargaInicialTicks
  );
}

export function crecimientoTotalTicks(estado: EstadoJuego): number {
  return (
    REGLAS.crecimientoPorNivelTicks[estado.nivelCrecimiento - 1] ??
    REGLAS.crecimientoInicialTicks
  );
}

export function totalArbolesAdultos(estado: EstadoJuego): number {
  return estado.semillas.reduce(
    (total, semilla) => total + Number(semilla.adulta),
    0,
  );
}

function dentroDeLaZona(x: number, z: number): boolean {
  return (
    x * x + z * z <= REGLAS.radioZonaSembrable * REGLAS.radioZonaSembrable
  );
}

export function puedePlantarSemilla(
  estado: EstadoJuego,
  x: number,
  z: number,
): boolean {
  if (
    estado.ganado ||
    estado.semillasDisponibles <= 0 ||
    !Number.isFinite(x) ||
    !Number.isFinite(z) ||
    !dentroDeLaZona(x, z)
  ) {
    return false;
  }

  const distanciaMinimaCuadrada =
    REGLAS.distanciaMinimaArboles * REGLAS.distanciaMinimaArboles;
  return estado.semillas.every((semilla) => {
    const diferenciaX = semilla.x - x;
    const diferenciaZ = semilla.z - z;
    return (
      diferenciaX * diferenciaX + diferenciaZ * diferenciaZ >=
      distanciaMinimaCuadrada - 1e-9
    );
  });
}

function plantarInterno(
  estado: EstadoJuego,
  x: number,
  z: number,
  recompensaManual: boolean,
): boolean {
  if (!puedePlantarSemilla(estado, x, z)) {
    return false;
  }

  estado.semillasDisponibles -= 1;
  if (recompensaManual) {
    estado.monedas += REGLAS.monedaPorPlantacionManual;
  }
  estado.semillas.push({
    id: estado.siguienteIdSemilla,
    x,
    z,
    edadTicks: 0,
    etapa: 1,
    adulta: false,
  });
  estado.siguienteIdSemilla += 1;
  return true;
}

export function plantarSemilla(
  estado: EstadoJuego,
  x: number,
  z: number,
): boolean {
  return plantarInterno(estado, x, z, true);
}

export function precioSiguienteMejora(
  estado: EstadoJuego,
  mejora: Mejora,
): number | null {
  if (mejora === "robotSembrador") {
    return estado.robotSembrador
      ? null
      : PRECIOS_MEJORAS.robotSembrador;
  }

  const nivel =
    mejora === "capacidad"
      ? estado.nivelCapacidad
      : mejora === "recarga"
        ? estado.nivelRecarga
        : estado.nivelCrecimiento;
  return PRECIOS_MEJORAS[mejora][nivel] ?? null;
}

export function comprarMejora(
  estado: EstadoJuego,
  mejora: Mejora,
): boolean {
  const precio = precioSiguienteMejora(estado, mejora);
  if (estado.ganado || precio === null || estado.monedas < precio) {
    return false;
  }

  estado.monedas -= precio;
  switch (mejora) {
    case "capacidad":
      estado.nivelCapacidad += 1;
      break;
    case "recarga":
      estado.nivelRecarga += 1;
      break;
    case "crecimiento":
      estado.nivelCrecimiento += 1;
      break;
    case "robotSembrador":
      estado.robotSembrador = true;
      estado.ticksRobot = 0;
      break;
  }
  return true;
}

function buscarLugarParaRobot(
  estado: EstadoJuego,
  jugador: CoordenadaMundo,
): CoordenadaMundo | null {
  const anguloDorado = Math.PI * (3 - Math.sqrt(5));
  const rotacion = estado.intentosRobot * 0.83;

  for (let indice = 0; indice < 24; indice += 1) {
    const radio = 3.5 + (indice % 4) * 2.5;
    const angulo = indice * anguloDorado + rotacion;
    const punto = {
      x: jugador.x + Math.cos(angulo) * radio,
      z: jugador.z + Math.sin(angulo) * radio,
    };
    if (
      radio <= REGLAS.radioRobot &&
      puedePlantarSemilla(estado, punto.x, punto.z)
    ) {
      return punto;
    }
  }

  return null;
}

function eventosVacios(): EventosTick {
  return {
    monedasGanadas: 0,
    arbolesAdultosNuevos: [],
    semillasDelRobot: [],
    victoriaNueva: false,
  };
}

export function tick(
  estado: EstadoJuego,
  jugador: CoordenadaMundo = { x: 0, z: 0 },
): EventosTick {
  if (estado.ganado) {
    return eventosVacios();
  }

  estado.ticksTranscurridos += 1;
  if (estado.semillasDisponibles < capacidadSemillas(estado)) {
    estado.ticksRecarga += 1;
    if (estado.ticksRecarga >= intervaloRecargaTicks(estado)) {
      estado.semillasDisponibles += 1;
      estado.ticksRecarga -= intervaloRecargaTicks(estado);
      if (estado.semillasDisponibles >= capacidadSemillas(estado)) {
        estado.ticksRecarga = 0;
      }
    }
  } else {
    estado.ticksRecarga = 0;
  }

  const eventos = eventosVacios();
  const duracionCrecimiento = crecimientoTotalTicks(estado);
  for (const semilla of estado.semillas) {
    if (semilla.adulta) {
      continue;
    }

    semilla.edadTicks += 1;
    if (semilla.edadTicks >= duracionCrecimiento) {
      semilla.edadTicks = duracionCrecimiento;
      semilla.etapa = 3;
      semilla.adulta = true;
      estado.monedas += REGLAS.monedasPorArbolAdulto;
      eventos.monedasGanadas += REGLAS.monedasPorArbolAdulto;
      eventos.arbolesAdultosNuevos.push({ x: semilla.x, z: semilla.z });
    } else {
      semilla.etapa = Math.min(
        REGLAS.etapasCrecimiento,
        Math.floor(
          (semilla.edadTicks * REGLAS.etapasCrecimiento) /
            duracionCrecimiento,
        ) + 1,
      ) as EtapaCrecimiento;
    }
  }

  if (totalArbolesAdultos(estado) >= REGLAS.arbolesAdultosParaGanar) {
    estado.ganado = true;
  }

  if (estado.robotSembrador && !estado.ganado) {
    estado.ticksRobot += 1;
    if (estado.ticksRobot >= REGLAS.intervaloRobotTicks) {
      estado.ticksRobot = 0;
      const lugar = buscarLugarParaRobot(estado, jugador);
      estado.intentosRobot += 1;
      if (
        lugar !== null &&
        plantarInterno(estado, lugar.x, lugar.z, false)
      ) {
        eventos.semillasDelRobot.push(lugar);
      }
    }
  }

  eventos.victoriaNueva = estado.ganado;
  return eventos;
}
