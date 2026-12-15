import { CharacterClassId } from '../classes/classDefinitions';
import { EnemyDifficultyTier } from '../ai/enemyBrain';
import { MonsterTypeId } from '../monsters/monsterDefinitions';
import { SkillDefinition } from '../skills/skillDefinitions';
import {
  CombatActionStyle,
  DamageElement,
  EnemyReactionType,
  ImpactMaterial,
  WeaponArchetype,
} from './combatEvents';

export type CombatTimelinePhase = 'idle' | 'windup' | 'active' | 'recovery';

export interface CombatActionSpec {
  actionId: string;
  kind: 'basic' | 'skill' | 'dodge' | 'block' | 'counter';
  skillId?: string;
  classId: CharacterClassId;
  weapon: WeaponArchetype;
  style: CombatActionStyle;
  element: DamageElement;
  colorHex: number;
  windupDuration: number;
  hitTime: number;
  totalDuration: number;
  cancelableFrom: number;
  reach: number;
  coneHalfAngleRad: number;
  aoeRadius?: number;
  targetMonsterId: string | null;
  targetPoint?: { x: number; z: number };
  facing: number;
  damageMultiplier: number;
  bonusFlatDamage: number;
  critBonus: number;
  healAmount?: number;
  buffDuration?: number;
  defenseBonus?: number;
  isRanged: boolean;
  isCharge?: boolean;
  skillEffectType?: SkillDefinition['effectType'];
}

export interface CombatTimelineState {
  spec: CombatActionSpec | null;
  phase: CombatTimelinePhase;
  elapsed: number;
  windupEmitted: boolean;
  hitEmitted: boolean;
}

export function createInitialCombatTimeline(): CombatTimelineState {
  return {
    spec: null,
    phase: 'idle',
    elapsed: 0,
    windupEmitted: false,
    hitEmitted: false,
  };
}

export function getWeaponArchetypeForClass(classId: CharacterClassId): WeaponArchetype {
  switch (classId) {
    case 'knight':
      return 'greatsword';
    case 'paladin':
      return 'warhammer';
    case 'magic_gladiator':
    case 'necromancer_knight':
      return 'sword_light';
    case 'assassin':
      return 'daggers';
    case 'elf':
    case 'shadow_ranger':
      return 'bow';
    case 'mage':
    case 'summoner':
      return 'staff';
    case 'priest':
      return 'scepter';
    default:
      return 'sword_light';
  }
}

export function getBasicElementForClass(classId: CharacterClassId): DamageElement {
  switch (classId) {
    case 'mage':
      return 'arcane';
    case 'priest':
    case 'paladin':
      return 'holy';
    case 'summoner':
    case 'necromancer_knight':
      return 'void';
    case 'magic_gladiator':
      return 'lightning';
    case 'shadow_ranger':
      return 'poison';
    case 'elf':
      return 'arcane';
    default:
      return 'physical';
  }
}

export function getSkillElement(skill: SkillDefinition): DamageElement {
  const id = skill.id;
  if (id.includes('fire') || id.includes('crimson') || id.includes('meteor')) return 'fire';
  if (id.includes('ice') || id.includes('frost') || id.includes('glaci') || id.includes('frozen')) return 'ice';
  if (id.includes('thunder') || id.includes('plasma') || id.includes('star_bolt')) return 'lightning';
  if (id.includes('earth') || id.includes('stone') || id.includes('quake') || id.includes('seismic') || id.includes('hammer')) return 'earth';
  if (id.includes('holy') || id.includes('light') || id.includes('prayer') || id.includes('divine') || id.includes('dawn') || id.includes('sacred') || id.includes('redeeming') || id.includes('consecration') || id.includes('celestial')) return 'holy';
  if (id.includes('venom')) return 'poison';
  if (id.includes('void') || id.includes('abyss') || id.includes('soul') || id.includes('shadow') || id.includes('necrotic') || id.includes('spectral') || id.includes('eclipse')) return 'void';
  if (id.includes('aegis') || id.includes('arcane') || id.includes('runic') || id.includes('forest') || id.includes('arrow') || id.includes('piercing') || id.includes('starfall')) return 'arcane';
  return 'physical';
}

