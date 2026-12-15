# Aetherion: Crónicas de Valdris — Reporte de Rendimiento, Auditoría y Calidad Técnica

## 1. Metodología y Alcance de las Mediciones
- **Entorno verificado directamente:** Node.js + TypeScript (`tsc --noEmit`), Vite production build (`npm run build`), suite automatizada `npx tsx --test src/game/rules.test.ts` (25/25 tests pasando), e inspección directa del grafo de escena Three.js y microbenchmarks de CPU en Node (`ts` sin contexto WebGL GPU).
- **Nota de honestidad:** El contenedor de ejecución actual no dispone de navegador Chromium/Playwright ni dispositivo Android físico/emulador con GPU WebGL real. Por ello, **no se fabrican cifras de FPS en vivo de GPU móvil/PC**; las métricas siguientes corresponden exactamente a conteos de grafo de escena Three.js, geometrías, materiales, llamadas de dibujo (*draw calls*) esperadas y tiempos reales de CPU medidos en este entorno. La verificación de FPS en tiempo real y perfilado térmico/GPU en dispositivo Android queda pendiente para prueba en navegador o dispositivo físico.

---

## 2. Los 5 Principales Cuellos de Botella Identificados y Resueltos

1. **Fragmentación extrema de mallas estáticas en las 6 regiones (`drawCalls` iniciales = 651):**
   - *Causa:* Cada columna, almena, sarcófago, puente, puesto de mercado y roca en `regionBuilders.ts` y los aldeanos/guardias generaban mallas individuales (`661` mallas en `WORLD_INITIAL`), multiplicando llamadas WebGL por fotograma.
   - *Solución:* Se implementó `mergeStaticMeshesByMaterial` usando `BufferGeometryUtils.mergeGeometries` agrupando por `(material, castShadow, receiveShadow, entityKind)`, compactación de sub-mallas en `TownspersonSharedPool`, e instanciación (`InstancedMesh`) para postes/arcos de portales y braseros.
2. **Postprocesado `EffectComposer` + `UnrealBloomPass` siempre asignado en perfiles sin bloom:**
   - *Causa:* El composer y los render targets FBO ocupaban memoria VRAM y pasadas aunque el perfil activo (`low` / `medium`) tuviera `bloomEnabled = false`.
   - *Solución:* Creación perezosa y `dispose()` explícito de `EffectComposer` y `UnrealBloomPass` cuando el perfil activo deshabilita bloom, manteniendo el renderizado directo limpio en perfiles bajos/medios.
3. **Asignaciones de arrays por fotograma (`GC pressure`) en consultas de obstáculos y aliados:**
   - *Causa:* Llamadas repetidas a `getObstaclesNear` en el bucle de IA y cámara asignaban nuevos arrays en cada fotograma (`6.08 ms` / 5000 llamadas).
   - *Solución:* Se añadió `getObstaclesNearInto` con buffers reutilizables sin asignaciones (`nearObstaclesScratch`, `cameraObstaclesScratch`, `nearbyAlliesScratch`), reduciendo el costo a `3.24 ms` / 5000 llamadas (**-46.7%**).
4. **Partículas genéricas sin diferenciación elemental ni de material, y coste de bucle VFX:**
   - *Causa:* Los impactos y estelas de corte usaban formas genéricas repetidas y el bucle de actualización procesaba trabajo innecesario (`24.63 ms` / 1000 frames).
   - *Solución:* Rediseño de `VfxManager` manteniendo pooling estricto cero-GC: cintas de corte ahusadas personalizadas (`createTaperedSlashGeometry` hasta 290° + `dual_slash` en X), 3 geometrías compartidas de proyectil (`arrow`, `lance`, `orb`), 8 firmas elementales (`fire`, `ice`, `lightning`, `earth`, `holy`, `void`, `arcane`, `poison`) y 8 materiales de impacto (`armor`, `shield`, `stone`, `wood`, `crystal`, `bone`, `energy`, `flesh`), bajando a `11.62 ms` / 1000 frames (**-52.8%**).
5. **Sincronización de cuadros por segundo con la UI (`setState` frecuente) y presupuesto de audio sin prioridad:**
   - *Causa:* Actualizaciones frecuentes de estado hacia React y un tope plano de voces de Web Audio donde pasos/ambiente podían bloquear sonidos críticos de combate/parry.
   - *Solución:* Throttle de paneles inactivos a `220 ms`, bus de telemetría desacoplado de re-renders React (`perfMetricsBus`), y asignador de voces por prioridad (`allocateVoiceSlot`, máx. 18 voces) con suspensión automática en segundo plano.

---

## 3. Comparativa Real Medida (Antes vs. Después)

### A. Escena Inicial Montada (`WORLD_INITIAL`: Ciudadela de Valdris + Bosque de los Susurros + Portales/Cofres/Nodos)

| Métrica Medida (Grafo Three.js) | Baseline (`979345e`) | Post-Optimización + Mundo Vivo | Variación |
| :--- | :---: | :---: | :---: |
| **Draw calls visibles** | `651` | **`310`** | **-52.4%** |
| **Mallas individuales (`Mesh`/`Points`)** | `661` | **`311`** | **-53.0%** |
| **Mallas instanciadas (`InstancedMesh`)** | `17` | **`27`** | **+58.8% instanciación** |
| **Geometrías únicas** | `630` | **`175`** | **-72.2%** |
| **Materiales únicos** | `196` | **`132`** | **-32.7%** |
| **Triángulos totales** | `41,218` | `41,802` | `+1.4%` *(con fauna, banderas y luciérnagas)* |

