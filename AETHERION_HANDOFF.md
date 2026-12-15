# AETHERION: CRÓNICAS DE VALDRIS — DOCUMENTO OFICIAL DE TRANSFERENCIA (HANDOFF)
**Preparado para:** Antigravity, Unreal Engine 5.9, Unreal MCP y GitHub  
**Versión de Esquema de Datos:** `2.0.0-ue5.9`  
**Stack Actual (Fuente de Verdad Jugable):** React 19 + TypeScript + Three.js + Zustand + Express + WebSocket (`ws`) + Vite PWA / Capacitor Android

---

## 1. Resumen Ejecutivo y Declaración de Alcance Honesto

**Aetherion: Crónicas de Valdris** ha sido desarrollado en Google AI Studio hasta un estado jugable completo en navegador (PC y móvil/Android vía PWA/Capacitor), con arquitectura modular agnóstica al motor gráfico, física 3D determinista, audio espacial con reverberación procedural, servidor multijugador real (Express + WebSockets `/ws`), economía/comercio entre jugadores, gremios persistentes, 10 clases (6 base + 4 híbridas), 40 habilidades, 6 regiones abiertas, IA táctica por especie, y exportación directa de datos compatibles con **Unreal Engine 5.9 (`UDataTable` JSON + structs C++ `FTableRowBase`)**.

### Transparencia Operativa Obligatoria
1. **Google AI Studio NO controla Unreal Editor directamente.** Todo el trabajo generado aquí entrega código fuente limpio, contratos JSON/C++, servidor backend real y especificaciones ejecutables para que **Antigravity + Unreal MCP** (en un entorno local con Unreal Engine 5.9 instalado) cree el proyecto `.uproject`, importe los `DataTable`, configure GAS/Niagara/MetaHuman/Control Rig y compile los binarios nativos.
2. **Evaluación honesta de multiplataforma en Unreal Engine 5.9:**
   - **PC (Windows/Linux):** Soporte nativo completo (DirectX 12 / Vulkan, Nanite, Lumen, Chaos Physics, MetaSounds, Replication Graph/Iris).
   - **Android (Nativo):** Soporte nativo mediante Android SDK/NDK + Vulkan/OpenGL ES 3.2 (requiere perfiles de escalabilidad móvil sin Lumen/Nanite completo o con Mobile Deferred/Forward). Mientras tanto, la versión actual ya funciona en Android mediante WebGL optimizado + Capacitor (`capacitor.config.ts`).
   - **Navegador (WebAssembly / WebGPU en UE 5.9):** El soporte web oficial en Unreal Engine 5.x **es experimental y no ofrece garantía de producción comercial ni peso ligero en móviles**. **Recomendación arquitectónica:** mantener el cliente web Three.js actual conectado al **mismo servidor backend y mismo catálogo JSON**, mientras Unreal Engine 5.9 compila los clientes nativos de gama alta para PC y Android.

---

## 2. Matriz Real de Estado de Sistemas

