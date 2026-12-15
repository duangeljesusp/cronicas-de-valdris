import { BaseAttributes, CHARACTER_CLASSES, CharacterClassId } from '../classes/classDefinitions';
import { EquipmentState } from '../equipment/equipmentSystem';
import { getEffectiveItemStats } from '../items/itemCatalog';
import { WORLD_LIMITS, STATIC_OBSTACLES } from '../maps/mapDefinitions';

export interface DerivedCombatStats {
  maxHp: number;
  maxMp: number;
  attack: number;
  defense: number;
  critChance: number;
  moveSpeed: number;
  attackRange: number;
  attackCooldown: number;
}

export interface DamageRollResult {
  damage: number;
  isCrit: boolean;
}

export function getExpForNextLevel(level: number): number {
  return Math.round(100 * Math.pow(level, 1.45));
}

export function calculateDerivedStats(
  classId: CharacterClassId,
  level: number,
  attributes: BaseAttributes,
  equipment: EquipmentState,
  activeDefenseBuff = 0,
): DerivedCombatStats {
  const cls = CHARACTER_CLASSES[classId];

  let equipAttack = 0;
  let equipDefense = 0;
  let equipMaxHp = 0;
  let equipMaxMp = 0;
  let equipCrit = 0;
  let equipSpeed = 0;

  for (const inst of Object.values(equipment)) {
    if (!inst) continue;
    const st = getEffectiveItemStats(inst);
    equipAttack += st.attack ?? 0;
    equipDefense += st.defense ?? 0;
    equipMaxHp += st.maxHp ?? 0;
    equipMaxMp += st.maxMp ?? 0;
    equipCrit += st.critChance ?? 0;
    equipSpeed += st.moveSpeedBonus ?? 0;
  }

  const maxHp = Math.round(90 + level * 18 + attributes.vitality * 8 + equipMaxHp);
  const maxMp = Math.round(45 + level * 8 + attributes.intelligence * 6 + equipMaxMp);

  let primaryAttackPower = attributes.strength * 1.9;
  if (cls.primaryStat === 'intelligence') {
    primaryAttackPower = attributes.intelligence * 1.95 + attributes.strength * 0.25;
  } else if (cls.primaryStat === 'agility') {
    primaryAttackPower = attributes.agility * 1.85 + attributes.strength * 0.35;
  } else if (cls.primaryStat === 'hybrid_str_int') {
    primaryAttackPower = attributes.strength * 1.15 + attributes.intelligence * 1.15;
  } else if (cls.primaryStat === 'hybrid_agi_str') {
    primaryAttackPower = attributes.agility * 1.25 + attributes.strength * 0.95;
  }

  const attack = Math.round(10 + level * 2.5 + primaryAttackPower + equipAttack);
  const defense = Math.round(
    5 + level * 1.6 + attributes.vitality * 0.9 + attributes.agility * 0.4 + equipDefense + activeDefenseBuff,
  );
  const critChance = Math.min(0.68, 0.06 + attributes.agility * 0.005 + equipCrit);
  const moveSpeed = Number((cls.baseMoveSpeed + attributes.agility * 0.03 + equipSpeed).toFixed(2));

  return {
    maxHp,
    maxMp,
    attack,
    defense,
    critChance,
    moveSpeed,
    attackRange: cls.attackRange,
    attackCooldown: cls.attackCooldown,
  };
}

export function isWithinAttackRange(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  maxRange: number,
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  return dx * dx + dz * dz <= maxRange * maxRange;
}

export function calculateDamage(params: {
  attackerAttack: number;
  defenderDefense: number;
  skillMultiplier?: number;
  bonusFlatDamage?: number;
  critChance: number;
  critRoll?: number; // 0..1 deterministic hook for testing
  varianceRoll?: number; // 0..1 deterministic hook for testing
}): DamageRollResult {
  const mult = params.skillMultiplier ?? 1;
  const bonus = params.bonusFlatDamage ?? 0;
  const variance = 0.92 + (params.varianceRoll ?? Math.random()) * 0.16;
  const rawPower = (params.attackerAttack * mult + bonus) * variance;
  const mitigation = params.defenderDefense * 0.58;
  const baseDamage = Math.max(4, rawPower - mitigation);
  const isCrit = (params.critRoll ?? Math.random()) < params.critChance;
  const finalDamage = Math.max(4, Math.round(isCrit ? baseDamage * 1.65 : baseDamage));
  return { damage: finalDamage, isCrit };
}

export function applyExperienceGain(
  currentLevel: number,
  currentExp: number,
  gainedExp: number,
  currentStatPoints: number,
): {
  level: number;
  exp: number;
  statPoints: number;
  leveledUp: boolean;
  levelsGained: number;
} {
  let level = currentLevel;
  let exp = currentExp + Math.max(0, Math.round(gainedExp));
  let statPoints = currentStatPoints;
  let levelsGained = 0;

  while (exp >= getExpForNextLevel(level)) {
    exp -= getExpForNextLevel(level);
    level += 1;
    statPoints += 5;
    levelsGained += 1;
  }

  return {
    level,
    exp,
    statPoints,
    leveledUp: levelsGained > 0,
    levelsGained,
  };
}

