import * as THREE from "three";
import { PointerLockControls } from "three/addons/controls/PointerLockControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { Sky } from "three/addons/objects/Sky.js";
import {
  capacidadSemillas,
  comprarMejora,
  crearEstadoInicial,
  crecimientoTotalTicks,
  intervaloRecargaTicks,
  plantarSemilla,
  puedePlantarSemilla,
  precioSiguienteMejora,
  REGLAS,
  tick,
  totalArbolesAdultos,
  type EstadoJuego,
  type Mejora,
} from "./logica";
import "./estilos.css";

const TICK_MS = 1000 / REGLAS.ticksPorSegundo;
const MAX_MALLAS_ARBOLES = 160;
const MAX_PARTICULAS = 320;

function elemento<T extends HTMLElement>(selector: string): T {
  const encontrado = document.querySelector<T>(selector);
  if (!encontrado) {
    throw new Error(`No se encontró el elemento requerido: ${selector}`);
  }
  return encontrado;
}

const contenedor = elemento<HTMLDivElement>("#escena");
const entrada = elemento<HTMLElement>("#entrada");
const botonEntrada = elemento<HTMLButtonElement>("#boton-entrada");
const textoEntrada = elemento<HTMLParagraphElement>("#instrucciones-controles");
const textoEstado = elemento<HTMLParagraphElement>("#estado-juego");
const textoMonedas = elemento<HTMLElement>("#monedas");
const textoCargas = elemento<HTMLElement>("#cargas");
const textoArboles = elemento<HTMLElement>("#arboles");
const progreso = elemento<HTMLProgressElement>("#progreso");
const textoProgreso = elemento<HTMLElement>("#texto-progreso");
const textoFps = elemento<HTMLElement>("#fps");
const mira = elemento<HTMLDivElement>("#mira");
const panelMejoras = elemento<HTMLElement>("#mejoras");
const botonCerrarMejoras = elemento<HTMLButtonElement>("#cerrar-mejoras");
const panelVictoria = elemento<HTMLElement>("#victoria");
const textoTiempoVictoria = elemento<HTMLElement>("#tiempo-victoria");
const botonCapacidad = elemento<HTMLButtonElement>("#comprar-capacidad");
const botonRecarga = elemento<HTMLButtonElement>("#comprar-recarga");
const botonCrecimiento = elemento<HTMLButtonElement>("#comprar-crecimiento");
const botonRobot = elemento<HTMLButtonElement>("#comprar-robot");
const valorCapacidad = elemento<HTMLElement>("#valor-capacidad");
const valorRecarga = elemento<HTMLElement>("#valor-recarga");
const valorCrecimiento = elemento<HTMLElement>("#valor-crecimiento");
const valorRobot = elemento<HTMLElement>("#valor-robot");

const estado: EstadoJuego = crearEstadoInicial();
const escena = new THREE.Scene();
const colorCielo = new THREE.Color("#c3a16b");
const tonoCieloArido = new THREE.Color("#c3a16b");
const tonoCieloVerde = new THREE.Color("#b9ddb0");
const tonoSolArido = new THREE.Color("#f8d598");
const tonoSolVerde = new THREE.Color("#fff3c4");
const tonoAmbienteArido = new THREE.Color("#e4d4a7");
const tonoAmbienteVerde = new THREE.Color("#c7f1ce");
escena.background = colorCielo;
escena.fog = new THREE.Fog(colorCielo, 30, 115);

const camara = new THREE.PerspectiveCamera(
  72,
  window.innerWidth / window.innerHeight,
  0.1,
  1000,
);
camara.position.set(0, 1.65, 8);
camara.rotation.order = "YXZ";
camara.lookAt(0, 0, 0);

const renderizador = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: "low-power",
});
renderizador.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
renderizador.setSize(window.innerWidth, window.innerHeight);
renderizador.shadowMap.enabled = true;
renderizador.shadowMap.type = THREE.VSMShadowMap;
renderizador.outputColorSpace = THREE.SRGBColorSpace;
renderizador.toneMapping = THREE.ACESFilmicToneMapping;
renderizador.toneMappingExposure = 1.05;
contenedor.appendChild(renderizador.domElement);

const controles = new PointerLockControls(camara, renderizador.domElement);
const cargadorGLTF = new GLTFLoader();
const cargadorTexturas = new THREE.TextureLoader();
const rayo = new THREE.Raycaster();
const centroPantalla = new THREE.Vector2(0, 0);
const semillasDeArbol = new THREE.Object3D();
const particulas: Particula[] = [];
const mallasArboles: THREE.InstancedMesh[] = [];