### A. Implementado y Verificado en Producción Local
| Sistema | Módulo Principal | Descripción Verificada |
| :--- | :--- | :--- |
| **10 Clases Jugables (6 Base + 4 Híbridas)** | `src/classes/classDefinitions.ts`, `src/skills/skillDefinitions.ts` | Caballero, Mago, Elfa, Asesino, Sacerdote, Invocador + Paladín, Gladiador Mágico, Cazador Sombrío, Caballero Abisal. 40 habilidades únicas (4 por clase). |
| **Personajes 3D Rigged (.GLB PBR)** | `src/characters/glbAssetManager.ts`, `public/models/heroes/*.glb` | 10/10 héroes con esqueleto (`SkinnedMesh`, 65–99 huesos), pack de 10 animaciones motion-capture (`valdris_mixamo_clips.json`), personalización facial/cabello/barba/piel/6 alas 3D, capas, monturas y carga de `.glb` personalizado vía `IndexedDB`. |
| **Física 3D de Combate y Terreno** | `src/physics/combatPhysics.ts`, `src/scenes/WorldSceneManager.ts` | Gravedad real (`-24 m/s²`), impulso dependiente de masa (`dv = J/m`), fricción diferencial en 9 materiales de suelo (`cobblestone`, `grass`, `dirt_road`, `wood_bridge`, `water_shallow`, `snow_rock`, `ash_sand`, `crypt_stone`, `obsidian`), micro-rebote de caída, proyectiles balísticos y resorte de tela/capa. |
| **Audio Espacial y Acústica Real** | `src/audio/soundEngine.ts` | Motor Web Audio procedural (0 archivos externos) con `PannerNode` 3D, `ConvolverNode` estéreo para 4 espacios acústicos (`open_field`, `citadel_courtyard`, `catacomb_hall`, `volcanic_cavern`), pasos diferenciados en 9 superficies, foley metálico de armadura al correr e impactos de aterrizaje. |
| **IA Táctica de Enemigos y Jefes** | `src/ai/enemyBrain.ts`, `src/monsters/monsterDefinitions.ts` | 10 especies (3 jefes: Señor de las Catacumbas 3 fases, Dragón Ceniza Vaelgor, Señor Abisal Malakor). Personalidad determinista por semilla, línea de visión con oclusión, oído de combate, flanqueo en manada, guardias con contraataque, furia, trampas de telaraña y teletransporte. |
| **Mundo Abierto (6 Regiones)** | `src/maps/mapDefinitions.ts`, `src/world/worldBuilder.ts`, `src/world/regionBuilders.ts` | Ciudadela de Valdris (zona segura), Bosque Susurrante, Montañas de Hierro, Desierto de Ceniza, Catacumbas Olvidadas y Tierras Abisales. Portales, cofres ocultos, eventos dinámicos, clima y ciclo día/noche. |
| **Equipamiento, Forja, Mascota y Monturas** | `src/items/itemCatalog.ts`, `src/inventory/inventoryLogic.ts`, `src/equipment/equipmentSystem.ts` | Armas, armaduras, yelmos, capas, alas 3D, mascota acompañante 3D (`aether_fairy_pet`), monturas invocables (`M`), forja de mejora `+0..+15`, botín, misiones (7) y 7 NPCs con diálogos y tienda. |
| **Backend Multijugador Real (REST + WS)** | `server.ts`, `src/multiplayer/multiplayerClient.ts`, `src/ui/SocialGuildMarketModal.tsx` | Express + `ws` en `/ws`. Presencia real de jugadores conectados (cero bots/jugadores falsos), movimiento por zona, chat en vivo (`general`, `trade`, `guild` restringido a miembros), validación de combate (`combat_ack`), gremios persistentes (crear/unirse/salir/donar), mercado jugador-a-jugador (publicar/comprar/cancelar), rankings reales y expediciones a mazmorras. |
| **Exportación Agnóstica Unreal 5.9** | `src/data/unrealDataExport.ts`, `unreal_migration/AetherionDataStructs.h` | Endpoints `GET /api/world/catalog` y `GET /api/world/unreal-datatables` + botón de descarga JSON en Configuración. Conversión automática de metros (Three.js) a centímetros (`1 m = 100 uu`). |
| **Optimización Móvil y Cámara Táctil** | `src/performance/mobilePerformanceEngine.ts`, `src/camera/isometricCameraController.ts` | Detección de gama Android/PC, resolución dinámica con histéresis, 4 niveles LOD, `InstancedMesh`, zoom por pellizco de 2 dedos, rotación táctil, anti-oclusión de edificios y HUD móvil colapsable con modo ocultar HUD. |

### B. Provisional / En Evolución (Documentado con Transparencia)
- **3 Bestias No-Humanoides sin `.glb` externo:** `wolf` (Lobo Salvaje), `spider` (Araña Gigante) y `dragon` (Dragón Ceniza Vaelgor) utilizan rigs procedurales articulados y figuran explícitamente como `PROCEDURAL_PENDING_GLB` en `DT_Monsters`. Los otros 7 arquetipos de monstruos sí utilizan `.glb` reales con esqueleto.
- **Persistencia del Servidor:** `server.ts` persiste gremios, anuncios de mercado, rankings e historial reciente de chat de forma atómica en `.valdris-server-data.json` (suficiente para desarrollo y pruebas locales; en despliegue MMORPG masivo debe migrarse a PostgreSQL/Cloud SQL o Redis + DB relacional manteniendo exactamente los mismos endpoints REST/WS).
- **Autenticación de Cuentas:** Usa identidad de jugador + token de sesión de WebSocket (`x-session-token`) para proteger operaciones sin bloquear pruebas locales. Para lanzamiento comercial en producción se requiere OAuth/JWT persistente con contraseñas o proveedores federados.

