import * as THREE from "three";
import { PointerLockControls } from "three/addons/controls/PointerLockControls.js";
import {
  arbolesEnterosVisibles,
  crearEstadoInicial,
  esObjetivoDeLimpieza,
  limpiar,
  obtenerCelda,
  plantar,
  REGLAS,
  tick,
  totalArboles,
} from "./logica.ts";
import "./estilos.css";

function requerirElemento<T extends HTMLElement>(selector: string): T {
  const elemento = document.querySelector<T>(selector);
  if (elemento === null) {
    throw new Error(`No se encontró el elemento ${selector}.`);
  }

  return elemento;
}

const contenedor = requerirElemento<HTMLDivElement>("#escena");
const elementoEntrada = requerirElemento<HTMLElement>("#entrada");
const botonEntrada = requerirElemento<HTMLButtonElement>("#boton-entrada");
const instrucciones = requerirElemento<HTMLElement>("#instrucciones-controles");
const ayuda = requerirElemento<HTMLElement>("#ayuda");
const oxigenoTexto = requerirElemento<HTMLElement>("#oxigeno");
const arbolesTexto = requerirElemento<HTMLElement>("#arboles");
const fpsTexto = requerirElemento<HTMLElement>("#fps");

const estado = crearEstadoInicial();
const escena = new THREE.Scene();
const camara = new THREE.PerspectiveCamera(
  72,
  window.innerWidth / window.innerHeight,
  0.1,
  180,
);
camara.position.set(0, 1.65, 9);
camara.lookAt(-1, 0, -1);

const renderizador = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: "low-power",
});
renderizador.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderizador.setSize(window.innerWidth, window.innerHeight);
renderizador.outputColorSpace = THREE.SRGBColorSpace;
renderizador.toneMapping = THREE.ACESFilmicToneMapping;
renderizador.toneMappingExposure = 1.1;
contenedor.appendChild(renderizador.domElement);

const controles = new PointerLockControls(camara, renderizador.domElement);
controles.pointerSpeed = 0.75;
botonEntrada.addEventListener("click", () => controles.lock());
controles.addEventListener("lock", () => {
  elementoEntrada.hidden = true;
  ayuda.hidden = true;
  instrucciones.textContent = "WASD para moverte · Mouse para mirar · Clic para actuar";
});
controles.addEventListener("unlock", () => {
  elementoEntrada.hidden = false;
  ayuda.hidden = true;
});

let modoArrastre = false;
let botonDerechoPresionado = false;
document.addEventListener("pointerlockerror", () => {
  modoArrastre = true;
  instrucciones.textContent =
    "WASD para moverte · Arrastrá con botón derecho para mirar";
  ayuda.textContent =
    "WASD para moverte · Arrastrá con botón derecho para mirar · Clic izquierdo para actuar";
  ayuda.hidden = false;
  elementoEntrada.hidden = true;
});

const PASO_CELDA = 2;
const ANCHO_TERRENO = REGLAS.anchoMapa * PASO_CELDA;
const ALTO_TERRENO = REGLAS.altoMapa * PASO_CELDA;
const ARBOLES_VISIBLES_POR_CELDA = 3;
const CAPACIDAD_ARBOLES =
  estado.celdas.length * ARBOLES_VISIBLES_POR_CELDA;
const colores = {
  arido: new THREE.Color("#a89168"),
  objetivo: new THREE.Color("#c38e4d"),
  fertil: new THREE.Color("#9aa66e"),
  bosque: new THREE.Color("#316b3f"),
  cieloOcre: new THREE.Color("#c9ae7a"),
  cieloVivo: new THREE.Color("#80c4d2"),
  sueloOcre: new THREE.Color("#625540"),
  sueloVivo: new THREE.Color("#315c3e"),
  hojasOcre: new THREE.Color("#788044"),
  hojasVivas: new THREE.Color("#39a65b"),
  luzOcre: new THREE.Color("#ffe0a0"),
  luzViva: new THREE.Color("#fff3d1"),
};

const colorCielo = colores.cieloOcre.clone();
escena.background = colorCielo;
const niebla = new THREE.Fog(colorCielo, 24, 118);
escena.fog = niebla;

const luzAmbiente = new THREE.HemisphereLight(
  colorCielo,
  colores.sueloOcre,
  1.7,
);
escena.add(luzAmbiente);

const luzSolar = new THREE.DirectionalLight(colores.luzOcre, 2);
luzSolar.position.set(-25, 45, 20);
escena.add(luzSolar);