export function getBasicActionStyle(classId: CharacterClassId): CombatActionStyle {
  switch (classId) {
    case 'assassin':
      return 'dual_slash';
    case 'elf':
    case 'shadow_ranger':
      return 'bow_shot';
    case 'mage':
    case 'summoner':
    case 'priest':
      return 'ranged_cast';
    case 'paladin':
      return 'heavy_slam';
    case 'knight':
    case 'necromancer_knight':
    case 'magic_gladiator':
      return 'fast_slash';
    default:
      return 'fast_slash';
  }
}

export function getSkillActionStyle(skill: SkillDefinition): CombatActionStyle {
  if (skill.effectType === 'aoe_cleave') {
    if (skill.classId === 'elf' || skill.classId === 'shadow_ranger') return 'bow_shot';
    if (skill.classId === 'mage' || skill.classId === 'summoner') return 'staff_channel';
    if (skill.classId === 'priest') return 'heal_prayer';
    if (skill.id.includes('hammer')) return 'heavy_slam';
    return 'aoe_spin';
  }
  if (skill.effectType === 'self_shield_nova') {
    if (skill.classId === 'priest' || skill.classId === 'elf' || skill.classId === 'paladin') {
      return 'heal_prayer';
    }
    return 'shield_bash';
  }
  if (skill.effectType === 'sky_judgment') {
    if (skill.classId === 'summoner' || skill.classId === 'necromancer_knight') return 'summon_ritual';
    if (skill.classId === 'priest' || skill.classId === 'paladin') return 'heal_prayer';
    if (skill.classId === 'elf' || skill.classId === 'shadow_ranger') return 'bow_shot';
    return 'charged_strike';
  }
  if (skill.effectType === 'ranged_burst') {
    if (skill.classId === 'elf' || skill.classId === 'shadow_ranger') return 'bow_shot';
    return 'ranged_cast';
  }
  return 'charged_strike';
}

export function getActionTimingForStyle(style: CombatActionStyle): {
  windupDuration: number;
  hitTime: number;
  totalDuration: number;
  cancelableFrom: number;
  coneHalfAngleRad: number;
} {
  switch (style) {
    case 'dual_slash':
      return {
        windupDuration: 0.08,
        hitTime: 0.14,
        totalDuration: 0.34,
        cancelableFrom: 0.2,
        coneHalfAngleRad: Math.PI * 0.52,
      };
    case 'fast_slash':
      return {
        windupDuration: 0.11,
        hitTime: 0.18,
        totalDuration: 0.4,
        cancelableFrom: 0.25,
        coneHalfAngleRad: Math.PI * 0.56,
      };
    case 'heavy_slam':
      return {
        windupDuration: 0.15,
        hitTime: 0.24,
        totalDuration: 0.48,
        cancelableFrom: 0.32,
        coneHalfAngleRad: Math.PI * 0.62,
      };
    case 'charged_strike':
      return {
        windupDuration: 0.16,
        hitTime: 0.24,
        totalDuration: 0.5,
        cancelableFrom: 0.35,
        coneHalfAngleRad: Math.PI * 0.68,
      };
    case 'aoe_spin':
      return {
        windupDuration: 0.1,
        hitTime: 0.2,
        totalDuration: 0.48,
        cancelableFrom: 0.34,
        coneHalfAngleRad: Math.PI,
      };
    case 'bow_shot':
      return {
        windupDuration: 0.12,
        hitTime: 0.18,
        totalDuration: 0.38,
        cancelableFrom: 0.24,
        coneHalfAngleRad: Math.PI * 0.45,
      };
    case 'ranged_cast':
    case 'staff_channel':
      return {
        windupDuration: 0.13,
        hitTime: 0.2,
        totalDuration: 0.42,
        cancelableFrom: 0.28,
        coneHalfAngleRad: Math.PI * 0.55,
      };
    case 'heal_prayer':
    case 'shield_bash':
      return {
        windupDuration: 0.1,
        hitTime: 0.16,
        totalDuration: 0.42,
        cancelableFrom: 0.26,
        coneHalfAngleRad: Math.PI,
      };
    case 'summon_ritual':
      return {
        windupDuration: 0.18,
        hitTime: 0.28,
        totalDuration: 0.56,
        cancelableFrom: 0.4,
        coneHalfAngleRad: Math.PI,
      };
    case 'dodge_roll':
      return {
        windupDuration: 0.02,
        hitTime: 0.05,
        totalDuration: 0.34,
        cancelableFrom: 0.26,
        coneHalfAngleRad: Math.PI,
      };
    case 'block_stance':
      return {
        windupDuration: 0.03,
        hitTime: 0.05,
        totalDuration: 0.62,
        cancelableFrom: 0.18,
        coneHalfAngleRad: Math.PI * 0.72,
      };
    case 'counter_strike':
      return {
        windupDuration: 0.05,
        hitTime: 0.12,
        totalDuration: 0.34,
        cancelableFrom: 0.22,
        coneHalfAngleRad: Math.PI * 0.65,
      };
  }
}