### C. Pendiente Exclusivamente Fuera de Google AI Studio
- Creación y compilación del proyecto `.uproject` en **Unreal Engine 5.9** (Windows/Mac/Linux con UE 5.9 instalado).
- Sustitución de las 3 bestias no-humanoides por mallas FBX/GLB definitivas y retargeting IK Rig / Control Rig en UE 5.9.
- Empaquetado nativo `.apk` / `.aab` en Android Studio (Capacitor o UE 5.9 Android NDK) y pruebas térmicas en teléfonos físicos reales.
- Creación y push al repositorio remoto de **GitHub** (el entorno contenedor no dispone de credenciales Git remotas).

---

## 3. Arquitectura Técnica y Mapa de Directorios

```text
/
├── server.ts                              # Backend unificado Express + WebSocket (/ws) + Vite middleware
├── AETHERION_HANDOFF.md                   # Este documento maestro de transferencia
├── ASSET_LICENSES.md                      # Inventario transparente de modelos .glb y licencias Mixamo
├── AUDIO_LICENSES.md                      # Arquitectura de audio procedural Web Audio (0 assets externos)
├── PERFORMANCE_AND_QUALITY_REPORT.md      # Presupuestos de draw-calls, LOD y rendimiento móvil
├── .env.example                           # Variables de entorno sin secretos
├── capacitor.config.ts                    # Configuración Android/Capacitor
├── unreal_migration/
│   └── AetherionDataStructs.h             # Structs C++ FTableRowBase listos para UE 5.9 UDataTable
├── public/models/
│   ├── heroes/*.glb                       # 10 modelos .glb rigged de las 10 clases
│   ├── monsters/*.glb                     # 5 archivos base .glb para 7 arquetipos de criaturas/jefes
│   └── animations/valdris_mixamo_clips.json # 10 clips esqueléticos motion-capture
└── src/
    ├── data/unrealDataExport.ts           # Generador de catálogo agnóstico + 6 DataTables UE 5.9
    ├── physics/combatPhysics.ts           # Física 3D pura: gravedad, impulso/masa, 9 superficies, balística
    ├── audio/soundEngine.ts               # Mezclador 6 canales + PannerNode 3D + ConvolverNode estéreo
    ├── ai/enemyBrain.ts                   # Percepción (LoS/oído), personalidad y tácticas por especie
    ├── camera/isometricCameraController.ts# Matemática de cámara isométrica, pinch/twist y anti-oclusión
    ├── combat/                            # combatMath.ts, combatStateMachine.ts, combatEvents.ts
    ├── classes/ & skills/                 # 10 clases, 40 habilidades
    ├── characters/                        # glbAssetManager, glbFramingMath, modelAssetRegistry, rigs
    ├── monsters/ & npc/ & quests/         # 10 especies, 7 NPCs, 7 misiones
    ├── items/ & inventory/ & equipment/   # Catálogo, inventario, forja, capas, alas, mascota 3D
    ├── maps/ & world/ & scenes/           # 6 regiones, WorldSceneManager, GameViewport3D
    ├── multiplayer/ & networking/         # multiplayerClient.ts (WS+REST), protocol.ts
    ├── performance/                       # mobilePerformanceEngine.ts (tiering + DRS + LOD)
    ├── ui/ & components/                  # GameHUD, GameModals, SocialGuildMarketModal, MobileTouchControls
    └── game/                              # gameStore.ts (Zustand) y rules.test.ts (pruebas unitarias node:test)
```

---

## 4. Dependencias y Variables de Entorno