const suelo = new THREE.Mesh(
  new THREE.PlaneGeometry(ANCHO_TERRENO, ALTO_TERRENO),
  new THREE.MeshStandardMaterial({
    color: "#8b7856",
    roughness: 1,
    metalness: 0,
  }),
);
suelo.rotation.x = -Math.PI / 2;
suelo.position.y = -0.22;
escena.add(suelo);

const geometriaParcela = new THREE.BoxGeometry(
  PASO_CELDA * 0.93,
  0.18,
  PASO_CELDA * 0.93,
);
const materialParcelas = new THREE.MeshStandardMaterial({
  color: "#ffffff",
  roughness: 1,
  metalness: 0,
});
const parcelas = new THREE.InstancedMesh(
  geometriaParcela,
  materialParcelas,
  estado.celdas.length,
);
parcelas.instanceMatrix.setUsage(THREE.StaticDrawUsage);
parcelas.instanceColor = new THREE.InstancedBufferAttribute(
  new Float32Array(estado.celdas.length * 3),
  3,
);

const objetoTemporal = new THREE.Object3D();
for (let indice = 0; indice < estado.celdas.length; indice += 1) {
  const x = indice % REGLAS.anchoMapa;
  const z = Math.floor(indice / REGLAS.anchoMapa);
  objetoTemporal.position.set(
    (x - (REGLAS.anchoMapa - 1) / 2) * PASO_CELDA,
    -0.09,
    (z - (REGLAS.altoMapa - 1) / 2) * PASO_CELDA,
  );
  objetoTemporal.updateMatrix();
  parcelas.setMatrixAt(indice, objetoTemporal.matrix);
}
escena.add(parcelas);

const geometriaTronco = new THREE.CylinderGeometry(0.075, 0.11, 0.72, 5);
geometriaTronco.translate(0, 0.36, 0);
const geometriaCopa = new THREE.ConeGeometry(0.43, 1.12, 5, 1);
geometriaCopa.translate(0, 0.92, 0);
const mallaTroncos = new THREE.InstancedMesh(
  geometriaTronco,
  new THREE.MeshStandardMaterial({
    color: "#715536",
    roughness: 1,
    metalness: 0,
  }),
  CAPACIDAD_ARBOLES,
);
const mallaCopas = new THREE.InstancedMesh(
  geometriaCopa,
  new THREE.MeshStandardMaterial({
    color: "#ffffff",
    roughness: 1,
    metalness: 0,
  }),
  CAPACIDAD_ARBOLES,
);
mallaTroncos.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
mallaCopas.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
mallaCopas.instanceColor = new THREE.InstancedBufferAttribute(
  new Float32Array(CAPACIDAD_ARBOLES * 3),
  3,
);
escena.add(mallaTroncos, mallaCopas);

const colorTemporal = new THREE.Color();
const colorHojas = new THREE.Color();

function arbolesRepresentados(cantidad: number): number {
  if (cantidad <= 0) {
    return 0;
  }

  return Math.min(
    ARBOLES_VISIBLES_POR_CELDA,
    Math.ceil(
      (cantidad / REGLAS.arbolesMaximosPorCelda) *
        ARBOLES_VISIBLES_POR_CELDA,
    ),
  );
}

function variacionPosicion(indiceCelda: number, indiceArbol: number): [number, number] {
  let semilla =
    (Math.imul(indiceCelda + 1, 73_856_093) ^
      Math.imul(indiceArbol + 1, 19_349_663)) >>>
    0;
  const x = (semilla & 0xffff) / 0xffff - 0.5;
  semilla = (Math.imul(semilla, 1_664_525) + 1_013_904_223) >>> 0;
  const z = (semilla & 0xffff) / 0xffff - 0.5;
  return [x * 0.95, z * 0.95];
}

function actualizarAmbiente(arbolesTotales: number): void {
  const progreso = Math.min(arbolesTotales / REGLAS.arbolesParaGanar, 1);
  const progresoVisual = Math.pow(progreso, 0.35);

  colorCielo.copy(colores.cieloOcre).lerp(colores.cieloVivo, progresoVisual);
  niebla.color.copy(colorCielo);
  luzAmbiente.color.copy(colorCielo);
  luzAmbiente.groundColor
    .copy(colores.sueloOcre)
    .lerp(colores.sueloVivo, progresoVisual);
  luzSolar.color.copy(colores.luzOcre).lerp(colores.luzViva, progresoVisual);
}