interface Particula {
  posicion: THREE.Vector3;
  velocidad: THREE.Vector3;
  color: THREE.Color;
  edad: number;
  duracion: number;
}

const posicionesParticulas = new Float32Array(MAX_PARTICULAS * 3);
const coloresParticulas = new Float32Array(MAX_PARTICULAS * 3);
const geometriaParticulas = new THREE.BufferGeometry();
geometriaParticulas.setAttribute(
  "position",
  new THREE.BufferAttribute(posicionesParticulas, 3).setUsage(
    THREE.DynamicDrawUsage,
  ),
);
geometriaParticulas.setAttribute(
  "color",
  new THREE.BufferAttribute(coloresParticulas, 3).setUsage(
    THREE.DynamicDrawUsage,
  ),
);
const puntosParticulas = new THREE.Points(
  geometriaParticulas,
  new THREE.PointsMaterial({
    size: 0.13,
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  }),
);
puntosParticulas.frustumCulled = false;
escena.add(puntosParticulas);

const luzAmbiente = new THREE.HemisphereLight("#e4d4a7", "#463e2e", 1.35);
escena.add(luzAmbiente);

const luzSol = new THREE.DirectionalLight("#f8d598", 2.5);
luzSol.position.set(-24, 32, -18);
luzSol.castShadow = true;
luzSol.shadow.mapSize.set(1024, 1024);
luzSol.shadow.camera.left = -38;
luzSol.shadow.camera.right = 38;
luzSol.shadow.camera.top = 38;
luzSol.shadow.camera.bottom = -38;
luzSol.shadow.camera.near = 0.5;
luzSol.shadow.camera.far = 100;
luzSol.shadow.bias = -0.00015;
luzSol.shadow.radius = 3;
escena.add(luzSol);

const cielo = new Sky();
cielo.scale.setScalar(450000);
escena.add(cielo);
const parametrosCielo = cielo.material.uniforms;
parametrosCielo["rayleigh"]!.value = 0.35;
parametrosCielo["mieCoefficient"]!.value = 0.004;
parametrosCielo["mieDirectionalG"]!.value = 0.78;
parametrosCielo["sunPosition"]!.value.set(-0.45, 0.27, -0.84);

let terreno: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial> | null =
  null;
let mallaCesped: THREE.InstancedMesh | null = null;
let contextoAudio: AudioContext | null = null;
let modoArrastre = false;
let sesionIniciada = false;
let menuAbierto = false;
let arrastrando = false;
let mensajeAyudaActual = "WASD para moverte · Clic para sembrar · E mejoras";
let ultimaPosicionPuntero = { x: 0, y: 0 };
let acumuladoMs = 0;
let framesDesdeMedicion = 0;
let ultimoTiempoFps = performance.now();
let relojMensaje = 0;

function configurarTextura(
  textura: THREE.Texture,
  repetir: number,
  esColor: boolean,
): THREE.Texture {
  textura.wrapS = THREE.RepeatWrapping;
  textura.wrapT = THREE.RepeatWrapping;
  textura.repeat.set(repetir, repetir);
  textura.anisotropy = Math.min(4, renderizador.capabilities.getMaxAnisotropy());
  if (esColor) {
    textura.colorSpace = THREE.SRGBColorSpace;
  }
  return textura;
}

function crearTerreno(
  color: THREE.Texture,
  normal: THREE.Texture,
  rugosidad: THREE.Texture,
): void {
  const geometria = new THREE.PlaneGeometry(68, 68);
  geometria.rotateX(-Math.PI / 2);
  const material = new THREE.MeshStandardMaterial({
    map: configurarTextura(color, 22, true),
    normalMap: configurarTextura(normal, 22, false),
    roughnessMap: configurarTextura(rugosidad, 22, false),
    roughness: 1,
    metalness: 0,
  });
  terreno = new THREE.Mesh(geometria, material);
  terreno.receiveShadow = true;
  terreno.position.y = -0.03;
  escena.add(terreno);
}