export function getImpactMaterialForSpecies(species: MonsterTypeId): ImpactMaterial {
  switch (species) {
    case 'golem':
      return 'stone';
    case 'skeleton':
    case 'catacomb_lord':
      return 'bone';
    case 'orc':
    case 'dragon':
    case 'abyssal_lord':
      return 'armor';
    case 'demon':
      return 'energy';
    default:
      return 'flesh';
  }
}

/**
 * Checks whether a target position lies within the attacker's facing cone and reach.
 * Also supports full-360° AoE attacks when coneHalfAngleRad >= Math.PI * 0.98.
 */
export function isTargetInAttackCone(params: {
  attackerX: number;
  attackerZ: number;
  attackerFacing: number;
  targetX: number;
  targetZ: number;
  maxReach: number;
  coneHalfAngleRad: number;
}): boolean {
  const dx = params.targetX - params.attackerX;
  const dz = params.targetZ - params.attackerZ;
  const distSq = dx * dx + dz * dz;
  if (distSq > params.maxReach * params.maxReach) return false;
  if (distSq <= 0.64 || params.coneHalfAngleRad >= Math.PI * 0.98) return true;

  const angleToTarget = Math.atan2(dx, dz);
  const diff = Math.abs(Math.atan2(Math.sin(angleToTarget - params.attackerFacing), Math.cos(angleToTarget - params.attackerFacing)));
  return diff <= params.coneHalfAngleRad;
}

/**
 * Advances the combat timeline by `dt` seconds and returns exact frame edge triggers
 * (`enteredWindup`, `hitFrame`, `completed`) so damage/VFX/audio synchronize strictly
 * with the animation hit marker rather than the button press.
 */
export function advanceCombatTimeline(
  state: CombatTimelineState,
  dt: number,
): {
  enteredWindup: boolean;
  hitFrame: boolean;
  completed: boolean;
} {
  if (!state.spec || state.phase === 'idle') {
    return { enteredWindup: false, hitFrame: false, completed: false };
  }

  state.elapsed += Math.max(0, dt);
  let enteredWindup = false;
  let hitFrame = false;
  let completed = false;

  if (!state.windupEmitted) {
    state.windupEmitted = true;
    state.phase = 'windup';
    enteredWindup = true;
  }

  if (!state.hitEmitted && state.elapsed >= state.spec.hitTime) {
    state.hitEmitted = true;
    state.phase = 'active';
    hitFrame = true;
  } else if (state.hitEmitted && state.elapsed < state.spec.totalDuration) {
    state.phase = 'recovery';
  }

  if (state.elapsed >= state.spec.totalDuration) {
    completed = true;
    state.phase = 'idle';
    state.spec = null;
    state.elapsed = 0;
    state.windupEmitted = false;
    state.hitEmitted = false;
  }

  return { enteredWindup, hitFrame, completed };
}