function actualizarInstancias(): number {
  let cantidadArbolesInstanciados = 0;

  for (let indice = 0; indice < estado.celdas.length; indice += 1) {
    const celda = estado.celdas[indice];
    if (celda === undefined) {
      continue;
    }

    if (celda.fertil) {
      const densidad = Math.sqrt(
        Math.min(celda.arboles / REGLAS.arbolesMaximosPorCelda, 1),
      );
      colorTemporal.copy(colores.fertil).lerp(colores.bosque, densidad);
    } else if (
      esObjetivoDeLimpieza(
        estado,
        indice % REGLAS.anchoMapa,
        Math.floor(indice / REGLAS.anchoMapa),
      )
    ) {
      colorTemporal.copy(colores.objetivo);
    } else {
      colorTemporal.copy(colores.arido);
    }
    parcelas.setColorAt(indice, colorTemporal);

    const cantidadVisible = arbolesRepresentados(celda.arboles);
    const xCelda =
      (indice % REGLAS.anchoMapa - (REGLAS.anchoMapa - 1) / 2) * PASO_CELDA;
    const zCelda =
      (Math.floor(indice / REGLAS.anchoMapa) -
        (REGLAS.altoMapa - 1) / 2) *
      PASO_CELDA;
    const crecimiento = Math.sqrt(
      Math.min(celda.arboles / REGLAS.arbolesMaximosPorCelda, 1),
    );
    const escalaArbol = 0.55 + crecimiento * 0.55;

    for (
      let indiceArbol = 0;
      indiceArbol < cantidadVisible;
      indiceArbol += 1
    ) {
      const [desplazamientoX, desplazamientoZ] = variacionPosicion(
        indice,
        indiceArbol,
      );
      objetoTemporal.position.set(
        xCelda + desplazamientoX,
        0.01,
        zCelda + desplazamientoZ,
      );
      objetoTemporal.rotation.set(0, indiceArbol * 1.7, 0);
      objetoTemporal.scale.setScalar(escalaArbol);
      objetoTemporal.updateMatrix();
      mallaTroncos.setMatrixAt(
        cantidadArbolesInstanciados,
        objetoTemporal.matrix,
      );
      mallaCopas.setMatrixAt(
        cantidadArbolesInstanciados,
        objetoTemporal.matrix,
      );

      colorHojas
        .copy(colores.hojasOcre)
        .lerp(colores.hojasVivas, progresoHojas(celda.arboles));
      mallaCopas.setColorAt(cantidadArbolesInstanciados, colorHojas);
      cantidadArbolesInstanciados += 1;
    }
  }

  parcelas.instanceColor!.needsUpdate = true;
  parcelas.instanceMatrix.needsUpdate = true;
  mallaTroncos.count = cantidadArbolesInstanciados;
  mallaCopas.count = cantidadArbolesInstanciados;
  if (cantidadArbolesInstanciados > 0) {
    mallaTroncos.instanceMatrix.needsUpdate = true;
    mallaCopas.instanceMatrix.needsUpdate = true;
    mallaCopas.instanceColor!.needsUpdate = true;
    mallaTroncos.computeBoundingSphere();
    mallaCopas.computeBoundingSphere();
  }

  return totalArboles(estado);
}

function progresoHojas(arboles: number): number {
  return Math.sqrt(Math.min(arboles / REGLAS.arbolesMaximosPorCelda, 1));
}

const formatoOxigeno = new Intl.NumberFormat("es-AR", {
  maximumFractionDigits: 1,
});
const formatoArboles = new Intl.NumberFormat("es-AR", {
  maximumFractionDigits: 0,
});

function actualizarHud(): void {
  oxigenoTexto.textContent = formatoOxigeno.format(estado.oxigeno);
  arbolesTexto.textContent = formatoArboles.format(
    arbolesEnterosVisibles(estado),
  );
}

function sincronizarVista(): void {
  const arbolesTotales = actualizarInstancias();
  actualizarAmbiente(arbolesTotales);
  actualizarHud();
}

const raycaster = new THREE.Raycaster();
const centroPantalla = new THREE.Vector2(0, 0);

function accionarParcelaApuntada(): void {
  raycaster.setFromCamera(centroPantalla, camara);
  const impacto = raycaster.intersectObject(parcelas, false)[0];
  const indice = impacto?.instanceId;
  if (indice === undefined) {
    return;
  }

  const x = indice % REGLAS.anchoMapa;
  const y = Math.floor(indice / REGLAS.anchoMapa);
  const celda = obtenerCelda(estado, x, y);
  if (celda === undefined) {
    return;
  }

  const cambio = celda.fertil
    ? plantar(estado, x, y)
    : limpiar(estado, x, y);
  if (cambio) {
    sincronizarVista();
  }
}