### Dependencias Clave (`package.json`)
- **Runtime:** `react` (`19.0.1`), `react-dom` (`19.0.1`), `three` (`^0.187.0`), `zustand` (`^5.1.0`), `express` (`^4.21.2`), `ws` (`^8.23.2`), `lucide-react`, `motion`, `dotenv`, `vite-plugin-pwa`.
- **Scripts:**
  - `npm run dev` → `tsx server.ts` (Express + `/ws` + Vite middleware en puerto `3000`)
  - `npm run build` → `vite build`
  - `npm run start` → `node server.ts` (sirve `dist/` + API + `/ws`)
  - `npm run lint` → `tsc --noEmit`
  - Pruebas unitarias → `npx --yes tsx --test src/game/rules.test.ts`

### Variables de Entorno (`.env.example`)
```env
PORT=3000
DISABLE_HMR=false
GEMINI_API_KEY=
VITE_SERVER_URL=
```
> `VITE_SERVER_URL` queda vacío en navegador web (usa mismo origen HTTP/WS). Para compilaciones Android Capacitor independientes, asignar la URL HTTPS/WSS pública del servidor backend.

---

## 5. Contratos de API REST y WebSocket (`/ws`)

### Endpoints REST (`server.ts`)
| Método y Ruta | Propósito | Notas de Seguridad y Validación |
| :--- | :--- | :--- |
| `GET /api/health` | Estado del servidor, versión de esquema, jugadores en línea y contadores | Lectura pública sin datos sensibles |
| `GET /api/world/catalog` | Catálogo completo agnóstico del mundo + DataTables UE 5.9 | Fuente única de verdad para web y Unreal |
| `GET /api/world/unreal-datatables` | Bundle exclusivo de las 6 `UDataTable` JSON (`DT_Classes`, `DT_Skills`, `DT_Items`, `DT_Monsters`, `DT_Quests`, `DT_Regions`) | Unidades pre-escaladas a centímetros (`1 m = 100 uu`) |
| `GET /api/guilds` | Lista de gremios persistidos | — |
| `POST /api/guilds` | Crear gremio (`playerId`, `leaderName`, `name`, `tag`, `motto`) | Sanitización de texto, validación de unicidad y `x-session-token` |
| `POST /api/guilds/:id/join` | Unirse a un gremio (máximo 30 miembros) | Valida que no pertenezca a otro gremio |
| `POST /api/guilds/:id/leave` | Salir de gremio (transfiere liderazgo o disuelve si queda vacío) | Valida membresía real |
| `POST /api/guilds/:id/donate` | Donar oro a la tesorería (sube nivel de gremio cada 500 oro) | Solo miembros; rango acotado `10..50000` |
| `GET /api/market` | Anuncios activos del mercado jugador-a-jugador | — |
| `POST /api/market/list` | Publicar objeto (`sellerId`, `itemId`, `priceGold`, `quantity`, `upgradeLevel`) | Valida `itemId` contra `ITEM_CATALOG`, rangos numéricos y tope de anuncios |
| `POST /api/market/:id/buy` | Comprar anuncio de otro jugador | Bloquea autocompra y valida oro suficiente |
| `POST /api/market/:id/cancel` | Cancelar anuncio propio | Verificación estricta de propiedad (`listing.sellerId === sellerId`) |
| `GET /api/rankings` | Top 30 jugadores reales ordenados por Poder de Combate y Nivel | Cero bots simulados |
| `POST /api/rankings/sync` | Sincronizar progreso real del jugador | Rangos numéricos saneados |

### Mensajes WebSocket (`/ws`)
- **Cliente → Servidor:** `player_join`, `player_move`, `chat_send` (`general` | `trade` | `guild`), `combat_intent`.
- **Servidor → Cliente:** `welcome` (incluye `clientId`, `sessionToken`, `onlinePlayers`, `recentChat`, `guilds`, `listings`), `player_joined`, `player_moved` (filtrado por misma zona), `player_left`, `chat_message` (canal `guild` difundido solo a miembros reales del gremio), `chat_history`, `guilds_updated`, `market_updated`, `combat_ack` (resultado de `validateCombatIntent`), `server_error`.

---

## 6. Plan de Migración a Unreal Engine 5.9

