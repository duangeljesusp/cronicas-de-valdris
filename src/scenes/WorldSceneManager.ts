import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createProceduralTexturePack, ProceduralTexturePack } from '../assets/proceduralTextures';
import { soundEngine } from '../audio/soundEngine';
import { getLodLevelForDistance, GraphicsQuality } from '../characters/characterAppearance';
import {
  configureGlbLoaderRenderer,
  getActiveAnimationCount,
  setGlbAnisotropyCap,
} from '../characters/glbAssetManager';
import { buildKnightCharacterRig, HeroCharacterRig } from '../characters/knightMeshBuilder';
import {
  CombatActionStyle,
  combatEventBus,
  DamageElement,
  EnemyReactionType,
} from '../combat/combatEvents';
import {
  calculateDamage,
  chooseAutoCombatAction,
  isWithinAttackRange,
  resolveWorldPosition,
} from '../combat/combatMath';
import {
  advanceCombatTimeline,
  canCancelCombatTimeline,
  CombatActionSpec,
  CombatTimelineState,
  computeEnemyPhysicalReaction,
  createInitialCombatTimeline,
  getActionTimingForStyle,
  getBasicActionStyle,
  getBasicElementForClass,
  getImpactMaterialForSpecies,
  getSkillActionStyle,
  getSkillElement,
  getWeaponArchetypeForClass,
  isTargetInAttackCone,
} from '../combat/combatStateMachine';
import { VfxManager } from '../effects/vfxManager';
import {
  DEFAULT_ISOMETRIC_YAW,
  computeCameraOcclusionFactor,
  computeIsometricCameraPose,
  computePinchGesture,
  computeVelocityLookAhead,
} from '../camera/isometricCameraController';
import { useGameStore } from '../game/gameStore';
import { countItemInInventory } from '../inventory/inventoryLogic';
import {
  computeAiLodTier,
  createEnemyBrain,
  DIFFICULTY_TIER_MODIFIERS,
  EnemyAiState,
  EnemyBrainState,
  EnemyDifficultyTier,
  evaluateEnemyTactics,
  getAiUpdateInterval,
  PackAllySnapshot,
  receivePackAlert,
  recordAllyDeathForBrain,
  recordEnemyDamaged,
  resolveEnemyDefenseReaction,
  updateEnemyPerception,
} from '../ai/enemyBrain';
import {
  DYNAMIC_WORLD_EVENTS,
  DynamicWorldEventDef,
  getObstaclesNearInto,
  getZoneAtPosition,
  POINTS_OF_INTEREST,
  RegionId,
  WeatherType,
  WORLD_PORTALS,
  WORLD_ZONES,
  WorldObstacle,
  ZoneId,
} from '../maps/mapDefinitions';
import {
  INITIAL_MONSTER_SPAWNS,
  MONSTER_ARCHETYPES,
  MonsterRuntimeState,
  MonsterTypeId,
} from '../monsters/monsterDefinitions';
import { buildMonsterRig, MonsterMeshRig } from '../monsters/monsterMeshBuilder';
import { multiplayerClient } from '../multiplayer/multiplayerClient';
import { validateCombatIntent } from '../networking/protocol';
import { CHARACTER_CLASSES } from '../classes/classDefinitions';
import { WORLD_NPCS } from '../npc/npcDefinitions';
import { buildNpcRig, NpcMeshRig } from '../npc/npcMeshBuilder';
import {
  detectDeviceCapabilities,
  DeviceCapabilities,
  DynamicResolutionController,
  getAnimationUpdateStride,
  GRAPHICS_PROFILES,
  GraphicsProfileConfig,
  LivePerformanceMetrics,
  perfMetricsBus,
} from '../performance/mobilePerformanceEngine';
import { getSkillsForClass, SKILL_MAP } from '../skills/skillDefinitions';
import { buildMedievalWorld, BuiltWorldHandles } from '../world/worldBuilder';
import { getWalkableGroundHeight } from '../world/terrainHeightfield';
import {
  applyImpactImpulse,
  KinematicBody3D,
  sampleTerrainSurface,
  stepKinematicBody3D,
} from '../physics/combatPhysics';
import {
  ExplorationPlayerBody,
  IndoorZoneId,
  sampleWaterState,
  sampleWorldSupportHeight,
  stepPlayerExplorationBody,
} from '../physics/worldExplorationPhysics';

function parseVfxHex(colorStr: string, fallback = 0x38bdf8): number {
  const cleaned = colorStr.replace('#', '');
  const parsed = Number.parseInt(cleaned, 16);
  return Number.isFinite(parsed) ? parsed : fallback;
}

interface MonsterEntity {
  id: string;
  type: MonsterTypeId;
  regionId: RegionId;
  tier: EnemyDifficultyTier;
  packId: string | null;
  brain: EnemyBrainState;
  name: string;
  level: number;
  attack: number;
  defense: number;
  expReward: number;
  goldMin: number;
  goldMax: number;
  homeX: number;
  homeZ: number;
  patrolRadius: number;
  patrolTargetX: number;
  patrolTargetZ: number;
  patrolWait: number;
  x: number;
  z: number;
  facingAngle: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  aiState: EnemyAiState;
  attackCooldown: number;
  telegraphTimer: number;
  telegraphDurationActive: number;
  telegraphAoeRadius: number;
  telegraphStunDuration: number;
  attackDamageMult: number;
  chargeTarget: { x: number; z: number } | null;
  moveOrder: { x: number; z: number; speedMult: number; lookAtPlayer?: boolean } | null;
  attackAnimTimer: number;
  dyingTimer: number;
  respawnTimer: number;
  hitFlashTimer: number;
  staggerTimer: number;
  knockbackVelX: number;
  knockbackVelZ: number;
  y: number;
  vy: number;
  massKg: number;
  hitReactionTimer: number;
  hitReactionType: EnemyReactionType;
  lastMoveSpeedRatio: number;
  flankDir: number;
  isSummoned?: boolean;
  eventId?: string;
  rig: MonsterMeshRig;
}

interface ActiveWebTrap {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  radius: number;
  ttl: number;
  slowDuration: number;
  triggeredCooldown: number;
}

interface ActiveEnemyProjectile {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  vx: number;
  vz: number;
  ttl: number;
  damage: number;
  ownerSpecies: MonsterTypeId;
  ownerName: string;
}

interface ActivePlayerProjectileSim {
  actionId: string;
  skillId?: string;
  element: DamageElement;
  targetId: string;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  speed: number;
  ttl: number;
  damage: number;
  isCrit: boolean;
  isHeavySkill: boolean;
  colorHex: number;
  aoeRadius?: number;
}

export interface WorldActionBridge {
  triggerBasicAttack: () => void;
  triggerSkill: (skillId: string) => void;
  triggerDodge: () => void;
  triggerBlock: () => void;
  triggerJump: () => void;
  setJoystickVector: (x: number, y: number) => void;
  selectNearestMonster: () => void;
  interactNearestContext: () => void;
  teleportToZone: (zone: ZoneId) => void;
  teleportToPoint: (x: number, z: number, label: string) => void;
  interactWithNpcById: (npcId: string) => void;
  projectToScreen: (wx: number, wy: number, wz: number) => { x: number; y: number; visible: boolean };
}

