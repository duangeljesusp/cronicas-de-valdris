import { MonsterTypeId } from '../monsters/monsterDefinitions';

export type EnemyDifficultyTier = 'normal' | 'elite' | 'champion' | 'boss' | 'world_boss';

export type EnemyAiState =
  | 'idle'
  | 'patrol'
  | 'investigate'
  | 'chase'
  | 'flank'
  | 'circle_pack'
  | 'guard'
  | 'counter_attack'
  | 'charge_windup'
  | 'ambush_retreat'
  | 'flee_regroup'
  | 'telegraph'
  | 'attack'
  | 'special_cast'
  | 'vulnerable'
  | 'return'
  | 'dying'
  | 'dead';

export type AiLodTier = 'full' | 'simplified' | 'reduced' | 'suspended';

export interface EnemyPersonality {
  seed: number;
  archetypeTrait: string;
  aggression: number; // 0..1
  cowardice: number; // 0..1
  bravery: number; // 0..1
  intelligence: number; // 0..1
  perseverance: number; // 0..1
  preferredRange: number; // meters
  dodgeChance: number; // 0..0.45
  attackBias: number; // 0..1
  defenseBias: number; // 0..1
  packCohesion: number; // 0..1
}

export interface EnemyPerceptionConfig {
  visionRadius: number;
  visionFovRad: number; // total field of view cone angle in radians
  hearingRadius: number;
  chaseRadius: number;
  attackRange: number;
  leashRadius: number;
}

export interface EnemyMemory {
  hasTarget: boolean;
  canSeePlayer: boolean;
  lastKnownPlayerX: number;
  lastKnownPlayerZ: number;
  lastSeenElapsed: number;
  lastAttackReceivedAt: number;
  observedRangedPlayer: boolean;
  alliesDeadCount: number;
  recentDamageTaken: number;
  recentDamageWindowTimer: number;
  needsRegroup: boolean;
  shouldRetreat: boolean;
  alertedByAllyAt: number;
  investigateX: number;
  investigateZ: number;
  investigateTimer: number;
  playerPrevX: number;
  playerPrevZ: number;
  playerFleeing: boolean;
}

export interface BossPhaseState {
  phase: 1 | 2 | 3;
  summonsTriggeredPhase2: boolean;
  summonsTriggeredPhase3: boolean;
  comboStep: number;
  vulnerabilityTimer: number;
  specialCooldown: number;
}

export interface EnemyBrainState {
  entityId: string;
  species: MonsterTypeId;
  tier: EnemyDifficultyTier;
  packId: string | null;
  personality: EnemyPersonality;
  perception: EnemyPerceptionConfig;
  memory: EnemyMemory;
  boss: BossPhaseState | null;
  state: EnemyAiState;
  stateTimer: number;
  specialCooldown: number;
  guardTimer: number;
  enraged: boolean;
  flankSide: -1 | 1;
  packSlotIndex: number;
  lodTier: AiLodTier;
  aiTickOffset: number;
  aiTickAccum: number;
  lastDecisionLabel: string;
}

export interface ObstacleCircle {
  x: number;
  z: number;
  radius: number;
}

export interface PackAllySnapshot {
  id: string;
  species: MonsterTypeId;
  tier: EnemyDifficultyTier;
  packId: string | null;
  x: number;
  z: number;
  hpRatio: number;
  alive: boolean;
  state: EnemyAiState;
}

export type TacticalActionCommand =
  | { type: 'none' }
  | { type: 'move'; targetX: number; targetZ: number; speedMult: number; lookAtPlayer?: boolean }
  | { type: 'telegraph_melee'; duration: number; damageMult: number; isHeavy?: boolean; aoeRadius?: number; stunDuration?: number }
  | { type: 'telegraph_charge'; targetX: number; targetZ: number; duration: number; damageMult: number }
  | { type: 'cast_projectile'; targetX: number; targetZ: number; damageMult: number; colorHex: number }
  | { type: 'place_web_trap'; x: number; z: number; radius: number; slowDuration: number }
  | { type: 'blink_teleport'; targetX: number; targetZ: number }
  | { type: 'summon_minions'; minionType: MonsterTypeId; count: number }
  | { type: 'shield_guard'; duration: number }
  | { type: 'counter_strike'; damageMult: number }
  | { type: 'enrage_roar' }
  | { type: 'boss_phase_shift'; phase: 2 | 3 }
  | { type: 'alert_pack'; targetX: number; targetZ: number };

export interface DifficultyTierModifiers {
  tier: EnemyDifficultyTier;
  label: string;
  hpMult: number;
  attackMult: number;
  defenseMult: number;
  expMult: number;
  goldMult: number;
  perceptionMult: number;
  intelligenceBonus: number;
  cooldownMult: number;
  scaleMult: number;
  ringColor: number;
}

export const DIFFICULTY_TIER_MODIFIERS: Record<EnemyDifficultyTier, DifficultyTierModifiers> = {
  normal: {
    tier: 'normal',
    label: 'Normal',
    hpMult: 1.0,
    attackMult: 1.0,
    defenseMult: 1.0,
    expMult: 1.0,
    goldMult: 1.0,
    perceptionMult: 1.0,
    intelligenceBonus: 0,
    cooldownMult: 1.0,
    scaleMult: 1.0,
    ringColor: 0x000000,
  },
  elite: {
    tier: 'elite',
    label: 'Élite',
    hpMult: 1.55,
    attackMult: 1.24,
    defenseMult: 1.25,
    expMult: 1.85,
    goldMult: 1.8,
    perceptionMult: 1.22,
    intelligenceBonus: 0.16,
    cooldownMult: 0.88,
    scaleMult: 1.12,
    ringColor: 0x38bdf8,
  },
  champion: {
    tier: 'champion',
    label: 'Campeón',
    hpMult: 2.15,
    attackMult: 1.38,
    defenseMult: 1.4,
    expMult: 2.75,
    goldMult: 2.5,
    perceptionMult: 1.35,
    intelligenceBonus: 0.24,
    cooldownMult: 0.8,
    scaleMult: 1.22,
    ringColor: 0xf59e0b,
  },
  boss: {
    tier: 'boss',
    label: 'Jefe',
    hpMult: 1.0,
    attackMult: 1.0,
    defenseMult: 1.0,
    expMult: 1.0,
    goldMult: 1.0,
    perceptionMult: 1.4,
    intelligenceBonus: 0.28,
    cooldownMult: 0.86,
    scaleMult: 1.0,
    ringColor: 0xa855f7,
  },
  world_boss: {
    tier: 'world_boss',
    label: 'Jefe Mundial',
    hpMult: 1.0,
    attackMult: 1.0,
    defenseMult: 1.0,
    expMult: 1.0,
    goldMult: 1.0,
    perceptionMult: 1.5,
    intelligenceBonus: 0.34,
    cooldownMult: 0.82,
    scaleMult: 1.0,
    ringColor: 0xdc2626,
  },
};