renderizador.domElement.addEventListener("mousedown", (evento: MouseEvent) => {
  if (controles.isLocked && evento.button === 0) {
    accionarParcelaApuntada();
  }
});

renderizador.domElement.addEventListener(
  "pointerdown",
  (evento: PointerEvent) => {
    if (!modoArrastre) {
      return;
    }

    if (evento.button === 2) {
      botonDerechoPresionado = true;
      renderizador.domElement.setPointerCapture(evento.pointerId);
    } else if (evento.button === 0) {
      accionarParcelaApuntada();
    }
  },
);
renderizador.domElement.addEventListener("pointerup", () => {
  botonDerechoPresionado = false;
});
renderizador.domElement.addEventListener("pointercancel", () => {
  botonDerechoPresionado = false;
});
renderizador.domElement.addEventListener("pointermove", (evento: PointerEvent) => {
  if (!modoArrastre || !botonDerechoPresionado) {
    return;
  }

  const angulos = new THREE.Euler().setFromQuaternion(camara.quaternion, "YXZ");
  angulos.y -= evento.movementX * 0.002;
  angulos.x = THREE.MathUtils.clamp(
    angulos.x - evento.movementY * 0.002,
    -Math.PI / 2 + 0.01,
    Math.PI / 2 - 0.01,
  );
  camara.quaternion.setFromEuler(angulos);
});
renderizador.domElement.addEventListener("contextmenu", (evento: MouseEvent) => {
  evento.preventDefault();
});

const teclasPresionadas = new Set<string>();
const teclasMovimiento = new Set(["KeyW", "KeyA", "KeyS", "KeyD"]);
document.addEventListener("keydown", (evento: KeyboardEvent) => {
  if (controles.isLocked && teclasMovimiento.has(evento.code)) {
    evento.preventDefault();
    teclasPresionadas.add(evento.code);
  }
});
document.addEventListener("keyup", (evento: KeyboardEvent) => {
  teclasPresionadas.delete(evento.code);
});
window.addEventListener("blur", () => teclasPresionadas.clear());

function moverJugador(deltaSegundos: number): void {
  if (!controles.isLocked && !modoArrastre) {
    return;
  }

  let avance = Number(teclasPresionadas.has("KeyW")) -
    Number(teclasPresionadas.has("KeyS"));
  let lateral = Number(teclasPresionadas.has("KeyD")) -
    Number(teclasPresionadas.has("KeyA"));
  const longitud = Math.hypot(avance, lateral);
  if (longitud === 0) {
    return;
  }

  avance /= longitud;
  lateral /= longitud;
  const distancia = 12 * deltaSegundos;
  controles.moveForward(avance * distancia);
  controles.moveRight(lateral * distancia);

  const limiteX = ANCHO_TERRENO / 2 - 1;
  const limiteZ = ALTO_TERRENO / 2 - 1;
  camara.position.x = THREE.MathUtils.clamp(
    camara.position.x,
    -limiteX,
    limiteX,
  );
  camara.position.z = THREE.MathUtils.clamp(
    camara.position.z,
    -limiteZ,
    limiteZ,
  );
}

function ajustarTamano(): void {
  camara.aspect = window.innerWidth / window.innerHeight;
  camara.updateProjectionMatrix();
  renderizador.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderizador.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener("resize", ajustarTamano);

let tiempoAnterior = performance.now();
let acumulado = 0;
let cuadrosContados = 0;
let inicioConteoFps = tiempoAnterior;
const milisegundosPorTick = 1000 / REGLAS.ticksPorSegundo;

function animar(tiempoActual: number): void {
  const deltaMilisegundos = tiempoActual - tiempoAnterior;
  tiempoAnterior = tiempoActual;
  acumulado += deltaMilisegundos;

  let avanzoElJuego = false;
  while (acumulado >= milisegundosPorTick) {
    tick(estado);
    acumulado -= milisegundosPorTick;
    avanzoElJuego = true;
  }

  if (avanzoElJuego) {
    sincronizarVista();
  }

  moverJugador(Math.min(deltaMilisegundos / 1000, 0.1));
  renderizador.render(escena, camara);

  cuadrosContados += 1;
  const intervaloFps = tiempoActual - inicioConteoFps;
  if (intervaloFps >= 500) {
    fpsTexto.textContent = `${Math.round(
      (cuadrosContados * 1000) / intervaloFps,
    )}`;
    cuadrosContados = 0;
    inicioConteoFps = tiempoActual;
  }

  requestAnimationFrame(animar);
}

sincronizarVista();
requestAnimationFrame(animar);
