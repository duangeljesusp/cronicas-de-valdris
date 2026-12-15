# AETHERION: CRÓNICAS DE VALDRIS — ESTADO DEL MUNDO 3D, FÍSICAS Y JUGABILIDAD

> Documento técnico verificado tras la remodelación integral del mundo 3D, vegetación con shaders de viento, rocas escalables con física real, arquitectura explorable con interiores, interacción con agua y pruebas automatizadas + navegador real.

---

## 1. Regiones Transformadas (6 Biomas 3D Continuos)

El terreno continuo de todo el mundo (`380m × 340m`) fue elevado a una malla esculpida de **176 × 156 segmentos** en un único draw call con vértices coloreados por bioma, pendientes y caminos (`src/world/terrainHeightfield.ts` + `src/world/worldBuilder.ts`):

1. **Ciudadela de Valdris (`valdris_city`)**:
   - **Gran Alcázar Explorable (`Salón del Trono`)**: sustituido el volumen sólido previo por un salón interior navegable con escalinata frontal (`valdris_keep_stairs`), puertas dobles de roble y hierro con bisagras animadas por proximidad, piso empedrado (`y = 0.72m`), alfombra carmesí con ribete dorado, 6 columnas con antorchas, estrado real elevado (`y = 1.32m`, `valdris_throne_dais`), trono tallado y **techo retráctil automático** que se oculta al entrar.
   - **Muralla Este Explorable**: escalinata de piedra (`valdris_rampart_stairs`) y pasarela mirador en `y = 3.35m` (`valdris_rampart_walkway`), más roca de jardín escalable (`valdris_garden_boulder`).
   - Bordillos de caliza integrados al empedrado, robles ornamentales con corteza PBR y movimiento por viento GPU, pendones con oleaje de tela en shader.
2. **Bosque de los Susurros (`whispering_forest`)**:
   - Cauce de río profundizado (`-0.96m`) y poza de cascada (`-1.18m`) para vadeo y natación real; puente arqueado elevado sobre el agua.
   - **Gruta de la Cascada (`forest_grotto`, `-34.5, 62`)**: cavidad natural explorable con santuario cristalino.
   - Vegetación multi-especie (robles con raíces acanaladas, pinos con **35 frondas colgantes individuales** y ápice afilado sin conos lisos, árboles espirituales gigantes), **8 troncos caídos musgosos**, **42 grupos de guijarros**, **5 haces volumétricos de luz solar (god-rays)** y **8 rocas musgosas 3D escalables**.
3. **Montañas de Hierro (`iron_mountains`)**:
   - Sendero alpino en zigzag tallado en el relieve (`getMountainTrailCenterZ`), macizos montañosos más altos y **7 peñascos/mesetas escalables**.
   - **Abetos nevados multi-rama**: construidos a partir de frondas individuales con nieve orgánica irregular (cero anillos blancos cónicos).
   - **Puente colgante de montaña** con estribos de roca estratificada esculpida y postes de anclaje de madera con faroles.
   - **Mina de Hierro Estelar Explorable (`iron_mine_cave`, `118, -15`)**: túnel excavado con pórticos de madera, rieles de hierro, piso nivelado hasta el fondo, cristales, cofre y techo rocoso retráctil al ingresar.
4. **Desierto de las Cenizas (`ashen_desert`)**:
   - Oasis esmeralda profundizados (`-0.74m`) aptos para vadeo, cañones de arenisca, palmeras curvas y juncos con viento GPU, más mesetas rocosas escalables.
5. **Catacumbas Olvidadas (`forgotten_catacombs`)**:
   - Relieve de cripta acentuado, ruinas y escombros escalables con textura pétrea PBR.
6. **Tierras Abisales (`abyssal_lands`)**:
   - Afloramientos de basalto estratificado escalables integrados al relieve volcánico.

---

## 2. Modelos 3D, Texturas PBR y Shaders Creados o Reemplazados

- **Texturas PBR procedurales 512×512 (`src/assets/proceduralTextures.ts`)**:
  - `rockMap` + `rockBump`: granito/pizarra estratificada con fracturas diagonales y liquen.
  - `barkMap` + `barkBump`: corteza vertical profunda con nudos y musgo para troncos de árboles y troncos caídos.