function crearMontanas(
  color: THREE.Texture,
  normal: THREE.Texture,
  rugosidad: THREE.Texture,
): void {
  const geometria = new THREE.IcosahedronGeometry(1, 1);
  const material = new THREE.MeshStandardMaterial({
    map: color,
    normalMap: normal,
    roughnessMap: rugosidad,
    roughness: 1,
    flatShading: true,
  });
  const cantidad = 28;
  const montanas = new THREE.InstancedMesh(geometria, material, cantidad);
  for (let indice = 0; indice < cantidad; indice += 1) {
    const angulo = (indice / cantidad) * Math.PI * 2;
    const variacion = Math.sin(indice * 7.3) * 3;
    const distancia = 32 + (indice % 4) * 2.2 + variacion;
    const altura = 7 + ((indice * 13) % 8);
    semillasDeArbol.position.set(
      Math.cos(angulo) * distancia,
      altura * 0.48,
      Math.sin(angulo) * distancia,
    );
    semillasDeArbol.rotation.set(0, indice * 1.7, 0);
    semillasDeArbol.scale.set(
      7 + (indice % 3) * 1.8,
      altura,
      6 + ((indice + 1) % 3) * 1.7,
    );
    semillasDeArbol.updateMatrix();
    montanas.setMatrixAt(indice, semillasDeArbol.matrix);
  }
  montanas.castShadow = true;
  montanas.receiveShadow = true;
  montanas.frustumCulled = false;
  escena.add(montanas);
}

function crearEscombros(): void {
  const geometria = new THREE.DodecahedronGeometry(0.24, 0);
  const material = new THREE.MeshStandardMaterial({
    color: "#776d53",
    roughness: 1,
    flatShading: true,
  });
  const cantidad = 120;
  const escombros = new THREE.InstancedMesh(geometria, material, cantidad);
  for (let indice = 0; indice < cantidad; indice += 1) {
    const angulo = indice * 2.399963;
    const radio = 5 + ((indice * 17) % 190) / 10;
    const tamano = 0.55 + ((indice * 7) % 8) / 10;
    semillasDeArbol.position.set(
      Math.cos(angulo) * radio,
      tamano * 0.16,
      Math.sin(angulo) * radio,
    );
    semillasDeArbol.rotation.set(
      indice * 0.47,
      indice * 1.13,
      indice * 0.29,
    );
    semillasDeArbol.scale.set(
      tamano * (0.7 + (indice % 3) * 0.2),
      tamano * 0.55,
      tamano,
    );
    semillasDeArbol.updateMatrix();
    escombros.setMatrixAt(indice, semillasDeArbol.matrix);
  }
  escombros.castShadow = true;
  escombros.receiveShadow = true;
  escombros.frustumCulled = false;
  escena.add(escombros);
}

function añadirPiezaRuina(
  conjunto: THREE.Group,
  nombre: string,
  x: number,
  z: number,
  giro: number,
  escala: number,
): void {
  const original = conjunto.getObjectByName(nombre);
  if (!original) {
    throw new Error(`El modelo de ruinas no contiene la pieza "${nombre}".`);
  }
  const pieza = original.clone(true);
  pieza.position.set(x, 0, z);
  pieza.quaternion.premultiply(
    new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      giro,
    ),
  );
  pieza.scale.multiplyScalar(escala);
  pieza.traverse((objeto) => {
    if (objeto instanceof THREE.Mesh) {
      objeto.castShadow = true;
      objeto.receiveShadow = true;
    }
  });
  escena.add(pieza);
}

function colocarRuinas(conjunto: THREE.Group): void {
  añadirPiezaRuina(conjunto, "Wall_Overgrown", -14, -15, 0, 1);
  añadirPiezaRuina(conjunto, "Wall_Broken", -8, -15, 0, 1);
  añadirPiezaRuina(conjunto, "Wall_ArchRound_Broken", -2, -15, 0, 1);
  añadirPiezaRuina(conjunto, "Arch_Round", 5, -14, Math.PI / 2, 0.85);
  añadirPiezaRuina(conjunto, "Wall_Broken", 14, 5, Math.PI / 2, 1);
  añadirPiezaRuina(conjunto, "Wall_Overgrown", 14, 11, Math.PI / 2, 1);
  añadirPiezaRuina(conjunto, "Wall_ArchRound_Broken", 8, 16, Math.PI, 0.85);
  añadirPiezaRuina(conjunto, "DeadTree_1", -17, -8, 0.3, 0.9);
  añadirPiezaRuina(conjunto, "Bush_Large", -11, -10, 0.4, 0.8);
  añadirPiezaRuina(conjunto, "Bush_Large", 19, -10, 1.2, 0.9);
}