export function canCancelCombatTimeline(state: CombatTimelineState, incomingKind: CombatActionSpec['kind']): boolean {
  if (!state.spec || state.phase === 'idle') return true;
  // Dodge or Block can cancel early recovery and late windup for snappy responsive MMORPG feel
  if (incomingKind === 'dodge' || incomingKind === 'block') {
    return state.elapsed >= state.spec.hitTime * 0.45 || state.phase === 'recovery';
  }
  return state.elapsed >= state.spec.cancelableFrom;
}

// === MASS-AWARE ENEMY PHYSICAL HIT REACTIONS ===

const SPECIES_MASS: Record<MonsterTypeId, number> = {
  goblin: 0.72,
  wolf: 0.9,
  spider: 0.88,
  skeleton: 0.95,
  orc: 1.55,
  demon: 1.45,
  golem: 2.8,
  catacomb_lord: 3.1,
  dragon: 3.6,
  abyssal_lord: 3.8,
};

export interface EnemyReactionResult {
  reaction: EnemyReactionType;
  knockbackDistance: number;
  staggerDuration: number;
  flinchAngleRad: number;
}

export function computeEnemyPhysicalReaction(params: {
  species: MonsterTypeId;
  tier: EnemyDifficultyTier;
  damage: number;
  targetMaxHp: number;
  isCrit: boolean;
  isHeavySkill: boolean;
  isBlocking: boolean;
}): EnemyReactionResult {
  const tierMassMult =
    params.tier === 'world_boss'
      ? 2.2
      : params.tier === 'boss'
        ? 1.9
        : params.tier === 'champion'
          ? 1.45
          : params.tier === 'elite'
            ? 1.2
            : 1.0;

  const mass = (SPECIES_MASS[params.species] ?? 1.0) * tierMassMult;
  const hpFraction = params.damage / Math.max(1, params.targetMaxHp);
  const poiseBreakScore =
    hpFraction * (params.isCrit ? 2.1 : 1.0) * (params.isHeavySkill ? 1.55 : 1.0) / mass;

  if (params.isBlocking) {
    return {
      reaction: 'light_hit',
      knockbackDistance: Number((0.12 / mass).toFixed(3)),
      staggerDuration: 0.14,
      flinchAngleRad: 0.12,
    };
  }

  const isBossOrGolem =
    params.species === 'golem' ||
    params.species === 'dragon' ||
    params.species === 'abyssal_lord' ||
    params.species === 'catacomb_lord';

  if (!isBossOrGolem && (poiseBreakScore >= 0.34 || (params.isHeavySkill && params.isCrit && mass < 1.5))) {
    return {
      reaction: 'knockdown',
      knockbackDistance: Number((0.85 / Math.sqrt(mass)).toFixed(3)),
      staggerDuration: 0.65,
      flinchAngleRad: 0.58,
    };
  }

  if (poiseBreakScore >= 0.22 || (params.isHeavySkill && !isBossOrGolem)) {
    return {
      reaction: 'stagger',
      knockbackDistance: Number((0.62 / Math.sqrt(mass)).toFixed(3)),
      staggerDuration: isBossOrGolem ? 0.28 : 0.45,
      flinchAngleRad: 0.4,
    };
  }

  if (params.isCrit || hpFraction >= 0.14) {
    return {
      reaction: isBossOrGolem ? 'heavy_hit' : 'knockback',
      knockbackDistance: Number((0.46 / mass).toFixed(3)),
      staggerDuration: isBossOrGolem ? 0.16 : 0.28,
      flinchAngleRad: 0.28,
    };
  }

  return {
    reaction: 'light_hit',
    knockbackDistance: Number((0.22 / mass).toFixed(3)),
    staggerDuration: 0.16,
    flinchAngleRad: 0.16,
  };
}

// === FOOT-SLIDE-FREE LOCOMOTION KINEMATICS ===