// Reusable scratch vectors & frustum objects to guarantee zero GC inside the render loop
const _ndc = new THREE.Vector2();
const _projVec = new THREE.Vector3();
const _rayHit = new THREE.Vector3();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _projScreenMatrix = new THREE.Matrix4();
const _cameraFrustum = new THREE.Frustum();
const _cullSphere = new THREE.Sphere(new THREE.Vector3(), 2.2);

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class WorldSceneManager {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene;
  private fogRef: THREE.FogExp2;
  private bgColorRef: THREE.Color;
  private camera: THREE.OrthographicCamera;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private textures: ProceduralTexturePack;
  private worldHandles: BuiltWorldHandles;
  private heroRig: HeroCharacterRig;
  private vfx: VfxManager;
  private npcRigs: NpcMeshRig[] = [];
  private monsters: MonsterEntity[] = [];
  private interactables: THREE.Object3D[] = [];
  private raycaster = new THREE.Raycaster();

  private isSoftwareGl: boolean;
  private deviceCaps: DeviceCapabilities;
  private activeProfile: GraphicsProfileConfig;
  private drsController: DynamicResolutionController;
  private effectiveDpr = 1;
  private useComposer = false;
  private disposed = false;
  private isBackgroundPaused = false;
  private frameId = 0;
  private lastTimestamp = 0;
  private lastRenderTimeMs = 0;
  private elapsed = 0;
  private hudSyncAccum = 0;
  private perfSyncAccum = 0;
  private autoCombatAccum = 0;
  private lastKnownLevel = 1;

  // Real measured frame timing & entity visibility stats (zero fake numbers)
  private smoothedFrameMs = 16.6;
  private fpsWindowFrames = 0;
  private fpsWindowTime = 0;
  private rollingAvgFps = 0;
  private visibleMonsterCount = 0;
  private visibleNpcCount = 0;
  private activeShadowMapSize = 1024;

  // Multi-touch pinch-to-zoom & 2-finger rotation tracking (prevents accidental click-to-move during pinch)
  private activeTouchPointers = new Map<number, { x: number; y: number }>();
  private prevTouchPair: { idA: number; idB: number; a: { x: number; y: number }; b: { x: number; y: number } } | null = null;
  private pendingTouchTap: { pointerId: number; x: number; y: number; moved: boolean } | null = null;
  private pinchActive = false;
  private rightMouseRotate = { active: false, lastX: 0 };

  // Player spatial & combat motion state
  private playerX = 0;
  private playerZ = 6.2;
  private prevPlayerX = 0;
  private prevPlayerZ = 6.2;
  private playerFacing = Math.PI;
  private prevPlayerFacing = Math.PI;
  private actualPlayerSpeed = 0;
  private smoothedSpeedRatio = 0;
  private prevSpeedRatio = 0;
  private turnDeltaRad = 0;
  private isBraking = false;
  private footstepAccum = 0;
  private moveTarget: { x: number; z: number } | null = null;
  private pendingNpcId: string | null = null;
  private pendingCollectibleId: string | null = null;
  private pendingPortalId: string | null = null;
  private pendingChestId: string | null = null;
  private autoAttackSelected = false;

  // Hit-timed combat timeline, dodge, parry/block & physical ranged projectiles
  private combatTimeline: CombatTimelineState = createInitialCombatTimeline();
  private actionSerial = 0;
  private playerProjectiles: ActivePlayerProjectileSim[] = [];
  private dodgeTimer = 0;
  private dodgeInvulnTimer = 0;
  private dodgeDirX = 0;
  private dodgeDirZ = 1;
  private blockHoldTimer = 0;
  private playerRecoverTimer = 0;
  private playerKnockbackVelX = 0;
  private playerKnockbackVelZ = 0;
  private playerPosY = 0;
  private playerVelY = 0;
  private playerDyingProgress = 0;
  private bossCameraBlend = 0;

  // 3D exploration physics body (climbable rocks, slopes, jump, coyote time, water, indoor zones)
  private explorationBody: ExplorationPlayerBody = {
    x: 0,
    y: 0,
    z: 6.2,
    vx: 0,
    vy: 0,
    vz: 0,
    grounded: true,
    coyoteTimer: 0.12,
    jumpBufferTimer: 0,
    fallStartY: 0,
    onClimbableId: null,
    inWater: false,
    isSwimming: false,
    isSliding: false,
    slopeDeg: 0,
  };
  private pendingJumpRequest = false;
  private playerIndoorZone: IndoorZoneId = 'none';
  private indoorCameraBlend = 0;
  private waterSplashCooldown = 0;

  // Advanced tactical AI world hazards (Spider web traps & Demon/Boss dark bolts)
  private webTraps: ActiveWebTrap[] = [];
  private enemyProjectiles: ActiveEnemyProjectile[] = [];
  private playerCombatNoiseTimer = 0;

  // Living world systems: Streaming, Day/Night, Weather, Discovery & Dynamic World Events
  private lastKnownRegion: RegionId = 'valdris_city';
  private activeWeather: WeatherType = 'clear';
  private timeOfDayHours = 10.5;
  private streamSyncAccum = 0;
  private weatherRotateTimer = 42;
  private activeEventDef: DynamicWorldEventDef | null = null;
  private activeEventRemaining = 0;
  private activeEventDefeated = 0;
  private nextEventCooldown = 6.0;
  private nextEventCursor = 0;
  private summonSerial = 0;

  private playerAttackAnim = 0;
  private playerSkillAnim: 'none' | 'cleave' | 'charge' | 'aegis' | 'judgment' = 'none';
  private playerHurtFlash = 0;
  private chargeDashTarget: { x: number; z: number } | null = null;
  private hitstopTimer = 0;
  private cameraTrauma = 0;

  // Dynamic biome + day/night atmosphere scratch colors (zero GC)
  private readonly targetBgScratch = new THREE.Color(0x0e1729);
  private readonly targetKeyScratch = new THREE.Color(0xffe0b2);
  private readonly targetRimScratch = new THREE.Color(0x60a5fa);
  private readonly nightTintScratch = new THREE.Color(0x162238);
  private readonly dawnTintScratch = new THREE.Color(0xffb88c);

  // Zero-allocation scratch arrays reused across AI & camera occlusion checks
  private nearObstaclesScratch: WorldObstacle[] = [];
  private cameraObstaclesScratch: WorldObstacle[] = [];
  private nearbyAlliesScratch: PackAllySnapshot[] = [];

  // Camera tracking state
  private camLookX = 0;
  private camLookY = 0;
  private camLookZ = 6.2;
  private camLeadX = 0;
  private camLeadZ = 0;
  private playerVelX = 0;
  private playerVelZ = 0;
  private currentZoom = 1.0;
  private currentYawOffset = 0;
  private currentOcclusion = 0;
  private frustumSize = 23;

  // Input state
  private keysPressed = new Set<string>();
  private joystickX = 0;
  private joystickY = 0;

  private unsubscribeStore: () => void;
  private unsubscribeCombatBus: () => void;
  private resizeObserver: ResizeObserver;

  public readonly bridge: WorldActionBridge;

  constructor(container: HTMLElement) {
    this.container = container;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const aspect = width / height;

    // 1. Renderer configured with software-WebGL guard & adaptive Android/Mobile pipeline
    const preStore = useGameStore.getState();
    const wantAntialias = !this.isSoftwareGl && preStore.graphicsQuality !== 'low';
    this.renderer = new THREE.WebGLRenderer({
      antialias: wantAntialias,
      powerPreference: preStore.batterySaverMode ? 'low-power' : 'high-performance',
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    // Inspect live WebGL context capabilities & update store with accurate GPU/extensions info
    this.deviceCaps = detectDeviceCapabilities(this.renderer.getContext());
    useGameStore.getState().refreshDeviceCapabilities(this.deviceCaps);
    const liveStore = useGameStore.getState();
    this.activeProfile = GRAPHICS_PROFILES[liveStore.graphicsQuality];

    this.drsController = new DynamicResolutionController({
      initialScale: this.activeProfile.initialRenderScale,
      minScale: this.activeProfile.minRenderScale,
      maxScale: this.activeProfile.maxRenderScale,
      targetFps: liveStore.batterySaverMode ? 30 : this.activeProfile.targetFps,
      enabled: liveStore.dynamicResolutionEnabled && !this.isSoftwareGl,
    });

    configureGlbLoaderRenderer(this.renderer);
    setGlbAnisotropyCap(this.activeProfile.anisotropyCap);

    this.effectiveDpr = this.computeEffectiveDpr();
    this.renderer.setPixelRatio(this.effectiveDpr);
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.activeProfile.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // 2. Scene, Horizon Fog & Studio RoomEnvironment reflections
    this.scene = new THREE.Scene();
    this.bgColorRef = new THREE.Color(0x0c1322);
    this.scene.background = this.bgColorRef;
    this.fogRef = new THREE.FogExp2(0x0c1322, this.activeProfile.fogDensity);
    this.scene.fog = this.fogRef;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 3. Adjustable Isometric Orthographic Camera
    this.camera = new THREE.OrthographicCamera(
      (-this.frustumSize * aspect) / 2,
      (this.frustumSize * aspect) / 2,
      this.frustumSize / 2,
      -this.frustumSize / 2,
      0.5,
      this.activeProfile.drawDistance,
    );
    this.camera.position.set(18, 22, 24);
    this.camera.lookAt(0, 0, 4);

    // 4. Balanced Warm/Cool 3-Point Outdoor Lighting Rig (1 shadow caster)
    const hemi = new THREE.HemisphereLight(0x88b4e8, 0x2a241d, 0.88);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xffe0b2, 1.9);
    this.keyLight.position.set(22, 34, 18);
    this.keyLight.castShadow = !this.isSoftwareGl && this.activeProfile.shadowsEnabled;
    this.activeShadowMapSize = this.activeProfile.shadowMapSize;
    this.keyLight.shadow.mapSize.set(this.activeShadowMapSize, this.activeShadowMapSize);
    this.keyLight.shadow.camera.near = 4;
    this.keyLight.shadow.camera.far = 90;
    const d = this.activeProfile.shadowFrustumHalf;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight, this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(0x60a5fa, 0.7);
    this.rimLight.position.set(-20, 16, -18);
    this.scene.add(this.rimLight);

    // 4b. Selective GPU UnrealBloomPass (lazy-allocated ONLY when bloom is active on High/Ultra)
    this.syncBloomComposerState(width, height);

    // 5. Procedural Textures (256px on low/mid Android, 512px on high/ultra), World, Hero, NPCs, Monsters, VFX
    this.textures = createProceduralTexturePack(this.renderer.capabilities.getMaxAnisotropy(), {
      resolutionScale: this.activeProfile.textureScale,
      anisotropyCap: this.activeProfile.anisotropyCap,
    });
    this.worldHandles = buildMedievalWorld(this.scene, this.textures);
    this.worldHandles.applyQualityProfile(this.activeProfile);
    this.vfx = new VfxManager(this.scene);
    this.vfx.setQualityConfig({
      particleMultiplier: this.activeProfile.particleMultiplier,
      maxActiveParticles: this.activeProfile.maxActiveParticles,
      allowSecondaryVfx: this.activeProfile.allowSecondaryVfx,
    });

    const storeState = useGameStore.getState();
    this.playerX = storeState.playerPos.x;
    this.playerZ = storeState.playerPos.z;
    this.playerPosY = getWalkableGroundHeight(this.playerX, this.playerZ);
    this.camLookY = this.playerPosY;
    this.lastKnownLevel = storeState.level;

    this.heroRig = buildKnightCharacterRig(this.textures.contactShadowTex);
    this.heroRig.root.position.set(this.playerX, this.playerPosY, this.playerZ);
    this.heroRig.applyClassAppearance(
      storeState.screen === 'character_creation' ? storeState.previewClassId : storeState.classId,
      storeState.appearance,
    );
    this.heroRig.applyEquipmentVisuals(storeState.equipment);
    this.scene.add(this.heroRig.root);

    // Build NPCs seated on 3D terrain elevation
    for (const npcDef of WORLD_NPCS) {
      const rig = buildNpcRig(npcDef, this.textures.contactShadowTex);
      rig.root.position.y = getWalkableGroundHeight(npcDef.position.x, npcDef.position.z);
      this.scene.add(rig.root);
      this.npcRigs.push(rig);
      this.interactables.push(rig.hitProxy);
    }

    // Add Portals, Collectibles & Hidden Chests to interactables
    for (const pProxy of this.worldHandles.portalHitProxies) {
      this.interactables.push(pProxy);
    }
    for (const cNode of this.worldHandles.collectibles) {
      this.interactables.push(cNode.hitProxy);
    }
    for (const chProxy of this.worldHandles.chestHitProxies) {
      this.interactables.push(chProxy);
    }

    // Build all 38 regional monsters across the 5 combat regions with seeded tactical AI brains
    for (const sp of INITIAL_MONSTER_SPAWNS) {
      const tier: EnemyDifficultyTier =
        sp.tier ?? (MONSTER_ARCHETYPES[sp.type].isBoss ? 'boss' : 'normal');
      this.spawnMonsterEntity({
        id: sp.id,
        type: sp.type,
        regionId: sp.regionId,
        tier,
        packId: sp.packId ?? null,
        homeX: sp.homeX,
        homeZ: sp.homeZ,
        patrolRadius: sp.patrolRadius,
      });
    }

    // Ensure initial region sector streaming & atmosphere match saved/initial player location
    const startZone = getZoneAtPosition(this.playerX, this.playerZ);
    this.lastKnownRegion = startZone.id;
    this.activeWeather = startZone.atmosphere.defaultWeather;
    this.worldHandles.setWeather(this.activeWeather);
    const initialStreamed = this.worldHandles.updateStreaming(this.playerX, this.playerZ, startZone.id);
    useGameStore.getState().setEnvironmentState(this.activeWeather, this.timeOfDayHours, initialStreamed);

    // Pre-warm shaders on GPU devices
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.unsubscribeCombatBus = combatEventBus.subscribe((evt) => {
      this.vfx.handleCombatEvent(evt);
      soundEngine.handleCombatEvent(evt);
    });

    // Expose Bridge for HUD & Mobile Controls
    this.bridge = {
      triggerBasicAttack: () => this.executeBasicAttack(),
      triggerSkill: (skillId) => this.executeSkill(skillId),
      triggerDodge: () => this.executeDodge(),
      triggerBlock: () => this.executeBlock(),
      triggerJump: () => this.executeJump(),
      setJoystickVector: (x, y) => {
        this.joystickX = x;
        this.joystickY = y;
        if (Math.hypot(x, y) > 0.15) {
          this.moveTarget = null;
          this.pendingNpcId = null;
          this.pendingCollectibleId = null;
          this.pendingPortalId = null;
          this.pendingChestId = null;
          this.autoAttackSelected = false;
        }
      },
      selectNearestMonster: () => this.selectNearestMonsterInRange(16),
      interactNearestContext: () => this.interactWithNearestContext(),
      teleportToZone: (zone) => this.teleportPlayerToZone(zone),
      teleportToPoint: (x, z, label) => this.teleportPlayerToPoint(x, z, label),
      interactWithNpcById: (npcId) => this.walkToNpc(npcId),
      projectToScreen: (wx, wy, wz) => this.projectWorldPoint(wx, wy, wz),
    };

    // Expose deterministic exploration test hooks for automated verification (non-invasive, no UI)
    (window as unknown as { __valdrisDebug?: unknown }).__valdrisDebug = {
      teleportToPoint: (x: number, z: number, label = 'Exploración') =>
        this.teleportPlayerToPoint(x, z, label),
      triggerJump: () => this.executeJump(),
      triggerBasicAttack: () => this.executeBasicAttack(),
      getExplorationState: () => ({
        x: Number(this.playerX.toFixed(2)),
        y: Number(this.playerPosY.toFixed(2)),
        z: Number(this.playerZ.toFixed(2)),
        vy: Number(this.playerVelY.toFixed(2)),
        grounded: this.explorationBody.grounded,
        onClimbableId: this.explorationBody.onClimbableId,
        inWater: this.explorationBody.inWater,
        isSwimming: this.explorationBody.isSwimming,
        isSliding: this.explorationBody.isSliding,
        slopeDeg: Number(this.explorationBody.slopeDeg.toFixed(1)),
        indoorZone: this.playerIndoorZone,
        intactDestructibles: this.worldHandles.destructibles.filter((d) => d.intact).length,
      }),
    };

    // React to Store Changes (Class appearance, Equipment visuals, Preview Wings, Graphics Quality, DRS, Battery Saver)
    this.unsubscribeStore = useGameStore.subscribe((state, prev) => {
      if (
        state.classId !== prev.classId ||
        state.previewClassId !== prev.previewClassId ||
        state.appearance !== prev.appearance ||
        state.screen !== prev.screen
      ) {
        const displayClass =
          state.screen === 'character_creation' ? state.previewClassId : state.classId;
        this.heroRig.applyClassAppearance(displayClass, state.appearance);
      }
      if (
        state.equipment !== prev.equipment ||
        state.previewWingsOnCreate !== prev.previewWingsOnCreate ||
        state.screen !== prev.screen
      ) {
        const previewWings = state.screen === 'character_creation' && state.previewWingsOnCreate;
        this.heroRig.applyEquipmentVisuals(state.equipment, previewWings);
      }
      if (
        state.graphicsQuality !== prev.graphicsQuality ||
        state.dynamicResolutionEnabled !== prev.dynamicResolutionEnabled ||
        state.batterySaverMode !== prev.batterySaverMode
      ) {
        this.applyGraphicsQuality(state.graphicsQuality);
      }
      if (state.level > this.lastKnownLevel) {
        this.lastKnownLevel = state.level;
        this.vfx.showLevelUpPillar(this.playerX, this.playerZ);
        soundEngine.playLevelUp(state.muted);
      }
      if (
        (prev.screen !== 'playing' && state.screen === 'playing') ||
        Math.hypot(state.playerPos.x - this.playerX, state.playerPos.z - this.playerZ) > 5.0
      ) {
        // Sync position and snap follow camera immediately if loaded from save or entering gameplay
        if (state.screen === 'playing' && prev.screen !== 'playing') {
          this.playerX = state.playerPos.x;
          this.playerZ = state.playerPos.z;
          const startSupport = sampleWorldSupportHeight(this.playerX, this.playerZ, 12);
          this.playerPosY = startSupport.supportY;
          this.playerVelY = 0;
          this.syncExplorationBodyFromPlayer(startSupport.onClimbableId, startSupport.indoorZone);
          this.camLookX = this.playerX;
          this.camLookY = this.playerPosY;
          this.camLookZ = this.playerZ;
          this.camLeadX = 0;
          this.camLeadZ = 0;
          this.currentZoom = state.cameraZoom;
          this.camera.zoom = this.currentZoom;
          this.camera.updateProjectionMatrix();
          this.camera.position.set(this.camLookX + 19, this.camLookY + 22.5, this.camLookZ + 19);
          this.camera.lookAt(this.camLookX, this.camLookY + 1.0, this.camLookZ);
          this.camera.updateMatrixWorld();
          this.renderCurrentFrame();
          this.moveTarget = null;
          this.keysPressed.clear();
        }
      }
    });

    // Event Listeners
    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Position camera and render initial frame immediately so first paint is never blank
    if (storeState.screen === 'playing') {
      this.camLookX = this.playerX;
      this.camLookY = this.playerPosY;
      this.camLookZ = this.playerZ;
      this.currentZoom = storeState.cameraZoom;
      this.camera.zoom = this.currentZoom;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(this.camLookX + 19, this.camLookY + 22.5, this.camLookZ + 19);
      this.camera.lookAt(this.camLookX, this.camLookY + 1.0, this.camLookZ);
    } else {
      const startAngle = 0.72;
      const focusZ = -1.0;
      const radius = 23;
      this.currentZoom = 0.98;
      this.camera.zoom = this.currentZoom;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(
        Math.cos(startAngle) * radius,
        20,
        focusZ + Math.sin(startAngle) * radius,
      );
      this.camera.lookAt(0, 1.2, focusZ);
    }
    this.renderCurrentFrame();

    // Start loop
    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private spawnMonsterEntity(cfg: {
    id: string;
    type: MonsterTypeId;
    regionId: RegionId;
    tier: EnemyDifficultyTier;
    packId: string | null;
    homeX: number;
    homeZ: number;
    patrolRadius: number;
    isSummoned?: boolean;
    eventId?: string;
  }): MonsterEntity {
    const arch = MONSTER_ARCHETYPES[cfg.type];
    const tierMod = DIFFICULTY_TIER_MODIFIERS[cfg.tier];
    const maxHp = Math.round(arch.maxHp * tierMod.hpMult);
    const attack = Math.round(arch.attack * tierMod.attackMult);
    const defense = Math.round(arch.defense * tierMod.defenseMult);
    const expReward = Math.round(arch.expReward * tierMod.expMult);
    const goldMin = Math.round(arch.goldMin * tierMod.goldMult);
    const goldMax = Math.round(arch.goldMax * tierMod.goldMult);
    const displayName =
      cfg.tier === 'elite'
        ? `${arch.name} Élite`
        : cfg.tier === 'champion'
          ? `Campeón ${arch.name}`
          : arch.name;

    const spawnGroundY = getWalkableGroundHeight(cfg.homeX, cfg.homeZ);
    const rig = buildMonsterRig(cfg.id, cfg.type, this.textures.contactShadowTex, cfg.tier);
    rig.root.position.set(cfg.homeX, spawnGroundY, cfg.homeZ);
    rig.root.scale.setScalar(arch.scale * tierMod.scaleMult);
    rig.setShadowEnabled(!this.isSoftwareGl && this.activeProfile.shadowsEnabled);
    this.scene.add(rig.root);
    this.interactables.push(rig.hitProxy);

    const brain = createEnemyBrain({
      entityId: cfg.id,
      species: cfg.type,
      tier: cfg.tier,
      packId: cfg.packId,
      aggroRadius: arch.aggroRadius,
      attackRange: arch.attackRange,
      leashRadius: arch.leashRadius,
      isBoss: Boolean(arch.isBoss),
    });

    const entity: MonsterEntity = {
      id: cfg.id,
      type: cfg.type,
      regionId: cfg.regionId,
      tier: cfg.tier,
      packId: cfg.packId,
      brain,
      name: displayName,
      level: arch.level + (cfg.tier === 'champion' ? 2 : cfg.tier === 'elite' ? 1 : 0),
      attack,
      defense,
      expReward,
      goldMin,
      goldMax,
      homeX: cfg.homeX,
      homeZ: cfg.homeZ,
      patrolRadius: cfg.patrolRadius,
      patrolTargetX: cfg.homeX,
      patrolTargetZ: cfg.homeZ,
      patrolWait: 1 + (brain.personality.seed % 25) * 0.08,
      x: cfg.homeX,
      z: cfg.homeZ,
      facingAngle: ((brain.personality.seed % 360) * Math.PI) / 180,
      hp: maxHp,
      maxHp,
      alive: true,
      aiState: 'idle',
      attackCooldown: 0.4,
      telegraphTimer: 0,
      telegraphDurationActive: arch.telegraphDuration,
      telegraphAoeRadius: arch.attackRange + 0.85,
      telegraphStunDuration: 0,
      attackDamageMult: 1.0,
      chargeTarget: null,
      moveOrder: null,
      attackAnimTimer: 0,
      dyingTimer: 0,
      respawnTimer: 0,
      hitFlashTimer: 0,
      staggerTimer: 0,
      knockbackVelX: 0,
      knockbackVelZ: 0,
      y: spawnGroundY,
      vy: 0,
      massKg: arch.isBoss ? 520 : cfg.type === 'golem' ? 320 : cfg.type === 'orc' ? 145 : cfg.type === 'goblin' ? 52 : 82,
      hitReactionTimer: 0,
      hitReactionType: 'none',
      lastMoveSpeedRatio: 0,
      flankDir: brain.flankSide,
      isSummoned: cfg.isSummoned,
      eventId: cfg.eventId,
      rig,
    };
    this.monsters.push(entity);
    return entity;
  }

  private removeTemporaryMonster(mob: MonsterEntity): void {
    this.scene.remove(mob.rig.root);
    const hitIdx = this.interactables.indexOf(mob.rig.hitProxy);
    if (hitIdx >= 0) this.interactables.splice(hitIdx, 1);
    mob.rig.dispose?.();
    const idx = this.monsters.indexOf(mob);
    if (idx >= 0) this.monsters.splice(idx, 1);
  }

  private renderCurrentFrame(): void {
    if (this.useComposer && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private shouldUseBloom(profile: GraphicsProfileConfig): boolean {
    if (this.isSoftwareGl || !profile.bloomEnabled) return false;
    if (this.deviceCaps.isMobile && !profile.allowMobileBloom) return false;
    return true;
  }

  private syncBloomComposerState(width: number, height: number): void {
    const wantBloom = this.shouldUseBloom(this.activeProfile);
    if (!wantBloom) {
      this.useComposer = false;
      if (this.composer) {
        this.composer.dispose();
        this.composer = null;
        this.bloomPass = null;
      }
      return;
    }
    if (!this.composer) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, width), Math.max(1, height)),
        this.activeProfile.id === 'ultra' ? 0.52 : 0.4,
        0.35,
        0.86,
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    } else if (this.bloomPass) {
      this.bloomPass.strength = this.activeProfile.id === 'ultra' ? 0.52 : 0.4;
    }
    this.composer.setPixelRatio(this.effectiveDpr);
    this.composer.setSize(Math.max(1, width), Math.max(1, height));
    this.useComposer = true;
  }

  private computeEffectiveDpr(): number {
    if (this.isSoftwareGl) return 1;
    const nativeDpr = window.devicePixelRatio || 1;
    const capped = Math.min(nativeDpr, this.activeProfile.maxDpr);
    const drsScale = useGameStore.getState().dynamicResolutionEnabled
      ? this.drsController.getScale()
      : this.activeProfile.maxRenderScale;
    return Math.max(0.55, Math.min(2.0, Number((capped * drsScale).toFixed(2))));
  }

  private applyEffectivePixelRatio(): void {
    const nextDpr = this.computeEffectiveDpr();
    if (Math.abs(nextDpr - this.effectiveDpr) >= 0.02) {
      this.effectiveDpr = nextDpr;
      this.renderer.setPixelRatio(this.effectiveDpr);
      const width = Math.max(1, this.container.clientWidth);
      const height = Math.max(1, this.container.clientHeight);
      this.renderer.setSize(width, height, false);
      if (this.composer) {
        this.composer.setPixelRatio(this.effectiveDpr);
        this.composer.setSize(width, height);
      }
    }
  }

  private applyGraphicsQuality(q: GraphicsQuality): void {
    const state = useGameStore.getState();
    const profile = GRAPHICS_PROFILES[q];
    this.activeProfile = profile;

    this.drsController.configure({
      initialScale: profile.initialRenderScale,
      minScale: profile.minRenderScale,
      maxScale: profile.maxRenderScale,
      targetFps: state.batterySaverMode ? 30 : profile.targetFps,
      enabled: state.dynamicResolutionEnabled && !this.isSoftwareGl,
    });

    // World, VFX, Texture Anisotropy, Fog & Draw Distance budgets apply on ALL renderers
    this.worldHandles.applyQualityProfile(profile);
    this.vfx.setQualityConfig({
      particleMultiplier: profile.particleMultiplier,
      maxActiveParticles: profile.maxActiveParticles,
      allowSecondaryVfx: profile.allowSecondaryVfx,
    });
    this.textures.setAnisotropyCap(profile.anisotropyCap);
    setGlbAnisotropyCap(profile.anisotropyCap);
    this.fogRef.density = profile.fogDensity;
    this.camera.far = profile.drawDistance;
    this.camera.updateProjectionMatrix();

    if (this.isSoftwareGl) {
      this.effectiveDpr = 1;
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.keyLight.castShadow = false;
      this.useComposer = false;
      return;
    }

    this.applyEffectivePixelRatio();

    const wantShadows = profile.shadowsEnabled;
    this.renderer.shadowMap.enabled = wantShadows;
    this.keyLight.castShadow = wantShadows;
    if (wantShadows && this.activeShadowMapSize !== profile.shadowMapSize) {
      this.activeShadowMapSize = profile.shadowMapSize;
      if (this.keyLight.shadow.map) {
        this.keyLight.shadow.map.dispose();
        this.keyLight.shadow.map = null;
      }
      this.keyLight.shadow.mapSize.set(this.activeShadowMapSize, this.activeShadowMapSize);
    }
    const d = profile.shadowFrustumHalf;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.camera.updateProjectionMatrix();

    for (const mob of this.monsters) {
      mob.rig.setShadowEnabled(wantShadows);
    }

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.syncBloomComposerState(width, height);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const aspect = width / height;
    this.camera.left = (-this.frustumSize * aspect) / 2;
    this.camera.right = (this.frustumSize * aspect) / 2;
    this.camera.top = this.frustumSize / 2;
    this.camera.bottom = -this.frustumSize / 2;
    this.camera.updateProjectionMatrix();
    this.effectiveDpr = this.computeEffectiveDpr();
    this.renderer.setPixelRatio(this.effectiveDpr);
    this.renderer.setSize(width, height, false);
    if (this.composer) {
      this.composer.setPixelRatio(this.effectiveDpr);
      this.composer.setSize(width, height);
    }
  }

  private onPointerMove = (e: PointerEvent) => {
    // Desktop right-click drag rotates isometric camera smoothly
    if (e.pointerType === 'mouse' && this.rightMouseRotate.active) {
      const dx = e.clientX - this.rightMouseRotate.lastX;
      this.rightMouseRotate.lastX = e.clientX;
      if (Math.abs(dx) > 0.5) {
        useGameStore.getState().adjustCameraYaw(dx * 0.0065);
      }
      return;
    }

    if (e.pointerType !== 'touch' || !this.activeTouchPointers.has(e.pointerId)) return;
    this.activeTouchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Cancel pending single tap if finger dragged noticeably
    if (this.pendingTouchTap && this.pendingTouchTap.pointerId === e.pointerId) {
      if (Math.hypot(e.clientX - this.pendingTouchTap.x, e.clientY - this.pendingTouchTap.y) > 14) {
        this.pendingTouchTap.moved = true;
      }
    }

    if (this.activeTouchPointers.size === 2) {
      const entries = Array.from(this.activeTouchPointers.entries());
      const [idA, currA] = entries[0];
      const [idB, currB] = entries[1];
      if (this.prevTouchPair && this.prevTouchPair.idA === idA && this.prevTouchPair.idB === idB) {
        const state = useGameStore.getState();
        const gesture = computePinchGesture(this.prevTouchPair.a, this.prevTouchPair.b, currA, currB, {
          allowRotation: state.touchRotateEnabled,
        });
        if (gesture.isZooming) {
          this.pinchActive = true;
          state.adjustZoom(gesture.zoomDelta);
        }
        if (gesture.isRotating && state.touchRotateEnabled) {
          this.pinchActive = true;
          state.adjustCameraYaw(gesture.rotationDeltaRad * 0.85);
        }
      }
      this.prevTouchPair = {
        idA,
        idB,
        a: { x: currA.x, y: currA.y },
        b: { x: currB.x, y: currB.y },
      };
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') {
      if (e.button === 2) {
        this.rightMouseRotate.active = false;
      }
      return;
    }
    if (e.pointerType !== 'touch') return;

    const completedTap =
      this.pendingTouchTap &&
      this.pendingTouchTap.pointerId === e.pointerId &&
      !this.pendingTouchTap.moved &&
      !this.pinchActive;

    this.activeTouchPointers.delete(e.pointerId);
    if (this.pendingTouchTap?.pointerId === e.pointerId) {
      this.pendingTouchTap = null;
    }

    if (this.activeTouchPointers.size < 2) {
      this.prevTouchPair = null;
    }

    if (completedTap) {
      this.handleWorldTapOrClick(e.clientX, e.clientY);
    }

    if (this.activeTouchPointers.size === 0) {
      this.pinchActive = false;
    }
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onPointerDown = (e: PointerEvent) => {
    // Only process events targeting the WebGL canvas directly (never HUD/touch controls)
    if (e.target !== this.renderer.domElement) return;

    if (e.pointerType === 'mouse' && e.button === 2) {
      const state = useGameStore.getState();
      if (state.screen === 'playing' && !state.activeNpcId && state.activePanel === 'none') {
        this.rightMouseRotate = { active: true, lastX: e.clientX };
      }
      return;
    }

    if (e.pointerType === 'touch') {
      this.activeTouchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activeTouchPointers.size >= 2) {
        // Two-finger pinch/rotate gesture started: immediately cancel any pending tap-to-move
        this.pinchActive = true;
        this.pendingTouchTap = null;
        const entries = Array.from(this.activeTouchPointers.entries());
        this.prevTouchPair = {
          idA: entries[0][0],
          idB: entries[1][0],
          a: { ...entries[0][1] },
          b: { ...entries[1][1] },
        };
        return;
      }
      if (!this.pinchActive) {
        // Defer single-finger ground tap until pointerup so placing a 2nd finger never triggers walking
        this.pendingTouchTap = {
          pointerId: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          moved: false,
        };
      }
      return;
    }

    if (e.button !== 0) return;
    this.handleWorldTapOrClick(e.clientX, e.clientY);
  };

  private handleWorldTapOrClick(clientX: number, clientY: number): void {
    const state = useGameStore.getState();
    if (state.screen !== 'playing' || state.activeNpcId || state.activePanel !== 'none') return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(_ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactables, false);

    if (hits.length > 0) {
      const data = hits[0].object.userData;
      if (data.entityKind === 'monster') {
        const mob = this.monsters.find((m) => m.id === data.monsterId);
        if (mob && mob.alive) {
          useGameStore.getState().setSelectedMonsterId(mob.id);
          this.pendingNpcId = null;
          this.pendingCollectibleId = null;
          this.pendingPortalId = null;
          this.pendingChestId = null;
          // If already in range, attack immediately; otherwise walk toward target and auto-attack
          if (isWithinAttackRange(this.playerX, this.playerZ, mob.x, mob.z, state.derived.attackRange)) {
            this.moveTarget = null;
            this.autoAttackSelected = true;
            this.executeBasicAttack();
          } else {
            this.moveTarget = { x: mob.x, z: mob.z };
            this.autoAttackSelected = true;
          }
          return;
        }
      } else if (data.entityKind === 'npc') {
        this.walkToNpc(data.npcId);
        return;
      } else if (data.entityKind === 'portal') {
        const portal = WORLD_PORTALS.find((p) => p.id === data.portalId);
        if (portal) {
          this.pendingPortalId = portal.id;
          this.pendingNpcId = null;
          this.pendingCollectibleId = null;
          this.pendingChestId = null;
          this.autoAttackSelected = false;
          this.moveTarget = { x: portal.position.x, z: portal.position.z };
          this.vfx.showClickMarker(portal.position.x, portal.position.z);
          return;
        }
      } else if (data.entityKind === 'collectible') {
        const node = this.worldHandles.collectibles.find((c) => c.id === data.collectibleId);
        if (node && node.available) {
          this.pendingCollectibleId = node.id;
          this.pendingNpcId = null;
          this.pendingPortalId = null;
          this.pendingChestId = null;
          this.autoAttackSelected = false;
          this.moveTarget = { x: node.x, z: node.z };
          this.vfx.showClickMarker(node.x, node.z);
          return;
        }
      } else if (data.entityKind === 'chest') {
        const chest = this.worldHandles.chests.find((ch) => ch.id === data.chestId);
        if (chest && !chest.opened) {
          this.pendingChestId = chest.id;
          this.pendingNpcId = null;
          this.pendingCollectibleId = null;
          this.pendingPortalId = null;
          this.autoAttackSelected = false;
          this.moveTarget = { x: chest.x, z: chest.z };
          this.vfx.showClickMarker(chest.x, chest.z);
          return;
        }
      }
    }

    // Ground click-to-move aligned to player's current 3D terrain elevation
    _groundPlane.constant = -this.playerPosY;
    if (this.raycaster.ray.intersectPlane(_groundPlane, _rayHit)) {
      const resolved = resolveWorldPosition(_rayHit.x, _rayHit.z, 0.7);
      this.moveTarget = { x: resolved.x, z: resolved.z };
      this.pendingNpcId = null;
      this.pendingCollectibleId = null;
      this.pendingPortalId = null;
      this.pendingChestId = null;
      this.autoAttackSelected = false;
      if (state.autoCombatEnabled) state.setAutoCombat(false);
      this.vfx.showClickMarker(resolved.x, resolved.z);
    }
  }

  private onWheel = (e: WheelEvent) => {
    const state = useGameStore.getState();
    if (state.screen !== 'playing' || state.activePanel !== 'none' || state.activeNpcId) return;
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.12 : 0.12;
    state.adjustZoom(delta);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const targetTag = (e.target as HTMLElement | null)?.tagName;
    if (targetTag === 'INPUT' || targetTag === 'TEXTAREA') return;

    const state = useGameStore.getState();

    // Title screen Enter/Space handshake
    if (state.screen === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
      e.preventDefault();
      if (state.hasSavedCharacter) {
        state.loadSavedCharacter();
      } else {
        state.setScreen('character_creation');
      }
      return;
    }

    if (e.code === 'Escape') {
      if (state.activeNpcId) {
        state.closeNpcDialog();
      } else if (state.activePanel !== 'none') {
        state.setActivePanel('none');
      } else if (state.screen === 'playing') {
        state.setScreen('paused');
      } else if (state.screen === 'paused') {
        state.setScreen('playing');
      }
      return;
    }

    if (e.code === 'KeyP' && (state.screen === 'playing' || state.screen === 'paused')) {
      state.setScreen(state.screen === 'playing' ? 'paused' : 'playing');
      return;
    }

    if (state.screen !== 'playing') return;

    // UI hotkeys
    if (e.code === 'KeyI') {
      state.setActivePanel('inventory');
      return;
    }
    if (e.code === 'KeyC') {
      state.setActivePanel('character');
      return;
    }
    if (e.code === 'KeyK') {
      state.setActivePanel('skills');
      return;
    }
    if (e.code === 'KeyL') {
      state.setActivePanel('quests');
      return;
    }
    if (e.code === 'KeyB') {
      state.setActivePanel('world_map');
      return;
    }
    if (e.code === 'KeyM') {
      state.toggleMute();
      return;
    }
    if (e.code === 'Home') {
      state.resetCamera();
      return;
    }
    if (e.code === 'KeyH') {
      state.toggleHudHidden();
      return;
    }

    if (state.activeNpcId || state.activePanel !== 'none') return;

    // Movement keys
    if (
      e.code === 'KeyW' ||
      e.code === 'KeyA' ||
      e.code === 'KeyS' ||
      e.code === 'KeyD' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      this.keysPressed.add(e.code);
      this.moveTarget = null;
      this.autoAttackSelected = false;
      if (state.autoCombatEnabled) state.setAutoCombat(false);
      return;
    }

    // Combat, Dodge, Block/Parry, Mount, Auto-Combat & Potions hotkeys (dynamic per active class)
    const activeSkills = getSkillsForClass(state.classId);
    if (e.code === 'Space') {
      e.preventDefault();
      this.executeBasicAttack();
    } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      e.preventDefault();
      this.executeDodge();
    } else if (e.code === 'KeyG' || e.code === 'KeyV') {
      this.executeBlock();
    } else if (e.code === 'KeyJ' || e.code === 'KeyX') {
      e.preventDefault();
      this.executeJump();
    } else if (e.code === 'Digit1' && activeSkills[0]) {
      this.executeSkill(activeSkills[0].id);
    } else if (e.code === 'Digit2' && activeSkills[1]) {
      this.executeSkill(activeSkills[1].id);
    } else if (e.code === 'Digit3' && activeSkills[2]) {
      this.executeSkill(activeSkills[2].id);
    } else if (e.code === 'Digit4' && activeSkills[3]) {
      this.executeSkill(activeSkills[3].id);
    } else if (e.code === 'KeyR') {
      state.toggleMount();
    } else if (e.code === 'KeyF') {
      state.toggleAutoCombat();
    } else if (e.code === 'KeyQ') {
      if (state.useQuickPotion('hp')) soundEngine.playPotion(state.muted);
    } else if (e.code === 'KeyE') {
      if (state.useQuickPotion('mp')) soundEngine.playPotion(state.muted);
    } else if (e.code === 'Tab') {
      e.preventDefault();
      this.selectNearestMonsterInRange(18);
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keysPressed.delete(e.code);
  };

  private onBlur = () => {
    this.keysPressed.clear();
    this.joystickX = 0;
    this.joystickY = 0;
    this.activeTouchPointers.clear();
    this.prevTouchPair = null;
    this.pendingTouchTap = null;
    this.pinchActive = false;
    this.rightMouseRotate.active = false;
  };

  private onVisibilityChange = () => {
    if (document.hidden) {
      this.pauseRenderLoopForBackground();
    } else {
      this.resumeRenderLoopFromBackground();
    }
  };

  private pauseRenderLoopForBackground = () => {
    this.onBlur();
    if (this.isBackgroundPaused) return;
    this.isBackgroundPaused = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
  };

  private resumeRenderLoopFromBackground = () => {
    if (!this.isBackgroundPaused || this.disposed) return;
    this.isBackgroundPaused = false;
    this.lastTimestamp = performance.now();
    this.lastRenderTimeMs = this.lastTimestamp;
    this.scheduleNextFrame();
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
  };

  private onContextRestored = () => {
    if (!this.disposed && !this.isBackgroundPaused) {
      this.lastTimestamp = performance.now();
      this.scheduleNextFrame();
    }
  };

  private bindEvents(): void {
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove, { passive: true });
    canvas.addEventListener('pointerup', this.onPointerUp, { passive: true });
    canvas.addEventListener('pointercancel', this.onPointerUp, { passive: true });
    canvas.addEventListener('contextmenu', this.onContextMenu);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('pagehide', this.pauseRenderLoopForBackground);
    window.addEventListener('pageshow', this.resumeRenderLoopFromBackground);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    // Capacitor / Cordova Android lifecycle events
    document.addEventListener('pause', this.pauseRenderLoopForBackground);
    document.addEventListener('resume', this.resumeRenderLoopFromBackground);
  }

  private interactWithNearestContext(): void {
    // 1. Check nearby NPC within 7m
    let bestNpcId: string | null = null;
    let bestNpcDist = 7.5;
    for (const npc of WORLD_NPCS) {
      const d = Math.hypot(npc.position.x - this.playerX, npc.position.z - this.playerZ);
      if (d < bestNpcDist) {
        bestNpcDist = d;
        bestNpcId = npc.id;
      }
    }
    if (bestNpcId) {
      this.walkToNpc(bestNpcId);
      return;
    }

    // 2. Check nearby unopened hidden treasure chest within 7.5m
    for (const ch of this.worldHandles.chests) {
      if (ch.opened) continue;
      const d = Math.hypot(ch.x - this.playerX, ch.z - this.playerZ);
      if (d < 7.5) {
        this.pendingChestId = ch.id;
        this.pendingNpcId = null;
        this.pendingCollectibleId = null;
        this.pendingPortalId = null;
        this.autoAttackSelected = false;
        this.moveTarget = { x: ch.x, z: ch.z };
        this.vfx.showClickMarker(ch.x, ch.z);
        return;
      }
    }

    // 3. Check nearby available collectible within 7.5m
    for (const node of this.worldHandles.collectibles) {
      if (!node.available) continue;
      const d = Math.hypot(node.x - this.playerX, node.z - this.playerZ);
      if (d < 7.5) {
        this.pendingCollectibleId = node.id;
        this.pendingNpcId = null;
        this.pendingPortalId = null;
        this.pendingChestId = null;
        this.autoAttackSelected = false;
        this.moveTarget = { x: node.x, z: node.z };
        this.vfx.showClickMarker(node.x, node.z);
        return;
      }
    }

    // 4. Check nearby portal within 7.5m
    for (const portal of WORLD_PORTALS) {
      const d = Math.hypot(portal.position.x - this.playerX, portal.position.z - this.playerZ);
      if (d < 7.5) {
        this.pendingPortalId = portal.id;
        this.pendingNpcId = null;
        this.pendingCollectibleId = null;
        this.pendingChestId = null;
        this.autoAttackSelected = false;
        this.moveTarget = { x: portal.position.x, z: portal.position.z };
        this.vfx.showClickMarker(portal.position.x, portal.position.z);
        return;
      }
    }

    // 5. Fallback: lock onto nearest monster
    this.selectNearestMonsterInRange(18);
  }

  private walkToNpc(npcId: string): void {
    const npc = WORLD_NPCS.find((n) => n.id === npcId);
    if (!npc) return;
    const dist = Math.hypot(npc.position.x - this.playerX, npc.position.z - this.playerZ);
    if (dist <= 4.2) {
      useGameStore.getState().openNpcDialog(npcId);
      this.moveTarget = null;
      this.pendingNpcId = null;
    } else {
      this.pendingNpcId = npcId;
      this.pendingCollectibleId = null;
      this.pendingPortalId = null;
      this.pendingChestId = null;
      this.autoAttackSelected = false;
      this.moveTarget = { x: npc.position.x, z: npc.position.z };
      this.vfx.showClickMarker(npc.position.x, npc.position.z);
    }
  }

  private teleportPlayerToZone(zone: ZoneId): void {
    const meta = WORLD_ZONES[zone] ?? WORLD_ZONES.valdris_city;
    this.teleportPlayerToPoint(
      meta.waypoint.x,
      meta.waypoint.z,
      `Has viajado a ${meta.name} (${meta.levelRange}).`,
    );
  }

  private syncExplorationBodyFromPlayer(
    onClimbableId: string | null = null,
    indoorZone: IndoorZoneId = 'none',
  ): void {
    const water = sampleWaterState(this.playerX, this.playerZ, this.playerPosY);
    this.explorationBody.x = this.playerX;
    this.explorationBody.y = this.playerPosY;
    this.explorationBody.z = this.playerZ;
    this.explorationBody.vx = 0;
    this.explorationBody.vy = 0;
    this.explorationBody.vz = 0;
    this.explorationBody.grounded = true;
    this.explorationBody.coyoteTimer = 0.12;
    this.explorationBody.jumpBufferTimer = 0;
    this.explorationBody.fallStartY = this.playerPosY;
    this.explorationBody.onClimbableId = onClimbableId;
    this.explorationBody.inWater = water.inWater;
    this.explorationBody.isSwimming = water.isSwimming;
    this.explorationBody.isSliding = false;
    this.playerIndoorZone = indoorZone;
    this.worldHandles.setIndoorZone(indoorZone);
  }

  private executeJump(): void {
    const state = useGameStore.getState();
    if (state.screen !== 'playing' || state.playerStunTimer > 0.05) return;
    if (this.dodgeTimer > 0.04) return;
    this.pendingJumpRequest = true;
  }

  private checkDestructibleHits(originX: number, originZ: number, radius: number): number {
    let smashed = 0;
    const state = useGameStore.getState();
    for (let i = 0; i < this.worldHandles.destructibles.length; i++) {
      const prop = this.worldHandles.destructibles[i];
      if (!prop.intact) continue;
      const dist = Math.hypot(prop.x - originX, prop.z - originZ);
      if (dist <= radius + prop.radius) {
        prop.intact = false;
        prop.respawnTimer = 45;
        prop.mesh.visible = false;
        smashed += 1;

        this.vfx.spawnDebrisBurst(prop.x, prop.y + 0.45, prop.z, 0x92400e, 10, 4.2);
        this.vfx.spawnBurst(prop.x, prop.y + 0.5, prop.z, 0xfbbf24, 6, 2.8);
        soundEngine.playLandingImpact(prop.regionId, 7.5, prop.x, prop.z);
        state.grantRewards({ gold: prop.goldReward, exp: 4 });
        state.pushFloatingDamage({
          x: prop.x,
          y: prop.y + 1.25,
          z: prop.z,
          text: `+${prop.goldReward} Oro`,
          tone: 'crit',
        });
      }
    }
    return smashed;
  }

  private teleportPlayerToPoint(x: number, z: number, label: string): void {
    const resolved = resolveWorldPosition(x, z, 0.7);
    const destSupport = sampleWorldSupportHeight(resolved.x, resolved.z, 12);
    const destGroundY = destSupport.supportY;
    this.playerX = resolved.x;
    this.playerZ = resolved.z;
    this.playerPosY = destGroundY;
    this.playerVelY = 0;
    this.syncExplorationBodyFromPlayer(destSupport.onClimbableId, destSupport.indoorZone);
    this.camLookX = resolved.x;
    this.camLookY = destGroundY;
    this.camLookZ = resolved.z;
    this.camLeadX = 0;
    this.camLeadZ = 0;
    this.moveTarget = null;
    this.pendingPortalId = null;
    this.pendingNpcId = null;
    this.pendingChestId = null;
    this.autoAttackSelected = false;

    const destZone = getZoneAtPosition(resolved.x, resolved.z);
    const streamed = this.worldHandles.updateStreaming(resolved.x, resolved.z, destZone.id);
    if (destZone.id !== this.lastKnownRegion) {
      this.lastKnownRegion = destZone.id;
      this.activeWeather = destZone.atmosphere.defaultWeather;
      this.worldHandles.setWeather(this.activeWeather);
      useGameStore.getState().discoverRegion(destZone.id);
    }
    useGameStore.getState().setEnvironmentState(this.activeWeather, this.timeOfDayHours, streamed);

    this.vfx.spawnRing(resolved.x, resolved.z, 0x38bdf8, 4.0, 0.6);
    this.vfx.spawnBurst(resolved.x, 1.0, resolved.z, 0x38bdf8, 18, 4.2);
    soundEngine.playPickup(useGameStore.getState().muted);
    useGameStore.getState().pushToast(label, 'info');
    useGameStore.getState().pushCombatLog(label, 'info');
  }

  private selectNearestMonsterInRange(maxRadius: number): MonsterEntity | null {
    let best: MonsterEntity | null = null;
    let bestDistSq = maxRadius * maxRadius;
    for (const m of this.monsters) {
      if (!m.alive) continue;
      const dSq = (m.x - this.playerX) ** 2 + (m.z - this.playerZ) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = m;
      }
    }
    useGameStore.getState().setSelectedMonsterId(best ? best.id : null);
    return best;
  }

  private getSelectedOrNearestMonster(autoSelectRadius: number): MonsterEntity | null {
    const selId = useGameStore.getState().selectedMonsterId;
    if (selId) {
      const found = this.monsters.find((m) => m.id === selId && m.alive);
      if (found) return found;
    }
    return this.selectNearestMonsterInRange(autoSelectRadius);
  }

  private nextActionId(prefix: string): string {
    this.actionSerial += 1;
    return `${prefix}_${this.actionSerial}`;
  }

  private resolveIncomingPlayerHit(params: {
    rawAttack: number;
    attackerSpecies: MonsterTypeId;
    attackerName: string;
    attackerX: number;
    attackerZ: number;
    critChance: number;
    stunDuration?: number;
    sourceLabel?: string;
  }): number {
    const state = useGameStore.getState();
    const actionId = this.nextActionId('mob_hit');

    if (this.dodgeInvulnTimer > 0.01) {
      combatEventBus.emit(
        {
          type: 'player_damaged',
          actionId,
          attackerSpecies: params.attackerSpecies,
          attackerName: params.attackerName,
          damage: 0,
          blocked: false,
          parried: false,
          dodged: true,
          x: this.playerX,
          z: this.playerZ,
        },
        actionId,
      );
      state.pushFloatingDamage({
        x: this.playerX,
        y: 2.3,
        z: this.playerZ,
        text: '¡ESQUIVA!',
        tone: 'dodge',
      });
      return 0;
    }

    const roll = calculateDamage({
      attackerAttack: params.rawAttack,
      defenderDefense: state.derived.defense,
      critChance: params.critChance,
    });

    const isBlocking = state.isBlocking || this.blockHoldTimer > 0.02;
    const isParry = isBlocking && state.parryWindowRemaining > 0.01;
    let finalDamage = roll.damage;

    if (isParry) {
      finalDamage = Math.max(0, Math.round(roll.damage * 0.08));
      state.setDefensiveState({ counterReadyRemaining: 2.6 });
      state.healPlayer(0, 8);
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.05);
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.24);
      state.pushFloatingDamage({
        x: this.playerX,
        y: 2.45,
        z: this.playerZ,
        text: '¡PARRY! CONTRA LISTO',
        tone: 'block',
      });
      state.pushToast('¡Parada perfecta! Tu siguiente golpe es un Contraataque.', 'gold');
      state.pushCombatLog(`¡Parada perfecta ante ${params.attackerName}! Contraataque disponible.`, 'gold');
    } else if (isBlocking) {
      finalDamage = Math.max(1, Math.round(roll.damage * 0.35));
      state.pushFloatingDamage({
        x: this.playerX,
        y: 2.3,
        z: this.playerZ,
        text: `BLOQUEO -${finalDamage}`,
        tone: 'block',
      });
    } else {
      this.playerHurtFlash = 0.16;
      this.playerRecoverTimer = 0.14;
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.24);
      if (!this.combatTimeline.spec) {
        this.heroRig.triggerCombatClip('hit', 0.34, false);
      }
      const dx = this.playerX - params.attackerX;
      const dz = this.playerZ - params.attackerZ;
      const d = Math.hypot(dx, dz) || 1;
      const playerBody: KinematicBody3D = {
        x: this.playerX,
        y: this.playerPosY,
        z: this.playerZ,
        vx: this.playerKnockbackVelX,
        vy: this.playerVelY,
        vz: this.playerKnockbackVelZ,
        massKg: 82,
        grounded: this.playerPosY <= getWalkableGroundHeight(this.playerX, this.playerZ) + 0.04,
      };
      const launchNs = params.stunDuration && params.stunDuration > 0.2 ? 320 : 0;
      applyImpactImpulse(playerBody, dx / d, dz / d, 250, launchNs);
      this.playerKnockbackVelX = playerBody.vx;
      this.playerKnockbackVelZ = playerBody.vz;
      this.playerVelY = playerBody.vy;
      state.pushFloatingDamage({
        x: this.playerX,
        y: 2.3,
        z: this.playerZ,
        text: `-${finalDamage}`,
        tone: 'player_hurt',
        isPlayerHurt: true,
      });
    }

    if (finalDamage > 0) {
      state.damagePlayer(finalDamage);
      if (params.stunDuration && params.stunDuration > 0 && !isParry) {
        state.applyPlayerDebuff(0, isBlocking ? params.stunDuration * 0.4 : params.stunDuration);
        state.pushToast(`¡Aturdido por ${params.attackerName}!`, 'warning');
      }
      if (!isParry) {
        const prefix = params.sourceLabel ? `${params.sourceLabel} de ` : '';
        state.pushCombatLog(
          `${prefix}${params.attackerName}: ${isBlocking ? 'bloqueado (-' : '-'}${finalDamage}${isBlocking ? ')' : ''} HP.`,
          isBlocking ? 'info' : 'danger',
        );
      }
    }

    combatEventBus.emit(
      {
        type: 'player_damaged',
        actionId,
        attackerSpecies: params.attackerSpecies,
        attackerName: params.attackerName,
        damage: finalDamage,
        blocked: isBlocking,
        parried: isParry,
        dodged: false,
        x: this.playerX,
        z: this.playerZ,
      },
      actionId,
    );

    return finalDamage;
  }

  private applyDamageToMonster(
    mob: MonsterEntity,
    damage: number,
    isCrit: boolean,
    vfxColorHex: number,
    ctx?: { actionId?: string; element?: DamageElement; isHeavySkill?: boolean },
  ): void {
    const state = useGameStore.getState();
    const arch = MONSTER_ARCHETYPES[mob.type];
    const actionId = ctx?.actionId ?? this.nextActionId('dmg');
    const element = ctx?.element ?? getBasicElementForClass(state.classId);
    const material = getImpactMaterialForSpecies(mob.type);
    this.playerCombatNoiseTimer = 2.6;

    // Tactical AI defense reaction: Shield Guard (65% block), Dodge, or Boss Vulnerability (+38%)
    const defenseRes = resolveEnemyDefenseReaction(mob.brain, damage);
    recordEnemyDamaged(
      mob.brain,
      defenseRes.finalDamage,
      mob.maxHp,
      this.playerX,
      this.playerZ,
      mob.x,
      mob.z,
      this.elapsed,
    );

    if (defenseRes.outcome === 'dodged') {
      combatEventBus.emit(
        {
          type: 'enemy_dodged',
          actionId,
          targetId: mob.id,
          species: mob.type,
          x: mob.x,
          y: arch.isBoss ? 3.0 : 1.8,
          z: mob.z,
        },
        `${actionId}_dodge_${mob.id}`,
      );
      state.pushFloatingDamage({
        x: mob.x,
        y: arch.isBoss ? 3.2 : 2.1,
        z: mob.z,
        text: 'ESQUIVADO',
        tone: 'dodge',
      });
      state.pushCombatLog(`${mob.name} esquivó tu ataque.`, 'info');
      return;
    }

    const appliedDamage = defenseRes.finalDamage;
    const effectiveCrit = isCrit || defenseRes.outcome === 'vulnerable_crit';
    mob.hp = Math.max(0, mob.hp - appliedDamage);
    mob.hitFlashTimer = 0.1;
    mob.rig.setHitFlash(true);

    // Mass-scaled physical knockback, stagger, and poise-break reaction
    const reactionRes = computeEnemyPhysicalReaction({
      species: mob.type,
      tier: mob.tier,
      damage: appliedDamage,
      targetMaxHp: mob.maxHp,
      isCrit: effectiveCrit,
      isHeavySkill: Boolean(ctx?.isHeavySkill),
      isBlocking: defenseRes.outcome === 'blocked',
    });

    const dx = mob.x - this.playerX;
    const dz = mob.z - this.playerZ;
    const dist = Math.hypot(dx, dz) || 1;
    const nx = dx / dist;
    const nz = dz / dist;

    // Physically scaled impulse (horizontal knockback + vertical pop-up on heavy/knockdown hits)
    const kbSpeed = reactionRes.knockbackDistance * 10.5;
    mob.knockbackVelX += nx * kbSpeed;
    mob.knockbackVelZ += nz * kbSpeed;
    if (reactionRes.reaction === 'knockdown' && !arch.isBoss) {
      mob.vy = Math.max(mob.vy, 5.2);
    } else if ((ctx?.isHeavySkill || effectiveCrit) && !arch.isBoss && mob.massKg < 180) {
      mob.vy = Math.max(mob.vy, 2.8);
    }
    mob.hitReactionTimer = Math.max(mob.hitReactionTimer, reactionRes.staggerDuration + 0.08);
    mob.hitReactionType = reactionRes.reaction;

    if (reactionRes.reaction === 'stagger' || reactionRes.reaction === 'knockdown') {
      const canInterrupt = !arch.isBoss || mob.aiState !== 'charge_windup';
      if (canInterrupt && mob.hp > 0) {
        mob.staggerTimer = Math.max(mob.staggerTimer, reactionRes.staggerDuration);
        if (mob.aiState === 'telegraph' || mob.aiState === 'charge_windup') {
          mob.aiState = 'vulnerable';
          mob.brain.state = 'vulnerable';
          mob.telegraphTimer = 0;
          mob.chargeTarget = null;
        }
        combatEventBus.emit(
          {
            type: 'enemy_staggered',
            actionId,
            targetId: mob.id,
            species: mob.type,
            reaction: reactionRes.reaction,
            duration: reactionRes.staggerDuration,
            x: mob.x,
            z: mob.z,
          },
          `${actionId}_stagger_${mob.id}`,
        );
      }
    }

    if (defenseRes.outcome === 'blocked') {
      combatEventBus.emit(
        {
          type: 'enemy_blocked',
          actionId,
          targetId: mob.id,
          species: mob.type,
          x: mob.x,
          y: 1.35,
          z: mob.z,
          reducedDamage: appliedDamage,
        },
        `${actionId}_block_${mob.id}`,
      );
    }

    combatEventBus.emit(
      {
        type: 'enemy_damaged',
        actionId,
        targetId: mob.id,
        species: mob.type,
        reaction: reactionRes.reaction,
        damage: appliedDamage,
        isCrit: effectiveCrit,
        element,
        material,
        x: mob.x,
        y: arch.isBoss ? 1.8 : 1.2,
        z: mob.z,
        impulseX: nx * reactionRes.knockbackDistance,
        impulseZ: nz * reactionRes.knockbackDistance,
      },
      `${actionId}_emdmg_${mob.id}`,
    );

    const tone =
      defenseRes.outcome === 'blocked'
        ? 'block'
        : reactionRes.reaction === 'knockdown' || reactionRes.reaction === 'stagger'
          ? 'stun'
          : effectiveCrit
            ? 'crit'
            : element === 'ice'
              ? 'frost'
              : element === 'poison'
                ? 'poison'
                : 'damage';

    state.pushFloatingDamage({
      x: mob.x,
      y: arch.isBoss ? 3.2 : 2.1,
      z: mob.z,
      text:
        defenseRes.outcome === 'blocked'
          ? `BLOQUEADO -${appliedDamage}`
          : defenseRes.outcome === 'vulnerable_crit'
            ? `¡VULNERABLE! ${appliedDamage}!`
            : effectiveCrit
              ? `¡${appliedDamage}!`
              : `${appliedDamage}`,
      tone,
      isCrit: effectiveCrit,
    });
    state.pushCombatLog(
      defenseRes.outcome === 'blocked'
        ? `${mob.name} bloqueó parcialmente tu golpe (${appliedDamage} daño).`
        : `${effectiveCrit ? '¡CRÍTICO! ' : ''}Golpeas a ${mob.name} por ${appliedDamage} de daño.`,
      effectiveCrit ? 'gold' : 'combat',
    );

    if (mob.hp <= 0) {
      mob.alive = false;
      mob.aiState = 'dying';
      mob.brain.state = 'dying';
      mob.dyingTimer = 0;
      mob.staggerTimer = 0;
      this.hitstopTimer = arch.isBoss ? 0.1 : 0.055;
      this.cameraTrauma = Math.min(1, this.cameraTrauma + (arch.isBoss ? 0.72 : 0.45));
      combatEventBus.emit(
        {
          type: 'enemy_death',
          actionId,
          targetId: mob.id,
          species: mob.type,
          isBoss: Boolean(arch.isBoss),
          x: mob.x,
          z: mob.z,
        },
        `${actionId}_death_${mob.id}`,
      );
      if (arch.isBoss) {
        state.pushCombatLog(`¡VICTORIA ÉPICA! Has derrotado a ${mob.name}.`, 'gold');
      }

      // Inform surviving packmates so cowardly species (e.g. Goblins) react to ally deaths
      if (mob.packId) {
        for (let i = 0; i < this.monsters.length; i++) {
          const ally = this.monsters[i];
          if (ally.alive && ally.id !== mob.id && ally.packId === mob.packId) {
            recordAllyDeathForBrain(ally.brain);
          }
        }
      }

      // Dynamic World Event kill progress check
      if (mob.eventId && this.activeEventDef && mob.eventId === this.activeEventDef.id) {
        this.activeEventDefeated += 1;
        if (this.activeEventDefeated >= this.activeEventDef.spawnCount) {
          this.completeActiveWorldEvent();
        }
      }

      const gold =
        mob.goldMin + Math.floor(Math.random() * Math.max(1, mob.goldMax - mob.goldMin + 1));
      const droppedItems: { itemId: string; quantity: number }[] = [];
      for (const rule of arch.lootTable) {
        if (Math.random() <= rule.chance) {
          const qty =
            rule.minQty + Math.floor(Math.random() * (rule.maxQty - rule.minQty + 1));
          droppedItems.push({ itemId: rule.itemId, quantity: qty });
        }
      }
      state.grantRewards({
        exp: mob.expReward,
        gold,
        items: droppedItems,
        killedMonsterType: mob.type,
      });
      this.autoAttackSelected = false;
    } else if (effectiveCrit || reactionRes.reaction === 'knockdown') {
      this.hitstopTimer = Math.max(this.hitstopTimer, effectiveCrit ? 0.038 : 0.028);
      this.cameraTrauma = Math.min(1, this.cameraTrauma + (effectiveCrit ? 0.28 : 0.18));
    }
    void vfxColorHex;
  }

  private executeDodge(): void {
    const state = useGameStore.getState();
    if (state.screen !== 'playing' || state.playerStunTimer > 0.05) return;
    if (state.dodgeCooldown > 0.05) {
      state.pushToast(`Esquiva en enfriamiento (${state.dodgeCooldown.toFixed(1)}s).`, 'warning');
      return;
    }
    if (!canCancelCombatTimeline(this.combatTimeline, 'dodge')) return;

    const activeYaw = DEFAULT_ISOMETRIC_YAW + this.currentYawOffset;
    const cosY = Math.cos(activeYaw);
    const sinY = Math.sin(activeYaw);
    let inputRight = 0;
    let inputUp = 0;
    if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) inputRight += 1;
    if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) inputRight -= 1;
    if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) inputUp += 1;
    if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) inputUp -= 1;
    if (Math.hypot(this.joystickX, this.joystickY) > 0.15) {
      inputRight += this.joystickX;
      inputUp += -this.joystickY;
    }

    if (Math.abs(inputRight) > 0.05 || Math.abs(inputUp) > 0.05) {
      const wx = inputRight * sinY - inputUp * cosY;
      const wz = -inputRight * cosY - inputUp * sinY;
      const len = Math.hypot(wx, wz) || 1;
      this.dodgeDirX = wx / len;
      this.dodgeDirZ = wz / len;
      this.playerFacing = Math.atan2(this.dodgeDirX, this.dodgeDirZ);
    } else {
      this.dodgeDirX = Math.sin(this.playerFacing);
      this.dodgeDirZ = Math.cos(this.playerFacing);
    }

    const timing = getActionTimingForStyle('dodge_roll');
    const actionId = this.nextActionId('dodge');
    this.dodgeTimer = 0.28;
    this.dodgeInvulnTimer = 0.34;
    this.blockHoldTimer = 0;
    this.chargeDashTarget = null;
    this.moveTarget = null;
    state.setDefensiveState({ isBlocking: false });
    state.triggerDodgeCooldown(1.15);

    this.combatTimeline = {
      spec: {
        actionId,
        kind: 'dodge',
        classId: state.classId,
        weapon: getWeaponArchetypeForClass(state.classId),
        style: 'dodge_roll',
        element: 'physical',
        colorHex: 0xcbd5e1,
        windupDuration: timing.windupDuration,
        hitTime: timing.hitTime,
        totalDuration: timing.totalDuration,
        cancelableFrom: timing.cancelableFrom,
        reach: 0,
        coneHalfAngleRad: Math.PI,
        targetMonsterId: null,
        facing: this.playerFacing,
        damageMultiplier: 0,
        bonusFlatDamage: 0,
        critBonus: 0,
        isRanged: false,
      },
      phase: 'windup',
      elapsed: 0,
      windupEmitted: false,
      hitEmitted: false,
    };

    this.heroRig.triggerCombatClip('jump', timing.totalDuration, false);
    this.vfx.spawnBurst(this.playerX, 0.35, this.playerZ, 0xcbd5e1, 10, 3.8);
    combatEventBus.emit({
      type: 'attack_start',
      actionId,
      classId: state.classId,
      weapon: getWeaponArchetypeForClass(state.classId),
      style: 'dodge_roll',
      x: this.playerX,
      z: this.playerZ,
      facing: this.playerFacing,
    });
  }

  private executeBlock(): void {
    const state = useGameStore.getState();
    if (state.screen !== 'playing' || state.playerStunTimer > 0.05) return;
    if (this.dodgeTimer > 0.04) return;
    if (!canCancelCombatTimeline(this.combatTimeline, 'block')) return;

    const timing = getActionTimingForStyle('block_stance');
    const actionId = this.nextActionId('block');
    this.blockHoldTimer = 0.72;
    this.moveTarget = null;
    state.setDefensiveState({ isBlocking: true, parryWindowRemaining: 0.28 });

    this.combatTimeline = {
      spec: {
        actionId,
        kind: 'block',
        classId: state.classId,
        weapon: getWeaponArchetypeForClass(state.classId),
        style: 'block_stance',
        element: 'physical',
        colorHex: 0x38bdf8,
        windupDuration: timing.windupDuration,
        hitTime: timing.hitTime,
        totalDuration: timing.totalDuration,
        cancelableFrom: timing.cancelableFrom,
        reach: 0,
        coneHalfAngleRad: Math.PI * 0.72,
        targetMonsterId: null,
        facing: this.playerFacing,
        damageMultiplier: 0,
        bonusFlatDamage: 0,
        critBonus: 0,
        isRanged: false,
      },
      phase: 'windup',
      elapsed: 0,
      windupEmitted: false,
      hitEmitted: false,
    };

    this.heroRig.triggerCombatClip('defend', timing.totalDuration, false);
    this.vfx.spawnRing(this.playerX, this.playerZ, 0x38bdf8, 2.1, 0.32);
    combatEventBus.emit({
      type: 'attack_start',
      actionId,
      classId: state.classId,
      weapon: getWeaponArchetypeForClass(state.classId),
      style: 'block_stance',
      x: this.playerX,
      z: this.playerZ,
      facing: this.playerFacing,
    });
  }

  private executeBasicAttack(): void {
    const state = useGameStore.getState();
    if (state.screen !== 'playing' || state.playerStunTimer > 0.05) return;
    if (this.dodgeTimer > 0.04) return;
    if (!canCancelCombatTimeline(this.combatTimeline, 'basic')) return;

    const cls = CHARACTER_CLASSES[state.classId] ?? CHARACTER_CLASSES.knight;
    const mob = this.getSelectedOrNearestMonster(Math.max(8.5, state.derived.attackRange + 2.5));
    if (!mob) {
      // Allow smashing nearby destructible wooden crates & barrels even in peaceful areas
      const smashed = this.checkDestructibleHits(
        this.playerX,
        this.playerZ,
        Math.max(3.6, state.derived.attackRange + 0.5),
      );
      if (smashed > 0) {
        this.playerAttackAnim = 0.34;
        this.heroRig.triggerCombatClip('attack', 0.34, false);
        state.triggerBasicAttackCooldown(0.42);
        state.pushToast(
          smashed > 1 ? `Has roto ${smashed} cajas de suministros.` : 'Caja destruida: oro recuperado.',
          'gold',
        );
        return;
      }
      state.pushToast('Selecciona un enemigo fuera de la Ciudadela de Valdris.', 'info');
      return;
    }

    const inRange = isWithinAttackRange(
      this.playerX,
      this.playerZ,
      mob.x,
      mob.z,
      state.derived.attackRange,
    );
    const check = validateCombatIntent({
      inRange,
      cooldownRemaining: state.basicAttackCooldown,
      currentMp: state.mp,
      manaCost: 0,
      targetAlive: mob.alive,
      targetInSafeZone: getZoneAtPosition(mob.x, mob.z).safeZone,
    });

    if (!check.valid) {
      if (check.reason === 'out_of_range') {
        this.moveTarget = { x: mob.x, z: mob.z };
        this.autoAttackSelected = true;
        state.pushToast('Objetivo fuera de alcance. Acercándose...', 'warning');
      }
      return;
    }

    const isCounter = state.counterReadyRemaining > 0.05;
    const style: CombatActionStyle = isCounter ? 'counter_strike' : getBasicActionStyle(state.classId);
    const timing = getActionTimingForStyle(style);
    const weapon = getWeaponArchetypeForClass(state.classId);
    const element = getBasicElementForClass(state.classId);
    const actionId = this.nextActionId('atk');

    this.playerFacing = Math.atan2(mob.x - this.playerX, mob.z - this.playerZ);
    this.blockHoldTimer = 0;
    state.setDefensiveState({ isBlocking: false, counterReadyRemaining: 0 });
    this.playerAttackAnim = timing.totalDuration;
    this.playerSkillAnim = 'none';
    state.triggerBasicAttackCooldown(Math.max(timing.hitTime + 0.12, state.derived.attackCooldown));

    const spec: CombatActionSpec = {
      actionId,
      kind: isCounter ? 'counter' : 'basic',
      classId: state.classId,
      weapon,
      style,
      element,
      colorHex: cls.projectileColor,
      windupDuration: timing.windupDuration,
      hitTime: timing.hitTime,
      totalDuration: timing.totalDuration,
      cancelableFrom: timing.cancelableFrom,
      reach: state.derived.attackRange + 0.85,
      coneHalfAngleRad: timing.coneHalfAngleRad,
      targetMonsterId: mob.id,
      targetPoint: { x: mob.x, z: mob.z },
      facing: this.playerFacing,
      damageMultiplier: isCounter ? 1.48 : 1.0,
      bonusFlatDamage: isCounter ? Math.round(state.level * 4 + 8) : 0,
      critBonus: isCounter ? 0.3 : 0,
      isRanged: cls.combatStyle === 'ranged',
    };

    this.combatTimeline = {
      spec,
      phase: 'windup',
      elapsed: 0,
      windupEmitted: false,
      hitEmitted: false,
    };

    this.heroRig.triggerCombatClip('attack', timing.totalDuration, false);
    combatEventBus.emit({
      type: 'attack_start',
      actionId,
      classId: state.classId,
      weapon,
      style,
      x: this.playerX,
      z: this.playerZ,
      facing: this.playerFacing,
    });
  }

  private applySkillHeal(healAmount?: number, actionId = 'heal'): void {
    if (!healAmount || healAmount <= 0) return;
    const state = useGameStore.getState();
    state.healPlayer(healAmount);
    combatEventBus.emit({
      type: 'healing_applied',
      actionId,
      amount: healAmount,
      x: this.playerX,
      y: 1.4,
      z: this.playerZ,
      source: 'skill',
    });
    state.pushFloatingDamage({
      x: this.playerX,
      y: 2.4,
      z: this.playerZ,
      text: `+${healAmount} HP`,
      tone: 'heal',
      isHeal: true,
    });
  }

  private executeSkill(skillId: string): void {
    const state = useGameStore.getState();
    if (state.screen !== 'playing' || state.playerStunTimer > 0.05) return;
    if (this.dodgeTimer > 0.04) return;
    if (!canCancelCombatTimeline(this.combatTimeline, 'skill')) return;
    const skill = SKILL_MAP[skillId];
    if (!skill) return;

    const cd = state.skillCooldowns[skillId] ?? 0;
    if (cd > 0.05) {
      state.pushToast(`${skill.name} en enfriamiento (${cd.toFixed(1)}s).`, 'warning');
      return;
    }
    if (state.mp < skill.manaCost) {
      state.pushToast('Maná insuficiente. Usa una Poción de Maná [E].', 'warning');
      return;
    }

    const vfxHex = parseVfxHex(skill.vfxColor, 0x38bdf8);
    const style = getSkillActionStyle(skill);
    const timing = getActionTimingForStyle(style);
    const element = getSkillElement(skill);
    const weapon = getWeaponArchetypeForClass(state.classId);
    const actionId = this.nextActionId(`sk_${skill.id}`);

    let targetMob: MonsterEntity | null = null;
    let targetPoint: { x: number; z: number } | undefined;

    if (skill.effectType === 'sky_judgment') {
      const focusMob = this.getSelectedOrNearestMonster(skill.range);
      const centerX =
        focusMob && isWithinAttackRange(this.playerX, this.playerZ, focusMob.x, focusMob.z, skill.range)
          ? focusMob.x
          : this.playerX + Math.sin(this.playerFacing) * 3.5;
      const centerZ =
        focusMob && isWithinAttackRange(this.playerX, this.playerZ, focusMob.x, focusMob.z, skill.range)
          ? focusMob.z
          : this.playerZ + Math.cos(this.playerFacing) * 3.5;
      if (focusMob) {
        this.playerFacing = Math.atan2(focusMob.x - this.playerX, focusMob.z - this.playerZ);
        targetMob = focusMob;
      }
      targetPoint = { x: centerX, z: centerZ };
      this.playerSkillAnim = 'judgment';
    } else if (skill.effectType === 'self_shield_nova') {
      targetPoint = { x: this.playerX, z: this.playerZ };
      this.playerSkillAnim = 'aegis';
    } else if (skill.effectType === 'aoe_cleave') {
      const radius = skill.aoeRadius ?? 4.6;
      const targets = this.monsters.filter(
        (m) => m.alive && isWithinAttackRange(this.playerX, this.playerZ, m.x, m.z, radius),
      );
      if (targets.length === 0) {
        state.pushToast(`No hay enemigos dentro del radio de ${skill.name}.`, 'warning');
        return;
      }
      targetMob = targets[0];
      targetPoint = { x: this.playerX, z: this.playerZ };
      this.playerSkillAnim = 'cleave';
    } else if (skill.effectType === 'ranged_burst') {
      const mob = this.getSelectedOrNearestMonster(skill.range);
      if (!mob) {
        state.pushToast(`Selecciona un enemigo dentro del alcance para ${skill.name}.`, 'warning');
        return;
      }
      if (!isWithinAttackRange(this.playerX, this.playerZ, mob.x, mob.z, skill.range)) {
        state.pushToast(`Objetivo demasiado lejos para ${skill.name}.`, 'warning');
        return;
      }
      targetMob = mob;
      targetPoint = { x: mob.x, z: mob.z };
      this.playerFacing = Math.atan2(mob.x - this.playerX, mob.z - this.playerZ);
      this.playerSkillAnim = 'charge';
    } else {
      // Single target melee charge burst
      const mob = this.getSelectedOrNearestMonster(skill.range);
      if (!mob) {
        state.pushToast(`Selecciona un enemigo dentro del alcance para ${skill.name}.`, 'warning');
        return;
      }
      if (!isWithinAttackRange(this.playerX, this.playerZ, mob.x, mob.z, skill.range)) {
        state.pushToast(`Objetivo demasiado lejos para ${skill.name}.`, 'warning');
        return;
      }
      targetMob = mob;
      targetPoint = { x: mob.x, z: mob.z };
      this.playerFacing = Math.atan2(mob.x - this.playerX, mob.z - this.playerZ);
      const dx = mob.x - this.playerX;
      const dz = mob.z - this.playerZ;
      const dist = Math.hypot(dx, dz) || 1;
      const stopDist = Math.max(0, dist - 1.55);
      const dest = resolveWorldPosition(
        this.playerX + (dx / dist) * stopDist,
        this.playerZ + (dz / dist) * stopDist,
        0.7,
      );
      this.chargeDashTarget = dest;
      this.moveTarget = null;
      this.playerSkillAnim = 'charge';
    }

    this.blockHoldTimer = 0;
    state.setDefensiveState({ isBlocking: false });
    state.triggerSkillCooldown(
      skill.id,
      skill.cooldown,
      skill.manaCost,
      skill.effectType === 'self_shield_nova' ? skill.buffDuration : undefined,
      skill.effectType === 'self_shield_nova' ? (skill.defenseBonus ?? 18) : 18,
    );
    this.playerAttackAnim = timing.totalDuration;

    const spec: CombatActionSpec = {
      actionId,
      kind: 'skill',
      skillId: skill.id,
      classId: state.classId,
      weapon,
      style,
      element,
      colorHex: vfxHex,
      windupDuration: timing.windupDuration,
      hitTime: timing.hitTime,
      totalDuration: timing.totalDuration,
      cancelableFrom: timing.cancelableFrom,
      reach: skill.range + 0.8,
      coneHalfAngleRad: timing.coneHalfAngleRad,
      aoeRadius: skill.aoeRadius,
      targetMonsterId: targetMob?.id ?? null,
      targetPoint,
      facing: this.playerFacing,
      damageMultiplier: skill.damageMultiplier,
      bonusFlatDamage: skill.bonusFlatDamage,
      critBonus:
        skill.effectType === 'sky_judgment'
          ? 0.25
          : skill.effectType === 'ranged_burst'
            ? 0.2
            : skill.effectType === 'single_burst'
              ? 0.18
              : 0.08,
      healAmount: skill.healAmount,
      buffDuration: skill.buffDuration,
      defenseBonus: skill.defenseBonus,
      isRanged: skill.effectType === 'ranged_burst',
      isCharge: skill.effectType === 'single_burst',
      skillEffectType: skill.effectType,
    };

    this.combatTimeline = {
      spec,
      phase: 'windup',
      elapsed: 0,
      windupEmitted: false,
      hitEmitted: false,
    };

    this.heroRig.triggerCombatClip(
      'skill',
      timing.totalDuration,
      style === 'staff_channel' || style === 'summon_ritual',
    );

    combatEventBus.emit({
      type: 'skill_cast',
      actionId,
      skillId: skill.id,
      classId: state.classId,
      element,
      style,
      x: this.playerX,
      z: this.playerZ,
      facing: this.playerFacing,
      colorHex: vfxHex,
      aoeRadius: skill.aoeRadius,
    });
  }

  private resolveCombatHitFrame(spec: CombatActionSpec): void {
    const state = useGameStore.getState();
    const skill = spec.skillId ? SKILL_MAP[spec.skillId] : undefined;

    if (spec.kind === 'dodge' || spec.kind === 'block') return;

    // Melee & AoE impacts can also smash nearby wooden crates & barrels
    this.checkDestructibleHits(
      spec.targetPoint?.x ?? this.playerX,
      spec.targetPoint?.z ?? this.playerZ,
      Math.max(3.2, spec.aoeRadius ?? spec.reach * 0.8),
    );

    if (spec.healAmount) {
      this.applySkillHeal(spec.healAmount, spec.actionId);
    }

    // Physical Ranged Shot (Basic Ranged or Ranged Burst Skill) -> spawn flying projectile, apply damage on physical arrival!
    if (spec.isRanged) {
      const target =
        (spec.targetMonsterId
          ? this.monsters.find((m) => m.id === spec.targetMonsterId && m.alive)
          : null) ?? this.getSelectedOrNearestMonster(spec.reach + 2);
      if (!target) {
        combatEventBus.emit({
          type: 'attack_miss',
          actionId: spec.actionId,
          classId: spec.classId,
          weapon: spec.weapon,
          x: this.playerX,
          z: this.playerZ,
          reason: 'target_dead',
        });
        return;
      }

      const roll = calculateDamage({
        attackerAttack: state.derived.attack,
        defenderDefense: target.defense,
        skillMultiplier: spec.damageMultiplier,
        bonusFlatDamage: spec.bonusFlatDamage,
        critChance: state.derived.critChance + spec.critBonus,
      });

      const projScale = skill ? 1.5 : roll.isCrit ? 1.3 : 1.05;
      const dist = Math.hypot(target.x - this.playerX, target.z - this.playerZ);
      const speed = skill ? 26 : 24;
      this.playerProjectiles.push({
        actionId: spec.actionId,
        skillId: spec.skillId,
        element: spec.element,
        targetId: target.id,
        x: this.playerX,
        z: this.playerZ,
        targetX: target.x,
        targetZ: target.z,
        speed,
        ttl: Math.max(0.14, Math.min(0.65, dist / speed + 0.08)),
        damage: roll.damage,
        isCrit: roll.isCrit,
        isHeavySkill: Boolean(skill),
        colorHex: roll.isCrit && !skill ? 0xfbbf24 : spec.colorHex,
        aoeRadius: spec.aoeRadius,
      });

      this.vfx.spawnProjectile(
        this.playerX,
        this.playerZ,
        target.x,
        target.z,
        roll.isCrit && !skill ? 0xfbbf24 : spec.colorHex,
        projScale,
        spec.element,
        spec.weapon,
      );
      combatEventBus.emit({
        type: 'projectile_launched',
        actionId: spec.actionId,
        skillId: spec.skillId,
        classId: spec.classId,
        weapon: spec.weapon,
        element: spec.element,
        originX: this.playerX,
        originZ: this.playerZ,
        targetX: target.x,
        targetZ: target.z,
        colorHex: spec.colorHex,
        scale: projScale,
      });
      return;
    }

    // Sky Judgment Ultimate
    if (spec.skillEffectType === 'sky_judgment') {
      const centerX = spec.targetPoint?.x ?? this.playerX + Math.sin(this.playerFacing) * 3.5;
      const centerZ = spec.targetPoint?.z ?? this.playerZ + Math.cos(this.playerFacing) * 3.5;
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.58);
      this.vfx.spawnSkyJudgment(centerX, centerZ, spec.colorHex, spec.element);
      if (skill) state.pushCombatLog(`¡Invocas ${skill.name}!`, 'gold');

      const radius = spec.aoeRadius ?? 5.6;
      for (const mob of this.monsters) {
        if (!mob.alive) continue;
        if (isWithinAttackRange(centerX, centerZ, mob.x, mob.z, radius)) {
          const roll = calculateDamage({
            attackerAttack: state.derived.attack,
            defenderDefense: mob.defense,
            skillMultiplier: spec.damageMultiplier,
            bonusFlatDamage: spec.bonusFlatDamage,
            critChance: state.derived.critChance + spec.critBonus,
          });
          combatEventBus.emit(
            {
              type: 'attack_hit',
              actionId: spec.actionId,
              classId: spec.classId,
              weapon: spec.weapon,
              element: spec.element,
              material: getImpactMaterialForSpecies(mob.type),
              x: mob.x,
              y: 1.4,
              z: mob.z,
              facing: this.playerFacing,
              damage: roll.damage,
              isCrit: roll.isCrit,
              targetId: mob.id,
              targetSpecies: mob.type,
              colorHex: spec.colorHex,
            },
            `${spec.actionId}_hit_${mob.id}`,
          );
          this.applyDamageToMonster(mob, roll.damage, roll.isCrit, spec.colorHex, {
            actionId: spec.actionId,
            element: spec.element,
            isHeavySkill: true,
          });
        }
      }
      return;
    }

    // Self Shield Nova
    if (spec.skillEffectType === 'self_shield_nova') {
      const radius = spec.aoeRadius ?? 4.8;
      this.vfx.spawnRing(this.playerX, this.playerZ, spec.colorHex, radius, 0.5);
      this.vfx.spawnBurst(this.playerX, 1.3, this.playerZ, spec.colorHex, 18, 4.5);
      for (const mob of this.monsters) {
        if (!mob.alive) continue;
        if (isWithinAttackRange(this.playerX, this.playerZ, mob.x, mob.z, radius)) {
          const roll = calculateDamage({
            attackerAttack: state.derived.attack,
            defenderDefense: mob.defense,
            skillMultiplier: spec.damageMultiplier,
            bonusFlatDamage: spec.bonusFlatDamage,
            critChance: state.derived.critChance + spec.critBonus,
          });
          combatEventBus.emit(
            {
              type: 'attack_hit',
              actionId: spec.actionId,
              classId: spec.classId,
              weapon: spec.weapon,
              element: spec.element,
              material: getImpactMaterialForSpecies(mob.type),
              x: mob.x,
              y: 1.3,
              z: mob.z,
              facing: this.playerFacing,
              damage: roll.damage,
              isCrit: roll.isCrit,
              targetId: mob.id,
              targetSpecies: mob.type,
              colorHex: spec.colorHex,
            },
            `${spec.actionId}_hit_${mob.id}`,
          );
          this.applyDamageToMonster(mob, roll.damage, roll.isCrit, spec.colorHex, {
            actionId: spec.actionId,
            element: spec.element,
            isHeavySkill: true,
          });
        }
      }
      if (skill) {
        const defBonus = spec.defenseBonus ?? 18;
        const healLabel = spec.healAmount ? ` · +${spec.healAmount} HP` : '';
        state.pushToast(`${skill.name} activa (+${defBonus} DEF${healLabel}).`, 'info');
        state.pushCombatLog(`${skill.name} activada (+${defBonus} DEF${healLabel}).`, 'info');
      }
      return;
    }

    // AoE Cleave
    if (spec.skillEffectType === 'aoe_cleave') {
      const radius = spec.aoeRadius ?? 4.6;
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.32);
      this.vfx.spawnRing(this.playerX, this.playerZ, spec.colorHex, radius, 0.45);
      this.vfx.spawnSlashArc(
        this.playerX,
        this.playerZ,
        this.playerFacing,
        spec.colorHex,
        1.65,
        spec.element,
        spec.style,
        spec.weapon,
      );
      const cls = CHARACTER_CLASSES[state.classId] ?? CHARACTER_CLASSES.knight;
      for (const mob of this.monsters) {
        if (!mob.alive) continue;
        if (isWithinAttackRange(this.playerX, this.playerZ, mob.x, mob.z, radius)) {
          if (cls.combatStyle === 'ranged') {
            this.vfx.spawnProjectile(
              this.playerX,
              this.playerZ,
              mob.x,
              mob.z,
              spec.colorHex,
              1.15,
              spec.element,
              spec.weapon,
            );
          }
          const roll = calculateDamage({
            attackerAttack: state.derived.attack,
            defenderDefense: mob.defense,
            skillMultiplier: spec.damageMultiplier,
            bonusFlatDamage: spec.bonusFlatDamage,
            critChance: state.derived.critChance + spec.critBonus,
          });
          combatEventBus.emit(
            {
              type: 'attack_hit',
              actionId: spec.actionId,
              classId: spec.classId,
              weapon: spec.weapon,
              style: spec.style,
              element: spec.element,
              material: getImpactMaterialForSpecies(mob.type),
              x: mob.x,
              y: 1.25,
              z: mob.z,
              facing: this.playerFacing,
              damage: roll.damage,
              isCrit: roll.isCrit,
              targetId: mob.id,
              targetSpecies: mob.type,
              colorHex: spec.colorHex,
            },
            `${spec.actionId}_hit_${mob.id}`,
          );
          this.applyDamageToMonster(mob, roll.damage, roll.isCrit, spec.colorHex, {
            actionId: spec.actionId,
            element: spec.element,
            isHeavySkill: true,
          });
        }
      }
      return;
    }

    // Melee single target (Basic, Counter, or Single Charge Skill) -> Validate Reach + Cone!
    const target =
      (spec.targetMonsterId
        ? this.monsters.find((m) => m.id === spec.targetMonsterId && m.alive)
        : null) ?? this.getSelectedOrNearestMonster(spec.reach + 1.2);

    if (!target) {
      this.vfx.spawnSlashArc(
        this.playerX,
        this.playerZ,
        this.playerFacing,
        spec.colorHex,
        1.0,
        spec.element,
        spec.style,
        spec.weapon,
      );
      combatEventBus.emit({
        type: 'attack_miss',
        actionId: spec.actionId,
        classId: spec.classId,
        weapon: spec.weapon,
        x: this.playerX,
        z: this.playerZ,
        reason: 'target_dead',
      });
      return;
    }

    const inCone = isTargetInAttackCone({
      attackerX: this.playerX,
      attackerZ: this.playerZ,
      attackerFacing: this.playerFacing,
      targetX: target.x,
      targetZ: target.z,
      maxReach: spec.reach + 0.65,
      coneHalfAngleRad: spec.coneHalfAngleRad,
    });

    if (!inCone) {
      this.vfx.spawnSlashArc(
        this.playerX,
        this.playerZ,
        this.playerFacing,
        spec.colorHex,
        1.0,
        spec.element,
        spec.style,
        spec.weapon,
      );
      combatEventBus.emit({
        type: 'attack_miss',
        actionId: spec.actionId,
        classId: spec.classId,
        weapon: spec.weapon,
        x: this.playerX,
        z: this.playerZ,
        reason: isWithinAttackRange(this.playerX, this.playerZ, target.x, target.z, spec.reach + 0.65)
          ? 'out_of_cone'
          : 'out_of_range',
      });
      return;
    }

    const roll = calculateDamage({
      attackerAttack: state.derived.attack,
      defenderDefense: target.defense,
      skillMultiplier: spec.damageMultiplier,
      bonusFlatDamage: spec.bonusFlatDamage,
      critChance: state.derived.critChance + spec.critBonus,
    });

    const hitColor = roll.isCrit ? 0xfbbf24 : spec.colorHex;
    if (spec.isCharge) {
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.36);
      this.vfx.spawnRing(target.x, target.z, spec.colorHex, 2.8, 0.4);
    }
    this.vfx.spawnSlashArc(
      this.playerX,
      this.playerZ,
      this.playerFacing,
      hitColor,
      spec.isCharge || spec.kind === 'counter' ? 1.38 : roll.isCrit ? 1.28 : 1.05,
      spec.element,
      spec.style,
      spec.weapon,
    );

    combatEventBus.emit(
      {
        type: 'attack_hit',
        actionId: spec.actionId,
        classId: spec.classId,
        weapon: spec.weapon,
        style: spec.style,
        element: spec.element,
        material: getImpactMaterialForSpecies(target.type),
        x: target.x,
        y: 1.3,
        z: target.z,
        facing: this.playerFacing,
        damage: roll.damage,
        isCrit: roll.isCrit,
        targetId: target.id,
        targetSpecies: target.type,
        colorHex: hitColor,
      },
      `${spec.actionId}_hit_${target.id}`,
    );
    if (roll.isCrit) {
      combatEventBus.emit(
        {
          type: 'critical_hit',
          actionId: spec.actionId,
          x: target.x,
          y: 1.5,
          z: target.z,
          damage: roll.damage,
          element: spec.element,
          colorHex: hitColor,
        },
        `${spec.actionId}_crit_${target.id}`,
      );
    }

    this.applyDamageToMonster(target, roll.damage, roll.isCrit, hitColor, {
      actionId: spec.actionId,
      element: spec.element,
      isHeavySkill: Boolean(skill || spec.kind === 'counter'),
    });
  }

  private updatePlayerProjectiles(dt: number): void {
    const state = useGameStore.getState();
    for (let i = this.playerProjectiles.length - 1; i >= 0; i--) {
      const pr = this.playerProjectiles[i];
      pr.ttl -= dt;
      const target = this.monsters.find((m) => m.id === pr.targetId && m.alive);
      if (target) {
        pr.targetX = target.x;
        pr.targetZ = target.z;
      }
      const dx = pr.targetX - pr.x;
      const dz = pr.targetZ - pr.z;
      const dist = Math.hypot(dx, dz);
      const step = pr.speed * dt;

      if (dist <= Math.max(0.85, step) || pr.ttl <= 0) {
        combatEventBus.emit(
          {
            type: 'projectile_impact',
            actionId: pr.actionId,
            skillId: pr.skillId,
            element: pr.element,
            x: pr.targetX,
            y: 1.3,
            z: pr.targetZ,
            colorHex: pr.colorHex,
            isCrit: pr.isCrit,
            aoeRadius: pr.aoeRadius,
          },
          `${pr.actionId}_pimp`,
        );

        if (target && target.alive) {
          combatEventBus.emit(
            {
              type: 'attack_hit',
              actionId: pr.actionId,
              classId: state.classId,
              weapon: getWeaponArchetypeForClass(state.classId),
              element: pr.element,
              material: getImpactMaterialForSpecies(target.type),
              x: target.x,
              y: 1.3,
              z: target.z,
              facing: Math.atan2(target.x - pr.x, target.z - pr.z),
              damage: pr.damage,
              isCrit: pr.isCrit,
              targetId: target.id,
              targetSpecies: target.type,
              colorHex: pr.colorHex,
            },
            `${pr.actionId}_phit_${target.id}`,
          );
          this.applyDamageToMonster(target, pr.damage, pr.isCrit, pr.colorHex, {
            actionId: pr.actionId,
            element: pr.element,
            isHeavySkill: pr.isHeavySkill,
          });
        }
        this.playerProjectiles.splice(i, 1);
      } else {
        pr.x += (dx / dist) * step;
        pr.z += (dz / dist) * step;
      }
    }
  }

  private updatePlayerMovement(dt: number): number {
    const state = useGameStore.getState();
    const regionId = getZoneAtPosition(this.playerX, this.playerZ).id;

    // Apply combat knockback horizontal impulse into the unified 3D exploration body
    if (Math.hypot(this.playerKnockbackVelX, this.playerKnockbackVelZ) > 0.04) {
      this.explorationBody.vx += this.playerKnockbackVelX * Math.min(1, dt * 8);
      this.explorationBody.vz += this.playerKnockbackVelZ * Math.min(1, dt * 8);
      const decay = Math.exp(-8.5 * dt);
      this.playerKnockbackVelX *= decay;
      this.playerKnockbackVelZ *= decay;
      if (Math.hypot(this.playerKnockbackVelX, this.playerKnockbackVelZ) <= 0.04) {
        this.playerKnockbackVelX = 0;
        this.playerKnockbackVelZ = 0;
      }
    }

    // Active Dodge Roll dash overrides normal locomotion while preserving climbable support height
    if (this.dodgeTimer > 0) {
      this.dodgeTimer = Math.max(0, this.dodgeTimer - dt);
      const dashSpeed = 13.5;
      const res = resolveWorldPosition(
        this.playerX + this.dodgeDirX * dashSpeed * dt,
        this.playerZ + this.dodgeDirZ * dashSpeed * dt,
        0.7,
      );
      this.playerX = res.x;
      this.playerZ = res.z;
      const sup = sampleWorldSupportHeight(this.playerX, this.playerZ, this.playerPosY, 0.68);
      if (this.playerPosY <= sup.supportY + 0.25) {
        this.playerPosY = sup.supportY;
        this.playerVelY = 0;
      }
      this.explorationBody.x = this.playerX;
      this.explorationBody.y = this.playerPosY;
      this.explorationBody.z = this.playerZ;
      this.explorationBody.onClimbableId = sup.onClimbableId;
      this.playerIndoorZone = sup.indoorZone;
      this.worldHandles.setIndoorZone(sup.indoorZone);
      return 1;
    }

    // Charge dash overrides standard movement briefly
    if (this.chargeDashTarget) {
      const dx = this.chargeDashTarget.x - this.playerX;
      const dz = this.chargeDashTarget.z - this.playerZ;
      const dist = Math.hypot(dx, dz);
      const step = 24 * dt;
      if (dist <= step) {
        this.playerX = this.chargeDashTarget.x;
        this.playerZ = this.chargeDashTarget.z;
        this.chargeDashTarget = null;
      } else {
        this.playerX += (dx / dist) * step;
        this.playerZ += (dz / dist) * step;
      }
      const sup = sampleWorldSupportHeight(this.playerX, this.playerZ, this.playerPosY, 0.68);
      this.playerPosY = sup.supportY;
      this.playerVelY = 0;
      this.explorationBody.x = this.playerX;
      this.explorationBody.y = this.playerPosY;
      this.explorationBody.z = this.playerZ;
      return 1;
    }

    const mountBoost = state.mounted && state.equipment.mount ? 1.3 : 1.0;
    const slowMult = state.playerSlowTimer > 0.05 ? 0.52 : 1.0;
    const blockMult = this.blockHoldTimer > 0.02 ? 0.45 : 1.0;
    const moveSpeed = state.derived.moveSpeed * mountBoost * slowMult * blockMult;

    // Determine desired movement direction (WASD / Virtual Joystick / Click-to-Move)
    let wishDirX = 0;
    let wishDirZ = 0;
    let wishMagnitude = 0;

    if (state.playerStunTimer <= 0.05) {
      let inputRight = 0;
      let inputUp = 0;
      if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) inputRight += 1;
      if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) inputRight -= 1;
      if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) inputUp += 1;
      if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) inputUp -= 1;

      if (Math.hypot(this.joystickX, this.joystickY) > 0.12) {
        inputRight += this.joystickX;
        inputUp += -this.joystickY;
      }

      if (Math.abs(inputRight) > 0.05 || Math.abs(inputUp) > 0.05) {
        const activeYaw = DEFAULT_ISOMETRIC_YAW + this.currentYawOffset;
        const cosY = Math.cos(activeYaw);
        const sinY = Math.sin(activeYaw);
        const wx = inputRight * sinY - inputUp * cosY;
        const wz = -inputRight * cosY - inputUp * sinY;
        const len = Math.hypot(wx, wz) || 1;
        wishDirX = wx / len;
        wishDirZ = wz / len;
        wishMagnitude = Math.min(1, Math.hypot(inputRight, inputUp));
        this.playerFacing = Math.atan2(wishDirX, wishDirZ);
      } else if (this.moveTarget) {
        if (this.autoAttackSelected && state.selectedMonsterId) {
          const mob = this.monsters.find((m) => m.id === state.selectedMonsterId && m.alive);
          if (mob) {
            this.moveTarget = { x: mob.x, z: mob.z };
            if (
              isWithinAttackRange(
                this.playerX,
                this.playerZ,
                mob.x,
                mob.z,
                state.derived.attackRange - 0.15,
              )
            ) {
              this.moveTarget = null;
              this.executeBasicAttack();
            }
          } else {
            this.autoAttackSelected = false;
            this.moveTarget = null;
          }
        }

        if (this.moveTarget) {
          const dx = this.moveTarget.x - this.playerX;
          const dz = this.moveTarget.z - this.playerZ;
          const dist = Math.hypot(dx, dz);
          const stopThreshold = this.pendingNpcId
            ? 3.2
            : this.pendingCollectibleId || this.pendingPortalId || this.pendingChestId
              ? 2.0
              : 0.28;

          if (dist <= stopThreshold) {
            this.moveTarget = null;
            if (this.pendingNpcId) {
              state.openNpcDialog(this.pendingNpcId);
              this.pendingNpcId = null;
            } else if (this.pendingCollectibleId) {
              this.collectHerbNode(this.pendingCollectibleId);
              this.pendingCollectibleId = null;
            } else if (this.pendingChestId) {
              this.openHiddenChest(this.pendingChestId);
              this.pendingChestId = null;
            } else if (this.pendingPortalId) {
              const p = WORLD_PORTALS.find((w) => w.id === this.pendingPortalId);
              if (p) {
                this.teleportPlayerToPoint(
                  p.targetPosition.x,
                  p.targetPosition.z,
                  `Portal atravesado: ${WORLD_ZONES[p.targetZone].name}`,
                );
              }
              this.pendingPortalId = null;
            }
          } else {
            wishDirX = dx / dist;
            wishDirZ = dz / dist;
            wishMagnitude = Math.min(1, dist / 1.2);
            this.playerFacing = Math.atan2(wishDirX, wishDirZ);
          }
        }
      }
    }

    // Keep exploration body synced with any external position/velocity impulse
    this.explorationBody.x = this.playerX;
    this.explorationBody.y = this.playerPosY;
    this.explorationBody.z = this.playerZ;
    this.explorationBody.vy = this.playerVelY;

    const jumpNow = this.pendingJumpRequest;
    this.pendingJumpRequest = false;

    const stepOut = stepPlayerExplorationBody(
      this.explorationBody,
      {
        wishDirX,
        wishDirZ,
        wishMagnitude,
        maxMoveSpeed: moveSpeed,
        jumpRequested: jumpNow,
        resolveWorld2D: (nx, nz) => resolveWorldPosition(nx, nz, 0.7),
      },
      dt,
    );

    this.playerX = this.explorationBody.x;
    this.playerPosY = this.explorationBody.y;
    this.playerZ = this.explorationBody.z;
    this.playerVelY = this.explorationBody.vy;

    // Indoor architecture visibility (retractable Keep roof / Mine tunnel roof)
    if (stepOut.support.indoorZone !== this.playerIndoorZone) {
      this.playerIndoorZone = stepOut.support.indoorZone;
      this.worldHandles.setIndoorZone(this.playerIndoorZone);
      if (this.playerIndoorZone === 'valdris_keep') {
        state.pushToast('Has entrado al Salón del Trono de la Ciudadela de Valdris.', 'info');
      } else if (this.playerIndoorZone === 'iron_mine_cave') {
        state.pushToast('Explorando el interior de la Mina de Hierro.', 'info');
      } else if (this.playerIndoorZone === 'forest_grotto') {
        state.pushToast('Has descubierto la Gruta de la Cascada.', 'info');
      }
    }

    // Jump takeoff dust & sound
    if (stepOut.jumped) {
      const takeoffColor = stepOut.water.inWater ? 0x7dd3fc : 0xd6d3d1;
      this.vfx.spawnBurst(this.playerX, this.playerPosY + 0.12, this.playerZ, takeoffColor, 7, 2.8);
      if (stepOut.water.inWater) {
        this.vfx.spawnRing(this.playerX, this.playerZ, 0x7dd3fc, 2.1, 0.42);
      }
      soundEngine.playLandingImpact(regionId, 3.6, this.playerX, this.playerZ);
    }

    // Solid landing impact on ground, bridges, or climbable 3D boulders
    if (stepOut.landed && stepOut.impactSpeed > 2.2) {
      const dustColor = stepOut.water.inWater
        ? 0x7dd3fc
        : stepOut.support.surfaceKind === 'rock'
          ? 0x94a3b8
          : 0xd6d3d1;
      soundEngine.playLandingImpact(regionId, stepOut.impactSpeed, this.playerX, this.playerZ);
      this.vfx.spawnDebrisBurst(
        this.playerX,
        this.playerPosY + 0.14,
        this.playerZ,
        dustColor,
        stepOut.fallHeight > 1.2 ? 9 : 5,
        stepOut.fallHeight > 1.2 ? 3.5 : 2.5,
      );
      if (stepOut.water.inWater) {
        this.vfx.spawnRing(this.playerX, this.playerZ, 0x7dd3fc, 2.6, 0.5);
      }
    }

    // Water wading splashes & circular ripples while walking through rivers & oasis lagoons
    this.waterSplashCooldown = Math.max(0, this.waterSplashCooldown - dt);
    const horizSpeed = Math.hypot(this.explorationBody.vx, this.explorationBody.vz);
    if (
      (stepOut.enteredWater || (stepOut.water.inWater && horizSpeed > 0.7)) &&
      this.waterSplashCooldown <= 0
    ) {
      this.waterSplashCooldown = stepOut.enteredWater ? 0.25 : 0.36;
      const splashY = Math.max(this.playerPosY + 0.15, stepOut.water.waterLevelY + 0.06);
      this.vfx.spawnBurst(this.playerX, splashY, this.playerZ, 0xbae6fd, stepOut.enteredWater ? 10 : 5, 2.4);
      this.vfx.spawnRing(this.playerX, this.playerZ, 0x7dd3fc, stepOut.enteredWater ? 2.2 : 1.5, 0.45);
    }

    // Auto-continue basic attack when standing in range of auto-attack target
    if (this.autoAttackSelected && state.selectedMonsterId && state.basicAttackCooldown <= 0) {
      const mob = this.monsters.find((m) => m.id === state.selectedMonsterId && m.alive);
      if (mob && isWithinAttackRange(this.playerX, this.playerZ, mob.x, mob.z, state.derived.attackRange)) {
        this.executeBasicAttack();
      }
    }

    return Math.min(1, horizSpeed / Math.max(1, moveSpeed));
  }

  private collectHerbNode(nodeId: string): void {
    const node = this.worldHandles.collectibles.find((c) => c.id === nodeId);
    if (!node || !node.available) return;
    node.available = false;
    node.respawnTimer = node.respawnSeconds;
    node.group.visible = false;

    const state = useGameStore.getState();
    soundEngine.playPickup(state.muted);
    this.vfx.spawnBurst(node.x, 0.8, node.z, 0x38bdf8, 12, 3.6);
    state.grantRewards({
      exp: 15,
      items: [{ itemId: node.itemId, quantity: 1 }],
      collectedItemId: node.itemId,
    });
    state.pushToast(`Recolectado: ${node.label}`, 'info');
  }

  private openHiddenChest(chestId: string): void {
    const ch = this.worldHandles.chests.find((c) => c.id === chestId);
    if (!ch || ch.opened) return;
    ch.opened = true;
    ch.respawnTimer = ch.respawnSeconds;

    const state = useGameStore.getState();
    soundEngine.playLevelUp(state.muted);
    this.vfx.spawnRing(ch.x, ch.z, 0xfbbf24, 3.2, 0.55);
    this.vfx.spawnBurst(ch.x, 1.0, ch.z, 0xfbbf24, 18, 4.2);
    state.grantRewards({
      gold: ch.goldReward,
      exp: ch.expReward,
      items: [{ itemId: ch.itemId, quantity: ch.itemQty }],
    });
    state.pushToast(`¡Cofre abierto: ${ch.label}!`, 'gold');
    state.pushCombatLog(`Abriste ${ch.label} (+${ch.goldReward} Oro, +${ch.expReward} EXP).`, 'gold');
  }

  private spawnWebTrap(x: number, z: number, radius: number, slowDuration: number): void {
    if (this.webTraps.length >= 6) {
      const oldest = this.webTraps.shift();
      if (oldest) {
        this.scene.remove(oldest.mesh);
        oldest.mesh.geometry.dispose();
        (oldest.mesh.material as THREE.Material).dispose();
      }
    }
    const mesh = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 18),
      new THREE.MeshBasicMaterial({
        map: this.textures.runeCircleTex,
        color: 0xd9f99d,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, getWalkableGroundHeight(x, z) + 0.08, z);
    this.scene.add(mesh);
    this.webTraps.push({
      mesh,
      x,
      z,
      radius,
      ttl: 11.0,
      slowDuration,
      triggeredCooldown: 0,
    });
  }

  private spawnEnemyProjectile(
    originX: number,
    originZ: number,
    targetX: number,
    targetZ: number,
    damage: number,
    colorHex: number,
    ownerSpecies: MonsterTypeId,
    ownerName: string,
  ): void {
    if (this.enemyProjectiles.length >= 10) return;
    const dx = targetX - originX;
    const dz = targetZ - originZ;
    const dist = Math.hypot(dx, dz) || 1;
    const speed = 11.5;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 10, 8),
      new THREE.MeshBasicMaterial({ color: colorHex }),
    );
    mesh.position.set(originX, 1.35, originZ);
    this.scene.add(mesh);
    this.enemyProjectiles.push({
      mesh,
      x: originX,
      z: originZ,
      vx: (dx / dist) * speed,
      vz: (dz / dist) * speed,
      ttl: 2.2,
      damage,
      ownerSpecies,
      ownerName,
    });
  }

  private updateHazardsAndProjectiles(dt: number, playing: boolean, playerInSafeZone: boolean): void {
    const state = useGameStore.getState();

    // Update Spider Web Traps
    for (let i = this.webTraps.length - 1; i >= 0; i--) {
      const trap = this.webTraps[i];
      trap.ttl -= dt;
      trap.triggeredCooldown = Math.max(0, trap.triggeredCooldown - dt);
      trap.mesh.rotation.z += dt * 0.45;
      if (playing && !playerInSafeZone && trap.triggeredCooldown <= 0 && this.dodgeInvulnTimer <= 0.01) {
        const d = Math.hypot(this.playerX - trap.x, this.playerZ - trap.z);
        if (d <= trap.radius) {
          trap.triggeredCooldown = 2.4;
          state.applyPlayerDebuff(trap.slowDuration, 0);
          state.pushFloatingDamage({
            x: this.playerX,
            y: 2.3,
            z: this.playerZ,
            text: '¡TELARAÑA!',
            tone: 'debuff',
            isPlayerHurt: true,
          });
          state.pushToast('¡Atrapado en telaraña! Velocidad reducida.', 'warning');
        }
      }
      if (trap.ttl <= 0) {
        this.scene.remove(trap.mesh);
        trap.mesh.geometry.dispose();
        (trap.mesh.material as THREE.Material).dispose();
        this.webTraps.splice(i, 1);
      }
    }

    // Update Demon & Boss Dark Magic Projectiles (dodgeable & blockable!)
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const proj = this.enemyProjectiles[i];
      proj.ttl -= dt;
      proj.x += proj.vx * dt;
      proj.z += proj.vz * dt;
      proj.mesh.position.set(proj.x, 1.35, proj.z);
      proj.mesh.rotation.y += dt * 6;

      let hit = false;
      if (playing && !playerInSafeZone) {
        const d = Math.hypot(this.playerX - proj.x, this.playerZ - proj.z);
        if (d <= 1.2) {
          hit = true;
          this.resolveIncomingPlayerHit({
            rawAttack: proj.damage,
            attackerSpecies: proj.ownerSpecies,
            attackerName: proj.ownerName,
            attackerX: proj.x,
            attackerZ: proj.z,
            critChance: 0.1,
            sourceLabel: 'Proyectil oscuro',
          });
        }
      }

      if (hit || proj.ttl <= 0) {
        this.scene.remove(proj.mesh);
        proj.mesh.geometry.dispose();
        (proj.mesh.material as THREE.Material).dispose();
        this.enemyProjectiles.splice(i, 1);
      }
    }
  }

  private startDynamicWorldEvent(def: DynamicWorldEventDef): void {
    this.activeEventDef = def;
    this.activeEventRemaining = def.durationSeconds;
    this.activeEventDefeated = 0;

    // Spawn event raiders if entity count allows
    if (this.monsters.length < 52) {
      for (let i = 0; i < def.spawnCount; i++) {
        const angle = (i / Math.max(1, def.spawnCount)) * Math.PI * 2;
        const sx = def.x + Math.cos(angle) * 4.5;
        const sz = def.z + Math.sin(angle) * 4.5;
        this.spawnMonsterEntity({
          id: `evt_mob_${def.id}_${++this.summonSerial}`,
          type: def.spawnType,
          regionId: def.regionId,
          tier: i === 0 ? 'elite' : 'normal',
          packId: `pack_${def.id}`,
          homeX: sx,
          homeZ: sz,
          patrolRadius: 4.5,
          isSummoned: true,
          eventId: def.id,
        });
      }
    }

    const state = useGameStore.getState();
    state.setActiveWorldEvent({
      id: def.id,
      title: def.title,
      description: def.description,
      regionId: def.regionId,
      x: def.x,
      z: def.z,
      remainingSec: Math.ceil(this.activeEventRemaining),
      defeated: 0,
      required: def.spawnCount,
    });
    state.pushToast(`Evento Mundial: ${def.title} (${WORLD_ZONES[def.regionId].shortName})`, 'gold');
    state.pushCombatLog(`Evento dinámico activo: ${def.title}.`, 'gold');
  }

  private completeActiveWorldEvent(): void {
    const def = this.activeEventDef;
    if (!def) return;
    this.activeEventDef = null;
    this.nextEventCooldown = 28;
    const state = useGameStore.getState();
    state.setActiveWorldEvent(null);
    state.grantRewards({
      gold: def.rewardGold,
      exp: def.rewardExp,
      items: [{ itemId: def.rewardItemId, quantity: 1 }],
    });
    state.pushToast(`¡Evento completado: ${def.title}!`, 'gold');
    state.pushCombatLog(`¡Evento completado! +${def.rewardGold} Oro, +${def.rewardExp} EXP.`, 'gold');
  }

  private updateLivingWorldSystems(dt: number, playing: boolean): void {
    // 1. Gentle 24h Day/Night cycle (1 game hour ≈ 22 real seconds)
    this.timeOfDayHours = (this.timeOfDayHours + dt / 22) % 24;

    // 2. Chunk Streaming, Region & POI Discovery (throttled ~2Hz)
    this.streamSyncAccum += dt;
    const zone = getZoneAtPosition(this.playerX, this.playerZ);
    if (this.streamSyncAccum >= 0.48 || zone.id !== this.lastKnownRegion) {
      this.streamSyncAccum = 0;
      const streamed = this.worldHandles.updateStreaming(this.playerX, this.playerZ, zone.id);
      const state = useGameStore.getState();
      if (zone.id !== this.lastKnownRegion) {
        this.lastKnownRegion = zone.id;
        this.activeWeather = zone.atmosphere.defaultWeather;
        this.worldHandles.setWeather(this.activeWeather);
        this.weatherRotateTimer = 38;
        if (playing) state.discoverRegion(zone.id);
      }
      if (playing) {
        for (let i = 0; i < POINTS_OF_INTEREST.length; i++) {
          const poi = POINTS_OF_INTEREST[i];
          if (poi.regionId !== zone.id) continue;
          if (!state.discoveredPois.includes(poi.id)) {
            if (Math.hypot(this.playerX - poi.x, this.playerZ - poi.z) <= poi.discoverRadius) {
              state.discoverPoi(poi.id, poi.name);
            }
          }
        }
      }
      state.setEnvironmentState(this.activeWeather, this.timeOfDayHours, streamed);
    }

    // 3. Periodic regional weather rotation
    this.weatherRotateTimer -= dt;
    if (this.weatherRotateTimer <= 0) {
      this.weatherRotateTimer = 46;
      const pool = zone.atmosphere.weatherPool;
      const idx = (pool.indexOf(this.activeWeather) + 1) % pool.length;
      this.activeWeather = pool[idx];
      this.worldHandles.setWeather(this.activeWeather);
    }

    // 4. Dynamic World Events rotation
    if (playing) {
      if (this.activeEventDef) {
        this.activeEventRemaining -= dt;
        if (this.activeEventRemaining <= 0) {
          const expiredId = this.activeEventDef.id;
          this.activeEventDef = null;
          this.nextEventCooldown = 25;
          useGameStore.getState().setActiveWorldEvent(null);
          // Cleanup remaining temporary raiders from expired event
          for (let i = this.monsters.length - 1; i >= 0; i--) {
            if (this.monsters[i].eventId === expiredId) {
              this.removeTemporaryMonster(this.monsters[i]);
            }
          }
        }
      } else {
        this.nextEventCooldown -= dt;
        if (this.nextEventCooldown <= 0) {
          const nextDef = DYNAMIC_WORLD_EVENTS[this.nextEventCursor % DYNAMIC_WORLD_EVENTS.length];
          this.nextEventCursor += 1;
          this.startDynamicWorldEvent(nextDef);
        }
      }
    }
  }

  private updateMonsters(dt: number, elapsed: number): void {
    const state = useGameStore.getState();
    const playerInSafeZone = getZoneAtPosition(this.playerX, this.playerZ).safeZone;
    const playing = state.screen === 'playing';
    const isMobileOrLow = this.deviceCaps.isMobile || state.graphicsQuality === 'low';
    this.playerCombatNoiseTimer = Math.max(0, this.playerCombatNoiseTimer - dt);

    // Update active spider web traps & dark magic projectiles
    this.updateHazardsAndProjectiles(dt, playing, playerInSafeZone);

    // Crowd attack token pool (max 3 simultaneous melee attackers)
    let activeAttackerTokens = 0;
    for (let i = 0; i < this.monsters.length; i++) {
      const m = this.monsters[i];
      if (
        m.alive &&
        (m.aiState === 'telegraph' || m.aiState === 'attack' || m.aiState === 'charge_windup')
      ) {
        activeAttackerTokens += 1;
      }
    }

    let visibleCount = 0;
    const monsterLoadRadius = this.activeProfile.monsterLoadRadius;
    const batterySaver = state.batterySaverMode;

    for (let i = this.monsters.length - 1; i >= 0; i--) {
      const mob = this.monsters[i];
      const arch = MONSTER_ARCHETYPES[mob.type];

      if (mob.hitFlashTimer > 0) {
        mob.hitFlashTimer -= dt;
        if (mob.hitFlashTimer <= 0) mob.rig.setHitFlash(false);
      }
      if (mob.hitReactionTimer > 0) {
        mob.hitReactionTimer = Math.max(0, mob.hitReactionTimer - dt);
        if (mob.hitReactionTimer <= 0) mob.hitReactionType = 'none';
      }

      // Smooth 3D gravity + surface-friction knockback physics over sculpted 3D terrain
      const mobGroundY = getWalkableGroundHeight(mob.x, mob.z);
      if (
        Math.hypot(mob.knockbackVelX, mob.knockbackVelZ) > 0.04 ||
        mob.y > mobGroundY + 0.03 ||
        mob.vy > 0
      ) {
        const mobSurface = sampleTerrainSurface(mob.x, mob.z, mob.regionId);
        const mobBody: KinematicBody3D = {
          x: mob.x,
          y: mob.y,
          z: mob.z,
          vx: mob.knockbackVelX,
          vy: mob.vy,
          vz: mob.knockbackVelZ,
          massKg: mob.massKg,
          grounded: mob.y <= mobGroundY + 0.02 && mob.vy <= 0,
        };
        const mobStep = stepKinematicBody3D(
          mobBody,
          dt,
          mobSurface,
          (nx, nz) => {
            const res = resolveWorldPosition(nx, nz, 0.7);
            return getZoneAtPosition(res.x, res.z).safeZone ? { x: mob.x, z: mob.z } : res;
          },
          mobGroundY,
        );
        mob.x = mobBody.x;
        mob.y = mobBody.y;
        mob.z = mobBody.z;
        mob.knockbackVelX = mobBody.vx;
        mob.vy = mobBody.vy;
        mob.knockbackVelZ = mobBody.vz;
        if (mobStep.landed && mobStep.impactSpeed > 3.0) {
          soundEngine.playLandingImpact(mob.regionId, mobStep.impactSpeed, mob.x, mob.z);
        }
      } else {
        mob.y = mobGroundY;
      }

      if (mob.aiState === 'dying') {
        mob.dyingTimer += dt;
        const prog = Math.min(1, mob.dyingTimer / 0.45);
        mob.rig.updateAnimation({
          dt,
          elapsed,
          aiState: 'dying',
          dyingProgress: prog,
          telegraphProgress: 0,
          hpRatio: 0,
          inFrustum: true,
          animStride: 1,
          moveSpeedRatio: 0,
        });
        if (mob.dyingTimer >= 0.45) {
          if (mob.isSummoned) {
            this.removeTemporaryMonster(mob);
            continue;
          }
          mob.aiState = 'dead';
          mob.brain.state = 'dead';
          mob.respawnTimer = arch.respawnSeconds;
          mob.rig.updateAnimation({
            dt,
            elapsed,
            aiState: 'dead',
            dyingProgress: 1,
            telegraphProgress: 0,
            hpRatio: 0,
            inFrustum: false,
            animStride: 0,
            moveSpeedRatio: 0,
          });
        }
        continue;
      }

      if (mob.aiState === 'dead') {
        mob.respawnTimer -= dt;
        if (mob.respawnTimer <= 0) {
          mob.alive = true;
          mob.hp = mob.maxHp;
          mob.x = mob.homeX;
          mob.z = mob.homeZ;
          mob.aiState = 'idle';
          mob.brain.state = 'idle';
          mob.brain.enraged = false;
          mob.brain.guardTimer = 0;
          mob.brain.memory.hasTarget = false;
          mob.brain.memory.alliesDeadCount = 0;
          mob.staggerTimer = 0;
          mob.knockbackVelX = 0;
          mob.knockbackVelZ = 0;
          mob.y = getWalkableGroundHeight(mob.x, mob.z);
          mob.vy = 0;
          mob.hitReactionTimer = 0;
          mob.hitReactionType = 'none';
          mob.lastMoveSpeedRatio = 0;
          if (mob.brain.boss) {
            mob.brain.boss.phase = 1;
            mob.brain.boss.summonsTriggeredPhase2 = false;
            mob.brain.boss.summonsTriggeredPhase3 = false;
            mob.brain.boss.vulnerabilityTimer = 0;
          }
          mob.attackCooldown = 0.5;
          mob.moveOrder = null;
          mob.chargeTarget = null;
          mob.rig.root.position.set(mob.x, mob.y, mob.z);
        }
        continue;
      }

      mob.attackCooldown = Math.max(0, mob.attackCooldown - dt);
      const distToPlayer = Math.hypot(this.playerX - mob.x, this.playerZ - mob.z);
      const distToHome = Math.hypot(mob.homeX - mob.x, mob.homeZ - mob.z);

      // Tiered AI LOD scheduling — far-away monsters (>88m) stay suspended cleanly for mobile CPU savings
      const aiLod = computeAiLodTier(distToPlayer, isMobileOrLow);
      mob.brain.lodTier = aiLod;
      if (aiLod === 'suspended') {
        mob.rig.setLodTier('culled');
        continue;
      }

      // Lazy on-demand GLB loading when player approaches
      if (distToPlayer <= monsterLoadRadius) {
        mob.rig.ensureGlbLoaded();
      }

      // Distance-based visual LOD & true Camera Frustum Culling
      const lodTier = getLodLevelForDistance(distToPlayer, state.graphicsQuality);
      mob.rig.setLodTier(lodTier);
      _cullSphere.center.set(mob.x, mob.y + (arch.isBoss ? 2.0 : 1.1), mob.z);
      _cullSphere.radius = arch.isBoss ? 4.2 : 2.3;
      const inFrustum = lodTier !== 'culled' && _cameraFrustum.intersectsSphere(_cullSphere);
      if (inFrustum) visibleCount += 1;
      const animStride = getAnimationUpdateStride(lodTier, inFrustum, batterySaver);

      // Stagger / Poise-break recovery freeze (enemy visibly reels and cannot advance/attack)
      if (mob.staggerTimer > 0) {
        mob.staggerTimer = Math.max(0, mob.staggerTimer - dt);
        mob.moveOrder = null;
        mob.rig.root.position.set(mob.x, mob.y, mob.z);
        mob.rig.root.rotation.y = mob.facingAngle;
        if (inFrustum) mob.rig.hpBarGroup.quaternion.copy(this.camera.quaternion);
        mob.rig.updateAnimation({
          dt,
          elapsed,
          aiState: 'vulnerable',
          dyingProgress: 0,
          telegraphProgress: 0,
          hpRatio: mob.hp / mob.maxHp,
          inFrustum,
          animStride,
          isEnraged: mob.brain.enraged,
          isGuarding: false,
          moveSpeedRatio: 0,
          hitReactionTimer: mob.hitReactionTimer,
          hitReactionType: mob.hitReactionType,
          bossPhase: mob.brain.boss?.phase,
        });
        continue;
      }

      // Active Telegraph / Charge Windup Execution
      if (mob.aiState === 'telegraph' || mob.aiState === 'charge_windup') {
        mob.telegraphTimer += dt;
        const aimX = mob.chargeTarget ? mob.chargeTarget.x : this.playerX;
        const aimZ = mob.chargeTarget ? mob.chargeTarget.z : this.playerZ;
        mob.facingAngle = Math.atan2(aimX - mob.x, aimZ - mob.z);
        const dur = Math.max(0.2, mob.telegraphDurationActive);
        const prog = Math.min(1, mob.telegraphTimer / dur);

        if (mob.telegraphTimer >= dur) {
          // Lunge / Bull-Rush forward movement for Wolves & Orcs
          if (mob.chargeTarget) {
            const cdx = mob.chargeTarget.x - mob.x;
            const cdz = mob.chargeTarget.z - mob.z;
            const cDist = Math.hypot(cdx, cdz) || 1;
            const dashStep = Math.min(mob.type === 'orc' ? 4.2 : 2.6, Math.max(0, cDist - 1.1));
            const res = resolveWorldPosition(
              mob.x + (cdx / cDist) * dashStep,
              mob.z + (cdz / cDist) * dashStep,
              0.7,
            );
            if (!getZoneAtPosition(res.x, res.z).safeZone) {
              mob.x = res.x;
              mob.z = res.z;
            }
            mob.chargeTarget = null;
          }

          mob.aiState = 'attack';
          mob.brain.state = 'attack';
          mob.attackAnimTimer = 0.28;
          mob.attackCooldown = arch.attackCooldown * DIFFICULTY_TIER_MODIFIERS[mob.tier].cooldownMult;

          // Species / Boss AoE impact VFX + melee slash sync
          const slashHex = arch.isBoss
            ? mob.type === 'dragon'
              ? 0xf97316
              : mob.type === 'catacomb_lord'
                ? 0xa855f7
                : 0xdc2626
            : mob.type === 'golem'
              ? 0x22d3ee
              : mob.type === 'orc'
                ? 0xf59e0b
                : 0xef4444;
          if (mob.type !== 'demon') {
            this.vfx.spawnSlashArc(
              mob.x,
              mob.z,
              mob.facingAngle,
              slashHex,
              arch.isBoss ? 1.85 : 1.1,
              mob.type === 'dragon' ? 'fire' : mob.type === 'golem' ? 'earth' : 'physical',
              mob.type === 'golem' || mob.type === 'orc' ? 'heavy_slam' : 'fast_slash',
            );
          }
          if (arch.isBoss) {
            this.vfx.spawnRing(mob.x, mob.z, slashHex, mob.telegraphAoeRadius, 0.55);
            this.vfx.spawnBurst(mob.x, 1.0, mob.z, slashHex, 18, 4.8);
            this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.36);
          } else if (mob.type === 'golem' || mob.type === 'orc') {
            this.vfx.spawnRing(mob.x, mob.z, slashHex, mob.telegraphAoeRadius, 0.44);
            this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.22);
          }

          const strikeDist = Math.hypot(this.playerX - mob.x, this.playerZ - mob.z);
          if (playing && !playerInSafeZone && strikeDist <= mob.telegraphAoeRadius) {
            this.resolveIncomingPlayerHit({
              rawAttack: Math.round(mob.attack * mob.attackDamageMult),
              attackerSpecies: mob.type,
              attackerName: mob.name,
              attackerX: mob.x,
              attackerZ: mob.z,
              critChance: arch.isBoss ? 0.16 : 0.08,
              stunDuration: mob.telegraphStunDuration,
            });
          }
        }

        mob.rig.root.position.set(mob.x, mob.y, mob.z);
        mob.rig.root.rotation.y = mob.facingAngle;
        if (inFrustum) mob.rig.hpBarGroup.quaternion.copy(this.camera.quaternion);
        mob.rig.updateAnimation({
          dt,
          elapsed,
          aiState: mob.aiState,
          dyingProgress: 0,
          telegraphProgress: prog,
          hpRatio: mob.hp / mob.maxHp,
          inFrustum,
          animStride,
          isEnraged: mob.brain.enraged,
          isGuarding: mob.brain.guardTimer > 0,
          moveSpeedRatio: 0,
          hitReactionTimer: mob.hitReactionTimer,
          hitReactionType: mob.hitReactionType,
          bossPhase: mob.brain.boss?.phase,
        });
        continue;
      }

      if (mob.aiState === 'attack' || mob.aiState === 'counter_attack') {
        mob.attackAnimTimer -= dt;
        if (mob.attackAnimTimer <= 0) {
          mob.aiState = 'chase';
          mob.brain.state = 'chase';
        }
      } else {
        // Throttled Tactical AI Brain Evaluation (12.5Hz full, 4Hz simplified, 1.5Hz reduced)
        mob.brain.aiTickAccum += dt;
        const tickInterval = getAiUpdateInterval(aiLod);
        if (mob.brain.aiTickAccum >= tickInterval) {
          const aiDt = mob.brain.aiTickAccum;
          mob.brain.aiTickAccum = 0;

          getObstaclesNearInto(mob.x, mob.z, 14, this.nearObstaclesScratch);
          updateEnemyPerception({
            brain: mob.brain,
            mobX: mob.x,
            mobZ: mob.z,
            mobFacing: mob.facingAngle,
            playerX: this.playerX,
            playerZ: this.playerZ,
            playerInSafeZone: playerInSafeZone || !playing,
            playerMadeCombatNoise: this.playerCombatNoiseTimer > 0,
            elapsed,
            dt: aiDt,
            obstacles: this.nearObstaclesScratch,
          });

          // Build nearby allies snapshot into reusable scratch array (zero GC)
          const nearbyAllies = this.nearbyAlliesScratch;
          nearbyAllies.length = 0;
          let packSlotIndex = 0;
          let packSize = 1;
          for (let j = 0; j < this.monsters.length; j++) {
            const other = this.monsters[j];
            if (!other.alive || other.id === mob.id) continue;
            const samePack = Boolean(mob.packId && other.packId === mob.packId);
            const dx = other.x - mob.x;
            const dz = other.z - mob.z;
            const closeEnough = dx * dx + dz * dz <= 16 * 16;
            if (samePack || closeEnough) {
              nearbyAllies.push({
                id: other.id,
                species: other.type,
                tier: other.tier,
                packId: other.packId,
                x: other.x,
                z: other.z,
                hpRatio: other.hp / other.maxHp,
                alive: other.alive,
                state: other.aiState,
              });
              if (samePack) {
                packSize += 1;
                if (other.id < mob.id) packSlotIndex += 1;
              }
            }
          }

          const cmd = evaluateEnemyTactics({
            brain: mob.brain,
            mobX: mob.x,
            mobZ: mob.z,
            homeX: mob.homeX,
            homeZ: mob.homeZ,
            hpRatio: mob.hp / mob.maxHp,
            attackCooldown: mob.attackCooldown,
            telegraphDuration: arch.telegraphDuration,
            playerX: this.playerX,
            playerZ: this.playerZ,
            playerInSafeZone: playerInSafeZone || !playing,
            elapsed,
            dt: aiDt,
            nearbyAllies,
            canAcquireAttackToken: activeAttackerTokens < 3 || Boolean(arch.isBoss),
            packSlotIndex,
            packSize,
          });

          mob.aiState = mob.brain.state;

          if (cmd.type === 'move') {
            mob.moveOrder = {
              x: cmd.targetX,
              z: cmd.targetZ,
              speedMult: cmd.speedMult,
              lookAtPlayer: cmd.lookAtPlayer,
            };
          } else if (cmd.type === 'telegraph_melee') {
            mob.moveOrder = null;
            mob.chargeTarget = null;
            mob.aiState = 'telegraph';
            mob.brain.state = 'telegraph';
            mob.telegraphTimer = 0;
            mob.telegraphDurationActive = cmd.duration;
            mob.telegraphAoeRadius = cmd.aoeRadius ?? arch.attackRange + 0.9;
            mob.telegraphStunDuration = cmd.stunDuration ?? 0;
            mob.attackDamageMult = cmd.damageMult;
            activeAttackerTokens += 1;
          } else if (cmd.type === 'telegraph_charge') {
            mob.moveOrder = null;
            mob.chargeTarget = { x: cmd.targetX, z: cmd.targetZ };
            mob.aiState = 'charge_windup';
            mob.brain.state = 'charge_windup';
            mob.telegraphTimer = 0;
            mob.telegraphDurationActive = cmd.duration;
            mob.telegraphAoeRadius = arch.attackRange + 1.1;
            mob.telegraphStunDuration = mob.type === 'orc' ? 0.75 : 0;
            mob.attackDamageMult = cmd.damageMult;
            activeAttackerTokens += 1;
          } else if (cmd.type === 'cast_projectile') {
            mob.moveOrder = null;
            mob.facingAngle = Math.atan2(cmd.targetX - mob.x, cmd.targetZ - mob.z);
            mob.attackAnimTimer = 0.35;
            this.vfx.spawnBurst(mob.x, 1.5, mob.z, cmd.colorHex, 10, 3.6);
            this.spawnEnemyProjectile(
              mob.x,
              mob.z,
              cmd.targetX,
              cmd.targetZ,
              Math.round(mob.attack * cmd.damageMult),
              cmd.colorHex,
              mob.type,
              mob.name,
            );
          } else if (cmd.type === 'place_web_trap') {
            mob.moveOrder = null;
            mob.facingAngle = Math.atan2(cmd.x - mob.x, cmd.z - mob.z);
            this.spawnWebTrap(cmd.x, cmd.z, cmd.radius, cmd.slowDuration);
            this.vfx.spawnRing(cmd.x, cmd.z, 0x84cc16, cmd.radius, 0.5);
          } else if (cmd.type === 'blink_teleport') {
            mob.moveOrder = null;
            this.vfx.spawnBurst(mob.x, 1.3, mob.z, 0xa855f7, 14, 4.0);
            const dest = resolveWorldPosition(cmd.targetX, cmd.targetZ, 0.7);
            if (!getZoneAtPosition(dest.x, dest.z).safeZone) {
              mob.x = dest.x;
              mob.z = dest.z;
            }
            mob.facingAngle = Math.atan2(this.playerX - mob.x, this.playerZ - mob.z);
            this.vfx.spawnRing(mob.x, mob.z, 0xdc2626, 2.4, 0.45);
          } else if (cmd.type === 'summon_minions') {
            mob.moveOrder = null;
            this.vfx.spawnRing(mob.x, mob.z, 0xa855f7, 4.8, 0.65);
            state.pushToast(`${mob.name} invoca refuerzos.`, 'warning');
            if (this.monsters.length < 52) {
              for (let sIdx = 0; sIdx < cmd.count; sIdx++) {
                const a = (sIdx / Math.max(1, cmd.count)) * Math.PI * 2 + 0.7;
                const res = resolveWorldPosition(mob.x + Math.cos(a) * 4.2, mob.z + Math.sin(a) * 4.2, 0.7);
                const spawned = this.spawnMonsterEntity({
                  id: `summon_${mob.id}_${++this.summonSerial}`,
                  type: cmd.minionType,
                  regionId: mob.regionId,
                  tier: 'normal',
                  packId: mob.packId,
                  homeX: res.x,
                  homeZ: res.z,
                  patrolRadius: 5.0,
                  isSummoned: true,
                });
                receivePackAlert(spawned.brain, this.playerX, this.playerZ, elapsed);
              }
            }
          } else if (cmd.type === 'shield_guard') {
            mob.moveOrder = null;
            mob.facingAngle = Math.atan2(this.playerX - mob.x, this.playerZ - mob.z);
            this.vfx.spawnRing(mob.x, mob.z, 0x38bdf8, 1.9, 0.4);
          } else if (cmd.type === 'counter_strike') {
            mob.moveOrder = null;
            mob.aiState = 'counter_attack';
            mob.attackAnimTimer = 0.34;
            mob.facingAngle = Math.atan2(this.playerX - mob.x, this.playerZ - mob.z);
            this.vfx.spawnSlashArc(mob.x, mob.z, mob.facingAngle, 0x38bdf8, 1.35);
            if (playing && !playerInSafeZone && distToPlayer <= arch.attackRange + 1.1) {
              this.resolveIncomingPlayerHit({
                rawAttack: Math.round(mob.attack * cmd.damageMult),
                attackerSpecies: mob.type,
                attackerName: mob.name,
                attackerX: mob.x,
                attackerZ: mob.z,
                critChance: 0.14,
                sourceLabel: 'Contraataque',
              });
            }
          } else if (cmd.type === 'enrage_roar') {
            mob.moveOrder = null;
            this.vfx.spawnRing(mob.x, mob.z, 0xef4444, 4.2, 0.55);
            this.vfx.spawnBurst(mob.x, 1.4, mob.z, 0xef4444, 16, 4.4);
            state.pushToast(`¡${mob.name} entra en Furia!`, 'warning');
          } else if (cmd.type === 'boss_phase_shift') {
            mob.moveOrder = null;
            this.vfx.spawnRing(mob.x, mob.z, 0xf59e0b, 6.2, 0.7);
            this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.45);
            combatEventBus.emit({
              type: 'boss_phase_shift',
              targetId: mob.id,
              species: mob.type,
              phase: cmd.phase,
              x: mob.x,
              z: mob.z,
            });
            state.pushToast(`¡${mob.name} entra en FASE ${cmd.phase}!`, 'warning');
            state.pushCombatLog(`${mob.name} desata su Fase ${cmd.phase}.`, 'danger');
          } else if (cmd.type === 'alert_pack') {
            for (let j = 0; j < this.monsters.length; j++) {
              const ally = this.monsters[j];
              if (ally.alive && ally.id !== mob.id && mob.packId && ally.packId === mob.packId) {
                receivePackAlert(ally.brain, cmd.targetX, cmd.targetZ, elapsed);
              }
            }
          } else if (cmd.type === 'none' && mob.brain.memory.hasTarget) {
            mob.moveOrder = null;
            mob.facingAngle = Math.atan2(this.playerX - mob.x, this.playerZ - mob.z);
          } else if (cmd.type === 'none' && !mob.brain.memory.hasTarget) {
            mob.moveOrder = null;
          }
        }

        // Smooth per-frame locomotion from latest tactical order OR peaceful patrol
        const preX = mob.x;
        const preZ = mob.z;
        if (mob.moveOrder) {
          const mdx = mob.moveOrder.x - mob.x;
          const mdz = mob.moveOrder.z - mob.z;
          const mDist = Math.hypot(mdx, mdz);
          if (mDist > 0.25) {
            const nx = mdx / mDist;
            const nz = mdz / mDist;
            const step = Math.min(mDist, arch.moveSpeed * mob.moveOrder.speedMult * dt);
            const nextPos = resolveWorldPosition(mob.x + nx * step, mob.z + nz * step, 0.7);
            // Keep monsters out of Ciudadela de Valdris safe zone
            if (!getZoneAtPosition(nextPos.x, nextPos.z).safeZone) {
              mob.x = nextPos.x;
              mob.z = nextPos.z;
            }
            mob.facingAngle = mob.moveOrder.lookAtPlayer
              ? Math.atan2(this.playerX - mob.x, this.playerZ - mob.z)
              : Math.atan2(nx, nz);
          }
          if (mob.aiState === 'return') {
            mob.hp = Math.min(mob.maxHp, mob.hp + mob.maxHp * 0.22 * dt);
          }
        } else if (!mob.brain.memory.hasTarget && mob.aiState !== 'vulnerable') {
          if (distToHome > mob.patrolRadius + 1.4) {
            mob.aiState = 'return';
            mob.brain.state = 'return';
            const nx = (mob.homeX - mob.x) / (distToHome || 1);
            const nz = (mob.homeZ - mob.z) / (distToHome || 1);
            mob.x += nx * arch.moveSpeed * 1.05 * dt;
            mob.z += nz * arch.moveSpeed * 1.05 * dt;
            mob.facingAngle = Math.atan2(nx, nz);
            mob.hp = Math.min(mob.maxHp, mob.hp + mob.maxHp * 0.2 * dt);
          } else {
            const pdx = mob.patrolTargetX - mob.x;
            const pdz = mob.patrolTargetZ - mob.z;
            const pDist = Math.hypot(pdx, pdz);
            if (pDist < 0.45) {
              mob.aiState = 'idle';
              mob.brain.state = 'idle';
              mob.patrolWait -= dt;
              if (mob.patrolWait <= 0) {
                const angle = Math.random() * Math.PI * 2;
                const rad = Math.random() * mob.patrolRadius;
                const candX = mob.homeX + Math.cos(angle) * rad;
                const candZ = mob.homeZ + Math.sin(angle) * rad;
                if (!getZoneAtPosition(candX, candZ).safeZone) {
                  mob.patrolTargetX = candX;
                  mob.patrolTargetZ = candZ;
                }
                mob.patrolWait = 1.6 + Math.random() * 2.4;
              }
            } else {
              mob.aiState = 'patrol';
              mob.brain.state = 'patrol';
              const nx = pdx / pDist;
              const nz = pdz / pDist;
              mob.x += nx * (arch.moveSpeed * 0.46) * dt;
              mob.z += nz * (arch.moveSpeed * 0.46) * dt;
              mob.facingAngle = Math.atan2(nx, nz);
            }
          }
        }
        const mobMoved = Math.hypot(mob.x - preX, mob.z - preZ);
        const rawMobRatio = dt > 0.0005 ? mobMoved / (dt * Math.max(0.5, arch.moveSpeed)) : 0;
        mob.lastMoveSpeedRatio = THREE.MathUtils.damp(
          mob.lastMoveSpeedRatio,
          Math.min(1.3, rawMobRatio),
          12,
          dt,
        );
      }

      const settledMobGroundY = getWalkableGroundHeight(mob.x, mob.z);
      if (mob.vy <= 0 && mob.y <= settledMobGroundY + 0.14) {
        mob.y = settledMobGroundY;
      }
      mob.rig.root.position.set(mob.x, mob.y, mob.z);
      mob.rig.root.rotation.y = mob.facingAngle;
      if (inFrustum) mob.rig.hpBarGroup.quaternion.copy(this.camera.quaternion);
      mob.rig.updateAnimation({
        dt,
        elapsed,
        aiState: mob.aiState,
        dyingProgress: 0,
        telegraphProgress: 0,
        hpRatio: mob.hp / mob.maxHp,
        inFrustum,
        animStride,
        isEnraged: mob.brain.enraged,
        isGuarding: mob.brain.guardTimer > 0,
        moveSpeedRatio: mob.lastMoveSpeedRatio,
        hitReactionTimer: mob.hitReactionTimer,
        hitReactionType: mob.hitReactionType,
        bossPhase: mob.brain.boss?.phase,
      });
    }
    this.visibleMonsterCount = visibleCount;
  }

  private projectWorldPoint(wx: number, wy: number, wz: number): { x: number; y: number; visible: boolean } {
    this.camera.updateMatrixWorld();
    _projVec.set(wx, wy, wz);
    _projVec.project(this.camera);
    const visible = _projVec.z >= -1 && _projVec.z <= 1;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    return {
      x: ((_projVec.x + 1) / 2) * width,
      y: ((-_projVec.y + 1) / 2) * height,
      visible,
    };
  }

  private stepFrame = (now: number) => {
    if (this.disposed || this.isBackgroundPaused) return;

    const state = useGameStore.getState();

    // Pause/idle-throttle the main world WebGL loop when Character Forge 3D, Pause Screen, or large modal panels are active
    if (
      state.screen === 'character_creation' ||
      state.screen === 'paused' ||
      state.activePanel !== 'none'
    ) {
      this.lastTimestamp = now;
      this.frameId = window.setTimeout(() => this.stepFrame(performance.now()), 220);
      return;
    }

    // Target FPS pacing on mobile GPU (e.g., Battery Saver 30 FPS or Android Básico 30 FPS)
    const targetFpsCap = state.batterySaverMode
      ? 30
      : this.activeProfile.targetFps < 60
        ? this.activeProfile.targetFps
        : 0;
    if (!this.isSoftwareGl && targetFpsCap > 0) {
      const minIntervalMs = 1000 / targetFpsCap - 1.5;
      if (now - this.lastRenderTimeMs < minIntervalMs) {
        this.frameId = requestAnimationFrame(this.stepFrame);
        return;
      }
    }
    this.lastRenderTimeMs = now;

    const rawDt = Math.max(0.001, (now - this.lastTimestamp) / 1000);
    const dt = Math.min(rawDt, 0.05);
    this.lastTimestamp = now;
    this.elapsed += dt;

    // Update real measured frame timings & hysteresis DRS controller (ignore pause/modal spikes)
    if (rawDt <= 0.35) {
      const frameMs = rawDt * 1000;
      this.smoothedFrameMs = this.smoothedFrameMs * 0.85 + frameMs * 0.15;
      this.fpsWindowFrames += 1;
      this.fpsWindowTime += rawDt;
      if (this.fpsWindowTime >= 0.9) {
        this.rollingAvgFps = this.fpsWindowFrames / this.fpsWindowTime;
        this.fpsWindowFrames = 0;
        this.fpsWindowTime = 0;
      }
      if (!this.isSoftwareGl && state.dynamicResolutionEnabled) {
        const drsRes = this.drsController.recordFrame(rawDt);
        if (drsRes.changed) {
          this.applyEffectivePixelRatio();
        }
      }
    }

    // Update camera frustum once per frame for true zero-GC culling of monsters & NPCs
    this.camera.updateMatrixWorld();
    _projScreenMatrix.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    _cameraFrustum.setFromProjectionMatrix(_projScreenMatrix);

    // Update world ambient animations (streamed regions, GPU foliage wind, portals, torches, doors, destructibles)
    this.worldHandles.updateWorldAnimations(
      this.elapsed,
      dt,
      this.playerX,
      this.playerZ,
      this.playerPosY,
    );
    this.updateLivingWorldSystems(dt, state.screen === 'playing');
    let visNpcs = 0;
    for (let i = 0; i < this.npcRigs.length; i++) {
      const npc = this.npcRigs[i];
      _cullSphere.center.set(npc.root.position.x, npc.root.position.y + 1.1, npc.root.position.z);
      _cullSphere.radius = 2.0;
      const inView = _cameraFrustum.intersectsSphere(_cullSphere);
      npc.root.visible = inView;
      if (inView) {
        visNpcs += 1;
        npc.update(this.elapsed);
      }
    }
    this.visibleNpcCount = visNpcs;

    // Hitstop ticks in real dt while pausing simulation physics briefly on heavy crits/kills
    const simDt = this.hitstopTimer > 0 ? 0 : dt;
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
    }

    // Update Auto-Combat Helper (MU-Helper style) when enabled in Pradera
    if (
      state.screen === 'playing' &&
      state.autoCombatEnabled &&
      state.activePanel === 'none' &&
      !state.activeNpcId &&
      simDt > 0
    ) {
      this.autoCombatAccum += simDt;
      if (this.autoCombatAccum >= 0.25) {
        this.autoCombatAccum = 0;
        const zone = getZoneAtPosition(this.playerX, this.playerZ);
        if (!zone.safeZone) {
          const target = this.getSelectedOrNearestMonster(24);
          const dist = target ? Math.hypot(target.x - this.playerX, target.z - this.playerZ) : 999;
          const hasHpPot =
            countItemInInventory(state.inventory, 'hp_potion_small') +
              countItemInInventory(state.inventory, 'hp_potion_major') >
            0;
          const decision = chooseAutoCombatAction({
            hpRatio: state.hp / Math.max(1, state.derived.maxHp),
            hasHpPotion: hasHpPot,
            hasTarget: Boolean(target),
            distanceToTarget: dist,
            attackRange: state.derived.attackRange,
            mp: state.mp,
            skillCooldowns: state.skillCooldowns,
            basicAttackCooldown: state.basicAttackCooldown,
            aegisActive: state.aegisBuffRemaining > 0.2,
            classSkills: getSkillsForClass(state.classId),
          });
          if (decision.type === 'drink_hp') {
            if (state.useQuickPotion('hp')) soundEngine.playPotion(state.muted);
          } else if (decision.type === 'cast_skill') {
            this.executeSkill(decision.skillId);
          } else if (decision.type === 'basic_attack') {
            this.executeBasicAttack();
          } else if (decision.type === 'approach' && target) {
            this.moveTarget = { x: target.x, z: target.z };
            this.autoAttackSelected = true;
          }
        }
      }
    }

    // Update gameplay actors only when not paused
    let speedRatio = 0;
    if (state.screen === 'playing' && simDt > 0) {
      if (this.dodgeInvulnTimer > 0) this.dodgeInvulnTimer = Math.max(0, this.dodgeInvulnTimer - simDt);
      if (this.playerRecoverTimer > 0) this.playerRecoverTimer = Math.max(0, this.playerRecoverTimer - simDt);
      if (this.blockHoldTimer > 0) {
        this.blockHoldTimer = Math.max(0, this.blockHoldTimer - simDt);
        if (this.blockHoldTimer <= 0 && state.isBlocking) {
          state.setDefensiveState({ isBlocking: false });
        }
      }

      // Advance hit-timed player combat timeline (windup -> exact hitFrame -> recovery)
      if (this.combatTimeline.spec) {
        const activeSpec = this.combatTimeline.spec;
        const stepRes = advanceCombatTimeline(this.combatTimeline, simDt);
        if (stepRes.enteredWindup) {
          combatEventBus.emit({
            type: 'attack_windup',
            actionId: activeSpec.actionId,
            classId: activeSpec.classId,
            weapon: activeSpec.weapon,
            style: activeSpec.style,
            x: this.playerX,
            z: this.playerZ,
            facing: activeSpec.facing,
          });
        }
        if (stepRes.hitFrame) {
          multiplayerClient.sendIntent({
            type: 'sync_combat_frame',
            actionId: activeSpec.actionId,
            style: activeSpec.style,
            windupElapsedMs: Math.round(activeSpec.hitTime * 1000),
            targetId: activeSpec.targetMonsterId,
          });
          this.resolveCombatHitFrame(activeSpec);
        }
        if (stepRes.completed) {
          this.playerSkillAnim = 'none';
        }
      }

      this.updatePlayerProjectiles(simDt);
      this.prevPlayerX = this.playerX;
      this.prevPlayerZ = this.playerZ;
      this.prevPlayerFacing = this.heroRig.root.rotation.y;
      speedRatio = this.updatePlayerMovement(simDt);
      const dxFrame = this.playerX - this.prevPlayerX;
      const dzFrame = this.playerZ - this.prevPlayerZ;
      const safeDt = Math.max(0.001, simDt);
      this.playerVelX = dxFrame / safeDt;
      this.playerVelZ = dzFrame / safeDt;
      this.actualPlayerSpeed = Math.hypot(dxFrame, dzFrame) / safeDt;
      this.updateMonsters(simDt, this.elapsed);
    } else if (state.screen === 'title') {
      // Monsters patrol peacefully in the distant Training Field during title tour
      this.updateMonsters(dt * 0.5, this.elapsed);
      this.actualPlayerSpeed = 0;
      this.playerVelX = 0;
      this.playerVelZ = 0;
    } else {
      this.actualPlayerSpeed = 0;
      this.playerVelX = 0;
      this.playerVelZ = 0;
    }

    // Update audio listener & environmental bed
    soundEngine.updateListener(this.playerX, 1.5, this.playerZ, this.playerFacing);
    soundEngine.updatePreferences(state.muted, state.audioVolumes);

    // Dynamic 6-region biome atmosphere + Day/Night cycle interpolation (always readable!)
    const activeRegion = getZoneAtPosition(this.playerX, this.playerZ);
    soundEngine.updateAmbientZone(activeRegion.id, state.screen === 'playing');
    const atm = activeRegion.atmosphere;
    this.targetBgScratch.setHex(atm.bgHex);
    this.targetKeyScratch.setHex(atm.keyColorHex);
    this.targetRimScratch.setHex(atm.rimColorHex);

    // Subtle Day/Night modulation (daylight peak 12:00, golden dusk 18:30, moody moonlight 00:00)
    const sunElev = Math.sin(((this.timeOfDayHours - 6) / 24) * Math.PI * 2);
    const nightMix = Math.max(0, -sunElev) * 0.35;
    const duskMix = Math.max(0, 1 - Math.abs(sunElev) * 3.5) * 0.22;
    this.targetBgScratch.lerp(this.nightTintScratch, nightMix * 0.55);
    this.targetKeyScratch.lerp(this.dawnTintScratch, duskMix);
    const targetKeyIntensity = 1.92 - nightMix * 0.52;

    const lerpAmt = Math.min(1, dt * 2.2);
    this.bgColorRef.lerp(this.targetBgScratch, lerpAmt);
    this.fogRef.color.copy(this.bgColorRef);
    this.fogRef.density = THREE.MathUtils.lerp(
      this.fogRef.density,
      this.activeProfile.fogDensity * atm.fogDensityMult,
      lerpAmt,
    );
    this.keyLight.color.lerp(this.targetKeyScratch, lerpAmt);
    this.keyLight.intensity = THREE.MathUtils.lerp(this.keyLight.intensity, targetKeyIntensity, lerpAmt);
    this.rimLight.color.lerp(this.targetRimScratch, lerpAmt);

    // Hero visual transform, smooth locomotion weight damping & footstep cadence
    if (this.playerAttackAnim > 0) this.playerAttackAnim = Math.max(0, this.playerAttackAnim - dt);
    if (this.playerHurtFlash > 0) this.playerHurtFlash = Math.max(0, this.playerHurtFlash - dt);

    const maxPlayerSpd = Math.max(1, state.derived.moveSpeed * (state.mounted ? 1.3 : 1));
    const measuredRatio = Math.min(1.25, this.actualPlayerSpeed / maxPlayerSpd);
    const targetSpeedRatio = Math.max(speedRatio * 0.25, measuredRatio);
    this.prevSpeedRatio = this.smoothedSpeedRatio;
    this.smoothedSpeedRatio = THREE.MathUtils.damp(this.smoothedSpeedRatio, targetSpeedRatio, 11, dt);
    this.isBraking = this.prevSpeedRatio - this.smoothedSpeedRatio > 0.08 && targetSpeedRatio < 0.12;

    if (state.screen === 'playing' && this.actualPlayerSpeed > 0.45 && this.dodgeTimer <= 0) {
      const stepStride = state.mounted ? 2.4 : 1.75;
      this.footstepAccum += this.actualPlayerSpeed * dt;
      if (this.footstepAccum >= stepStride) {
        this.footstepAccum -= stepStride;
        combatEventBus.emit({
          type: 'footstep',
          actor: 'player',
          regionId: activeRegion.id,
          x: this.playerX,
          z: this.playerZ,
          speedRatio: this.smoothedSpeedRatio,
          mounted: state.mounted && Boolean(state.equipment.mount),
        });
      }
    } else {
      this.footstepAccum = Math.min(this.footstepAccum, 0.8);
    }

    if (state.screen === 'gameover') {
      this.playerDyingProgress = Math.min(1, this.playerDyingProgress + dt * 1.15);
    } else {
      this.playerDyingProgress = 0;
    }

    this.heroRig.root.position.set(this.playerX, this.playerPosY, this.playerZ);
    const desiredFacing = this.playerFacing;
    const angleDiff = Math.atan2(
      Math.sin(desiredFacing - this.heroRig.root.rotation.y),
      Math.cos(desiredFacing - this.heroRig.root.rotation.y),
    );
    this.turnDeltaRad = angleDiff;
    this.heroRig.root.rotation.y += angleDiff * Math.min(1, dt * 14);

    const activeCombatSpec = this.combatTimeline.spec;
    const combatProgress = activeCombatSpec
      ? Math.min(1, this.combatTimeline.elapsed / Math.max(0.05, activeCombatSpec.totalDuration))
      : 0;

    this.heroRig.updateAnimation({
      dt,
      elapsed: this.elapsed,
      speedRatio: this.smoothedSpeedRatio,
      actualSpeed: this.actualPlayerSpeed,
      turnDeltaRad: this.turnDeltaRad,
      isBraking: this.isBraking,
      isKnockback: Math.hypot(this.playerKnockbackVelX, this.playerKnockbackVelZ) > 0.35,
      isJumping: this.dodgeTimer > 0 || !this.explorationBody.grounded,
      isRecovering: this.playerRecoverTimer > 0,
      attackAnimTimer: this.playerAttackAnim,
      skillAnimType: this.playerSkillAnim,
      activeCombatStyle: activeCombatSpec?.style ?? null,
      combatProgress,
      isBlocking: state.isBlocking || this.blockHoldTimer > 0.02,
      isStaggered: state.playerStunTimer > 0.05,
      dyingProgress: this.playerDyingProgress,
      aegisActive: state.aegisBuffRemaining > 0,
      mounted: state.screen === 'playing' && state.mounted && Boolean(state.equipment.mount),
      hurtFlash: this.playerHurtFlash,
    });

    // Target selection ring beneath selected living monster
    const selMob = state.selectedMonsterId
      ? this.monsters.find((m) => m.id === state.selectedMonsterId && m.alive)
      : undefined;
    const selScale = selMob && MONSTER_ARCHETYPES[selMob.type].isBoss ? 1.85 : 1.0;
    this.vfx.setTargetRing(Boolean(selMob), selMob?.x ?? 0, selMob?.z ?? 0, this.elapsed, selScale);
    this.vfx.update(dt);

    // Check nearby alive boss for epic subtle zoom-out combat framing
    const nearBoss = state.screen === 'playing'
      ? this.monsters.find(
          (m) =>
            m.alive &&
            MONSTER_ARCHETYPES[m.type].isBoss &&
            Math.hypot(m.x - this.playerX, m.z - this.playerZ) <= 22,
        )
      : undefined;
    this.bossCameraBlend = THREE.MathUtils.damp(this.bossCameraBlend, nearBoss ? 1 : 0, 2.5, dt);

    // Camera choreography: Live World Tour on title vs Isometric Follow in playing
    if (state.screen === 'title') {
      const orbitAngle = 0.72 + this.elapsed * 0.14;
      const focusX = 0;
      const focusZ = -1.0;
      const radius = 23;
      const desiredZoom = 0.98;
      this.currentZoom = THREE.MathUtils.damp(this.currentZoom, desiredZoom, 4, dt);
      this.camera.zoom = this.currentZoom;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(
        focusX + Math.cos(orbitAngle) * radius,
        20,
        focusZ + Math.sin(orbitAngle) * radius,
      );
      this.camera.lookAt(focusX, 1.35, focusZ);
    } else {
      // Smooth exponential damping follow, directional look-ahead, 3D elevation follow, zoom, yaw & obstacle occlusion avoidance
      const desiredCamZoom = Math.max(
        state.cameraMinZoom,
        state.cameraZoom * (1 - this.bossCameraBlend * 0.14),
      );
      const lookAhead = computeVelocityLookAhead(this.playerVelX, this.playerVelZ, 1.5, 0.22);
      this.camLeadX = THREE.MathUtils.damp(this.camLeadX, lookAhead.leadX, 3.6, dt);
      this.camLeadZ = THREE.MathUtils.damp(this.camLeadZ, lookAhead.leadZ, 3.6, dt);
      this.camLookX = THREE.MathUtils.damp(this.camLookX, this.playerX + this.camLeadX, 7.2, dt);
      this.camLookY = THREE.MathUtils.damp(this.camLookY, this.playerPosY, 6.4, dt);
      this.camLookZ = THREE.MathUtils.damp(this.camLookZ, this.playerZ + this.camLeadZ, 7.2, dt);
      this.currentZoom = THREE.MathUtils.damp(this.currentZoom, desiredCamZoom, 9, dt);
      this.currentYawOffset = THREE.MathUtils.damp(this.currentYawOffset, state.cameraYawOffset, 9, dt);

      if (Math.abs(this.camera.zoom - this.currentZoom) > 0.0005) {
        this.camera.zoom = this.currentZoom;
        this.camera.updateProjectionMatrix();
      }

      // Trauma^2 impact shake scaled by user cameraShakeIntensity preference
      this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.9);
      const shake = this.cameraTrauma * this.cameraTrauma * 0.55 * state.cameraShakeIntensity;
      const sx = shake > 0.001 ? (Math.random() - 0.5) * shake : 0;
      const sz = shake > 0.001 ? (Math.random() - 0.5) * shake : 0;

      const isPortraitMobile =
        this.container.clientHeight > this.container.clientWidth && this.container.clientWidth < 768;

      // Smooth indoor framing blend when exploring Valdris Keep Throne Hall, Iron Mine Cave, or Waterfall Grotto
      this.indoorCameraBlend = THREE.MathUtils.damp(
        this.indoorCameraBlend,
        this.playerIndoorZone !== 'none' ? 1 : 0,
        4.2,
        dt,
      );

      // Compute preliminary eye position to check building/pillar occlusion between camera & hero
      const rawPose = computeIsometricCameraPose({
        lookX: this.camLookX,
        lookY: this.camLookY,
        lookZ: this.camLookZ,
        yawOffsetRad: this.currentYawOffset,
        occlusionFactor: 0,
        indoorBlend: this.indoorCameraBlend,
        isPortraitMobile,
      });
      getObstaclesNearInto(this.camLookX, this.camLookZ, 30, this.cameraObstaclesScratch);
      const targetOcclusion =
        this.playerIndoorZone !== 'none'
          ? 0
          : computeCameraOcclusionFactor(
              this.camLookX,
              this.camLookZ,
              rawPose.camX,
              rawPose.camZ,
              this.cameraObstaclesScratch,
            );
      this.currentOcclusion = THREE.MathUtils.damp(this.currentOcclusion, targetOcclusion, 6, dt);

      const pose = computeIsometricCameraPose({
        lookX: this.camLookX,
        lookY: this.camLookY,
        lookZ: this.camLookZ,
        yawOffsetRad: this.currentYawOffset,
        occlusionFactor: this.currentOcclusion,
        indoorBlend: this.indoorCameraBlend,
        shakeX: sx,
        shakeZ: sz,
        isPortraitMobile,
      });

      this.camera.position.set(pose.camX, pose.camY, pose.camZ);
      this.camera.lookAt(pose.lookX, pose.lookY, pose.lookZ);

      // Keep shadow frustum centered near player & terrain elevation
      this.keyLight.position.set(this.camLookX + 22, this.camLookY + 34, this.camLookZ + 18);
      this.keyLight.target.position.set(this.camLookX, this.camLookY, this.camLookZ);
    }

    // Throttled Zustand HUD sync (<= 8 Hz so React never re-renders at 60Hz)
    this.hudSyncAccum += dt;
    if (this.hudSyncAccum >= 0.125 && state.screen === 'playing') {
      const syncDt = this.hudSyncAccum;
      this.hudSyncAccum = 0;

      const toRuntime = (m: MonsterEntity): MonsterRuntimeState => ({
        id: m.id,
        type: m.type,
        regionId: m.regionId,
        tier: m.tier,
        name: m.name,
        title: MONSTER_ARCHETYPES[m.type].title,
        isBoss: Boolean(MONSTER_ARCHETYPES[m.type].isBoss),
        level: m.level,
        hp: Math.round(m.hp),
        maxHp: m.maxHp,
        x: m.x,
        z: m.z,
        facingAngle: m.facingAngle,
        alive: m.alive,
        aiState: m.aiState,
        aiIntentLabel: m.brain.lastDecisionLabel,
        bossPhase: m.brain.boss?.phase,
        personalityTrait: m.brain.personality.archetypeTrait,
        isEnraged: m.brain.enraged,
        isGuarding: m.brain.guardTimer > 0,
      });

      const selectedSnapshot = selMob ? toRuntime(selMob) : null;
      const bossMob = this.monsters.find(
        (m) =>
          m.alive &&
          MONSTER_ARCHETYPES[m.type].isBoss &&
          (m.id === state.selectedMonsterId ||
            Math.hypot(m.x - this.playerX, m.z - this.playerZ) <= 24),
      );
      const activeBoss = bossMob ? toRuntime(bossMob) : null;

      if (this.activeEventDef) {
        state.setActiveWorldEvent({
          id: this.activeEventDef.id,
          title: this.activeEventDef.title,
          description: this.activeEventDef.description,
          regionId: this.activeEventDef.regionId,
          x: this.activeEventDef.x,
          z: this.activeEventDef.z,
          remainingSec: Math.max(0, Math.ceil(this.activeEventRemaining)),
          defeated: this.activeEventDefeated,
          required: this.activeEventDef.spawnCount,
        });
      }

      state.syncWorldFrame({
        playerX: this.playerX,
        playerZ: this.playerZ,
        selectedMonster: selectedSnapshot,
        activeBoss,
        minimapMonsters: this.monsters.map((m) => ({
          id: m.id,
          x: m.x,
          z: m.z,
          alive: m.alive,
          type: m.type,
          tier: m.tier,
          isBoss: Boolean(MONSTER_ARCHETYPES[m.type].isBoss),
        })),
        dt: syncDt,
      });

      // Expose read-only world/AI telemetry for verification
      (window as unknown as { __valdrisWorld?: unknown }).__valdrisWorld = {
        currentRegion: this.lastKnownRegion,
        streamedRegions: this.worldHandles.getStreamedRegions(),
        discoveredRegions: state.discoveredRegions,
        weather: this.activeWeather,
        timeOfDayHours: Number(this.timeOfDayHours.toFixed(2)),
        activeEvent: this.activeEventDef?.id ?? null,
        activeWebTraps: this.webTraps.length,
        activeProjectiles: this.enemyProjectiles.length,
        monsterCount: this.monsters.length,
        aiStatesSample: this.monsters
          .filter((m) => m.alive && m.brain.lodTier !== 'suspended')
          .slice(0, 8)
          .map((m) => ({
            id: m.id,
            species: m.type,
            tier: m.tier,
            state: m.aiState,
            intent: m.brain.lastDecisionLabel,
            trait: m.brain.personality.archetypeTrait,
            lod: m.brain.lodTier,
          })),
      };
      (window as unknown as { __valdrisCamera?: unknown }).__valdrisCamera = {
        zoom: Number(this.currentZoom.toFixed(3)),
        targetZoom: Number(state.cameraZoom.toFixed(3)),
        minZoom: state.cameraMinZoom,
        maxZoom: state.cameraMaxZoom,
        yawDeg: Number(((this.currentYawOffset * 180) / Math.PI).toFixed(1)),
        occlusion: Number(this.currentOcclusion.toFixed(2)),
        pinchActive: this.pinchActive,
        hudHidden: state.hudHidden,
        mobilePlayerExpanded: state.mobilePlayerExpanded,
      };
    }

    // Render frame (GPU EffectComposer with UnrealBloomPass or direct renderer on mobile/software WebGL)
    this.renderCurrentFrame();

    // Publish real measured performance telemetry at 2 Hz (zero 60Hz React renders)
    this.perfSyncAccum += rawDt;
    if (this.perfSyncAccum >= 0.45) {
      this.perfSyncAccum = 0;
      this.publishPerfMetrics(state);
    }

    this.scheduleNextFrame();
  };

  private publishPerfMetrics(state: ReturnType<typeof useGameStore.getState>): void {
    const info = this.renderer.info;
    const canvas = this.renderer.domElement;
    const perfAny = performance as Performance & { memory?: { usedJSHeapSize: number } };
    const jsHeapMb = perfAny.memory
      ? Math.round(perfAny.memory.usedJSHeapSize / (1024 * 1024))
      : null;

    let loadedMonsterGlbs = 0;
    for (let i = 0; i < this.monsters.length; i++) {
      if (this.monsters[i].rig.isGlbLoaded()) loadedMonsterGlbs += 1;
    }

    const instFps = this.smoothedFrameMs > 0.1 ? Math.max(0, Math.round(1000 / this.smoothedFrameMs)) : 0;
    const avgFps = this.rollingAvgFps > 0 ? Math.max(0, Math.round(this.rollingAvgFps)) : null;
    const snapshot: LivePerformanceMetrics = {
      fps: instFps,
      avgFps,
      frameTimeMs: Number(Math.max(0, this.smoothedFrameMs).toFixed(1)),
      renderWidth: canvas.width,
      renderHeight: canvas.height,
      cssWidth: canvas.clientWidth,
      cssHeight: canvas.clientHeight,
      effectiveDpr: this.effectiveDpr,
      renderScale: this.drsController.getScale(),
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      visibleMonsters: this.visibleMonsterCount,
      totalMonsters: this.monsters.length,
      loadedMonsterGlbs,
      visibleNpcs: this.visibleNpcCount,
      activeParticles: this.vfx.getActiveParticleCount(),
      activeLights: 3 + this.worldHandles.getActiveTorchLightCount(),
      activeAnimations: getActiveAnimationCount(),
      simultaneousSounds: soundEngine.getActiveVoiceCount(),
      profileId: this.activeProfile.id,
      profileLabel: this.activeProfile.label,
      targetFps: state.batterySaverMode ? 30 : this.activeProfile.targetFps,
      batterySaver: state.batterySaverMode,
      drsEnabled: state.dynamicResolutionEnabled && !this.isSoftwareGl,
      bloomActive: this.useComposer,
      shadowsActive: this.renderer.shadowMap.enabled,
      jsHeapMb,
      deviceMemoryGb: this.deviceCaps.deviceMemoryGb,
      batteryLevel: this.deviceCaps.battery.level,
      batteryCharging: this.deviceCaps.battery.charging,
      tierLabel: this.deviceCaps.tierLabel,
      gpuRenderer: this.deviceCaps.gpuRenderer,
      thermalLabel: this.deviceCaps.thermalLabel,
    };

    // Expose read-only metrics handle for automated testing & profiling
    (window as unknown as { __valdrisPerf?: LivePerformanceMetrics }).__valdrisPerf = snapshot;
    if (state.showPerfMonitor) {
      perfMetricsBus.publish(snapshot);
    }
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      // Mandatory fenceSync + poll + 80ms pause on SwiftShader software WebGL
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (status === gl.UNSIGNALED) {
            this.frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            this.frameId = window.setTimeout(() => this.stepFrame(performance.now()), 80);
          }
        };
        this.frameId = window.setTimeout(poll, 5);
      } else {
        this.frameId = window.setTimeout(() => this.stepFrame(performance.now()), 90);
      }
    } else {
      this.frameId = requestAnimationFrame(this.stepFrame);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.unsubscribeStore();
    this.unsubscribeCombatBus();
    soundEngine.stopAmbient();
    this.resizeObserver.disconnect();

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('pointercancel', this.onPointerUp);
    canvas.removeEventListener('contextmenu', this.onContextMenu);
    canvas.removeEventListener('wheel', this.onWheel);
    canvas.removeEventListener('webglcontextlost', this.onContextLost);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('pagehide', this.pauseRenderLoopForBackground);
    window.removeEventListener('pageshow', this.resumeRenderLoopFromBackground);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    document.removeEventListener('pause', this.pauseRenderLoopForBackground);
    document.removeEventListener('resume', this.resumeRenderLoopFromBackground);

    this.heroRig.dispose();
    for (const m of this.monsters) {
      m.rig.dispose?.();
    }
    for (const t of this.webTraps) {
      this.scene.remove(t.mesh);
      t.mesh.geometry.dispose();
      (t.mesh.material as THREE.Material).dispose();
    }
    for (const p of this.enemyProjectiles) {
      this.scene.remove(p.mesh);
      p.mesh.geometry.dispose();
      (p.mesh.material as THREE.Material).dispose();
    }
    this.worldHandles.dispose();
    this.vfx.dispose();
    this.textures.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