/** Fast, deterministic PRNG (Mulberry32) for reproducible individual monster personalities */
export function hashStringSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function createSpeciesPersonality(
  species: MonsterTypeId,
  tier: EnemyDifficultyTier,
  seedInput: string | number,
): EnemyPersonality {
  const seed = typeof seedInput === 'number' ? seedInput >>> 0 : hashStringSeed(seedInput);
  const rand = createSeededRng(seed);
  const jitter = (amp: number) => (rand() * 2 - 1) * amp;
  const tierMod = DIFFICULTY_TIER_MODIFIERS[tier];

  // Base species profiles
  const presets: Record<
    MonsterTypeId,
    Omit<EnemyPersonality, 'seed' | 'archetypeTrait'>
  > = {
    goblin: {
      aggression: 0.52,
      cowardice: 0.64,
      bravery: 0.34,
      intelligence: 0.62,
      perseverance: 0.44,
      preferredRange: 2.3,
      dodgeChance: 0.14,
      attackBias: 0.62,
      defenseBias: 0.28,
      packCohesion: 0.84,
    },
    wolf: {
      aggression: 0.72,
      cowardice: 0.28,
      bravery: 0.68,
      intelligence: 0.56,
      perseverance: 0.78,
      preferredRange: 2.6,
      dodgeChance: 0.16,
      attackBias: 0.78,
      defenseBias: 0.22,
      packCohesion: 0.9,
    },
    skeleton: {
      aggression: 0.58,
      cowardice: 0.05,
      bravery: 0.92,
      intelligence: 0.55,
      perseverance: 0.88,
      preferredRange: 2.7,
      dodgeChance: 0.06,
      attackBias: 0.52,
      defenseBias: 0.82,
      packCohesion: 0.74,
    },
    orc: {
      aggression: 0.88,
      cowardice: 0.1,
      bravery: 0.86,
      intelligence: 0.44,
      perseverance: 0.82,
      preferredRange: 2.9,
      dodgeChance: 0.05,
      attackBias: 0.9,
      defenseBias: 0.25,
      packCohesion: 0.68,
    },
    spider: {
      aggression: 0.62,
      cowardice: 0.38,
      bravery: 0.52,
      intelligence: 0.72,
      perseverance: 0.65,
      preferredRange: 4.4,
      dodgeChance: 0.18,
      attackBias: 0.58,
      defenseBias: 0.48,
      packCohesion: 0.42,
    },
    golem: {
      aggression: 0.66,
      cowardice: 0.02,
      bravery: 0.98,
      intelligence: 0.42,
      perseverance: 0.95,
      preferredRange: 3.3,
      dodgeChance: 0.0,
      attackBias: 0.74,
      defenseBias: 0.85,
      packCohesion: 0.3,
    },
    demon: {
      aggression: 0.84,
      cowardice: 0.14,
      bravery: 0.84,
      intelligence: 0.84,
      perseverance: 0.86,
      preferredRange: 5.2,
      dodgeChance: 0.22,
      attackBias: 0.82,
      defenseBias: 0.46,
      packCohesion: 0.58,
    },
    catacomb_lord: {
      aggression: 0.82,
      cowardice: 0.0,
      bravery: 1.0,
      intelligence: 0.9,
      perseverance: 1.0,
      preferredRange: 3.8,
      dodgeChance: 0.08,
      attackBias: 0.8,
      defenseBias: 0.72,
      packCohesion: 0.9,
    },
    dragon: {
      aggression: 0.9,
      cowardice: 0.0,
      bravery: 1.0,
      intelligence: 0.88,
      perseverance: 1.0,
      preferredRange: 4.8,
      dodgeChance: 0.1,
      attackBias: 0.88,
      defenseBias: 0.5,
      packCohesion: 0.4,
    },
    abyssal_lord: {
      aggression: 0.92,
      cowardice: 0.0,
      bravery: 1.0,
      intelligence: 0.94,
      perseverance: 1.0,
      preferredRange: 4.5,
      dodgeChance: 0.14,
      attackBias: 0.86,
      defenseBias: 0.55,
      packCohesion: 0.85,
    },
  };

  const base = presets[species];
  const aggression = clamp01(base.aggression + jitter(0.18));
  const cowardice = clamp01(base.cowardice + jitter(0.22));
  const bravery = clamp01(base.bravery + jitter(0.16) - cowardice * 0.18);
  const intelligence = clamp01(base.intelligence + jitter(0.12) + tierMod.intelligenceBonus);
  const perseverance = clamp01(base.perseverance + jitter(0.14));

  let archetypeTrait = 'Equilibrado';
  if (species === 'goblin') {
    archetypeTrait = cowardice >= 0.68 ? 'Oportunista Cobarde' : aggression >= 0.62 ? 'Saqueador Temerario' : 'Flanqueador Astuto';
  } else if (species === 'wolf') {
    archetypeTrait = aggression >= 0.78 ? 'Alfa Territorial' : 'Cazador de Manada';
  } else if (species === 'skeleton') {
    archetypeTrait = base.defenseBias >= 0.75 ? 'Falange Defensiva' : 'Centinela Óseo';
  } else if (species === 'orc') {
    archetypeTrait = 'Berserker de Carga';
  } else if (species === 'spider') {
    archetypeTrait = 'Acechadora de Trampas';
  } else if (species === 'golem') {
    archetypeTrait = 'Guardián Telúrico';
  } else if (species === 'demon') {
    archetypeTrait = 'Conjurador Abisal';
  } else if (species === 'catacomb_lord') {
    archetypeTrait = 'Soberano de las Catacumbas';
  } else if (species === 'dragon' || species === 'abyssal_lord') {
    archetypeTrait = 'Jefe de Tres Fases';
  }

  return {
    seed,
    archetypeTrait,
    aggression,
    cowardice,
    bravery,
    intelligence,
    perseverance,
    preferredRange: Math.max(2.0, Number((base.preferredRange + jitter(0.35)).toFixed(2))),
    dodgeChance: Math.max(0, Math.min(0.42, base.dodgeChance + jitter(0.05) + (tier === 'elite' || tier === 'champion' ? 0.06 : 0))),
    attackBias: clamp01(base.attackBias + jitter(0.12)),
    defenseBias: clamp01(base.defenseBias + jitter(0.12)),
    packCohesion: clamp01(base.packCohesion + jitter(0.12)),
  };
}

