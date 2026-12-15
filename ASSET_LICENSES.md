# Aetherion: Crónicas de Valdris — Registro de Licencias y Modelos 3D (.GLB)

Todos los personajes jugables y las principales criaturas de **Crónicas de Valdris** han sido reemplazados por **modelos tridimensionales reales con esqueleto (`SkinnedMesh`), mapas normales/PBR y capturas de movimiento (`AnimationMixer`)** en formato `.glb` optimizado para web.

---

## 1. Héroes Jugables (10 / 10 Modelos .GLB Reales con Rig Completo)

Todos los modelos de héroes provienen de la librería oficial **Adobe Mixamo** (licencia royalty-free para uso personal y comercial en videojuegos según [Adobe Mixamo FAQ / Terms](https://www.mixamo.com/#/faq)), empaquetados y optimizados a texturas PBR ≤ 1024px (0.5 MB – 2.5 MB por archivo):

| Clase en Valdris | Archivo Local | Modelo Base Rigged | Huesos | Estado |
| :--- | :--- | :--- | :---: | :--- |
| **Caballero (Aurelius)** | `/public/models/heroes/knight.glb` | Paladin WProp J Nordstrom (Placas grabadas + espada, escudo y yelmo desmontable) | 69 | GLB PBR Producción |
| **Paladín** *(Híbrido)* | `/public/models/heroes/paladin.glb` | Knight D Pelegrini (Armadura medieval y rostro humano) | 66 | GLB PBR Producción |
| **Mago (Archimago)** | `/public/models/heroes/mage.glb` | Ganfaul M Aure (Túnica y armadura arcana) | 99 | GLB PBR Producción |
| **Elfa (Arquera)** | `/public/models/heroes/elf.glb` | Erika Archer With BowArrow (Arquera con arco y flecha 3D) | 70 | GLB PBR Producción |
| **Asesino** | `/public/models/heroes/assassin.glb` | Arissa (Armadura oscura, capa y hojas) | 73 | GLB PBR Producción |
| **Sacerdote** | `/public/models/heroes/priest.glb` | Medea By M Arrebola (Vestiduras ceremoniales) | 69 | GLB PBR Producción |
| **Invocador** | `/public/models/heroes/summoner.glb` | Vampire A Lusth (Invocador abisal) | 99 | GLB PBR Producción |
| **Gladiador Mágico** *(Híbrido)* | `/public/models/heroes/magic_gladiator.glb` | Maria WProp J J Ong (Armadura ligera y mandoble 3D) | 65 | GLB PBR Producción |
| **Cazador Sombrío** *(Híbrido)* | `/public/models/heroes/shadow_ranger.glb` | Akai E Espiritu (Acechador sombrío) | 65 | GLB PBR Producción |
| **Caballero Abisal** *(Híbrido)* | `/public/models/heroes/necromancer_knight.glb` | Nightshade J Friedrich (Armadura oscura rúnica) | 68 | GLB PBR Producción |

> **Carga de modelos propios (.GLB):** Desde la pestaña **Equipo y Alas → Cargar .GLB Propio** en *Forja tu Personaje*, puedes importar cualquier modelo `.glb` externo (Blender, MetaHuman, Character Creator, Meshy, Fab, Sketchfab). Se normaliza automáticamente mediante `Box3`/`BoundingSphere` a escala humana, se guarda en `IndexedDB` y se aplica tanto en el visor como en el mundo jugable.

---

## 2. Pack de Animaciones Motion-Capture (10 Clips Esqueléticos)

- **Archivo:** `/public/models/animations/valdris_mixamo_clips.json` (~700 KB)
- **Fuente / Licencia:** Adobe Mixamo Motion Capture Library (`Sword_And_Shield_Idle`, `Sword_And_Shield_Walk`, `Sword_And_Shield_Run`, `Sword_And_Shield_Slash`, `Sword_And_Shield_Block_Idle`, `Sword_And_Shield_Casting`, `Sword_And_Shield_Impact`, `Sword_And_Shield_Death`, `Victory`, `Sword_And_Shield_Jump`) — Royalty-free para proyectos comerciales de videojuegos.
- **Retargeting automático:** El motor mapea los 44 tracks de rotación de huesos (más desplazamiento vertical proporcional de cadera) dinámicamente al prefijo de esqueleto de cada `.glb` (`mixamorig:*`, `mixamorig*`, o nombres estándar).

---

## 3. Criaturas y Jefes (7 Arquetipos con .GLB Real + 3 Bestias No-Humanoides Pendientes)

| Especie | Archivo Local | Modelo / Rig | Estado Transparente |
| :--- | :--- | :--- | :--- |
| **Señor Abisal Malakor (Jefe Mundial)** | `/public/models/monsters/abyssal_lord.glb` | Mixamo Demon T Wiezzorek (79 huesos, cuernos y placas) | **GLB PBR Producción** |
| **Demonio del Abismo** | `/public/models/monsters/abyssal_lord.glb` | Mixamo Demon T Wiezzorek (variante de escala/tinte abisal) | **GLB PBR Producción** |
| **Goblin Saqueador** | `/public/models/monsters/goblin.glb` | Mixamo Goblin D Shareyko (69 huesos) | **GLB PBR Producción** |
| **Orco Rompehuesos** | `/public/models/monsters/orc.glb` | Mixamo Warrok W Kurniawan (81 huesos) | **GLB PBR Producción** |
| **Esqueleto Custodio** | `/public/models/monsters/skeleton.glb` | Mixamo Skeletonzombie T Avelange (73 huesos) | **GLB PBR Producción** |
| **Señor de las Catacumbas (Jefe 3 Fases)** | `/public/models/monsters/skeleton.glb` | Mixamo Skeletonzombie T Avelange (escala soberana + corona/aura) | **GLB PBR Producción** |
| **Golem Rúnico** | `/public/models/monsters/golem.glb` | Mixamo Maw J Laygo (64 huesos) | **GLB PBR Producción** |
| **Lobo Salvaje Sombrío** | *(Pendiente: `/public/models/monsters/wolf.glb`)* | Rig cuadrúpedo articulado provisional | **Requiere GLB cuadrúpedo externo** |
| **Araña Gigante de las Ruinas** | *(Pendiente: `/public/models/monsters/spider.glb`)* | Rig arácnido 8 patas articulado provisional | **Requiere GLB arácnido externo** |
| **Dragón Ceniza Vaelgor (Jefe Mundial)** | *(Pendiente: `/public/models/monsters/dragon.glb`)* | Rig alado articulado provisional | **Requiere GLB de dragón externo** |

> **Integración lista para drop-in:** Para sustituir las 3 bestias no humanoides basta con colocar archivos `.glb` comerciales/CC0/CC-BY en `/public/models/monsters/{wolf,spider,dragon}.glb` y registrarlos en `MONSTER_GLB_MANIFEST` (`src/characters/modelAssetRegistry.ts`), sin modificar combate, IA ni animaciones.

---

## 4. Entornos, Optimización y Estado Transparente de Sistemas

- **Escenarios y Mobiliario 3D (6 Regiones):** Arquitectura gótica, mercados, carretas, barriles, faroles, monumentos, árboles multi-especie con balanceo por viento, palmeras, minas, criptas y lava construidos con texturas PBR procedurales (`src/assets/proceduralTextures.ts`) y `InstancedMesh` para mantener draw calls bajos en Android.
- **Caché compartida + `SkeletonUtils.clone`:** Cada `.glb` se descarga una sola vez y se instancia con esqueletos independientes; `GLTFLoader` soporta `DRACOLoader` y `MeshoptDecoder`.
- **Cámara Isométrica Táctil y HUD Móvil:** Zoom por pellizco de 2 dedos, rotación táctil opcional con 2 dedos, botón de restablecimiento, evitación de oclusión por edificios, soporte de `safe-area-inset` y HUD móvil compacto colapsable con botón de ocultar HUD.
- **Multijugador y Persistencia (Estado Honesto):** El servidor integrado (`server.ts`, Express + WebSocket `/ws`) ofrece presencia real de jugadores, movimiento por zona, chat en vivo, gremios, mercado jugador-a-jugador y rankings reales persistidos en `.valdris-server-data.json` (sin simular jamás jugadores ni bots falsos), con fallback automático a modo local persistente (`localStorage` + `IndexedDB`) si el servidor no está accesible. Ver `AETHERION_HANDOFF.md` para la hoja de ruta a base de datos relacional y Unreal Engine 5.9.