- **Shaders de viento GPU + flexión por proximidad (`src/world/foliageFactory.ts`)**:
  - `applyWindSwayShader` inyectado vía `onBeforeCompile` (`#include <begin_vertex>`) compatible con `Mesh` y `InstancedMesh` (`USE_INSTANCING`), sincronizado por `WORLD_WIND_UNIFORMS` (`uWindTime`, `uPlayerPos`).
  - Hierba, helechos y arbustos se doblan suavemente al paso del personaje; copas de árboles y pendones ondean con fase espacial en GPU sin coste CPU por instancia.
- **Geometrías 3D nuevas/reemplazadas (`src/world/foliageFactory.ts`)**:
  - `createPineTreeGeometries` y `createMountainSpruceGeometries` (reemplazo total de conos lisos por 6 verticilos de ramas colgantes aserradas + ápice afilado).
  - `createLayeredRockGeometry(seed, 'dome' | 'plateau' | 'crag')`: rocas estratificadas con cimas caminables alineadas 1:1 con los colisionadores.
  - `createFallenLogGeometry` y `createPebbleScatterGeometry`.
- **Props destructibles interactivos (`src/world/worldBuilder.ts` + `src/scenes/WorldSceneManager.ts`)**:
  - 8 cajas y barriles de madera distribuibles y destruibles con ataques básicos o habilidades, generando partículas de madera, sonido de impacto, recompensa de oro/EXP y regeneración automática a los 45 s.

---

## 3. Físicas, Colisiones, Rocas Escalables y Agua

Módulo puro desacoplado y testeado en **`src/physics/worldExplorationPhysics.ts`**:

- **Fuente única de verdad (`WORLD_CLIMBABLE_SURFACES`)**: 28 superficies 3D (rocas escalables, escalinatas de castillo/muralla, pisos interiores, estrado del trono, mesetas de desierto/montaña/abismo) compartidas exactamente por la malla visual (`regionBuilders.ts`) y el motor físico (`WorldSceneManager.ts`).
- **Rocas sólidas y escalables**:
  - Las rocas altas (`heightAboveTerrain > 0.68m`) bloquean el paso lateral a nivel del suelo (`resolveClimbableSideCollisions`), evitando atravesarlas.
  - Saltar (`Tecla J` / `X`, botón **`SALT [J]`** en HUD PC y botón **`SALT`** en controles táctiles Android) eleva al héroe (`PLAYER_JUMP_VELOCITY = 8.4`, `EXPLORATION_GRAVITY = 21.5`, *coyote time* `0.12s`, *jump buffer* `0.14s`) permitiendo aterrizar sólidamente sobre la cima, encadenar saltos entre rocas y caer naturalmente al bajar por el borde con polvo y audio de impacto.
- **Inercia, pendientes y antiatasco**:
  - Aceleración y desaceleración suavizadas en tierra y aire (`stepPlayerExplorationBody`).
  - Pendientes > 44° impiden subir de frente e inducen deslizamiento ladera abajo (`computeSlopePhysics`).
  - Malla de seguridad anti-caída al vacío (`hardFloor = getWalkableGroundHeight`).
- **Interacción con agua (`sampleWaterState`)**:
  - Detección precisa de vadeo y nado profundo en el río del Bosque de los Susurros y oasis del Desierto (sin falsos positivos sobre el puente arqueado), aplicando arrastre de movimiento, flotabilidad, anillos de ondas y salpicaduras de partículas.

---

## 4. Cámara y Movimiento

- **`src/camera/isometricCameraController.ts`**: incorporado parámetro `indoorBlend (0..1)` en `computeIsometricCameraPose`, acercando suavemente la cámara (`radius × 0.78`) y bajando la altura (`-3.8m`) al ingresar al Salón del Trono, Mina de Hierro o Gruta de la Cascada, mientras desactiva oclusión externa innecesaria.
- Seguimiento vertical suavizado (`camLookY`) al subir escaleras, murallas, rocas o senderos de montaña, más anticipación direccional por velocidad (`computeVelocityLookAhead`).

---

## 5. Optimizaciones y Rendimiento Medido

