# Aetherion: Crónicas de Valdris — Registro de Audio y Licencias

Todo el sistema de audio de **Aetherion: Crónicas de Valdris** (`src/audio/soundEngine.ts`) está implementado mediante **síntesis procedural en tiempo real sobre Web Audio API estándar** (`AudioContext`, osciladores, `BiquadFilterNode`, `ConvolverNode` estéreo, `DynamicsCompressorNode` y `PannerNode` 3D).

## 1. Licencias y Origen de Recursos
- **Archivos de audio externos:** Ninguno (`0` archivos `.mp3`, `.ogg` o `.wav` de terceros).
- **Derechos de uso:** 100% código propio del proyecto, sin dependencias con copyright externo ni riesgo de enlaces rotos (`404`).

## 2. Arquitectura del Mezclador (`ProceduralSoundEngine`)
- **Buses independientes (5 canales + Maestro + Envío de Reverberación):**
  - `master`: volumen maestro con silenciamiento persistente (`localStorage`).
  - `sfx`: ataques cuerpo a cuerpo/distancia, impactos por material, bloqueos, parries, esquivas, pasos diferenciados en **9 superficies físicas** (`cobblestone`, `crypt_stone`, `wood_bridge`, `water_shallow`, `snow_rock`, `ash_sand`, `obsidian`, `dirt_road`, `grass`), foley metálico de placas al correr, impactos de aterrizaje (`playLandingImpact`) y habilidades elementales.
  - `creatures`: vocalizaciones espaciales por especie (`goblin`, `wolf`, `spider`, `skeleton`, `orc`, `golem`, `demon`, `dragon`, `catacomb_lord`, `abyssal_lord`).
  - `ambient`: cama ambiental continua filtrada + drone tonal + acentos periódicos por bioma (Ciudadela de Valdris, Bosque, Montañas, Desierto, Catacumbas y Tierras Abisales).
  - `music`: fanfarrias de subida de nivel y señales dramáticas de cambio de fase de jefes.
  - `ui`: clics, apertura de paneles, pociones y recolección de botín.
  - `reverbSend` (`ConvolverNode` con respuestas al impulso estéreo procedurales): adapta automáticamente la cola acústica a 4 entornos reales (`open_field`, `citadel_courtyard`, `catacomb_hall`, `volcanic_cavern`).
- **Compresor maestro y espacialización 3D:** Limitador dinámico (`DynamicsCompressorNode`) para evitar distorsión/clipping y `PannerNode` (`equalpower` / `inverse`) sincronizado cada fotograma con la posición y orientación del héroe.
- **Presupuesto por prioridad (máximo 18 voces simultáneas):** `allocateVoiceSlot` prioriza eventos críticos (`3`: UI/Parry/Subida de nivel/Jefes, `2`: Combate/Habilidades, `1`: Criaturas, `0`: Pasos/Acentos ambientales) para evitar que el ruido ambiental corte impactos de combate.
- **Ciclo de vida móvil / pestaña:** Suspensión automática de `AudioContext` y detención del lecho ambiental en eventos `visibilitychange`, `pagehide` y `blur`, reanudando al recuperar el foco.