function crearMallasDeArbol(modelo: THREE.Group): void {
  modelo.updateMatrixWorld(true);
  const limites = new THREE.Box3().setFromObject(modelo);
  const centro = limites.getCenter(new THREE.Vector3());
  const alto = limites.max.y - limites.min.y;
  if (!Number.isFinite(alto) || alto <= 0) {
    throw new Error("El modelo del pino no tiene una altura válida.");
  }
  const factor = 2.8 / alto;

  modelo.traverse((objeto) => {
    if (!(objeto instanceof THREE.Mesh)) {
      return;
    }
    const geometria = objeto.geometry.clone();
    geometria.applyMatrix4(objeto.matrixWorld);
    geometria.scale(factor, factor, factor);
    geometria.translate(-centro.x * factor, -limites.min.y * factor, -centro.z * factor);
    geometria.computeBoundingSphere();
    const instancia = new THREE.InstancedMesh(
      geometria,
      objeto.material,
      MAX_MALLAS_ARBOLES,
    );
    instancia.count = 0;
    instancia.castShadow = true;
    instancia.receiveShadow = true;
    instancia.frustumCulled = false;
    mallasArboles.push(instancia);
    escena.add(instancia);
  });
  if (mallasArboles.length === 0) {
    throw new Error("El modelo del pino no contiene mallas renderizables.");
  }
}