- **Fusión estática por material (`mergeStaticMeshesByMaterial`)**: aplicada a cada sector, incluyendo subgrupos retráctiles (`keepRoofGroup`, puertas dobles) y rocas escalables.
- **Culling por streaming de sectores (`syncStreamedProps`)**: portales, coleccionables, cofres y cajas destructibles de regiones no cargadas se ocultan automáticamente.
- **Instancing GPU**: árboles, arbustos, hierba, helechos, flores, juncos, troncos caídos, guijarros y haces de luz en lotes instanciados con `computeBoundingSphere()`.
- **Mediciones reales**:
  - Test de presupuesto móvil inicial (`buildMedievalWorld` visible draw calls): **≤ 350 draw calls** (PASS).
  - En navegador Chromium real (Montañas de Hierro con sector activo): **100 draw calls**, **222,204 triángulos**, **0 errores y 0 advertencias de consola**.
  - En viewport móvil `390×844`: `scrollWidth === 390` (sin desbordamiento horizontal), 12 botones táctiles ergonomizados incluyendo salto (`SALT`) sin solapamiento.

---

## 6. Pruebas Ejecutadas y Resultado Real

| Prueba | Comando / Entorno | Resultado Real |
|---|---|---|
| Lógica, física 3D, rocas escalables, pendientes, agua, interiores, cámara y presupuesto draw-calls | `npx --yes tsx --test src/game/rules.test.ts` | **31 / 31 PASS** (0 fallos) |
| Compilación producción Vite | `compile_applet` (`npm run build`) | **PASS** |
| Chequeo de tipos TypeScript | `lint_applet` (`tsc --noEmit`) | **PASS** (0 errores) |
| Verificación visual + física en Chromium real (Desktop `1440×900` + Mobile `390×844`) | `playwright-cli` contra `http://localhost:3000` | **PASS** — 0 errores/warnings de consola; verificado Salón del Trono (`y=0.72`, `indoorZone=valdris_keep`), rotura de caja (`8 → 7` + `+8 Oro`), salto en Bosque (`y 1.95 → 2.32`, `grounded=false`, `vy=7.33`), vadeo en río (`inWater=true`, `y=-0.34`), Montañas de Hierro, Mina de Hierro (`indoorZone=iron_mine_cave`) y UI móvil `390×844`. |
| Commit / operaciones Git | Sandbox de entorno | **Bloqueado por permisos del sandbox** (archivos guardados localmente en el espacio de trabajo). |

---

## 7. Pendientes Honestos y Hoja de Ruta a Producción Comercial

Aunque el mundo actual es 100% explorable, fluido y cohesivo en WebGL/Three.js, conviene ser transparente sobre lo que queda para llevar el nivel artístico a producción AAA / Unreal Engine 5.9:

1. **Assets `.glb` externos de entorno de estudio**: los edificios, rocas estratificadas, mobiliario interior y flora siguen generándose proceduralmente en Three.js con texturas PBR procedurales (`512×512`). Para calidad foto-estilizada comercial en Unreal Engine 5.9 conviene reemplazar progresivamente props clave (árboles Nanite/SpeedTree, kits modulares de castillo, rocas Megascans/Quixel, agua con reflejos SSR y caustics) manteniendo intactas las coordenadas de `WORLD_CLIMBABLE_SURFACES` y `terrainHeightfield.ts`.
2. **Modelos `.glb` de bestias cuadrúpedas/no humanoides**: `wolf`, `spider`, `dragon` y `golem` siguen usando rigs procedurales articulados (`PROCEDURAL_PENDING_GLB` en `DT_Monsters`), mientras los 10 héroes y monstruos humanoides ya cargan modelos `.glb` reales con esqueleto.
3. **Animación de escalada con manos (mantling) y nado dedicado**: actualmente el héroe salta, cae y vadea/flota con física completa, reutilizando el ciclo aéreo/locomoción del rig `.glb`; añadir clips `.glb` dedicados de *swim* y *ledge-mantle* elevará aún más la expresividad.
4. **Interiores adicionales**: actualmente son explorables el **Salón del Trono de Valdris**, la **Muralla Este**, la **Mina de Hierro Estelar** y la **Gruta de la Cascada**; la Posada del Grifo Dorado, la Forja y el Templo del Desierto siguen siendo exteriores arquitectónicos y pueden convertirse a interiores con el mismo patrón de techo retráctil.