export function createEnemyBrain(params: {
  entityId: string;
  species: MonsterTypeId;
  tier: EnemyDifficultyTier;
  packId: string | null;
  aggroRadius: number;
  attackRange: number;
  leashRadius: number;
  isBoss: boolean;
}): EnemyBrainState {
  const personality = createSpeciesPersonality(params.species, params.tier, params.entityId);
  const tierMod = DIFFICULTY_TIER_MODIFIERS[params.tier];
  const visionRadius = Number((params.aggroRadius * tierMod.perceptionMult).toFixed(2));
  const fovDeg = params.isBoss ? 320 : params.species === 'spider' || params.species === 'wolf' ? 240 : 195;

  return {
    entityId: params.entityId,
    species: params.species,
    tier: params.tier,
    packId: params.packId,
    personality,
    perception: {
      visionRadius,
      visionFovRad: (fovDeg * Math.PI) / 180,
      hearingRadius: Number((visionRadius * 0.72).toFixed(2)),
      chaseRadius: Number((params.leashRadius * 1.15).toFixed(2)),
      attackRange: params.attackRange,
      leashRadius: params.leashRadius,
    },
    memory: {
      hasTarget: false,
      canSeePlayer: false,
      lastKnownPlayerX: 0,
      lastKnownPlayerZ: 0,
      lastSeenElapsed: -999,
      lastAttackReceivedAt: -999,
      observedRangedPlayer: false,
      alliesDeadCount: 0,
      recentDamageTaken: 0,
      recentDamageWindowTimer: 0,
      needsRegroup: false,
      shouldRetreat: false,
      alertedByAllyAt: -999,
      investigateX: 0,
      investigateZ: 0,
      investigateTimer: 0,
      playerPrevX: 0,
      playerPrevZ: 0,
      playerFleeing: false,
    },
    boss: params.isBoss
      ? {
          phase: 1,
          summonsTriggeredPhase2: false,
          summonsTriggeredPhase3: false,
          comboStep: 0,
          vulnerabilityTimer: 0,
          specialCooldown: 4.5,
        }
      : null,
    state: 'idle',
    stateTimer: 0,
    specialCooldown: 2.2 + (personality.seed % 20) * 0.12,
    guardTimer: 0,
    enraged: false,
    flankSide: personality.seed % 2 === 0 ? 1 : -1,
    packSlotIndex: 0,
    lodTier: 'full',
    aiTickOffset: personality.seed % 8,
    aiTickAccum: 0,
    lastDecisionLabel: 'Patrulla',
  };
}

/**
 * Segment-vs-circle Line-of-Sight check so monsters cannot spot the player through solid walls/buildings/cliffs.
 */
export function hasLineOfSight(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  obstacles: readonly ObstacleCircle[],
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const segLenSq = dx * dx + dz * dz;
  if (segLenSq < 0.01) return true;

  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    // Ignore tiny decorative rocks < 1.1m radius for sightlines
    if (obs.radius < 1.15) continue;
    const fx = obs.x - ax;
    const fz = obs.z - az;
    const t = Math.max(0, Math.min(1, (fx * dx + fz * dz) / segLenSq));
    const closestX = ax + t * dx;
    const closestZ = az + t * dz;
    const distSq = (obs.x - closestX) ** 2 + (obs.z - closestZ) ** 2;
    const blockRadius = obs.radius * 0.85;
    if (distSq < blockRadius * blockRadius) {
      return false;
    }
  }
  return true;
}

/**
 * Tiered AI simulation frequency based on distance to player (prevents mobile CPU spikes in huge 6-region world).
 */
export function computeAiLodTier(distanceToPlayer: number, isMobileOrLow: boolean): AiLodTier {
  const scale = isMobileOrLow ? 0.82 : 1.0;
  if (distanceToPlayer <= 26 * scale) return 'full';
  if (distanceToPlayer <= 50 * scale) return 'simplified';
  if (distanceToPlayer <= 88 * scale) return 'reduced';
  return 'suspended';
}

export function getAiUpdateInterval(lod: AiLodTier): number {
  if (lod === 'full') return 0.08; // ~12.5 Hz tactical decision tick
  if (lod === 'simplified') return 0.24; // ~4 Hz
  if (lod === 'reduced') return 0.65; // ~1.5 Hz
  return 999; // suspended
}

export function recordEnemyDamaged(
  brain: EnemyBrainState,
  damage: number,
  maxHp: number,
  playerX: number,
  playerZ: number,
  mobX: number,
  mobZ: number,
  elapsed: number,
): void {
  const dist = Math.hypot(playerX - mobX, playerZ - mobZ);
  brain.memory.hasTarget = true;
  brain.memory.lastKnownPlayerX = playerX;
  brain.memory.lastKnownPlayerZ = playerZ;
  brain.memory.lastSeenElapsed = elapsed;
  brain.memory.lastAttackReceivedAt = elapsed;
  if (dist > 4.2) {
    brain.memory.observedRangedPlayer = true;
  }
  brain.memory.recentDamageTaken += damage;
  brain.memory.recentDamageWindowTimer = 4.0;
  if (brain.memory.recentDamageTaken >= maxHp * 0.34 && brain.personality.cowardice > 0.45) {
    brain.memory.shouldRetreat = true;
  }
}