function crearParcelaDeCesped(
  color: THREE.Texture,
  normal: THREE.Texture,
  rugosidad: THREE.Texture,
): void {
  const geometria = new THREE.CircleGeometry(1, 16);
  geometria.rotateX(-Math.PI / 2);
  const material = new THREE.MeshStandardMaterial({
    map: configurarTextura(color, 1, true),
    normalMap: configurarTextura(normal, 1, false),
    roughnessMap: configurarTextura(rugosidad, 1, false),
    roughness: 1,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  mallaCesped = new THREE.InstancedMesh(
    geometria,
    material,
    REGLAS.arbolesAdultosParaGanar,
  );
  mallaCesped.count = 0;
  mallaCesped.receiveShadow = true;
  mallaCesped.frustumCulled = false;
  escena.add(mallaCesped);
}

function actualizarCesped(): void {
  if (!mallaCesped) {
    return;
  }
  let indice = 0;
  for (const semilla of estado.semillas) {
    if (!semilla.adulta) {
      continue;
    }
    semillasDeArbol.position.set(semilla.x, 0.015, semilla.z);
    semillasDeArbol.rotation.set(-Math.PI / 2, 0, (semilla.id * 1.71) % Math.PI);
    const tamano = 1.15 + (semilla.id % 4) * 0.13;
    semillasDeArbol.scale.set(tamano, tamano, tamano);
    semillasDeArbol.updateMatrix();
    mallaCesped.setMatrixAt(indice, semillasDeArbol.matrix);
    mallaCesped.setColorAt(
      indice,
      new THREE.Color().setHSL(0.27 + (semilla.id % 3) * 0.012, 0.47, 0.72),
    );
    indice += 1;
  }
  mallaCesped.count = indice;
  mallaCesped.instanceMatrix.needsUpdate = true;
  if (mallaCesped.instanceColor) {
    mallaCesped.instanceColor.needsUpdate = true;
  }
}

function emitirParticulas(
  origen: THREE.Vector3,
  color: THREE.ColorRepresentation,
  cantidad: number,
): void {
  const colorParticula = new THREE.Color(color);
  for (let indice = 0; indice < cantidad; indice += 1) {
    if (particulas.length >= MAX_PARTICULAS) {
      particulas.shift();
    }
    const angulo = Math.random() * Math.PI * 2;
    const impulso = 0.45 + Math.random() * 1.15;
    particulas.push({
      posicion: origen.clone(),
      velocidad: new THREE.Vector3(
        Math.cos(angulo) * impulso,
        0.8 + Math.random() * 1.4,
        Math.sin(angulo) * impulso,
      ),
      color: colorParticula.clone(),
      edad: 0,
      duracion: 0.55 + Math.random() * 0.55,
    });
  }
}

function actualizarParticulas(delta: number): void {
  for (let indice = particulas.length - 1; indice >= 0; indice -= 1) {
    const particula = particulas[indice]!;
    particula.edad += delta;
    if (particula.edad >= particula.duracion) {
      particulas.splice(indice, 1);
      continue;
    }
    particula.posicion.addScaledVector(particula.velocidad, delta);
    particula.velocidad.y -= 2.8 * delta;
  }

  for (let indice = 0; indice < particulas.length; indice += 1) {
    const particula = particulas[indice]!;
    const intensidad = 1 - particula.edad / particula.duracion;
    const offset = indice * 3;
    posicionesParticulas[offset] = particula.posicion.x;
    posicionesParticulas[offset + 1] = particula.posicion.y;
    posicionesParticulas[offset + 2] = particula.posicion.z;
    coloresParticulas[offset] = particula.color.r * intensidad;
    coloresParticulas[offset + 1] = particula.color.g * intensidad;
    coloresParticulas[offset + 2] = particula.color.b * intensidad;
  }
  geometriaParticulas.setDrawRange(0, particulas.length);
  geometriaParticulas.attributes["position"]!.needsUpdate = true;
  geometriaParticulas.attributes["color"]!.needsUpdate = true;
}

function activarAudio(): void {
  contextoAudio ??= new AudioContext();
  if (contextoAudio.state === "suspended") {
    void contextoAudio.resume();
  }
}

function tono(
  frecuencia: number,
  duracion: number,
  forma: OscillatorType,
  volumen: number,
  demora = 0,
): void {
  if (!contextoAudio) {
    return;
  }
  const inicio = contextoAudio.currentTime + demora;
  const oscilador = contextoAudio.createOscillator();
  const ganancia = contextoAudio.createGain();
  oscilador.type = forma;
  oscilador.frequency.setValueAtTime(frecuencia, inicio);
  ganancia.gain.setValueAtTime(volumen, inicio);
  ganancia.gain.exponentialRampToValueAtTime(0.0001, inicio + duracion);
  oscilador.connect(ganancia);
  ganancia.connect(contextoAudio.destination);
  oscilador.start(inicio);
  oscilador.stop(inicio + duracion);
}

function sonidoPlantacion(): void {
  tono(390, 0.12, "triangle", 0.08);
  tono(610, 0.1, "sine", 0.035, 0.055);
}

function sonidoMoneda(): void {
  tono(740, 0.16, "sine", 0.055);
  tono(1040, 0.2, "sine", 0.045, 0.09);
}

function sonidoVictoria(): void {
  tono(523, 0.32, "sine", 0.07);
  tono(659, 0.32, "sine", 0.07, 0.17);
  tono(784, 0.55, "sine", 0.075, 0.34);
}

function mostrarMensaje(mensaje: string): void {
  textoEstado.textContent = mensaje;
  window.clearTimeout(relojMensaje);
  relojMensaje = window.setTimeout(() => {
    textoEstado.textContent = mensajeAyudaActual;
  }, 2200);
}

function formatoNumero(valor: number): string {
  return Math.floor(valor).toLocaleString("es-AR");
}

function formatoTiempo(segundos: number): string {
  const minutos = Math.floor(segundos / 60);
  const resto = segundos % 60;
  return `${minutos} min ${resto.toString().padStart(2, "0")} s`;
}

function actualizarHUD(): void {
  const adultos = totalArbolesAdultos(estado);
  const capacidad = capacidadSemillas(estado);
  textoMonedas.textContent = formatoNumero(estado.monedas);
  textoCargas.textContent = `${estado.semillasDisponibles} / ${capacidad}`;
  textoArboles.textContent = formatoNumero(adultos);
  progreso.value = adultos;
  progreso.max = REGLAS.arbolesAdultosParaGanar;
  textoProgreso.textContent = `${adultos} / ${REGLAS.arbolesAdultosParaGanar}`;
  actualizarMenu();
}

function actualizarBoton(
  boton: HTMLButtonElement,
  mejora: Mejora,
  textoValor: HTMLElement,
  descripcion: string,
): void {
  const precio = precioSiguienteMejora(estado, mejora);
  boton.disabled = estado.ganado || precio === null || estado.monedas < precio;
  boton.textContent =
    precio === null ? "COMPLETA" : `MEJORAR · ${formatoNumero(precio)} monedas`;
  textoValor.textContent = descripcion;
}

function actualizarMenu(): void {
  const cargasMaximas = capacidadSemillas(estado);
  const crecimientoSegundos =
    crecimientoTotalTicks(estado) / REGLAS.ticksPorSegundo;
  const recargaSegundos =
    intervaloRecargaTicks(estado) / REGLAS.ticksPorSegundo;
  const descripcionRobot = estado.robotSembrador
    ? "Activo · busca un lugar cercano cada 8 s"
    : "Busca un lugar cercano y usa una carga cada 8 s";

  actualizarBoton(
    botonCapacidad,
    "capacidad",
    valorCapacidad,
    `${estado.semillasDisponibles} / ${cargasMaximas} cargas disponibles`,
  );
  actualizarBoton(
    botonRecarga,
    "recarga",
    valorRecarga,
    `Recupera una carga cada ${recargaSegundos} s`,
  );
  actualizarBoton(
    botonCrecimiento,
    "crecimiento",
    valorCrecimiento,
    `Maduración en ${crecimientoSegundos} s · 3 etapas`,
  );
  actualizarBoton(botonRobot, "robotSembrador", valorRobot, descripcionRobot);
}

function actualizarMira(): void {
  if (!terreno || menuAbierto || estado.ganado) {
    mira.classList.remove("mira-valida");
    return;
  }
  rayo.setFromCamera(centroPantalla, camara);
  const impacto = rayo.intersectObject(terreno, false)[0];
  const valido =
    impacto !== undefined &&
    puedePlantarSemilla(estado, impacto.point.x, impacto.point.z);
  mira.classList.toggle("mira-valida", valido);
}

function actualizarMallasArboles(fraccionTick: number, tiempo: number): void {
  const duracion = crecimientoTotalTicks(estado);
  let indice = 0;
  for (const semilla of estado.semillas) {
    const avance = Math.min(1, (semilla.edadTicks + fraccionTick) / duracion);
    const escala = semilla.adulta ? 1 : 0.12 + avance * 0.88;
    semillasDeArbol.position.set(semilla.x, 0, semilla.z);
    semillasDeArbol.rotation.set(
      Math.sin(tiempo * 1.4 + semilla.id) * 0.018 * escala,
      (semilla.id * 0.73) % (Math.PI * 2),
      Math.sin(tiempo * 1.8 + semilla.id * 1.7) * 0.025 * escala,
    );
    semillasDeArbol.scale.setScalar(escala);
    semillasDeArbol.updateMatrix();
    for (const malla of mallasArboles) {
      if (indice >= MAX_MALLAS_ARBOLES) {
        break;
      }
      malla.setMatrixAt(indice, semillasDeArbol.matrix);
    }
    indice += 1;
  }
  for (const malla of mallasArboles) {
    malla.count = Math.min(indice, MAX_MALLAS_ARBOLES);
    malla.instanceMatrix.needsUpdate = true;
  }
}

function actualizarAtmosfera(): void {
  const avance = Math.min(
    1,
    totalArbolesAdultos(estado) / REGLAS.arbolesAdultosParaGanar,
  );
  colorCielo.copy(tonoCieloArido).lerp(tonoCieloVerde, avance * 0.8);
  if (escena.fog instanceof THREE.Fog) {
    escena.fog.color.copy(colorCielo);
    escena.fog.near = 30 - avance * 12;
    escena.fog.far = 115 + avance * 30;
  }
  luzSol.color.copy(tonoSolArido).lerp(tonoSolVerde, avance);
  luzSol.intensity = 2.5 + avance * 0.5;
  luzAmbiente.color.copy(tonoAmbienteArido).lerp(tonoAmbienteVerde, avance);
  parametrosCielo["mieCoefficient"]!.value = 0.004 * ((8 - avance * 5) / 2);
  parametrosCielo["rayleigh"]!.value = 0.35 + avance * 1.6;
}

function obtenerPuntoApuntado(): THREE.Vector3 | null {
  if (!terreno) {
    return null;
  }
  rayo.setFromCamera(centroPantalla, camara);
  const impacto = rayo.intersectObject(terreno, false)[0];
  return impacto?.point ?? null;
}

function intentarPlantar(): void {
  if (!sesionIniciada || menuAbierto || estado.ganado) {
    return;
  }
  const punto = obtenerPuntoApuntado();
  if (!punto) {
    return;
  }
  if (!plantarSemilla(estado, punto.x, punto.z)) {
    mostrarMensaje(
      estado.semillasDisponibles <= 0
        ? "Sin cargas: esperá la recarga."
        : "Acercate a la zona o dejá más espacio entre árboles.",
    );
    return;
  }
  emitirParticulas(new THREE.Vector3(punto.x, 0.18, punto.z), "#b5e36b", 12);
  sonidoPlantacion();
  sonidoMoneda();
  actualizarHUD();
}

function procesarTick(): void {
  const eventos = tick(estado, { x: camara.position.x, z: camara.position.z });
  for (const semilla of eventos.semillasDelRobot) {
    emitirParticulas(new THREE.Vector3(semilla.x, 0.18, semilla.z), "#9ed875", 8);
    sonidoPlantacion();
  }
  for (const arbol of eventos.arbolesAdultosNuevos) {
    emitirParticulas(new THREE.Vector3(arbol.x, 1.7, arbol.z), "#ffe68a", 18);
    sonidoMoneda();
  }
  if (eventos.arbolesAdultosNuevos.length > 0) {
    actualizarCesped();
    actualizarHUD();
  }
  if (eventos.victoriaNueva) {
    const tiempo = estado.ticksTranscurridos / REGLAS.ticksPorSegundo;
    textoTiempoVictoria.textContent = `Tiempo de partida: ${formatoTiempo(tiempo)}`;
    panelVictoria.hidden = false;
    emitirParticulas(
      new THREE.Vector3(camara.position.x, 2.1, camara.position.z - 2),
      "#ffe68a",
      64,
    );
    sonidoVictoria();
    controles.unlock();
  }
}

function alternarMenu(): void {
  if (!sesionIniciada || estado.ganado) {
    return;
  }
  menuAbierto = !menuAbierto;
  panelMejoras.hidden = !menuAbierto;
  entrada.hidden = true;
  if (menuAbierto && controles.isLocked) {
    controles.unlock();
  } else if (!menuAbierto && !modoArrastre && !controles.isLocked) {
    entrada.hidden = false;
    botonEntrada.textContent = "Volver al juego";
  }
  actualizarMenu();
}

function cerrarMenu(): void {
  if (!menuAbierto) {
    return;
  }
  menuAbierto = false;
  panelMejoras.hidden = true;
  if (!modoArrastre) {
    entrada.hidden = false;
    botonEntrada.textContent = "Volver al juego";
  }
}

function comprar(mejora: Mejora): void {
  if (comprarMejora(estado, mejora)) {
    actualizarHUD();
    mostrarMensaje("Mejora instalada en la estación.");
  } else {
    actualizarMenu();
  }
}

botonCapacidad.addEventListener("click", () => comprar("capacidad"));
botonRecarga.addEventListener("click", () => comprar("recarga"));
botonCrecimiento.addEventListener("click", () => comprar("crecimiento"));
botonRobot.addEventListener("click", () => comprar("robotSembrador"));
botonCerrarMejoras.addEventListener("click", cerrarMenu);

botonEntrada.addEventListener("click", () => {
  activarAudio();
  sesionIniciada = true;
  entrada.hidden = true;
  if (modoArrastre) {
    return;
  }
  controles.lock();
});

controles.addEventListener("lock", () => {
  sesionIniciada = true;
  modoArrastre = false;
  entrada.hidden = true;
  mensajeAyudaActual = "WASD para moverte · Clic para sembrar · E mejoras";
  textoEstado.textContent = mensajeAyudaActual;
});

controles.addEventListener("unlock", () => {
  if (!sesionIniciada || menuAbierto || estado.ganado) {
    return;
  }
  entrada.hidden = false;
  botonEntrada.textContent = "Volver al juego";
});

document.addEventListener("pointerlockerror", () => {
  modoArrastre = true;
  sesionIniciada = true;
  entrada.hidden = true;
  mensajeAyudaActual =
    "WASD · Botón derecho para mirar · Clic para sembrar · E mejoras";
  textoEstado.textContent = mensajeAyudaActual;
});

window.addEventListener("keydown", (evento) => {
  if (evento.code === "KeyE" && !evento.repeat) {
    alternarMenu();
  }
  if (evento.code === "Escape" && menuAbierto) {
    cerrarMenu();
  }
});

renderizador.domElement.addEventListener("contextmenu", (evento) => {
  evento.preventDefault();
});

renderizador.domElement.addEventListener("mousedown", (evento) => {
  if (evento.button === 0 && controles.isLocked) {
    intentarPlantar();
  }
});

renderizador.domElement.addEventListener("pointerdown", (evento) => {
  if (evento.button === 2 && modoArrastre && sesionIniciada && !menuAbierto) {
    arrastrando = true;
    ultimaPosicionPuntero = { x: evento.clientX, y: evento.clientY };
    renderizador.domElement.setPointerCapture(evento.pointerId);
  } else if (
    evento.button === 0 &&
    modoArrastre &&
    sesionIniciada &&
    !menuAbierto
  ) {
    intentarPlantar();
  }
});

renderizador.domElement.addEventListener("pointermove", (evento) => {
  if (!arrastrando) {
    return;
  }
  const diferenciaX = evento.clientX - ultimaPosicionPuntero.x;
  const diferenciaY = evento.clientY - ultimaPosicionPuntero.y;
  camara.rotation.y -= diferenciaX * 0.003;
  camara.rotation.x = THREE.MathUtils.clamp(
    camara.rotation.x - diferenciaY * 0.003,
    -Math.PI / 2 + 0.05,
    Math.PI / 2 - 0.05,
  );
  ultimaPosicionPuntero = { x: evento.clientX, y: evento.clientY };
});

renderizador.domElement.addEventListener("pointerup", () => {
  arrastrando = false;
});
renderizador.domElement.addEventListener("pointercancel", () => {
  arrastrando = false;
});

const teclasPresionadas = new Set<string>();
window.addEventListener("keydown", (evento) => {
  if (
    ["KeyW", "KeyA", "KeyS", "KeyD"].includes(evento.code) &&
    !menuAbierto
  ) {
    teclasPresionadas.add(evento.code);
    evento.preventDefault();
  }
});
window.addEventListener("keyup", (evento) => {
  teclasPresionadas.delete(evento.code);
});
window.addEventListener("blur", () => teclasPresionadas.clear());

function moverJugador(delta: number): void {
  if (!sesionIniciada || menuAbierto || estado.ganado) {
    return;
  }
  const velocidad = 6 * delta;
  if (teclasPresionadas.has("KeyW")) {
    controles.moveForward(velocidad);
  }
  if (teclasPresionadas.has("KeyS")) {
    controles.moveForward(-velocidad);
  }
  if (teclasPresionadas.has("KeyA")) {
    controles.moveRight(-velocidad);
  }
  if (teclasPresionadas.has("KeyD")) {
    controles.moveRight(velocidad);
  }
  camara.position.x = THREE.MathUtils.clamp(camara.position.x, -30, 30);
  camara.position.z = THREE.MathUtils.clamp(camara.position.z, -30, 30);
  camara.position.y = 1.65;
}

function redimensionar(): void {
  camara.aspect = window.innerWidth / window.innerHeight;
  camara.updateProjectionMatrix();
  renderizador.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
  renderizador.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener("resize", redimensionar);

async function cargarEscenario(): Promise<void> {
  try {
    const [
      modeloPino,
      modeloRuinas,
      sueloColor,
      sueloNormal,
      sueloRugosidad,
      cespedColor,
      cespedNormal,
      cespedRugosidad,
    ] = await Promise.all([
      cargadorGLTF.loadAsync("/assets/models/pino.glb"),
      cargadorGLTF.loadAsync("/assets/models/ruinas.glb"),
      cargadorTexturas.loadAsync("/assets/textures/suelo-color.jpg"),
      cargadorTexturas.loadAsync("/assets/textures/suelo-normal.jpg"),
      cargadorTexturas.loadAsync("/assets/textures/suelo-roughness.jpg"),
      cargadorTexturas.loadAsync("/assets/textures/cesped-color.jpg"),
      cargadorTexturas.loadAsync("/assets/textures/cesped-normal.jpg"),
      cargadorTexturas.loadAsync("/assets/textures/cesped-roughness.jpg"),
    ]);
    const texturaSuelo = configurarTextura(sueloColor, 22, true);
    const normalSuelo = configurarTextura(sueloNormal, 22, false);
    const rugosidadSuelo = configurarTextura(sueloRugosidad, 22, false);
    crearTerreno(texturaSuelo, normalSuelo, rugosidadSuelo);
    crearMontanas(texturaSuelo, normalSuelo, rugosidadSuelo);
    crearEscombros();
    colocarRuinas(modeloRuinas.scene);
    crearMallasDeArbol(modeloPino.scene);
    crearParcelaDeCesped(cespedColor, cespedNormal, cespedRugosidad);
    actualizarCesped();
    botonEntrada.disabled = false;
    botonEntrada.textContent = "Entrar a la estación";
    textoEntrada.textContent = "WASD para moverte · Mouse para mirar · Clic para sembrar";
    actualizarMenu();
  } catch (error) {
    console.error("No se pudieron cargar los recursos locales de Reforesta.", error);
    botonEntrada.disabled = true;
    botonEntrada.textContent = "No se pudo cargar";
    textoEntrada.textContent =
      "Error al cargar modelos o texturas locales. Revisá la consola del navegador.";
  }
}

function animar(): void {
  requestAnimationFrame(animar);
  const ahora = performance.now();
  const delta = Math.min((ahora - ultimoFrame) / 1000, 0.1);
  ultimoFrame = ahora;
  moverJugador(delta);

  if (sesionIniciada && !estado.ganado) {
    acumuladoMs += delta * 1000;
    while (acumuladoMs >= TICK_MS) {
      procesarTick();
      acumuladoMs -= TICK_MS;
    }
  } else {
    acumuladoMs = 0;
  }

  actualizarMallasArboles(acumuladoMs / TICK_MS, ahora / 1000);
  actualizarAtmosfera();
  actualizarParticulas(delta);
  actualizarMira();

  framesDesdeMedicion += 1;
  if (ahora - ultimoTiempoFps >= 500) {
    const fps = Math.round(
      (framesDesdeMedicion * 1000) / (ahora - ultimoTiempoFps),
    );
    textoFps.textContent = String(fps);
    framesDesdeMedicion = 0;
    ultimoTiempoFps = ahora;
  }
  renderizador.render(escena, camara);
}

actualizarHUD();
let ultimoFrame = performance.now();
void cargarEscenario();
animar();