### B. Desglose de Sectores por Región (Después)

| Región | Meshes | InstancedMeshes | Draw Calls | Triángulos |
| :--- | :---: | :---: | :---: | :---: |
| **Ciudadela de Valdris** | 134 | 8 | **142** | 15,940 |
| **Bosque de los Susurros** | 27 | 9 | **36** | 8,984 |
| **Montañas de Hierro** | 14 | 4 | **18** | 1,128 |
| **Desierto de las Cenizas** | 8 | 2 | **10** | 1,884 |
| **Catacumbas Olvidadas** | 12 | 1 | **13** | 1,402 |
| **Tierras del Abismo** | 6 | 2 | **8** | 352 |

### C. Microbenchmarks de CPU (Node.js)

| Benchmark | Baseline | Post-Optimización | Mejora |
| :--- | :---: | :---: | :---: |
| **`VfxManager.update` (1,000 frames activos)** | `24.63 ms` | **`11.62 ms`** | **-52.8%** |
| **`getObstaclesNearInto` (5,000 consultas)** | `6.08 ms` | **`3.24 ms`** | **-46.7%** |
| **`world.updateWorldAnimations` (500 frames)** | *(N/D)* | **`29.37 ms`** | `~0.059 ms/frame` |

---

## 4. Mejoras de Combate, Animación, Audio y Mundo Vivo

- **Animaciones de Héroe y Sockets de Armas (`glbAssetManager.ts`, `knightMeshBuilder.ts`):**
  - Búsqueda resiliente de huesos (`hand_r` / `hand.r` / `r_hand`, antebrazos y hombros) para evitar desajustes entre esqueletos `.glb` o personalizados.
  - Mezcla exponencial independiente de FPS (`setLocomotionBlend(blend, dt)`), estados de frenado (`isBraking`), recuperación (`isRecovering`), aturdimiento (`isStaggered`) y montura (`isMounted`), con ajuste de sockets de mano derecha/izquierda para evitar penetración con hombreras y torso.
- **Reacciones de Enemigos y Ventanas de Impacto (`monsterMeshBuilder.ts`, `WorldSceneManager.ts`, `protocol.ts`):**
  - Reacciones físicas y visuales diferenciadas por especie tanto en rigs `.glb` como procedurales (`goblin`, `wolf`, `skeleton`/`catacomb_lord`, `orc`, `spider`, `golem`, `dragon`/`abyssal_lord`).
  - Arcos de tajo propios para golpes cuerpo a cuerpo enemigos al completar el telégrafo, disparo de clip `'hit'` en el héroe en golpes sin bloqueo, eliminación de emisiones duplicadas de daño y sincronización de ventana de impacto en protocolo (`sync_combat_frame`, `verifyAuthoritativeHitWindow`, rechazo por `attacker_incapacitated`).
- **Audio Procedural 3D en Web Audio API (`soundEngine.ts`, `AUDIO_LICENSES.md`, `gameStore.ts`, `GameModals.tsx`):**
  - 5 buses independientes (`sfx`, `creatures`, `ambient`, `music`, `ui`) + maestro, espacialización 3D (`equalpower`), compresor maestro y presupuesto por prioridad (máx. 18 voces).
  - Síntesis diferenciada por arma (`crossbow`, `mace`, `shield`, `greatsword`, `warhammer`, `axe`, `daggers`, `bow`, `staff`, `scepter`, `sword_light`), material (`wood`, `crystal`, `armor`, `shield`, `stone`, `bone`, `energy`, `flesh`), elemento (`earth` incluido) y acentos ambientales por bioma, con suspensión automática en `visibilitychange`/`pagehide`/`blur`.
- **Ambientación de Mundo Vivo (`regionBuilders.ts`):**
  - Estandartes reales instanciados en Valdris, juncos de ribera con balanceo y luciérnagas en el Bosque, faroles de mina y puente en Montañas, flora de oasis y ánforas en el Desierto, reliquias óseas en Catacumbas y brasas flotantes sobre la lava en Tierras del Abismo — todo añadido sin superar el presupuesto de `<= 350` draw calls iniciales (`310` medidos).

---

## 5. Estado de Verificación

| Comprobación | Resultado | Detalle |
| :--- | :---: | :--- |
| **`npx tsx --test src/game/rules.test.ts`** | **25 / 25 PASS** | Reglas de combate, IA, LOD/DRS, mapeo elemental/material, protocolo de ventana de golpe, mixer de audio y presupuesto de draw calls de `buildMedievalWorld`. |
| **`npm run lint` (`tsc --noEmit`)** | **PASS (0 errores)** | Verificación estricta de tipos sobre todo el proyecto tras la integración final. |
| **Compilación Vite (`compile_applet`)** | **PASS** | Bundle de producción compilado limpiamente sin errores. |
| **FPS / WebGL en vivo (Browser / Android APK)** | **Pendiente de dispositivo físico** | No hay runtime Chromium/Android GPU en el contenedor; verificar en vista previa web y dispositivo Android objetivo. |
