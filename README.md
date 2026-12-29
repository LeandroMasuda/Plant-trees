# Reforesta

Demo incremental 3D en primera persona. El motor de juego está separado de
Three.js y avanza en ticks fijos de 0,1 segundos.

## Ejecutar y probar

```sh
npm install
npm test
npm run typecheck
npm run dev
```

Hacé clic en «Entrar a la estación», apuntá al suelo y plantá con el clic
izquierdo. Usá WASD para moverte y el mouse para mirar; la tecla E abre las
mejoras. Si el navegador no permite capturar el mouse, arrastrá con el botón
derecho para mirar.

## Reglas de la demo

- Plantar consume una carga y suma 1 moneda; el árbol adulto suma 5.
- Cada semilla atraviesa tres etapas y madura a los 20 segundos.
- El depósito empieza con 10 cargas y recupera una cada 2 segundos.
- Los árboles mantienen una separación mínima de 2,5 m.
- Se gana con 100 árboles adultos.
- Los precios están centralizados en `PRECIOS_MEJORAS`, en `src/logica.ts`.
- Capacidad: +5 cargas por nivel (25, 60 y 120 monedas).
- Recarga: 1,5 / 1 / 0,5 s (30, 70 y 150 monedas).
- Crecimiento: 16 / 12 / 8 s (40, 90 y 180 monedas).
- Robot: 120 monedas; planta cada 8 s dentro de 12 m, consume una carga y
  respeta la separación.

## Recursos 3D y texturas CC0

Los recursos se descargan y sirven localmente desde `public/assets`; el juego
no depende de servidores externos para mostrarlos.

- `models/pino.glb`: modelo Pine de Quaternius, distribuido por
  [Poly Pizza](https://poly.pizza/m/igSu0cPoBz), CC0 1.0.
- `models/ruinas.glb`: Modular Ruins Pack de Quaternius, distribuido por
  [Poly Pizza](https://poly.pizza/m/F2LAK03B0r), CC0 1.0.
- `textures/suelo-*`: Ground 111 de
  [ambientCG](https://ambientcg.com/a/Ground111), CC0 1.0.
- `textures/cesped-*`: Grass 005 de
  [ambientCG](https://ambientcg.com/a/Grass005), CC0 1.0.

Las licencias permiten uso y redistribución sin atribución; se conserva aquí
el origen para documentar los recursos.

## Informes históricos

Los informes de `reports/` corresponden al prototipo anterior de parcelas y
O2; no describen las reglas ni el balance de esta demo.
