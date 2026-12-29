# Reforesta

Juego incremental de reforestación. La lógica del motor no depende del DOM ni
del canvas.

## Motor y pruebas

El motor está en `src/logica.ts`. Sus reglas de balance se centralizan en
`REGLAS`; `tick` avanza el juego en pasos de una décima de segundo y las
acciones pueden probarse sin navegador.

```sh
npm install
npm test
npm run typecheck
```

Para abrir el proyecto con Vite:

```sh
npm run dev
```

El prototipo actual es una escena 3D en primera persona con Three.js. Usá WASD
para moverte, el mouse para mirar y el clic izquierdo para plantar o limpiar
la parcela apuntada. La interfaz muestra O2, árboles y FPS.

## Fase 2: simulación automática

El bot de `scripts/simular.ts` compara las tres prioridades anteriores y una
política mixta, con 1 y 3 clics por segundo. También incluye controles de
prioridad exclusiva, sin drones y por recuperación de O2. Cada partida usa las
acciones públicas y el mismo `tick`, no agrega recursos y termina al ganar o
al llegar a tres horas simuladas.

El simulador admite ajustes independientes para las tasas de rover,
propagación y bonificación del dron. Se pasan al tick sin modificar `REGLAS`.
El informe incluye hitos, limpieza del mapa, primeras acciones e intervalos de
inactividad. El balance base actual propaga 2 árboles/s; la repetición y su
comparación con la simulación aprobada están en
[reports/confirmacion-propagacion-2.md](reports/confirmacion-propagacion-2.md).
La matriz previa a aplicar ese cambio está en
[reports/comparativa-ajustes-balance.md](reports/comparativa-ajustes-balance.md).

```sh
npm run simulate
```

La comparativa actual está guardada en
[reports/comparativa-ajustes-balance.md](reports/comparativa-ajustes-balance.md).