### 6.1 Qué se Reutiliza Directamente
1. **Datos de Diseño (100% reutilizable sin reescribir):** Descargar el JSON desde `GET /api/world/unreal-datatables` (o botón **Exportar DataTables JSON** en Configuración) e importar las 6 tablas (`DT_Classes`, `DT_Skills`, `DT_Items`, `DT_Monsters`, `DT_Quests`, `DT_Regions`).
2. **Contratos C++ (`unreal_migration/AetherionDataStructs.h`):** Copiar a `Source/Aetherion/Public/Data/AetherionDataStructs.h` y compilar el módulo del juego.
3. **Backend Multijugador (reutilizable para servicios sociales/economía):** El servidor Express + WS puede mantenerse como servicio de metadatos, gremios, subastas y chat mientras un Dedicated Server de Unreal Engine 5.9 maneja la simulación de combate en tiempo real con **Iris / Replication Graph**.
4. **Assets 3D Base (`public/models/**/*.glb`):** Importables directamente en UE 5.9 mediante el plugin **glTF Importer / Interchange** como base de prototipo antes de reemplazar por MetaHuman/Control Rig y las 3 bestias faltantes (`wolf`, `spider`, `dragon`).

### 6.2 División Recomendada: C++ vs. Blueprints en UE 5.9
- **En C++ (Rendimiento, Red y Reglas):**
  - `AetherionDataStructs.h` (`FTableRowBase` para las 6 DataTables).
  - **Gameplay Ability System (GAS):** `UAetherionAbilitySystemComponent`, `UAetherionAttributeSet` (HP, MP, STR, AGI, INT, VIT, Attack, Defense, CritChance), `UGameplayAbility` base para las 40 habilidades y `UGameplayEffect` para daño/curación/buffs.
  - **IA Táctica:** `AAetherionAIController` con `UAIPerceptionComponent` (Sight + Hearing) + `UBehaviorTree` / **StateTree** (recomendado en UE 5.9) portando las políticas de `src/ai/enemyBrain.ts`.
  - **Física y Superficies:** Mapeo de los 9 materiales de `src/physics/combatPhysics.ts` a `UPhysicalMaterial` de Unreal + **Chaos Physics** para knockback, proyectiles balísticos y simulación de capas (**Chaos Cloth**).
  - **Networking:** Replicación autoritativa de combate y movimiento con **Unreal Iris Replication System** y sub-cliente HTTP/WebSocket (`FWebSocketsModule`) para gremios/mercado compartidos.
- **En Blueprints / Assets del Editor (Iteración Artística y UI):**
  - **Animación:** `AnimBlueprint` con **BlendSpaces 2D** (Idle/Walk/Run sincronizado a velocidad), **Animation Montages** con `AnimNotify_HitFrame` (equivalente a `combatStateMachine.ts`) e **IK Retargeter**.
  - **VFX y Audio:** Sistemas **Niagara** por elemento (`physical`, `fire`, `ice`, `lightning`, `holy`, `shadow`, `earth`) y **MetaSounds** + **Audio Modulation / Submix Reverb** replicando los 4 espacios acústicos de `soundEngine.ts`.
  - **UI:** **CommonUI / UMG** para HUD isométrico, inventario, forja, misiones, gremios, mercado y controles táctiles móviles adaptativos.
  - **Mundo Abierto:** **World Partition** con 6 biomas configurados según `DT_Regions` (coordenadas ya convertidas a centímetros UE) y **PCG (Procedural Content Generation)** para bosques, rocas y ruinas.

---

## 7. Lista de Tareas Exacta para Antigravity + Unreal MCP

> Ejecutar estas tareas en el entorno local donde esté instalado **Unreal Engine 5.9** junto con **Antigravity / Unreal MCP**.

1. **Bootstrap del Proyecto UE 5.9 (C++):**
   - Crear proyecto `AetherionValdris.uproject` (UE 5.9, plantilla C++ Blank/TopDown) habilitando los plugins: `GameplayAbilities`, `EnhancedInput`, `CommonUI`, `Niagara`, `MetaSound`, `StateTree`, `Interchange`, `WebSockets`, `ChaosClothAsset`.