export function recordAllyDeathForBrain(brain: EnemyBrainState): void {
  brain.memory.alliesDeadCount = Math.min(8, brain.memory.alliesDeadCount + 1);
  if (brain.personality.cowardice > 0.5 && brain.memory.alliesDeadCount >= 1) {
    brain.memory.needsRegroup = true;
  }
}

export function receivePackAlert(
  brain: EnemyBrainState,
  playerX: number,
  playerZ: number,
  elapsed: number,
): void {
  brain.memory.hasTarget = true;
  brain.memory.lastKnownPlayerX = playerX;
  brain.memory.lastKnownPlayerZ = playerZ;
  brain.memory.alertedByAllyAt = elapsed;
  brain.memory.investigateX = playerX;
  brain.memory.investigateZ = playerZ;
  brain.memory.investigateTimer = 5.5;
}

export function updateEnemyPerception(params: {
  brain: EnemyBrainState;
  mobX: number;
  mobZ: number;
  mobFacing: number;
  playerX: number;
  playerZ: number;
  playerInSafeZone: boolean;
  playerMadeCombatNoise: boolean;
  elapsed: number;
  dt: number;
  obstacles: readonly ObstacleCircle[];
}): void {
  const { brain, mobX, mobZ, mobFacing, playerX, playerZ, playerInSafeZone, elapsed, dt, obstacles } = params;
  const mem = brain.memory;
  const perc = brain.perception;

  // Decay bounded memory timers
  if (mem.recentDamageWindowTimer > 0) {
    mem.recentDamageWindowTimer = Math.max(0, mem.recentDamageWindowTimer - dt);
    if (mem.recentDamageWindowTimer <= 0) {
      mem.recentDamageTaken = 0;
      mem.shouldRetreat = false;
    }
  }
  if (mem.investigateTimer > 0) {
    mem.investigateTimer = Math.max(0, mem.investigateTimer - dt);
  }

  if (playerInSafeZone) {
    mem.canSeePlayer = false;
    mem.hasTarget = false;
    return;
  }

  const dx = playerX - mobX;
  const dz = playerZ - mobZ;
  const dist = Math.hypot(dx, dz);

  // Detect whether player is actively fleeing away from this monster
  const prevDist = Math.hypot(mem.playerPrevX - mobX, mem.playerPrevZ - mobZ);
  mem.playerFleeing = mem.hasTarget && dist > prevDist + 0.25 && dist > perc.attackRange;
  mem.playerPrevX = playerX;
  mem.playerPrevZ = playerZ;

  // 1. Vision cone + radius + obstacle Line-of-Sight check
  let sees = false;
  if (dist <= perc.visionRadius) {
    const angleToPlayer = Math.atan2(dx, dz);
    const angleDiff = Math.abs(Math.atan2(Math.sin(angleToPlayer - mobFacing), Math.cos(angleToPlayer - mobFacing)));
    const insideCone = angleDiff <= perc.visionFovRad * 0.5 || dist <= 3.6;
    if (insideCone && hasLineOfSight(mobX, mobZ, playerX, playerZ, obstacles)) {
      sees = true;
    }
  }

  // 2. Combat hearing detection (triggers investigation or aggro)
  const heardNoise =
    !sees &&
    params.playerMadeCombatNoise &&
    dist <= perc.hearingRadius * 1.35;

  mem.canSeePlayer = sees;

  if (sees) {
    mem.hasTarget = true;
    mem.lastKnownPlayerX = playerX;
    mem.lastKnownPlayerZ = playerZ;
    mem.lastSeenElapsed = elapsed;
    mem.investigateTimer = 0;
  } else if (heardNoise) {
    mem.investigateX = playerX;
    mem.investigateZ = playerZ;
    mem.investigateTimer = 4.5;
  } else if (mem.hasTarget) {
    // Remember player briefly after losing sight, then switch to investigate last known position
    const unseenDuration = elapsed - mem.lastSeenElapsed;
    const memoryLimit = 4.5 + brain.personality.perseverance * 4.5;
    if (unseenDuration > memoryLimit) {
      mem.hasTarget = false;
      mem.needsRegroup = false;
      mem.shouldRetreat = false;
    } else if (unseenDuration > 1.4 && mem.investigateTimer <= 0) {
      mem.investigateX = mem.lastKnownPlayerX;
      mem.investigateZ = mem.lastKnownPlayerZ;
      mem.investigateTimer = 3.5;
    }
  }
}

export interface TacticalEvaluationInput {
  brain: EnemyBrainState;
  mobX: number;
  mobZ: number;
  homeX: number;
  homeZ: number;
  hpRatio: number;
  attackCooldown: number;
  telegraphDuration: number;
  playerX: number;
  playerZ: number;
  playerInSafeZone: boolean;
  elapsed: number;
  dt: number;
  nearbyAllies: readonly PackAllySnapshot[];
  canAcquireAttackToken: boolean;
  packSlotIndex: number;
  packSize: number;
}

/**
 * Combined Utility AI + Behavior Tree + FSM tactical step for a single enemy brain.
 * Produces an observable, species-distinct TacticalActionCommand.
 */