export type HeroLocomotionState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'brake'
  | 'turn'
  | 'strafe'
  | 'backpedal'
  | 'knockback'
  | 'fall'
  | 'recover'
  | 'jump';

export interface LocomotionBlendWeights {
  idle: number;
  walk: number;
  run: number;
  playbackTimeScale: number;
  bankAngleRad: number;
  forwardLeanRad: number;
  locomotionState: HeroLocomotionState;
}

/**
 * Computes continuous normalized weights for `idle`, `walk`, and `run` plus
 * velocity-synchronized `playbackTimeScale` so footsteps match actual ground speed
 * without skating or snapping between animations.
 */
export function computeLocomotionBlendWeights(params: {
  speedRatio: number; // smoothed 0..1+ normalized movement speed
  actualSpeedUnitsPerSec: number;
  turnDeltaRad: number;
  isBraking: boolean;
  isKnockback: boolean;
  isJumping: boolean;
  isRecovering: boolean;
  isStrafing?: boolean;
  isBackpedaling?: boolean;
  mounted: boolean;
}): LocomotionBlendWeights {
  const s = Math.max(0, Math.min(1.35, params.speedRatio));

  let locomotionState: HeroLocomotionState = 'idle';
  if (params.isKnockback) locomotionState = 'knockback';
  else if (params.isJumping) locomotionState = 'jump';
  else if (params.isRecovering) locomotionState = 'recover';
  else if (params.isBraking && s > 0.08) locomotionState = 'brake';
  else if (params.isBackpedaling && s > 0.08) locomotionState = 'backpedal';
  else if (params.isStrafing && s > 0.08) locomotionState = 'strafe';
  else if (s <= 0.06 && Math.abs(params.turnDeltaRad) > 0.18) locomotionState = 'turn';
  else if (s > 0.56) locomotionState = 'run';
  else if (s > 0.06) locomotionState = 'walk';

  if (params.mounted) {
    return {
      idle: 1,
      walk: 0,
      run: 0,
      playbackTimeScale: 1.0,
      bankAngleRad: Math.max(-0.14, Math.min(0.14, -params.turnDeltaRad * 0.25)),
      forwardLeanRad: s * 0.08,
      locomotionState,
    };
  }

  let wIdle = 0;
  let wWalk = 0;
  let wRun = 0;

  if (s <= 0.04) {
    wIdle = 1;
  } else if (s < 0.55) {
    const t = (s - 0.04) / 0.51;
    wIdle = 1 - t;
    wWalk = t;
  } else if (s < 0.85) {
    const t = (s - 0.55) / 0.3;
    wWalk = 1 - t;
    wRun = t;
  } else {
    wRun = 1;
  }

  // Sync clip playback speed to real world velocity to eliminate foot sliding
  const expectedWalkSpeed = 3.2;
  const expectedRunSpeed = 6.5;
  const blendedClipRefSpeed = wWalk * expectedWalkSpeed + wRun * expectedRunSpeed;
  let playbackTimeScale = 1.0;
  if (blendedClipRefSpeed > 0.1 && params.actualSpeedUnitsPerSec > 0.15) {
    playbackTimeScale = Math.max(
      0.62,
      Math.min(1.55, params.actualSpeedUnitsPerSec / blendedClipRefSpeed),
    );
  }

  const bankAngleRad = Math.max(-0.22, Math.min(0.22, -params.turnDeltaRad * 0.32 * Math.min(1, s + 0.2)));
  const forwardLeanRad = params.isBraking ? -0.14 * s : s * 0.11;

  return {
    idle: Number(wIdle.toFixed(3)),
    walk: Number(wWalk.toFixed(3)),
    run: Number(wRun.toFixed(3)),
    playbackTimeScale: Number(playbackTimeScale.toFixed(3)),
    bankAngleRad: Number(bankAngleRad.toFixed(3)),
    forwardLeanRad: Number(forwardLeanRad.toFixed(3)),
    locomotionState,
  };
}