2. **Importar Structs y DataTables:**
   - Copiar `unreal_migration/AetherionDataStructs.h` a `Source/Aetherion/Public/Data/`.
   - Compilar Live Coding / UBT.
   - Ejecutar `curl -s http://localhost:3000/api/world/unreal-datatables > unreal_migration/datatables_bundle.json` (o usar el botón de exportación en la app).
   - Via Unreal MCP: crear `DT_Classes`, `DT_Skills`, `DT_Items`, `DT_Monsters`, `DT_Quests`, `DT_Regions` en `/Game/Data/` importando cada array JSON contra su struct `FAetherion*Row`.
3. **Importar Mallas `.glb` y Animaciones:**
   - Importar `/public/models/heroes/*.glb` en `/Game/Characters/Heroes/` y `/public/models/monsters/*.glb` en `/Game/Characters/Monsters/` vía Interchange.
   - Adquirir e importar modelos FBX/GLB definitivos para las 3 criaturas marcadas `PROCEDURAL_PENDING_GLB` (`wolf`, `spider`, `dragon`) y actualizar sus rutas en `DT_Monsters`.
   - Configurar `IKRig` + `IKRetargeter` común y generar `AnimMontage` con `AnimNotify` en el frame exacto de impacto.
4. **Implementar Núcleo Jugable UE 5.9:**
   - Configurar `AAetherionHeroCharacter` con cámara isométrica (`SpringArmComponent` ortográfica/perspectiva baja con `DoCollisionTest` anti-oclusión), **Enhanced Input** (PC + Touch virtual) y **GAS**.
   - Configurar `UAetherionWorldSubsystem` que lea `DT_Regions` y cree los volúmenes de bioma, clima y submix de reverberación (`open_field`, `citadel_courtyard`, `catacomb_hall`, `volcanic_cavern`).
   - Implementar StateTree de IA para las 10 especies y las 3 fases de los jefes.
5. **Conectar Economía/Gremios Compartidos y Empaquetado Multiplataforma:**
   - Conectar `FHttpModule` + `FWebSocketsModule` al backend `server.ts` (o su migración a PostgreSQL en producción) usando los contratos de la Sección 5.
   - Configurar perfiles de empaquetado separados: `Windows (DX12)` y `Android (Vulkan ASTC)`. Mantener el cliente web Three.js de este repositorio como cliente ligero de navegador.

---

## 8. Comandos Exactos para Sincronizar con GitHub

El contenedor de Google AI Studio no mantiene un repositorio Git remoto vinculado. Tras descargar o clonar este proyecto localmente en tu máquina o entorno Antigravity, ejecuta:

```bash
# 1. Inicializar repositorio (si aún no existe .git)
git init -b main

# 2. Verificar que archivos temporales y datos locales estén ignorados
# (.gitignore ya excluye node_modules/, dist/, .env*, .valdris-server-data.json*, .playwright-cli/)
git status

# 3. Primer commit limpio
git add .
git commit -m "feat(aetherion): full 3D MMORPG core, realistic physics/audio, live WS backend, and UE 5.9 handoff"

# 4. Vincular con tu repositorio remoto en GitHub y subir
git remote add origin https://github.com/<TU_USUARIO>/aetherion-cronicas-de-valdris.git
git push -u origin main
```

---

## 9. Problemas Conocidos y Deuda Técnica Priorizada

1. **Modelos 3D de Bestias Cuadrúpedas/Aladas (`wolf`, `spider`, `dragon`):** Siguen usando rigs procedurales articulados; sustituirlos por `.glb`/FBX comerciales o CC0 y registrarlos en `src/characters/modelAssetRegistry.ts` y `DT_Monsters`.
2. **Almacenamiento en Archivo JSON del Servidor (`.valdris-server-data.json`):** Adecuado para desarrollo/pruebas en un único nodo; migrar a PostgreSQL/Cloud SQL o Firestore antes de escalar a múltiples instancias concurrentes.
3. **Combate Multijugador Autoritativo Completo:** El servidor ya valida intenciones de combate (`combat_intent` → `combat_ack`), presencia y movimiento por zona, pero la simulación de monstruos y HP sigue ejecutándose en el cliente para respuesta instantánea en un jugador; en despliegue MMORPG masivo (o Dedicated Server UE 5.9), mover el loop de IA y daño de monstruos al servidor autoritativo.
4. **Autenticación Persistente:** Añadir registro/inicio de sesión con JWT/OAuth y cuentas persistentes en base de datos para proteger identidades entre dispositivos.
5. **Perfilado en Hardware Android Físico:** Las métricas de rendimiento móvil y controles táctiles están verificados en viewport móvil `390x844` con SwiftShader; validar térmicamente en dispositivos Android reales de gama baja/media (Mali/Adreno) al compilar el APK con Capacitor o UE 5.9.