export function resolveWorldPosition(
  x: number,
  z: number,
  entityRadius = 0.7,
): { x: number; z: number } {
  let rx = Math.max(WORLD_LIMITS.minX + 1.5, Math.min(WORLD_LIMITS.maxX - 1.5, x));
  let rz = Math.max(WORLD_LIMITS.minZ + 1.5, Math.min(WORLD_LIMITS.maxZ - 1.5, z));

  for (let i = 0; i < STATIC_OBSTACLES.length; i++) {
    const obs = STATIC_OBSTACLES[i];
    const minDist = obs.radius + entityRadius;
    const dx = rx - obs.x;
    if (dx > minDist || dx < -minDist) continue;
    const dz = rz - obs.z;
    if (dz > minDist || dz < -minDist) continue;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDist * minDist) {
      const dist = Math.sqrt(distSq) || 0.001;
      rx = obs.x + (dx / dist) * minDist;
      rz = obs.z + (dz / dist) * minDist;
    }
  }

  return { x: rx, z: rz };
}

export function calculateCombatPower(derived: DerivedCombatStats, level: number): number {
  return Math.round(
    derived.attack * 12 +
      derived.defense * 9 +
      derived.maxHp * 0.85 +
      derived.maxMp * 0.55 +
      derived.critChance * 420 +
      level * 35,
  );
}

export type AutoCombatDecision =
  | { type: 'drink_hp' }
  | { type: 'cast_skill'; skillId: string }
  | { type: 'basic_attack' }
  | { type: 'approach' }
  | { type: 'idle' };

export interface AutoCombatSkillCandidate {
  id: string;
  manaCost: number;
  range: number;
  aoeRadius?: number;
  effectType: string;
  healAmount?: number;
}

export function chooseAutoCombatAction(params: {
  hpRatio: number;
  hasHpPotion: boolean;
  hasTarget: boolean;
  distanceToTarget: number;
  attackRange: number;
  mp: number;
  skillCooldowns: Record<string, number>;
  basicAttackCooldown: number;
  aegisActive: boolean;
  classSkills?: AutoCombatSkillCandidate[];
}): AutoCombatDecision {
  if (params.hpRatio < 0.42 && params.hasHpPotion) {
    return { type: 'drink_hp' };
  }
  if (!params.hasTarget) {
    return { type: 'idle' };
  }

  const cd = (id: string) => params.skillCooldowns[id] ?? 0;
  const skills = params.classSkills ?? [
    { id: 'crimson_cleave', manaCost: 14, range: 3.8, aoeRadius: 4.4, effectType: 'aoe_cleave' },
    { id: 'templar_charge', manaCost: 18, range: 8.0, effectType: 'single_burst' },
    { id: 'aether_aegis', manaCost: 22, range: 4.6, aoeRadius: 4.8, effectType: 'self_shield_nova' },
    { id: 'celestial_judgment', manaCost: 30, range: 8.5, aoeRadius: 5.5, effectType: 'sky_judgment' },
  ];

  // 1. Defensive / Healing nova if HP < 78% and shield not active
  const shieldSkill = skills.find((s) => s.effectType === 'self_shield_nova');
  if (
    shieldSkill &&
    (!params.aegisActive || (shieldSkill.healAmount && params.hpRatio < 0.65)) &&
    params.hpRatio < 0.78 &&
    cd(shieldSkill.id) <= 0.05 &&
    params.mp >= shieldSkill.manaCost &&
    (Boolean(shieldSkill.healAmount) || params.distanceToTarget <= (shieldSkill.aoeRadius ?? 5.5))
  ) {
    return { type: 'cast_skill', skillId: shieldSkill.id };
  }

  // 2. Ultimate Sky Judgment [4]
  const ultSkill = skills.find((s) => s.effectType === 'sky_judgment');
  if (
    ultSkill &&
    cd(ultSkill.id) <= 0.05 &&
    params.mp >= ultSkill.manaCost &&
    params.distanceToTarget <= ultSkill.range
  ) {
    return { type: 'cast_skill', skillId: ultSkill.id };
  }

  // 3. AoE Cleave [1]
  const aoeSkill = skills.find((s) => s.effectType === 'aoe_cleave');
  if (
    aoeSkill &&
    cd(aoeSkill.id) <= 0.05 &&
    params.mp >= aoeSkill.manaCost &&
    params.distanceToTarget <= (aoeSkill.aoeRadius ?? aoeSkill.range)
  ) {
    return { type: 'cast_skill', skillId: aoeSkill.id };
  }

  // 4. Single-target Burst / Charge [2]
  const burstSkill = skills.find(
    (s) => s.effectType === 'single_burst' || s.effectType === 'ranged_burst',
  );
  if (
    burstSkill &&
    cd(burstSkill.id) <= 0.05 &&
    params.mp >= burstSkill.manaCost &&
    params.distanceToTarget <= burstSkill.range
  ) {
    return { type: 'cast_skill', skillId: burstSkill.id };
  }

  if (params.distanceToTarget <= params.attackRange) {
    return params.basicAttackCooldown <= 0.05 ? { type: 'basic_attack' } : { type: 'idle' };
  }
  return { type: 'approach' };
}