export function evaluateEnemyTactics(input: TacticalEvaluationInput): TacticalActionCommand {
  const {
    brain,
    mobX,
    mobZ,
    homeX,
    homeZ,
    hpRatio,
    attackCooldown,
    telegraphDuration,
    playerX,
    playerZ,
    playerInSafeZone,
    elapsed,
    dt,
    nearbyAllies,
    canAcquireAttackToken,
    packSlotIndex,
    packSize,
  } = input;

  const p = brain.personality;
  const mem = brain.memory;
  const perc = brain.perception;

  brain.stateTimer += dt;
  brain.specialCooldown = Math.max(0, brain.specialCooldown - dt);
  if (brain.guardTimer > 0) {
    brain.guardTimer = Math.max(0, brain.guardTimer - dt);
  }
  if (brain.boss) {
    brain.boss.specialCooldown = Math.max(0, brain.boss.specialCooldown - dt);
    if (brain.boss.vulnerabilityTimer > 0) {
      brain.boss.vulnerabilityTimer = Math.max(0, brain.boss.vulnerabilityTimer - dt);
      if (brain.boss.vulnerabilityTimer > 0) {
        brain.state = 'vulnerable';
        brain.lastDecisionLabel = 'Ventana Vulnerable';
        return { type: 'none' };
      }
    }
  }

  const distToHome = Math.hypot(homeX - mobX, homeZ - mobZ);
  const distToPlayer = Math.hypot(playerX - mobX, playerZ - mobZ);
  const livingAllies = nearbyAllies.filter((a) => a.alive && a.id !== brain.entityId);
  const nearestAlly = livingAllies.length > 0
    ? livingAllies.reduce((best, cur) => {
        const dCur = Math.hypot(cur.x - mobX, cur.z - mobZ);
        const dBest = Math.hypot(best.x - mobX, best.z - mobZ);
        return dCur < dBest ? cur : best;
      })
    : null;

  // 0. Leash & Safe-Zone Return
  if (playerInSafeZone || distToHome > perc.leashRadius) {
    mem.hasTarget = false;
    brain.state = 'return';
    brain.lastDecisionLabel = 'Retorno Territorial';
    return { type: 'move', targetX: homeX, targetZ: homeZ, speedMult: 1.18 };
  }

  // 1. Investigation Branch (heard noise or lost sight of player)
  if (!mem.canSeePlayer && mem.investigateTimer > 0 && (!mem.hasTarget || elapsed - mem.lastSeenElapsed > 1.5)) {
    const distInv = Math.hypot(mem.investigateX - mobX, mem.investigateZ - mobZ);
    if (distInv > 1.2) {
      brain.state = 'investigate';
      brain.lastDecisionLabel = 'Investigando';
      return { type: 'move', targetX: mem.investigateX, targetZ: mem.investigateZ, speedMult: 0.78 };
    }
    mem.investigateTimer = 0;
  }

  if (!mem.hasTarget) {
    return { type: 'none' }; // Caller runs idle/patrol smoothly
  }

  // 2. Pack Alert Propagation on First Sight
  if (
    livingAllies.length > 0 &&
    p.packCohesion >= 0.55 &&
    elapsed - mem.alertedByAllyAt > 8 &&
    mem.canSeePlayer
  ) {
    const unalertedAlly = livingAllies.some((a) => a.state === 'idle' || a.state === 'patrol');
    if (unalertedAlly) {
      mem.alertedByAllyAt = elapsed;
      return { type: 'alert_pack', targetX: playerX, targetZ: playerZ };
    }
  }

  // =========================================================================
  // 3. MULTI-PHASE BOSSES (Señor de las Catacumbas, Malakor, Dragón Vaelgor)
  // =========================================================================
  if (brain.boss) {
    const boss = brain.boss;
    // Phase transition checks
    if (boss.phase === 1 && hpRatio <= 0.68) {
      boss.phase = 2;
      boss.specialCooldown = 1.2;
      brain.state = 'special_cast';
      brain.lastDecisionLabel = 'Fase 2 · Invocación';
      return { type: 'boss_phase_shift', phase: 2 };
    }
    if (boss.phase === 2 && hpRatio <= 0.35) {
      boss.phase = 3;
      brain.enraged = true;
      boss.specialCooldown = 1.0;
      brain.state = 'special_cast';
      brain.lastDecisionLabel = 'Fase 3 · Furia Oscura';
      return { type: 'boss_phase_shift', phase: 3 };
    }

    // Phase 2 Summon Wave (e.g., Catacomb Lord summons Skeleton guards; Abyssal Lord summons Demons)
    if (boss.phase >= 2 && !boss.summonsTriggeredPhase2) {
      boss.summonsTriggeredPhase2 = true;
      brain.state = 'special_cast';
      brain.lastDecisionLabel = 'Invocando Esbirros';
      return {
        type: 'summon_minions',
        minionType: brain.species === 'catacomb_lord' ? 'skeleton' : brain.species === 'dragon' ? 'goblin' : 'demon',
        count: 2,
      };
    }

    // Phase 3 Dark Magic / Breath Barrage & Vulnerability Window after heavy combos
    if (boss.phase === 3 && !boss.summonsTriggeredPhase3 && hpRatio <= 0.25) {
      boss.summonsTriggeredPhase3 = true;
      brain.state = 'special_cast';
      brain.lastDecisionLabel = 'Guardia Final';
      return {
        type: 'summon_minions',
        minionType: brain.species === 'catacomb_lord' ? 'skeleton' : 'demon',
        count: 2,
      };
    }

    if (boss.specialCooldown <= 0 && distToPlayer <= 13.5) {
      boss.comboStep += 1;
      if (boss.phase === 3 && distToPlayer > perc.attackRange * 0.85 && boss.comboStep % 2 === 1) {
        boss.specialCooldown = 3.2;
        brain.state = 'special_cast';
        brain.lastDecisionLabel = 'Magia Oscura';
        return {
          type: 'cast_projectile',
          targetX: playerX,
          targetZ: playerZ,
          damageMult: 1.25,
          colorHex: brain.species === 'dragon' ? 0xf97316 : brain.species === 'catacomb_lord' ? 0xa855f7 : 0xdc2626,
        };
      }
      if (boss.phase >= 2 && distToPlayer <= perc.attackRange + 2.4) {
        boss.specialCooldown = boss.phase === 3 ? 4.2 : 5.6;
        // Grant a clear 2.4s tactical vulnerability window after releasing huge AoE slam!
        boss.vulnerabilityTimer = 2.4;
        brain.state = 'telegraph';
        brain.lastDecisionLabel = boss.phase === 3 ? 'Cataclismo (Fase 3)' : 'Nova de Área (Fase 2)';
        return {
          type: 'telegraph_melee',
          duration: telegraphDuration * (boss.phase === 3 ? 0.92 : 1.15),
          damageMult: boss.phase === 3 ? 1.48 : 1.32,
          isHeavy: true,
          aoeRadius: perc.attackRange + 2.6,
        };
      }
    }

    // Standard Boss Phase 1–3 melee approach & strike
    if (distToPlayer <= perc.attackRange) {
      if (attackCooldown <= 0) {
        brain.state = 'telegraph';
        brain.lastDecisionLabel = `Golpe Pesado (F${boss.phase})`;
        return {
          type: 'telegraph_melee',
          duration: telegraphDuration * (boss.phase === 3 ? 0.85 : 1.0),
          damageMult: boss.phase === 3 ? 1.25 : 1.05,
          isHeavy: true,
          aoeRadius: perc.attackRange + 0.9,
        };
      }
      brain.state = 'circle_pack';
      brain.lastDecisionLabel = `Midiendo (F${boss.phase})`;
      return { type: 'none' };
    }
    brain.state = 'chase';
    brain.lastDecisionLabel = `Avance (F${boss.phase})`;
    return { type: 'move', targetX: playerX, targetZ: playerZ, speedMult: boss.phase === 3 ? 1.18 : 1.0, lookAtPlayer: true };
  }

  // =========================================================================
  // 4. GOBLINS — Cunning, opportunistic, surround in packs, cowardly when solo
  // =========================================================================
  if (brain.species === 'goblin') {
    const soloAndHurt = livingAllies.length === 0 && hpRatio < 0.48 && p.cowardice > 0.45;
    const retreatUtility =
      (soloAndHurt ? 0.95 : 0) +
      (mem.shouldRetreat && p.cowardice > 0.55 ? 0.85 : 0) +
      (hpRatio < 0.3 && p.bravery < 0.45 ? 0.9 : 0);

    if (retreatUtility >= 0.82) {
      brain.state = 'flee_regroup';
      if (nearestAlly) {
        brain.lastDecisionLabel = 'Huyendo hacia Aliados';
        return { type: 'move', targetX: nearestAlly.x, targetZ: nearestAlly.z, speedMult: 1.22 };
      }
      // Retreat away from player toward home
      const awayX = mobX + ((mobX - playerX) / (distToPlayer || 1)) * 7.5;
      const awayZ = mobZ + ((mobZ - playerZ) / (distToPlayer || 1)) * 7.5;
      brain.lastDecisionLabel = 'Retirada Cobarde';
      return { type: 'move', targetX: awayX, targetZ: awayZ, speedMult: 1.18 };
    }

    // Surround & Flank from distinct angles when in group or approaching
    const slotAngle =
      Math.atan2(mobZ - playerZ, mobX - playerX) +
      (packSize > 1 ? ((packSlotIndex % 4) - 1.5) * 1.15 : brain.flankSide * 0.95);
    const desiredRadius = Math.max(1.85, perc.attackRange - 0.15);
    const flankX = playerX + Math.cos(slotAngle) * desiredRadius;
    const flankZ = playerZ + Math.sin(slotAngle) * desiredRadius;

    if (distToPlayer <= perc.attackRange + 0.25) {
      if (attackCooldown <= 0 && canAcquireAttackToken) {
        brain.state = 'telegraph';
        brain.lastDecisionLabel = packSize > 1 ? 'Ataque en Pinza' : 'Puñalada Oportunista';
        return {
          type: 'telegraph_melee',
          duration: telegraphDuration,
          damageMult: packSize > 1 ? 1.12 : 1.0,
        };
      }
      // Circle around player while waiting for opening
      brain.state = 'flank';
      brain.lastDecisionLabel = 'Rodeando';
      const orbitA = Math.atan2(mobZ - playerZ, mobX - playerX) + brain.flankSide * 0.65;
      return {
        type: 'move',
        targetX: playerX + Math.cos(orbitA) * (perc.attackRange + 0.55),
        targetZ: playerZ + Math.sin(orbitA) * (perc.attackRange + 0.55),
        speedMult: 0.96,
        lookAtPlayer: true,
      };
    }

    brain.state = 'flank';
    brain.lastDecisionLabel = 'Flanqueando';
    return { type: 'move', targetX: flankX, targetZ: flankZ, speedMult: 1.08 };
  }

  // =========================================================================
  // 5. WOLVES — Territorial pack predators: encircle, alternate lunges, chase runners
  // =========================================================================
  if (brain.species === 'wolf') {
    // Low-HP wolf briefly backs off to circle & regroup with pack
    if (hpRatio < 0.35 && brain.specialCooldown <= 0 && livingAllies.length > 0) {
      brain.specialCooldown = 5.5;
      brain.state = 'ambush_retreat';
      brain.lastDecisionLabel = 'Reagrupando Manada';
      const backA = Math.atan2(mobZ - playerZ, mobX - playerX) + brain.flankSide * 0.8;
      return {
        type: 'move',
        targetX: playerX + Math.cos(backA) * 6.2,
        targetZ: playerZ + Math.sin(backA) * 6.2,
        speedMult: 1.24,
      };
    }

    // Chase fleeing prey aggressively with burst speed
    if (mem.playerFleeing && distToPlayer > perc.attackRange) {
      brain.state = 'chase';
      brain.lastDecisionLabel = 'Persecución de Presa';
      return { type: 'move', targetX: playerX, targetZ: playerZ, speedMult: 1.32 };
    }

    // Coordinated pack encirclement: each wolf claims an angular sector around prey
    const sectorAngle = (packSlotIndex / Math.max(1, packSize)) * Math.PI * 2 + elapsed * 0.38 * brain.flankSide;
    const ringRadius = canAcquireAttackToken && attackCooldown <= 0 ? perc.attackRange * 0.85 : perc.attackRange + 2.1;

    if (distToPlayer <= perc.attackRange + 1.2 && attackCooldown <= 0 && canAcquireAttackToken) {
      brain.state = 'telegraph';
      brain.lastDecisionLabel = 'Embestida de Manada';
      return {
        type: 'telegraph_charge',
        targetX: playerX,
        targetZ: playerZ,
        duration: telegraphDuration * 0.92,
        damageMult: 1.14,
      };
    }

    // After lunging (cooldown active), wolf retreats slightly and circles like a real predator!
    brain.state = 'circle_pack';
    brain.lastDecisionLabel = attackCooldown > 0.3 ? 'Rodeo de Manada' : 'Acecho Lupino';
    return {
      type: 'move',
      targetX: playerX + Math.cos(sectorAngle) * ringRadius,
      targetZ: playerZ + Math.sin(sectorAngle) * ringRadius,
      speedMult: attackCooldown > 0.3 ? 1.04 : 1.18,
      lookAtPlayer: true,
    };
  }

  // =========================================================================
  // 6. SKELETON WARRIORS — Disciplined, shield-blocking, counter-attacking, protective
  // =========================================================================
  if (brain.species === 'skeleton') {
    // If currently in shield guard stance and just took a hit -> execute timed Counter-Attack!
    if (brain.guardTimer > 0) {
      const wasHitWhileGuarding = elapsed - mem.lastAttackReceivedAt < 0.75;
      if (wasHitWhileGuarding && distToPlayer <= perc.attackRange + 0.65) {
        brain.guardTimer = 0;
        brain.state = 'counter_attack';
        brain.lastDecisionLabel = 'Contraataque con Espada';
        return { type: 'counter_strike', damageMult: 1.28 };
      }
      brain.state = 'guard';
      brain.lastDecisionLabel = 'Bloqueo con Escudo';
      return { type: 'none' };
    }

    // Raise shield to block when player is close or attacking at range
    if (
      brain.specialCooldown <= 0 &&
      (distToPlayer <= perc.attackRange + 1.4 || mem.observedRangedPlayer) &&
      (hpRatio < 0.85 || p.defenseBias > 0.65)
    ) {
      brain.specialCooldown = 5.4;
      brain.guardTimer = 2.1;
      brain.state = 'guard';
      brain.lastDecisionLabel = 'Guardia de Escudo';
      return { type: 'shield_guard', duration: 2.1 };
    }

    // Protect injured skeleton allies by stepping between player and ally
    const woundedSkeleton = livingAllies.find((a) => a.species === 'skeleton' && a.hpRatio < 0.55);
    if (woundedSkeleton && distToPlayer > perc.attackRange + 0.8) {
      const midX = (woundedSkeleton.x + playerX) * 0.5;
      const midZ = (woundedSkeleton.z + playerZ) * 0.5;
      brain.state = 'chase';
      brain.lastDecisionLabel = 'Protegiendo Aliado';
      return { type: 'move', targetX: midX, targetZ: midZ, speedMult: 1.05, lookAtPlayer: true };
    }

    if (distToPlayer <= perc.attackRange) {
      if (attackCooldown <= 0 && canAcquireAttackToken) {
        brain.state = 'telegraph';
        brain.lastDecisionLabel = 'Estocada de Falange';
        return { type: 'telegraph_melee', duration: telegraphDuration, damageMult: 1.05 };
      }
      brain.state = 'guard';
      brain.lastDecisionLabel = 'Manteniendo Posición';
      return { type: 'none' };
    }

    brain.state = 'chase';
    brain.lastDecisionLabel = 'Marcha Disciplinada';
    return { type: 'move', targetX: playerX, targetZ: playerZ, speedMult: 0.98, lookAtPlayer: true };
  }

  // =========================================================================
  // 7. ORCS — Aggressive chargers, heavy stun blows, enrage at low HP
  // =========================================================================
  if (brain.species === 'orc') {
    if (!brain.enraged && hpRatio <= 0.4) {
      brain.enraged = true;
      brain.state = 'special_cast';
      brain.lastDecisionLabel = '¡Furia Orca!';
      return { type: 'enrage_roar' };
    }

    // Bull-rush charge from medium distance (4.5m..10m)
    if (distToPlayer >= 4.2 && distToPlayer <= 10.5 && brain.specialCooldown <= 0 && canAcquireAttackToken) {
      brain.specialCooldown = brain.enraged ? 4.4 : 6.2;
      brain.state = 'charge_windup';
      brain.lastDecisionLabel = 'Carga Rompedefensas';
      return {
        type: 'telegraph_charge',
        targetX: playerX,
        targetZ: playerZ,
        duration: telegraphDuration * 1.05,
        damageMult: brain.enraged ? 1.42 : 1.25,
      };
    }

    if (distToPlayer <= perc.attackRange) {
      if (attackCooldown <= 0 && canAcquireAttackToken) {
        brain.state = 'telegraph';
        brain.lastDecisionLabel = brain.enraged ? 'Hachazo Furioso' : 'Golpe Pesado (Aturde)';
        return {
          type: 'telegraph_melee',
          duration: telegraphDuration * (brain.enraged ? 0.85 : 1.0),
          damageMult: brain.enraged ? 1.32 : 1.15,
          isHeavy: true,
          stunDuration: 0.9,
        };
      }
    }

    brain.state = 'chase';
    brain.lastDecisionLabel = brain.enraged ? 'Avance Furioso' : 'Asalto Territorial';
    return { type: 'move', targetX: playerX, targetZ: playerZ, speedMult: brain.enraged ? 1.24 : 1.06 };
  }

  // =========================================================================
  // 8. GIANT SPIDERS — Strategic trap-layers, slowing webs, ambush retreat
  // =========================================================================
  if (brain.species === 'spider') {
    // Lay slowing spiderweb trap in player's path
    if (brain.specialCooldown <= 0 && distToPlayer <= 9.0 && distToPlayer >= 2.2) {
      brain.specialCooldown = 7.2;
      brain.state = 'special_cast';
      brain.lastDecisionLabel = 'Trampa de Telaraña';
      return {
        type: 'place_web_trap',
        x: playerX,
        z: playerZ,
        radius: 2.8,
        slowDuration: 3.4,
      };
    }

    // Retreat after taking heavy burst to set up an ambush angle
    if (mem.shouldRetreat && distToPlayer < 5.5) {
      brain.state = 'ambush_retreat';
      brain.lastDecisionLabel = 'Retirada de Emboscada';
      const awayA = Math.atan2(mobZ - playerZ, mobX - playerX) + brain.flankSide * 0.6;
      return {
        type: 'move',
        targetX: playerX + Math.cos(awayA) * 7.5,
        targetZ: playerZ + Math.sin(awayA) * 7.5,
        speedMult: 1.18,
      };
    }

    if (distToPlayer <= perc.attackRange) {
      if (attackCooldown <= 0 && canAcquireAttackToken) {
        brain.state = 'telegraph';
        brain.lastDecisionLabel = 'Mordida Venenosa';
        return { type: 'telegraph_melee', duration: telegraphDuration, damageMult: 1.08 };
      }
    }

    brain.state = 'flank';
    brain.lastDecisionLabel = 'Acecho Arácnido';
    const sideA = Math.atan2(mobZ - playerZ, mobX - playerX) + brain.flankSide * 0.55;
    return {
      type: 'move',
      targetX: playerX + Math.cos(sideA) * Math.max(2.0, distToPlayer - 2.2),
      targetZ: playerZ + Math.sin(sideA) * Math.max(2.0, distToPlayer - 2.2),
      speedMult: 1.06,
    };
  }

  // =========================================================================
  // 9. GOLEMS — Slow, resilient territorial defenders, wide seismic slams, <50% shift
  // =========================================================================
  if (brain.species === 'golem') {
    if (!brain.enraged && hpRatio <= 0.5) {
      brain.enraged = true;
      brain.state = 'special_cast';
      brain.lastDecisionLabel = 'Sobrecarga Rúnica';
      return { type: 'enrage_roar' };
    }

    if (distToPlayer <= perc.attackRange + 0.8) {
      if (attackCooldown <= 0 && canAcquireAttackToken) {
        const useSeismic = brain.specialCooldown <= 0 || brain.enraged;
        if (useSeismic) brain.specialCooldown = 5.5;
        brain.state = 'telegraph';
        brain.lastDecisionLabel = useSeismic ? 'Temblor Sísmico (Área)' : 'Puño de Basalto';
        return {
          type: 'telegraph_melee',
          duration: telegraphDuration * (useSeismic ? 1.15 : 1.0),
          damageMult: useSeismic ? 1.34 : 1.1,
          isHeavy: true,
          aoeRadius: useSeismic ? perc.attackRange + 2.3 : perc.attackRange + 0.6,
        };
      }
      brain.state = 'guard';
      brain.lastDecisionLabel = 'Muro de Piedra';
      return { type: 'none' };
    }

    brain.state = 'chase';
    brain.lastDecisionLabel = 'Defensa Territorial';
    return { type: 'move', targetX: playerX, targetZ: playerZ, speedMult: brain.enraged ? 1.15 : 0.95 };
  }

  // =========================================================================
  // 10. DEMONS — Intelligent hybrid melee/magic, blink teleport, summon & dodge
  // =========================================================================
  if (brain.species === 'demon') {
    // Blink teleport behind/beside player if pressured at close range
    if (distToPlayer < 3.0 && hpRatio < 0.65 && brain.specialCooldown <= 0) {
      brain.specialCooldown = 6.5;
      const blinkAngle = Math.atan2(mobZ - playerZ, mobX - playerX) + Math.PI * 0.75 * brain.flankSide;
      brain.state = 'special_cast';
      brain.lastDecisionLabel = 'Teletransporte Abisal';
      return {
        type: 'blink_teleport',
        targetX: playerX + Math.cos(blinkAngle) * 5.8,
        targetZ: playerZ + Math.sin(blinkAngle) * 5.8,
      };
    }

    // Cast dark magic bolt from medium range (4.2m..11.5m)
    if (distToPlayer >= 4.0 && distToPlayer <= 11.5 && brain.specialCooldown <= 0 && canAcquireAttackToken) {
      brain.specialCooldown = 4.2;
      brain.state = 'special_cast';
      brain.lastDecisionLabel = 'Descarga Infernal';
      return {
        type: 'cast_projectile',
        targetX: playerX,
        targetZ: playerZ,
        damageMult: 1.16,
        colorHex: 0xdc2626,
      };
    }

    if (distToPlayer <= perc.attackRange) {
      if (attackCooldown <= 0 && canAcquireAttackToken) {
        brain.state = 'telegraph';
        brain.lastDecisionLabel = 'Garra Abisal';
        return { type: 'telegraph_melee', duration: telegraphDuration, damageMult: 1.15, isHeavy: true };
      }
    }

    brain.state = 'chase';
    brain.lastDecisionLabel = 'Caza Demoníaca';
    return { type: 'move', targetX: playerX, targetZ: playerZ, speedMult: 1.08 };
  }

  // Fallback
  brain.state = 'chase';
  brain.lastDecisionLabel = 'Combate';
  return { type: 'move', targetX: playerX, targetZ: playerZ, speedMult: 1.0 };
}

/**
 * Evaluates whether an incoming hit against an enemy is blocked, dodged, or amplified (vulnerable window).
 */
export function resolveEnemyDefenseReaction(
  brain: EnemyBrainState,
  rawDamage: number,
  roll01: number = Math.random(),
): {
  finalDamage: number;
  outcome: 'normal' | 'blocked' | 'dodged' | 'vulnerable_crit';
} {
  if (brain.state === 'vulnerable' || (brain.boss && brain.boss.vulnerabilityTimer > 0)) {
    return {
      finalDamage: Math.round(rawDamage * 1.38),
      outcome: 'vulnerable_crit',
    };
  }
  if (brain.state === 'guard' && brain.guardTimer > 0) {
    return {
      finalDamage: Math.max(2, Math.round(rawDamage * 0.35)),
      outcome: 'blocked',
    };
  }
  if (
    brain.personality.dodgeChance > 0 &&
    brain.state !== 'telegraph' &&
    brain.state !== 'dying' &&
    roll01 < brain.personality.dodgeChance
  ) {
    return {
      finalDamage: 0,
      outcome: 'dodged',
    };
  }
  return { finalDamage: rawDamage, outcome: 'normal' };
}