---

## 10. Remodelación del Mundo 3D, Físicas de Exploración y Paridad UE 5.9

La remodelación integral del mundo 3D (`WORLD_AND_GAMEPLAY_STATUS.md`) introduce sistemas de terreno, geometría, shaders y físicas listos para trasladarse de forma directa a Unreal Engine 5.9:

- **Terreno 3D Continuo y Relieve Esculpido (`src/world/terrainHeightfield.ts`, `src/world/worldBuilder.ts`):** Malla de terreno `176×156` con sendero alpino en zigzag (`getMountainTrailCenterZ`), cauce fluvial y poza de cascada profundizados (`-0.96 m` / `-1.18 m`), oasis hundido (`-0.74 m`) y pisos nivelados para la **Gruta de la Cascada** (`-34.5, 62`) y la **Mina de Hierro Estelar** (`118, -15`). En UE 5.9 corresponde a un `Landscape` con splines de camino/río y `Landscape Visibility Mask` para entradas de cueva.
- **Superficies Escalables y Física de Exploración (`src/physics/worldExplorationPhysics.ts`):** Fuente única de verdad `WORLD_CLIMBABLE_SURFACES` (28 superficies compartidas entre mallas 3D y colisiones: peñascos, bloques de ruinas, escalinatas de la Muralla Este `y=3.35`, piso del Salón del Trono `y=0.72` y Estrado Real `y=1.32`), salto con coyote-time/buffer (`KeyJ`/`KeyX` y botón móvil `SALT`), bloqueo y deslizamiento en pendientes `>44°`, e interacción en agua (vadeo con resistencia/ondulaciones y flotación en zonas profundas). En UE 5.9 se mapea a `UCharacterMovementComponent` (`WalkableFloorAngle = 44°`, `JumpZVelocity`), colisiones complejas/simples de Static Meshes y el plugin oficial `Water`.
- **Interiores Explorables y Cámara Adaptativa (`src/world/regionBuilders.ts`, `src/camera/isometricCameraController.ts`):** El **Salón del Trono de la Ciudadela de Valdris** (puertas dobles articuladas por proximidad y techo retráctil automático) y la **Mina de Hierro Estelar** (techo rocoso retráctil) activan `indoorBlend` en cámara (radio `×0.78`, altura `-3.8 m`). En UE 5.9 equivale a `TriggerBox` de interior con transición suave de `SpringArmComponent` y ocultamiento de `RoofActor`.
- **Vegetación, Rocas PBR y Shaders GPU (`src/world/foliageFactory.ts`, `src/assets/proceduralTextures.ts`):** Texturas PBR procedurales `512×512` (`rockMap`/`rockBump`, `barkMap`/`barkBump`), rocas estratificadas 3D (`dome`/`plateau`/`crag`), árboles multiespecie sin conos lisos (pinos/abetos nevados de 35 ramas con cúspides irregulares, robles, árboles espirituales, palmeras curvas, troncos caídos, guijarros, god-rays) y `applyWindSwayShader` con vaivén de viento en GPU y flexión de hierba/helechos por proximidad del jugador (en UE 5.9: `SimpleGrassWind` + `MaterialParameterCollection` con la posición del jugador).
- **Objetos Destructibles e Informe de Estado (`src/world/worldBuilder.ts`, `/WORLD_AND_GAMEPLAY_STATUS.md`):** 8 cajas y barriles destructibles con escombros, audio, recompensas de oro/EXP y reaparición de 45 s (en UE 5.9: `Chaos Destruction` o Blueprints con `GeometryCollection`). El informe técnico completo y métricas verificadas (`31/31` pruebas, `100` draw calls en Montañas de Hierro, `0` errores en Chromium PC y móvil) se documentan en `/WORLD_AND_GAMEPLAY_STATUS.md`.

