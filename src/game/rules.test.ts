import test from 'node:test';
import assert from 'node:assert/strict';
import type * as THREE from 'three';
import {
  applyExperienceGain,
  calculateCombatPower,
  calculateDamage,
  calculateDerivedStats,
  chooseAutoCombatAction,
  getExpForNextLevel,
  isWithinAttackRange,
  resolveWorldPosition,
} from '../combat/combatMath';
import {
  addItemToList,
  compareItemWithEquipped,
  countItemInInventory,
  moveItemInInventory,
  removeItemByUid,
} from '../inventory/inventoryLogic';
import { validateCombatIntent } from '../networking/protocol';
import { CHARACTER_CLASSES } from '../classes/classDefinitions';
import { EquipmentState } from '../equipment/equipmentSystem';
import { MONSTER_ARCHETYPES } from '../monsters/monsterDefinitions';
import { SKILL_MAP } from '../skills/skillDefinitions';

test('derived stats reflect Knight attributes, equipment, and defense buff', () => {
  const base = CHARACTER_CLASSES.knight.baseAttributes;
  const noEquip = calculateDerivedStats('knight', 1, base, {}, 0);
  const equip: EquipmentState = {
    weapon: { uid: 'w1', itemId: 'iron_greatsword', quantity: 1, upgradeLevel: 0 },
    armor: { uid: 'a1', itemId: 'valdris_plate', quantity: 1, upgradeLevel: 2 },
  };
  const withEquip = calculateDerivedStats('knight', 1, base, equip, 18);

  assert.equal(withEquip.attack - noEquip.attack, 16);
  assert.ok(withEquip.defense > noEquip.defense + 30);
  assert.ok(withEquip.maxHp > noEquip.maxHp + 35);
  assert.ok(calculateCombatPower(withEquip, 1) > calculateCombatPower(noEquip, 1));
});

test('combat damage respects defense mitigation and critical strike multiplier', () => {
  const normal = calculateDamage({
    attackerAttack: 40,
    defenderDefense: 10,
    critChance: 0.1,
    critRoll: 0.9,
    varianceRoll: 0.5,
  });
  const crit = calculateDamage({
    attackerAttack: 40,
    defenderDefense: 10,
    critChance: 0.1,
    critRoll: 0.05,
    varianceRoll: 0.5,
  });

  assert.equal(normal.isCrit, false);
  assert.equal(crit.isCrit, true);
  assert.ok(crit.damage > normal.damage);
  assert.ok(normal.damage >= 4);
});

test('range validation and combat intent validator block invalid attacks', () => {
  assert.equal(isWithinAttackRange(0, 0, 2, 2, 3.0), true);
  assert.equal(isWithinAttackRange(0, 0, 5, 0, 3.0), false);

  const outOfRange = validateCombatIntent({
    inRange: false,
    cooldownRemaining: 0,
    currentMp: 50,
    manaCost: 14,
    targetAlive: true,
    targetInSafeZone: false,
  });
  assert.equal(outOfRange.valid, false);
  assert.equal(outOfRange.reason, 'out_of_range');

  const noMana = validateCombatIntent({
    inRange: true,
    cooldownRemaining: 0,
    currentMp: 5,
    manaCost: 14,
    targetAlive: true,
    targetInSafeZone: false,
  });
  assert.equal(noMana.valid, false);
  assert.equal(noMana.reason, 'insufficient_mana');
});

test('experience gain handles multi-level progression and awards stat points', () => {
  const neededLv1 = getExpForNextLevel(1);
  const res = applyExperienceGain(1, 0, neededLv1 + 25, 0);
  assert.equal(res.level, 2);
  assert.equal(res.exp, 25);
  assert.equal(res.statPoints, 5);
  assert.equal(res.leveledUp, true);
});

test('inventory stacks potions, removes items, moves slots, and compares equipment stats', () => {
  let inv = addItemToList([], 'hp_potion_small', 3, 28).nextList;
  inv = addItemToList(inv, 'hp_potion_small', 2, 28).nextList;
  assert.equal(inv.length, 1);
  assert.equal(countItemInInventory(inv, 'hp_potion_small'), 5);

  inv = addItemToList(inv, 'runic_claymore', 1, 28).nextList;
  assert.equal(inv.length, 2);

  const moved = moveItemInInventory(inv, 0, 1);
  assert.equal(moved[0].itemId, 'runic_claymore');

  const removed = removeItemByUid(moved, moved[1].uid, 2);
  assert.equal(countItemInInventory(removed.nextList, 'hp_potion_small'), 3);

  const equipped: EquipmentState = {
    weapon: { uid: 'w_start', itemId: 'iron_greatsword', quantity: 1, upgradeLevel: 0 },
  };
  const diff = compareItemWithEquipped(moved[0], equipped);
  assert.equal(diff.attackDiff, 14);
});

test('world collision resolution pushes entities out of the central fountain and keeps them in bounds', () => {
  const pushed = resolveWorldPosition(0.5, 0.5, 0.7);
  const distFromCenter = Math.hypot(pushed.x, pushed.z);
  assert.ok(distFromCenter >= 3.79);

  const clamped = resolveWorldPosition(200, -100, 0.7);
  assert.ok(clamped.x <= 139.5 && clamped.x >= 135);
  assert.ok(clamped.z >= -43.5 && clamped.z <= -40);
});

test('auto-combat prioritizes low-HP potions, ultimate skill, and approach behavior', () => {
  const drink = chooseAutoCombatAction({
    hpRatio: 0.3,
    hasHpPotion: true,
    hasTarget: true,
    distanceToTarget: 2.0,
    attackRange: 3.0,
    mp: 60,
    skillCooldowns: {},
    basicAttackCooldown: 0,
    aegisActive: true,
  });
  assert.deepEqual(drink, { type: 'drink_hp' });

  const ult = chooseAutoCombatAction({
    hpRatio: 0.9,
    hasHpPotion: true,
    hasTarget: true,
    distanceToTarget: 5.0,
    attackRange: 3.0,
    mp: 60,
    skillCooldowns: { celestial_judgment: 0 },
    basicAttackCooldown: 0,
    aegisActive: true,
  });
  assert.deepEqual(ult, { type: 'cast_skill', skillId: 'celestial_judgment' });

  const approach = chooseAutoCombatAction({
    hpRatio: 0.9,
    hasHpPotion: false,
    hasTarget: true,
    distanceToTarget: 12.0,
    attackRange: 3.0,
    mp: 0,
    skillCooldowns: {},
    basicAttackCooldown: 0,
    aegisActive: true,
  });
  assert.deepEqual(approach, { type: 'approach' });
});

test('ultimate Celestial Judgment skill and World Boss Malakor are properly configured', () => {
  const ult = SKILL_MAP.celestial_judgment;
  assert.ok(ult);
  assert.equal(ult.hotkey, '4');
  assert.equal(ult.effectType, 'sky_judgment');

  const boss = MONSTER_ARCHETYPES.abyssal_lord;
  assert.ok(boss);
  assert.equal(boss.isBoss, true);
  assert.ok(boss.maxHp >= 500);
});

test('all 6 base classes and 4 hybrid classes are unlocked with 4 valid skills each', async () => {
  const { BASE_CLASS_LIST, HYBRID_CLASS_LIST, CLASS_LIST } = await import('../classes/classDefinitions');
  const { ALL_SKILLS, getSkillsForClass } = await import('../skills/skillDefinitions');

  assert.equal(BASE_CLASS_LIST.length, 6);
  assert.equal(HYBRID_CLASS_LIST.length, 4);
  assert.equal(CLASS_LIST.length, 10);
  assert.equal(ALL_SKILLS.length, 40);

  for (const cls of CLASS_LIST) {
    assert.equal(cls.playableInPrototype, true, `${cls.id} must be unlocked`);
    const skills = getSkillsForClass(cls.id);
    assert.equal(skills.length, 4, `${cls.id} must have 4 skills`);
    assert.deepEqual(
      skills.map((s) => s.hotkey),
      ['1', '2', '3', '4'],
    );
    if (cls.isHybrid) {
      assert.ok(cls.hybridOrigin && cls.hybridOrigin.includes('+'));
    }
  }
});

test('caster INT scaling, ranged Elf AGI scaling, and Hybrid STR+INT scaling work in combatMath', async () => {
  const { getSkillsForClass } = await import('../skills/skillDefinitions');

  const mageBase = CHARACTER_CLASSES.mage.baseAttributes;
  const mageStats = calculateDerivedStats('mage', 1, mageBase, {}, 0);
  const mageHighInt = calculateDerivedStats(
    'mage',
    1,
    { ...mageBase, intelligence: mageBase.intelligence + 10 },
    {},
    0,
  );
  assert.ok(mageHighInt.attack > mageStats.attack + 15);
  assert.ok(mageStats.attackRange >= 8.0);

  const mgBase = CHARACTER_CLASSES.magic_gladiator.baseAttributes;
  const mgStats = calculateDerivedStats('magic_gladiator', 1, mgBase, {}, 0);
  const mgBoosted = calculateDerivedStats(
    'magic_gladiator',
    1,
    { ...mgBase, strength: mgBase.strength + 5, intelligence: mgBase.intelligence + 5 },
    {},
    0,
  );
  assert.ok(mgBoosted.attack > mgStats.attack + 10);

  // Auto-combat works dynamically with Paladin skills (including healing shield when hurt)
  const palSkills = getSkillsForClass('paladin');
  const palAction = chooseAutoCombatAction({
    hpRatio: 0.55,
    hasHpPotion: false,
    hasTarget: true,
    distanceToTarget: 3.0,
    attackRange: 3.2,
    mp: 80,
    skillCooldowns: {},
    basicAttackCooldown: 0,
    aegisActive: false,
    classSkills: palSkills,
  });
  assert.deepEqual(palAction, { type: 'cast_skill', skillId: 'pal_redeeming_light' });
});

test('all 10 classes have default anatomical appearances and 6 sculpted wing styles are defined', async () => {
  const { CLASS_LIST } = await import('../classes/classDefinitions');
  const {
    DEFAULT_CLASS_APPEARANCES,
    WING_STYLE_OPTIONS,
    HAIR_STYLE_OPTIONS,
    BEARD_STYLE_OPTIONS,
    GENDER_BUILD_OPTIONS,
    SKIN_TONES,
    HAIR_COLORS,
  } = await import('../characters/characterAppearance');

  // 'none' + 6 sculpted 3D wing styles
  assert.equal(WING_STYLE_OPTIONS.length, 7);
  assert.equal(WING_STYLE_OPTIONS.filter((w) => w.id !== 'none').length, 6);
  assert.ok(HAIR_STYLE_OPTIONS.length >= 6);
  assert.ok(BEARD_STYLE_OPTIONS.length >= 5);
  assert.equal(GENDER_BUILD_OPTIONS.length, 4);
  assert.ok(Object.keys(SKIN_TONES).length >= 7);

  for (const cls of CLASS_LIST) {
    const app = DEFAULT_CLASS_APPEARANCES[cls.id];
    assert.ok(app, `Missing default appearance for ${cls.id}`);
    assert.ok(HAIR_COLORS[app.hairColor], `Invalid hairColor for ${cls.id}`);
    assert.ok(SKIN_TONES[app.skinTone], `Invalid skinTone for ${cls.id}`);
    assert.ok(typeof app.eyeColorHex === 'number' && app.eyeColorHex > 0);
  }
});

test('all 8 monster archetypes (including giant spider), 7 human NPCs, and 4-tier LOD distance curves are valid', async () => {
  const { INITIAL_MONSTER_SPAWNS } = await import('../monsters/monsterDefinitions');
  const { WORLD_NPCS } = await import('../npc/npcDefinitions');
  const { getLodLevelForDistance } = await import('../characters/characterAppearance');

  const expectedMonsters = [
    'goblin',
    'wolf',
    'spider',
    'skeleton',
    'orc',
    'golem',
    'dragon',
    'abyssal_lord',
  ] as const;
  for (const id of expectedMonsters) {
    assert.ok(MONSTER_ARCHETYPES[id], `Missing monster archetype: ${id}`);
    assert.ok(
      INITIAL_MONSTER_SPAWNS.some((s) => s.type === id),
      `Monster archetype ${id} has no spawn point`,
    );
  }
  assert.equal(MONSTER_ARCHETYPES.dragon.isBoss, true);
  assert.equal(WORLD_NPCS.length, 7);
  assert.ok(WORLD_NPCS.some((n) => n.role === 'priest_master'));

  // 4-tier LOD curve verification
  assert.equal(getLodLevelForDistance(10, 'low'), 'high');
  assert.equal(getLodLevelForDistance(18, 'low'), 'medium');
  assert.equal(getLodLevelForDistance(28, 'low'), 'low');
  assert.equal(getLodLevelForDistance(45, 'low'), 'culled');
  assert.equal(getLodLevelForDistance(25, 'ultra'), 'high');
  assert.equal(getLodLevelForDistance(42, 'ultra'), 'medium');
  assert.equal(getLodLevelForDistance(65, 'ultra'), 'low');
  assert.equal(getLodLevelForDistance(85, 'ultra'), 'culled');
});

test('GLB studio camera auto-framing fits full body without clipping and targets head bone for Rostro', async () => {
  const {
    computeStudioCameraFraming,
    matchGlbClipNamesToActions,
    stripMixamoBonePrefix,
  } = await import('../characters/glbFramingMath');
  const { HERO_GLB_MANIFEST, MONSTER_GLB_MANIFEST } = await import('../characters/modelAssetRegistry');
  const { CLASS_LIST } = await import('../classes/classDefinitions');

  // Verify every playable class has a real .glb manifest entry
  for (const cls of CLASS_LIST) {
    const entry = HERO_GLB_MANIFEST[cls.id];
    assert.ok(entry, `Missing GLB manifest for class ${cls.id}`);
    assert.ok(entry.glbPath.endsWith('.glb'));
    assert.ok(entry.targetHeight >= 1.6 && entry.targetHeight <= 2.1);
  }
  assert.ok(MONSTER_GLB_MANIFEST.abyssal_lord?.glbPath.endsWith('.glb'));
  assert.ok(MONSTER_GLB_MANIFEST.goblin?.glbPath.endsWith('.glb'));
  assert.ok(MONSTER_GLB_MANIFEST.orc?.glbPath.endsWith('.glb'));

  // Verify BoundingBox/BoundingSphere framing math for a 1.88m knight
  const presets = computeStudioCameraFraming(
    { height: 1.88, width: 0.92, depth: 0.65, radius: 1.08, centerY: 0.94, headY: 1.66 },
    34,
    1.15,
  );
  // Full-body front camera must stay far enough back to show head + boots + pedestal comfortably
  assert.ok(presets.front.pos[2] >= 3.8, `Front camera too close: ${presets.front.pos[2]}`);
  // Rostro portrait camera must frame tightly around the real head height
  assert.ok(presets.face.pos[2] < 1.5, `Face camera too far: ${presets.face.pos[2]}`);
  assert.ok(Math.abs(presets.face.look[1] - 1.64) < 0.08, 'Face preset should look at head height');
  // Back camera must sit behind the character (-Z)
  assert.ok(presets.back.pos[2] < -3.5);

  // Verify Mixamo bone prefix stripping across naming conventions
  assert.equal(stripMixamoBonePrefix('mixamorig:Hips'), 'Hips');
  assert.equal(stripMixamoBonePrefix('mixamorigHips'), 'Hips');
  assert.equal(stripMixamoBonePrefix('mixamorig1:RightHand'), 'RightHand');
  assert.equal(stripMixamoBonePrefix('Spine2'), 'Spine2');

  // Verify external GLB animation clip name matching
  const matched = matchGlbClipNamesToActions([
    'Sword_And_Shield_Idle',
    'Sword_And_Shield_Walk',
    'Sword_And_Shield_Run',
    'Great_Sword_Slash',
    'Block_Idle',
    'Magic_Spell_Casting',
    'Heavy_Impact',
    'Death_Backward',
    'Victory_Cheer',
    'Jump_Loop',
  ]);
  assert.equal(matched.idle, 'Sword_And_Shield_Idle');
  assert.equal(matched.walk, 'Sword_And_Shield_Walk');
  assert.equal(matched.run, 'Sword_And_Shield_Run');
  assert.equal(matched.attack, 'Great_Sword_Slash');
  assert.equal(matched.defend, 'Block_Idle');
  assert.equal(matched.skill, 'Magic_Spell_Casting');
  assert.equal(matched.hit, 'Heavy_Impact');
  assert.equal(matched.die, 'Death_Backward');
  assert.equal(matched.celebrate, 'Victory_Cheer');
  assert.equal(matched.jump, 'Jump_Loop');
});

test('device capability classifier distinguishes low/mid/high Android phones and PC', async () => {
  const { classifyDeviceTier, GRAPHICS_PROFILES, getAnimationUpdateStride } = await import(
    '../performance/mobilePerformanceEngine'
  );

  // Entry-level Android (2 GB RAM, 4 cores, Mali-G31)
  const lowAndroid = classifyDeviceTier({
    userAgent: 'Mozilla/5.0 (Linux; Android 11; Redmi 9A) AppleWebKit/537.36 Mobile Safari/537.36',
    maxTouchPoints: 5,
    screenWidth: 360,
    screenHeight: 720,
    devicePixelRatio: 2,
    deviceMemoryGb: 2,
    hardwareConcurrency: 4,
    gpuRenderer: 'Mali-G31',
    webglVersion: 2,
    maxTextureSize: 4096,
  });
  assert.equal(lowAndroid.tier, 'android_basic');
  assert.equal(lowAndroid.recommendedQuality, 'low');
  assert.equal(lowAndroid.isMobile, true);
  assert.equal(lowAndroid.isAndroid, true);

  // Mid-range Android (4 GB RAM, 8 cores, Adreno 619)
  const midAndroid = classifyDeviceTier({
    userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-A536B) AppleWebKit/537.36 Mobile Safari/537.36',
    maxTouchPoints: 5,
    screenWidth: 390,
    screenHeight: 844,
    devicePixelRatio: 2.5,
    deviceMemoryGb: 4,
    hardwareConcurrency: 8,
    gpuRenderer: 'Adreno (TM) 619',
    webglVersion: 2,
    maxTextureSize: 4096,
  });
  assert.equal(midAndroid.tier, 'android_mid');
  assert.equal(midAndroid.recommendedQuality, 'medium');

  // High-end Android flagship (8 GB RAM, 8 cores, Adreno 740, 3x DPR)
  const highAndroid = classifyDeviceTier({
    userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 Mobile Safari/537.36',
    maxTouchPoints: 5,
    screenWidth: 412,
    screenHeight: 915,
    devicePixelRatio: 3,
    deviceMemoryGb: 8,
    hardwareConcurrency: 8,
    gpuRenderer: 'Adreno (TM) 740',
    webglVersion: 2,
    maxTextureSize: 8192,
  });
  assert.equal(highAndroid.tier, 'android_high');
  assert.equal(highAndroid.recommendedQuality, 'high');

  // Desktop PC with dedicated GPU
  const desktopPc = classifyDeviceTier({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0',
    maxTouchPoints: 0,
    screenWidth: 1920,
    screenHeight: 1080,
    devicePixelRatio: 1,
    deviceMemoryGb: 8,
    hardwareConcurrency: 12,
    gpuRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)',
    webglVersion: 2,
    maxTextureSize: 16384,
  });
  assert.equal(desktopPc.tier, 'pc');
  assert.equal(desktopPc.recommendedQuality, 'high');
  assert.equal(desktopPc.isMobile, false);

  // Verify monotonic quality budgets across profiles
  assert.equal(GRAPHICS_PROFILES.low.shadowsEnabled, false);
  assert.equal(GRAPHICS_PROFILES.medium.shadowsEnabled, true);
  assert.equal(GRAPHICS_PROFILES.medium.bloomEnabled, false);
  assert.ok(GRAPHICS_PROFILES.low.maxDpr < GRAPHICS_PROFILES.medium.maxDpr);
  assert.ok(GRAPHICS_PROFILES.medium.maxDpr < GRAPHICS_PROFILES.high.maxDpr);
  assert.ok(GRAPHICS_PROFILES.high.shadowMapSize < GRAPHICS_PROFILES.ultra.shadowMapSize);
  assert.ok(GRAPHICS_PROFILES.low.monsterLoadRadius < GRAPHICS_PROFILES.high.monsterLoadRadius);

  // Verify animation LOD stride rules
  assert.equal(getAnimationUpdateStride('high', false, false), 0);
  assert.equal(getAnimationUpdateStride('culled', true, false), 0);
  assert.equal(getAnimationUpdateStride('high', true, false), 1);
  assert.equal(getAnimationUpdateStride('high', true, true), 2);
  assert.equal(getAnimationUpdateStride('medium', true, false), 2);
  assert.equal(getAnimationUpdateStride('low', true, false), 4);
});

test('DynamicResolutionController applies hysteresis without oscillation and respects bounds', async () => {
  const { DynamicResolutionController } = await import('../performance/mobilePerformanceEngine');

  const drs = new DynamicResolutionController({
    initialScale: 1.0,
    minScale: 0.72,
    maxScale: 1.0,
    targetFps: 60,
    enabled: true,
    windowSec: 1.0,
    cooldownDuration: 0.5,
  });

  // Brief single frame spike must NOT cause flicker
  assert.equal(drs.recordFrame(0.08).changed, false);
  assert.equal(drs.getScale(), 1.0);

  // Sustained low FPS (~25 FPS = 40ms/frame for > 1.0s) steps scale down once
  let steppedDown = false;
  for (let i = 0; i < 30; i++) {
    const res = drs.recordFrame(0.04);
    if (res.changed) {
      steppedDown = true;
      break;
    }
  }
  assert.equal(steppedDown, true);
  assert.equal(drs.getScale(), 0.92);

  // During cooldown, immediate slow frames do not double-drop
  assert.equal(drs.recordFrame(0.05).changed, false);

  // Sustained high FPS (60+ FPS) after cooldown recovers gradually
  let recovered = false;
  for (let i = 0; i < 160; i++) {
    const res = drs.recordFrame(0.016);
    if (res.changed && res.scale > 0.92) {
      recovered = true;
      break;
    }
  }
  assert.equal(recovered, true);
  assert.ok(drs.getScale() > 0.92 && drs.getScale() <= 1.0);
});

test('enemy AI generates deterministic seeded personalities, checks obstacle LoS, and produces species-distinct tactics', async () => {
  const {
    createEnemyBrain,
    createSpeciesPersonality,
    evaluateEnemyTactics,
    hasLineOfSight,
    recordEnemyDamaged,
    resolveEnemyDefenseReaction,
    updateEnemyPerception,
  } = await import('../ai/enemyBrain');

  // 1. Seeded personality determinism & variation across individuals
  const pA1 = createSpeciesPersonality('goblin', 'normal', 'mob_goblin_1');
  const pA2 = createSpeciesPersonality('goblin', 'normal', 'mob_goblin_1');
  const pB = createSpeciesPersonality('goblin', 'normal', 'mob_goblin_2');
  assert.deepEqual(pA1, pA2);
  assert.notEqual(pA1.seed, pB.seed);

  // 2. Obstacle Line-of-Sight occlusion
  const wallObstacles = [{ x: 0, z: 5, radius: 2.5 }];
  assert.equal(hasLineOfSight(0, 0, 0, 10, wallObstacles), false);
  assert.equal(hasLineOfSight(0, 0, 8, 10, wallObstacles), true);

  // 3. Goblin: retreats when solo & badly hurt, flanks when healthy
  const goblin = createEnemyBrain({
    entityId: 'g1',
    species: 'goblin',
    tier: 'normal',
    packId: 'p1',
    aggroRadius: 10,
    attackRange: 2.3,
    leashRadius: 18,
    isBoss: false,
  });
  goblin.personality.cowardice = 0.75;
  goblin.memory.hasTarget = true;
  goblin.memory.canSeePlayer = true;
  goblin.memory.lastSeenElapsed = 5;
  const goblinRetreat = evaluateEnemyTactics({
    brain: goblin,
    mobX: 0,
    mobZ: 40,
    homeX: 0,
    homeZ: 40,
    hpRatio: 0.25,
    attackCooldown: 0,
    telegraphDuration: 0.35,
    playerX: 0,
    playerZ: 36,
    playerInSafeZone: false,
    elapsed: 5,
    dt: 0.1,
    nearbyAllies: [],
    canAcquireAttackToken: true,
    packSlotIndex: 0,
    packSize: 1,
  });
  assert.equal(goblinRetreat.type, 'move');
  assert.equal(goblin.state, 'flee_regroup');

  // 4. Skeleton: shield guard blocks 65% damage, then counter-attacks when hit during guard
  const skel = createEnemyBrain({
    entityId: 's1',
    species: 'skeleton',
    tier: 'normal',
    packId: 'ps',
    aggroRadius: 10,
    attackRange: 2.8,
    leashRadius: 18,
    isBoss: false,
  });
  skel.specialCooldown = 0;
  skel.memory.hasTarget = true;
  skel.memory.canSeePlayer = true;
  skel.memory.lastSeenElapsed = 10;
  const guardCmd = evaluateEnemyTactics({
    brain: skel,
    mobX: 0,
    mobZ: 50,
    homeX: 0,
    homeZ: 50,
    hpRatio: 0.7,
    attackCooldown: 0,
    telegraphDuration: 0.55,
    playerX: 0,
    playerZ: 47.5,
    playerInSafeZone: false,
    elapsed: 10,
    dt: 0.1,
    nearbyAllies: [],
    canAcquireAttackToken: true,
    packSlotIndex: 0,
    packSize: 1,
  });
  assert.equal(guardCmd.type, 'shield_guard');
  const blocked = resolveEnemyDefenseReaction(skel, 100, 0.99);
  assert.equal(blocked.outcome, 'blocked');
  assert.equal(blocked.finalDamage, 35);

  recordEnemyDamaged(skel, 35, 200, 0, 47.5, 0, 50, 10.2);
  const counterCmd = evaluateEnemyTactics({
    brain: skel,
    mobX: 0,
    mobZ: 50,
    homeX: 0,
    homeZ: 50,
    hpRatio: 0.6,
    attackCooldown: 0,
    telegraphDuration: 0.55,
    playerX: 0,
    playerZ: 47.5,
    playerInSafeZone: false,
    elapsed: 10.3,
    dt: 0.1,
    nearbyAllies: [],
    canAcquireAttackToken: true,
    packSlotIndex: 0,
    packSize: 1,
  });
  assert.equal(counterCmd.type, 'counter_strike');

  // 5. Orc: enrages below 40% HP and bull-rush charges from medium distance
  const orc = createEnemyBrain({
    entityId: 'o1',
    species: 'orc',
    tier: 'elite',
    packId: 'po',
    aggroRadius: 11,
    attackRange: 3.0,
    leashRadius: 20,
    isBoss: false,
  });
  orc.specialCooldown = 0;
  orc.memory.hasTarget = true;
  orc.memory.canSeePlayer = true;
  orc.memory.lastSeenElapsed = 12;
  const orcCharge = evaluateEnemyTactics({
    brain: orc,
    mobX: 70,
    mobZ: 30,
    homeX: 70,
    homeZ: 30,
    hpRatio: 0.85,
    attackCooldown: 0,
    telegraphDuration: 0.6,
    playerX: 70,
    playerZ: 37,
    playerInSafeZone: false,
    elapsed: 12,
    dt: 0.1,
    nearbyAllies: [],
    canAcquireAttackToken: true,
    packSlotIndex: 0,
    packSize: 1,
  });
  assert.equal(orcCharge.type, 'telegraph_charge');
  const orcRoar = evaluateEnemyTactics({
    brain: orc,
    mobX: 70,
    mobZ: 30,
    homeX: 70,
    homeZ: 30,
    hpRatio: 0.35,
    attackCooldown: 0,
    telegraphDuration: 0.6,
    playerX: 70,
    playerZ: 32,
    playerInSafeZone: false,
    elapsed: 13,
    dt: 0.1,
    nearbyAllies: [],
    canAcquireAttackToken: true,
    packSlotIndex: 0,
    packSize: 1,
  });
  assert.equal(orcRoar.type, 'enrage_roar');
  assert.equal(orc.enraged, true);

  // 6. Giant Spider lays web trap; Demon casts dark magic bolt & blinks when pressured
  const spider = createEnemyBrain({
    entityId: 'sp1',
    species: 'spider',
    tier: 'normal',
    packId: null,
    aggroRadius: 10,
    attackRange: 2.5,
    leashRadius: 18,
    isBoss: false,
  });
  spider.specialCooldown = 0;
  spider.memory.hasTarget = true;
  spider.memory.canSeePlayer = true;
  spider.memory.lastSeenElapsed = 15;
  const webCmd = evaluateEnemyTactics({
    brain: spider,
    mobX: -14,
    mobZ: 74,
    homeX: -14,
    homeZ: 74,
    hpRatio: 0.9,
    attackCooldown: 0,
    telegraphDuration: 0.44,
    playerX: -14,
    playerZ: 68,
    playerInSafeZone: false,
    elapsed: 15,
    dt: 0.1,
    nearbyAllies: [],
    canAcquireAttackToken: true,
    packSlotIndex: 0,
    packSize: 1,
  });
  assert.equal(webCmd.type, 'place_web_trap');

  const demon = createEnemyBrain({
    entityId: 'd1',
    species: 'demon',
    tier: 'elite',
    packId: null,
    aggroRadius: 12,
    attackRange: 3.1,
    leashRadius: 22,
    isBoss: false,
  });
  demon.specialCooldown = 0;
  demon.memory.hasTarget = true;
  demon.memory.canSeePlayer = true;
  demon.memory.lastSeenElapsed = 16;
  const boltCmd = evaluateEnemyTactics({
    brain: demon,
    mobX: 70,
    mobZ: 140,
    homeX: 70,
    homeZ: 140,
    hpRatio: 0.9,
    attackCooldown: 0,
    telegraphDuration: 0.58,
    playerX: 70,
    playerZ: 133,
    playerInSafeZone: false,
    elapsed: 16,
    dt: 0.1,
    nearbyAllies: [],
    canAcquireAttackToken: true,
    packSlotIndex: 0,
    packSize: 1,
  });
  assert.equal(boltCmd.type, 'cast_projectile');

  demon.specialCooldown = 0;
  const blinkCmd = evaluateEnemyTactics({
    brain: demon,
    mobX: 70,
    mobZ: 140,
    homeX: 70,
    homeZ: 140,
    hpRatio: 0.45,
    attackCooldown: 0,
    telegraphDuration: 0.58,
    playerX: 70,
    playerZ: 138,
    playerInSafeZone: false,
    elapsed: 17,
    dt: 0.1,
    nearbyAllies: [],
    canAcquireAttackToken: true,
    packSlotIndex: 0,
    packSize: 1,
  });
  assert.equal(blinkCmd.type, 'blink_teleport');

  // 7. 3-Phase Boss (Señor de las Catacumbas): transitions, summons, and vulnerability (+38% dmg)
  const boss = createEnemyBrain({
    entityId: 'boss_catacomb_lord',
    species: 'catacomb_lord',
    tier: 'boss',
    packId: null,
    aggroRadius: 14,
    attackRange: 3.9,
    leashRadius: 24,
    isBoss: true,
  });
  boss.memory.hasTarget = true;
  boss.memory.canSeePlayer = true;
  boss.memory.lastSeenElapsed = 20;
  const p2 = evaluateEnemyTactics({
    brain: boss,
    mobX: -72,
    mobZ: 172,
    homeX: -72,
    homeZ: 172,
    hpRatio: 0.62,
    attackCooldown: 0,
    telegraphDuration: 0.76,
    playerX: -72,
    playerZ: 169,
    playerInSafeZone: false,
    elapsed: 20,
    dt: 0.1,
    nearbyAllies: [],
    canAcquireAttackToken: true,
    packSlotIndex: 0,
    packSize: 1,
  });
  assert.deepEqual(p2, { type: 'boss_phase_shift', phase: 2 });
  const summonCmd = evaluateEnemyTactics({
    brain: boss,
    mobX: -72,
    mobZ: 172,
    homeX: -72,
    homeZ: 172,
    hpRatio: 0.6,
    attackCooldown: 0,
    telegraphDuration: 0.76,
    playerX: -72,
    playerZ: 169,
    playerInSafeZone: false,
    elapsed: 21,
    dt: 0.1,
    nearbyAllies: [],
    canAcquireAttackToken: true,
    packSlotIndex: 0,
    packSize: 1,
  });
  assert.equal(summonCmd.type, 'summon_minions');

  boss.boss!.vulnerabilityTimer = 2.0;
  const vulnHit = resolveEnemyDefenseReaction(boss, 100, 0.99);
  assert.equal(vulnHit.outcome, 'vulnerable_crit');
  assert.equal(vulnHit.finalDamage, 138);

  // 8. Perception hearing triggers investigation when player fights behind a wall
  const listener = createEnemyBrain({
    entityId: 'g_hear',
    species: 'goblin',
    tier: 'normal',
    packId: null,
    aggroRadius: 10,
    attackRange: 2.3,
    leashRadius: 18,
    isBoss: false,
  });
  updateEnemyPerception({
    brain: listener,
    mobX: 0,
    mobZ: 0,
    mobFacing: Math.PI, // facing away
    playerX: 0,
    playerZ: 6,
    playerInSafeZone: false,
    playerMadeCombatNoise: true,
    elapsed: 1,
    dt: 0.1,
    obstacles: [{ x: 0, z: 3, radius: 2.2 }],
  });
  assert.equal(listener.memory.canSeePlayer, false);
  assert.ok(listener.memory.investigateTimer > 0);
});

test('massive 6-region world map maps all regions, portals, chests, dynamic events, and 10 monster species', async () => {
  const {
    ALL_REGION_IDS,
    DYNAMIC_WORLD_EVENTS,
    getZoneAtPosition,
    HIDDEN_CHESTS,
    normalizeZoneId,
    WORLD_PORTALS,
    WORLD_ZONES,
  } = await import('../maps/mapDefinitions');
  const { INITIAL_MONSTER_SPAWNS } = await import('../monsters/monsterDefinitions');

  assert.equal(ALL_REGION_IDS.length, 6);
  assert.equal(getZoneAtPosition(0, 0).id, 'valdris_city');
  assert.equal(getZoneAtPosition(0, 60).id, 'whispering_forest');
  assert.equal(getZoneAtPosition(88, 20).id, 'iron_mountains');
  assert.equal(getZoneAtPosition(-88, 20).id, 'ashen_desert');
  assert.equal(getZoneAtPosition(-72, 150).id, 'forgotten_catacombs');
  assert.equal(getZoneAtPosition(76, 150).id, 'abyssal_lands');
  assert.equal(normalizeZoneId('training_field'), 'whispering_forest');

  assert.ok(WORLD_PORTALS.length >= 10);
  assert.ok(HIDDEN_CHESTS.length >= 5);
  assert.ok(DYNAMIC_WORLD_EVENTS.length >= 5);
  assert.ok(INITIAL_MONSTER_SPAWNS.length >= 35);

  for (const rid of ALL_REGION_IDS) {
    const z = WORLD_ZONES[rid];
    assert.ok(z.atmosphere.weatherPool.length >= 2);
    assert.equal(getZoneAtPosition(z.waypoint.x, z.waypoint.z).id, rid);
  }
  assert.ok(MONSTER_ARCHETYPES.demon);
  assert.ok(MONSTER_ARCHETYPES.catacomb_lord?.isBoss);
});

test('locomotion blend weights scale smoothly and synchronize playback speed to ground velocity', async () => {
  const { computeLocomotionBlendWeights } = await import('../combat/combatStateMachine');

  const idle = computeLocomotionBlendWeights({
    speedRatio: 0,
    actualSpeedUnitsPerSec: 0,
    turnDeltaRad: 0,
    isBraking: false,
    isKnockback: false,
    isJumping: false,
    isRecovering: false,
    mounted: false,
  });
  assert.equal(idle.idle, 1);
  assert.equal(idle.walk, 0);
  assert.equal(idle.run, 0);
  assert.equal(idle.locomotionState, 'idle');

  const walk = computeLocomotionBlendWeights({
    speedRatio: 0.35,
    actualSpeedUnitsPerSec: 2.4,
    turnDeltaRad: 0,
    isBraking: false,
    isKnockback: false,
    isJumping: false,
    isRecovering: false,
    mounted: false,
  });
  assert.ok(walk.idle > 0 && walk.walk > 0 && walk.run === 0);
  assert.equal(walk.locomotionState, 'walk');

  const run = computeLocomotionBlendWeights({
    speedRatio: 1.0,
    actualSpeedUnitsPerSec: 7.4,
    turnDeltaRad: 0.12,
    isBraking: false,
    isKnockback: false,
    isJumping: false,
    isRecovering: false,
    mounted: false,
  });
  assert.equal(run.run, 1);
  assert.equal(run.locomotionState, 'run');
  assert.ok(run.playbackTimeScale > 1.0 && run.playbackTimeScale <= 1.55);
});

test('combat timeline triggers windup and hitFrame strictly at animation marker and supports valid cancels', async () => {
  const {
    advanceCombatTimeline,
    canCancelCombatTimeline,
    createInitialCombatTimeline,
    getActionTimingForStyle,
    isTargetInAttackCone,
  } = await import('../combat/combatStateMachine');

  const timing = getActionTimingForStyle('fast_slash');
  const tl = createInitialCombatTimeline();
  tl.spec = {
    actionId: 'act_test_1',
    kind: 'basic',
    classId: 'knight',
    weapon: 'greatsword',
    style: 'fast_slash',
    element: 'physical',
    colorHex: 0x38bdf8,
    ...timing,
    reach: 3.1,
    targetMonsterId: 'm1',
    facing: 0,
    damageMultiplier: 1.0,
    bonusFlatDamage: 0,
    critBonus: 0,
    isRanged: false,
  };
  tl.phase = 'windup';

  // Before hitTime: windup emits, hitFrame does NOT fire yet
  const t1 = advanceCombatTimeline(tl, timing.hitTime * 0.5);
  assert.equal(t1.enteredWindup, true);
  assert.equal(t1.hitFrame, false);
  assert.equal(canCancelCombatTimeline(tl, 'basic'), false);
  assert.equal(canCancelCombatTimeline(tl, 'dodge'), true);

  // Crossing hitTime: hitFrame fires once
  const t2 = advanceCombatTimeline(tl, timing.hitTime * 0.6);
  assert.equal(t2.hitFrame, true);
  assert.equal(t2.completed, false);

  // Advancing again does NOT double-fire hitFrame
  const t3 = advanceCombatTimeline(tl, timing.totalDuration);
  assert.equal(t3.hitFrame, false);
  assert.equal(t3.completed, true);
  assert.equal(tl.phase, 'idle');

  // Attack cone validation
  assert.equal(
    isTargetInAttackCone({
      attackerX: 0,
      attackerZ: 0,
      attackerFacing: 0, // +Z
      targetX: 0.4,
      targetZ: 2.4,
      maxReach: 3.0,
      coneHalfAngleRad: Math.PI * 0.45,
    }),
    true,
  );
  assert.equal(
    isTargetInAttackCone({
      attackerX: 0,
      attackerZ: 0,
      attackerFacing: 0, // +Z
      targetX: 0,
      targetZ: -2.4, // directly behind
      maxReach: 3.0,
      coneHalfAngleRad: Math.PI * 0.45,
    }),
    false,
  );
});

test('mass-aware enemy hit reactions scale knockback and stagger by species weight and boss immunity', async () => {
  const { computeEnemyPhysicalReaction } = await import('../combat/combatStateMachine');

  const goblinHeavy = computeEnemyPhysicalReaction({
    species: 'goblin',
    tier: 'normal',
    damage: 75,
    targetMaxHp: 120,
    isCrit: true,
    isHeavySkill: true,
    isBlocking: false,
  });
  const bossHeavy = computeEnemyPhysicalReaction({
    species: 'abyssal_lord',
    tier: 'world_boss',
    damage: 75,
    targetMaxHp: 2500,
    isCrit: true,
    isHeavySkill: true,
    isBlocking: false,
  });

  assert.equal(goblinHeavy.reaction, 'knockdown');
  assert.ok(goblinHeavy.knockbackDistance > bossHeavy.knockbackDistance * 4);
  assert.notEqual(bossHeavy.reaction, 'knockdown');
});

test('combatEventBus deduplicates identical marker keys while delivering unique combat events', async () => {
  const { combatEventBus } = await import('../combat/combatEvents');

  combatEventBus.clearDedup();
  let count = 0;
  const unsub = combatEventBus.subscribe((evt) => {
    if (evt.type === 'critical_hit') count += 1;
  });

  const payload = {
    type: 'critical_hit' as const,
    actionId: 'a_dedup',
    x: 1,
    y: 1.4,
    z: 2,
    damage: 140,
    element: 'fire' as const,
    colorHex: 0xfbbf24,
  };

  assert.equal(combatEventBus.emit(payload, 'marker_1'), true);
  assert.equal(combatEventBus.emit(payload, 'marker_1'), false);
  assert.equal(combatEventBus.emit(payload, 'marker_2'), true);
  assert.equal(count, 2);
  unsub();
});

test('combatStateMachine maps ice, earth, heavy_slam, and species impact materials accurately', async () => {
  const {
    getImpactMaterialForSpecies,
    getSkillActionStyle,
    getSkillElement,
  } = await import('../combat/combatStateMachine');
  const { ALL_SKILLS } = await import('../skills/skillDefinitions');

  const hammerSkill = ALL_SKILLS.find((s) => s.id.includes('hammer'));
  if (hammerSkill) {
    assert.equal(getSkillElement(hammerSkill), 'earth');
    assert.equal(getSkillActionStyle(hammerSkill), 'heavy_slam');
  }

  const fakeIceSkill = {
    ...(ALL_SKILLS[0]),
    id: 'mage_frost_nova',
  };
  assert.equal(getSkillElement(fakeIceSkill), 'ice');

  assert.equal(getImpactMaterialForSpecies('skeleton'), 'bone');
  assert.equal(getImpactMaterialForSpecies('golem'), 'stone');
  assert.equal(getImpactMaterialForSpecies('dragon'), 'armor');
  assert.equal(getImpactMaterialForSpecies('demon'), 'energy');
  assert.equal(getImpactMaterialForSpecies('goblin'), 'flesh');
});

test('protocol enforces attacker incapacitation and authoritative hit-window timing', async () => {
  const {
    validateCombatIntent,
    verifyAuthoritativeHitWindow,
  } = await import('../networking/protocol');

  const staggeredReject = validateCombatIntent({
    inRange: true,
    cooldownRemaining: 0,
    currentMp: 100,
    manaCost: 10,
    targetAlive: true,
    targetInSafeZone: false,
    attackerAlive: true,
    isStaggered: true,
  });
  assert.equal(staggeredReject.valid, false);
  assert.equal(staggeredReject.reason, 'attacker_incapacitated');

  const earlyHit = verifyAuthoritativeHitWindow({
    windupElapsedMs: 40,
    expectedHitWindowMs: 220,
    toleranceMs: 80,
  });
  assert.equal(earlyHit.valid, false);
  assert.equal(earlyHit.reason, 'invalid_hit_window');

  const validHit = verifyAuthoritativeHitWindow({
    windupElapsedMs: 185,
    expectedHitWindowMs: 220,
    toleranceMs: 80,
  });
  assert.equal(validHit.valid, true);
});

test('audio mixer normalizes backward-compatible channels and enforces priority voice budget', async () => {
  const {
    allocateVoiceSlot,
    MAX_CONCURRENT_VOICES,
    normalizeAudioVolumes,
  } = await import('../audio/soundEngine');

  const normalized = normalizeAudioVolumes({ master: 1.4, sfx: -0.2 });
  assert.equal(normalized.master, 1);
  assert.equal(normalized.sfx, 0);
  assert.equal(normalized.ui, 0.85);

  const slots: Array<{ endMs: number; priority: 0 | 1 | 2 | 3 }> = [];
  for (let i = 0; i < MAX_CONCURRENT_VOICES; i++) {
    assert.equal(allocateVoiceSlot(slots, 1000, 300, 0, MAX_CONCURRENT_VOICES), true);
  }
  assert.equal(slots.length, MAX_CONCURRENT_VOICES);

  // Another low-priority footstep is dropped at capacity
  assert.equal(allocateVoiceSlot(slots, 1010, 120, 0, MAX_CONCURRENT_VOICES), false);

  // A high-priority parry/UI sound preempts a low-priority slot without exceeding the cap
  assert.equal(allocateVoiceSlot(slots, 1010, 250, 3, MAX_CONCURRENT_VOICES), true);
  assert.equal(slots.length, MAX_CONCURRENT_VOICES);
  assert.ok(slots.some((s) => s.priority === 3));
});

test('buildMedievalWorld keeps initial streamed regions within mobile draw-call budget', async () => {
  const THREE = await import('three');
  const { buildMedievalWorld } = await import('../world/worldBuilder');
  const stubTex = new THREE.Texture();
  const stubPack = {
    cobbleMap: stubTex,
    cobbleBump: stubTex,
    grassMap: stubTex,
    grassBump: stubTex,
    roadMap: stubTex,
    roadBump: stubTex,
    stoneWallMap: stubTex,
    stoneWallBump: stubTex,
    rockMap: stubTex,
    rockBump: stubTex,
    barkMap: stubTex,
    barkBump: stubTex,
    roofTileMap: stubTex,
    roofTileBump: stubTex,
    woodPlankMap: stubTex,
    runeCircleTex: stubTex,
    softGlowTex: stubTex,
    contactShadowTex: stubTex,
    setAnisotropyCap: () => {},
    dispose: () => {},
  };

  const scene = new THREE.Scene();
  const world = buildMedievalWorld(scene, stubPack as unknown as Parameters<typeof buildMedievalWorld>[1]);
  let drawCalls = 0;
  scene.traverseVisible((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh || (obj as THREE.InstancedMesh).isInstancedMesh || (obj as THREE.Points).isPoints) {
      const mat = m.material as THREE.Material | THREE.Material[];
      if (Array.isArray(mat)) {
        if (mat.some((x) => x.visible !== false)) drawCalls += 1;
      } else if (!mat || mat.visible !== false) {
        drawCalls += 1;
      }
    }
  });
  assert.ok(drawCalls <= 350, `Expected <= 350 initial draw calls, got ${drawCalls}`);
  world.dispose();
  stubTex.dispose();
});

test('3D combatPhysics samples 9 terrain surfaces/acoustic spaces and integrates mass-scaled knockback, gravity, ballistics, and cloth spring', async () => {
  const {
    applyImpactImpulse,
    createBallisticProjectile,
    sampleTerrainSurface,
    stepBallisticProjectile,
    stepClothSpring,
    stepKinematicBody3D,
  } = await import('../physics/combatPhysics');

  // Terrain surface & acoustic space sampling across regions
  assert.equal(sampleTerrainSurface(0, 0, 'valdris_city').material, 'water_shallow');
  assert.equal(sampleTerrainSurface(10, 10, 'valdris_city').material, 'cobblestone');
  assert.equal(sampleTerrainSurface(10, 10, 'valdris_city').acousticSpace, 'citadel_courtyard');
  assert.equal(sampleTerrainSurface(0, 65, 'whispering_forest').material, 'wood_bridge');
  assert.equal(sampleTerrainSurface(12, 65, 'whispering_forest').material, 'water_shallow');
  assert.equal(sampleTerrainSurface(0, 45, 'whispering_forest').material, 'dirt_road');
  assert.equal(sampleTerrainSurface(16, 45, 'whispering_forest').material, 'grass');
  assert.equal(sampleTerrainSurface(80, 20, 'iron_mountains').material, 'snow_rock');
  assert.equal(sampleTerrainSurface(-94, 24, 'ashen_desert').material, 'water_shallow');
  assert.equal(sampleTerrainSurface(-70, 20, 'ashen_desert').material, 'ash_sand');
  assert.equal(sampleTerrainSurface(-72, 150, 'forgotten_catacombs').material, 'crypt_stone');
  assert.equal(sampleTerrainSurface(-72, 150, 'forgotten_catacombs').acousticSpace, 'catacomb_hall');
  assert.equal(sampleTerrainSurface(76, 150, 'abyssal_lands').material, 'obsidian');
  assert.equal(sampleTerrainSurface(76, 150, 'abyssal_lands').acousticSpace, 'volcanic_cavern');

  // Heavy vs light mass impulse & vertical launch + gravity landing
  const lightGoblin = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, massKg: 45, grounded: true };
  const heavyGolem = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, massKg: 450, grounded: true };
  applyImpactImpulse(lightGoblin, 1, 0, 360, 270);
  applyImpactImpulse(heavyGolem, 1, 0, 360, 270);
  assert.ok(lightGoblin.vx > heavyGolem.vx * 8);
  assert.equal(lightGoblin.grounded, false);

  const stone = sampleTerrainSurface(10, 10, 'valdris_city');
  let landed = false;
  let maxImpact = 0;
  for (let i = 0; i < 60; i++) {
    const res = stepKinematicBody3D(lightGoblin, 0.025, stone);
    if (res.landed) {
      landed = true;
      maxImpact = Math.max(maxImpact, res.impactSpeed);
    }
  }
  assert.equal(landed, true);
  assert.ok(maxImpact > 2.0);
  assert.equal(lightGoblin.y, 0);
  assert.equal(lightGoblin.grounded, true);
  assert.ok(lightGoblin.x > 0.5);

  // Ballistic projectile arches and lands near target
  const proj = createBallisticProjectile(0, 1.5, 0, 10, 0.2, 0, 12, 9.8);
  assert.ok(proj.vy > 0);
  let hitGround = false;
  for (let i = 0; i < 60; i++) {
    const step = stepBallisticProjectile(proj, 0.02);
    if (step.hitGround) {
      hitGround = true;
      break;
    }
  }
  assert.equal(hitGround, true);
  assert.ok(Math.abs(proj.x - 10) < 1.2, `Expected landing near x=10, got ${proj.x}`);

  // Cloth spring converges smoothly toward target sway angle
  const spring = { angle: 0, angularVelocity: 0 };
  for (let i = 0; i < 50; i++) {
    stepClothSpring(spring, 0.45, 0.02);
  }
  assert.ok(Math.abs(spring.angle - 0.45) < 0.03);
});

test('Unreal Engine 5.9 DataTables exporter produces unique row keys, centimeter scaling, and full world catalog', async () => {
  const {
    AETHERION_SCHEMA_VERSION,
    buildAetherionWorldCatalog,
    buildUnrealDataTables,
  } = await import('../data/unrealDataExport');

  const bundle = buildUnrealDataTables();
  assert.equal(bundle.schemaVersion, AETHERION_SCHEMA_VERSION);
  assert.equal(bundle.targetUnrealVersion, '5.9');

  const { DT_Classes, DT_Skills, DT_Items, DT_Monsters, DT_Quests, DT_Regions } = bundle.tables;
  assert.equal(DT_Classes.length, 10);
  assert.equal(DT_Classes.filter((c) => c.IsHybrid).length, 4);
  assert.equal(DT_Skills.length, 40);
  assert.ok(DT_Items.length >= 25);
  assert.equal(DT_Monsters.length, 10);
  assert.ok(DT_Quests.length >= 5);
  assert.equal(DT_Regions.length, 6);

  // Every table must have unique non-empty Name row keys (UE UDataTable requirement)
  for (const rows of [DT_Classes, DT_Skills, DT_Items, DT_Monsters, DT_Quests, DT_Regions]) {
    const names = new Set(rows.map((r) => r.Name));
    assert.equal(names.size, rows.length);
    assert.ok(!names.has(''));
  }

  // Verify 1m = 100 uu centimeter scaling
  const knightRow = DT_Classes.find((c) => c.Name === 'knight')!;
  assert.equal(knightRow.BaseMoveSpeedCmPerSec, Math.round(CHARACTER_CLASSES.knight.baseMoveSpeed * 100));
  assert.equal(knightRow.AttackRangeCm, Math.round(CHARACTER_CLASSES.knight.attackRange * 100));
  assert.ok(knightRow.SkeletalMeshAssetHint.endsWith('/knight.glb'));

  // Verify honest pending GLB marking for non-humanoid beasts
  const wolfRow = DT_Monsters.find((m) => m.Name === 'wolf')!;
  assert.equal(wolfRow.SkeletalMeshAssetHint, 'PROCEDURAL_PENDING_GLB');
  const bossRow = DT_Monsters.find((m) => m.Name === 'abyssal_lord')!;
  assert.ok(bossRow.SkeletalMeshAssetHint.endsWith('/abyssal_lord.glb'));

  const catalog = buildAetherionWorldCatalog();
  assert.equal(catalog.summary.classesCount, 10);
  assert.equal(catalog.summary.hybridClassesCount, 4);
  assert.equal(catalog.summary.skillsCount, 40);
  assert.equal(catalog.summary.regionsCount, 6);
});

test('isometricCameraController clamps zoom, resolves pinch zoom/rotation, and lifts camera on obstacle occlusion', async () => {
  const {
    clampCameraZoom,
    computeCameraOcclusionFactor,
    computeIsometricCameraPose,
    computePinchGesture,
  } = await import('../camera/isometricCameraController');

  assert.equal(clampCameraZoom(0.1), 0.55);
  assert.equal(clampCameraZoom(5.0), 1.95);
  assert.equal(clampCameraZoom(Number.NaN), 1.0);

  // Two-finger spread increases zoom
  const spread = computePinchGesture(
    { x: 100, y: 200 },
    { x: 200, y: 200 },
    { x: 80, y: 200 },
    { x: 220, y: 200 },
  );
  assert.equal(spread.isZooming, true);
  assert.ok(spread.zoomDelta > 0);
  assert.equal(spread.isRotating, false);

  // Two-finger twist rotates yaw
  const twist = computePinchGesture(
    { x: 100, y: 200 },
    { x: 200, y: 200 },
    { x: 105, y: 185 },
    { x: 195, y: 215 },
  );
  assert.equal(twist.isRotating, true);
  assert.ok(Math.abs(twist.rotationDeltaRad) > 0.1);

  // Tall obstacle between hero and camera triggers occlusion lift
  const occ = computeCameraOcclusionFactor(0, 0, 20, 20, [
    { id: 'test_pillar', regionId: 'valdris_city', x: 10, z: 10, radius: 2.5 },
  ]);
  assert.ok(occ > 0.8);
  const clearPose = computeIsometricCameraPose({ lookX: 0, lookZ: 0, yawOffsetRad: 0, occlusionFactor: 0 });
  const liftedPose = computeIsometricCameraPose({ lookX: 0, lookZ: 0, yawOffsetRad: 0, occlusionFactor: occ });
  assert.ok(liftedPose.camY > clearPose.camY + 5);
});

test('terrainHeightfield generates continuous 3D relief, walkable bridge elevations, and valid normals', async () => {
  const {
    getForestRoadCenterX,
    getRiverCenterZ,
    getTerrainHeight,
    getTerrainNormal,
    getTerrainSlope,
    getTerrainVertexColor,
    getWalkableGroundHeight,
  } = await import('../world/terrainHeightfield');

  // Valdris plaza stays cleanly terraced near y = 0; Keep terrace rises subtly
  const plazaH = getTerrainHeight(0, 0);
  const keepTerraceH = getTerrainHeight(0, -18.5);
  assert.ok(Math.abs(plazaH) < 0.15, `expected flat plaza near 0, got ${plazaH}`);
  assert.ok(keepTerraceH > plazaH + 0.35, `expected raised keep terrace, got ${keepTerraceH}`);

  // Whispering Forest river passes cleanly through bridge center (0, 62)
  assert.ok(Math.abs(getRiverCenterZ(0) - 62) < 0.01);
  assert.ok(Math.abs(getForestRoadCenterX(62)) < 0.01);

  // Riverbed carves below water surface, while walkable bridge deck elevates cleanly above water
  const riverBedH = getTerrainHeight(0, 62);
  const bridgeDeckH = getWalkableGroundHeight(0, 62);
  assert.ok(riverBedH < -0.2, `expected carved riverbed under bridge, got ${riverBedH}`);
  assert.ok(bridgeDeckH > 0.9, `expected elevated arched bridge deck, got ${bridgeDeckH}`);

  // Terraced waterfall cliff on west edge of forest rises dramatically
  const waterfallCliffH = getTerrainHeight(-38, 62);
  assert.ok(waterfallCliffH > 4.0, `expected waterfall cliff height > 4m, got ${waterfallCliffH}`);

  // Iron Mountains & Ashen Desert exhibit real non-flat 3D relief
  const mtnPeak = getTerrainHeight(86, -22);
  assert.ok(mtnPeak > 3.5, `expected alpine mountain peak > 3.5m, got ${mtnPeak}`);
  const oasisH = getTerrainHeight(-86, 12);
  const templeH = getTerrainHeight(-118, 48);
  assert.ok(templeH > oasisH + 1.5, `expected temple terrace higher than sunken oasis`);

  // Normals are normalized and upward-facing, vertex colors bounded in [0, 1]
  for (const [x, z] of [
    [0, 0],
    [12, 54],
    [-38, 62],
    [86, -22],
    [-86, 12],
    [76, 150],
  ]) {
    const h = getTerrainHeight(x, z);
    assert.ok(Number.isFinite(h));
    const n = getTerrainNormal(x, z);
    const len = Math.hypot(n.nx, n.ny, n.nz);
    assert.ok(Math.abs(len - 1) < 0.01);
    assert.ok(n.ny > 0.1);
    const slope = getTerrainSlope(x, z);
    assert.ok(slope >= 0 && slope <= 1);
    const c = getTerrainVertexColor(x, z, h);
    assert.ok(c.r >= 0 && c.r <= 1 && c.g >= 0 && c.g <= 1 && c.b >= 0 && c.b <= 1);
  }
});

test('isometric camera tracks 3D terrain elevation (lookY) and computes clamped velocity look-ahead', async () => {
  const { computeIsometricCameraPose, computeVelocityLookAhead } = await import(
    '../camera/isometricCameraController'
  );
  const { stepKinematicBody3D, sampleTerrainSurface } = await import('../physics/combatPhysics');

  const lowPose = computeIsometricCameraPose({ lookX: 0, lookY: 0, lookZ: 0, yawOffsetRad: 0, occlusionFactor: 0 });
  const highPose = computeIsometricCameraPose({ lookX: 0, lookY: 4.5, lookZ: 0, yawOffsetRad: 0, occlusionFactor: 0 });
  assert.ok(Math.abs(highPose.camY - lowPose.camY - 4.5) < 0.001);
  assert.ok(Math.abs(highPose.lookY - lowPose.lookY - 4.5) < 0.001);

  const idleLead = computeVelocityLookAhead(0.05, 0.05);
  assert.equal(idleLead.leadX, 0);
  assert.equal(idleLead.leadZ, 0);
  const sprintLead = computeVelocityLookAhead(20, 0, 1.5, 0.25);
  assert.ok(Math.abs(sprintLead.leadX - 1.5) < 0.001);
  assert.equal(sprintLead.leadZ, 0);

  // Elevated ground landing physics lands smoothly on groundY = 3.2m
  const surf = sampleTerrainSurface(88, 20, 'iron_mountains');
  const body = { x: 88, y: 4.0, z: 20, vx: 0, vy: -2.0, vz: 0, massKg: 82, grounded: false };
  let landed = false;
  for (let i = 0; i < 40; i++) {
    const r = stepKinematicBody3D(body, 0.02, surf, (nx, nz) => ({ x: nx, z: nz }), 3.2);
    if (r.landed) landed = true;
  }
  assert.equal(landed, true);
  assert.ok(Math.abs(body.y - 3.2) < 0.001);
  assert.equal(body.grounded, true);
});

test('worldExplorationPhysics handles climbable 3D rocks, jump landing, edge freefall, slopes, water, and explorable interiors', async () => {
  const {
    computeSlopePhysics,
    detectIndoorZone,
    resolveClimbableSideCollisions,
    sampleWaterState,
    sampleWorldSupportHeight,
    stepPlayerExplorationBody,
    WORLD_CLIMBABLE_SURFACES,
  } = await import('../physics/worldExplorationPhysics');
  const { getTerrainHeight } = await import('../world/terrainHeightfield');
  const { computeIsometricCameraPose } = await import('../camera/isometricCameraController');

  // 1. Tall climbable boulder blocks horizontal ground walk, but jump lands solidly on top!
  const tallRock = WORLD_CLIMBABLE_SURFACES.find((s) => s.id === 'forest_step_rock_2')!;
  assert.ok(tallRock, 'expected forest_step_rock_2 in WORLD_CLIMBABLE_SURFACES');
  const rockBaseY = getTerrainHeight(tallRock.x, tallRock.z);

  const blockedCheck = resolveClimbableSideCollisions(tallRock.x, tallRock.z, rockBaseY);
  assert.equal(blockedCheck.blocked, true, 'walking horizontally into tall rock at ground level must block');

  // Stand next to rock, jump while moving toward rock center -> land solidly on top
  const startX = tallRock.x - (tallRock.radiusX + 0.9);
  const startZ = tallRock.z;
  const startGroundY = getTerrainHeight(startX, startZ);
  const body = {
    x: startX,
    y: startGroundY,
    z: startZ,
    vx: 0,
    vy: 0,
    vz: 0,
    grounded: true,
    coyoteTimer: 0.12,
    jumpBufferTimer: 0,
    fallStartY: startGroundY,
    onClimbableId: null as string | null,
    inWater: false,
    isSwimming: false,
    isSliding: false,
    slopeDeg: 0,
  };

  let jumped = false;
  let landedOnRock = false;
  for (let i = 0; i < 65; i++) {
    const dx = tallRock.x - body.x;
    const dz = tallRock.z - body.z;
    const dist = Math.hypot(dx, dz);
    const step = stepPlayerExplorationBody(
      body,
      {
        wishDirX: dist > 0.15 ? dx / dist : 0,
        wishDirZ: dist > 0.15 ? dz / dist : 0,
        wishMagnitude: dist > 0.15 ? 1 : 0,
        maxMoveSpeed: 6.4,
        jumpRequested: i === 2,
        resolveWorld2D: (nx, nz) => ({ x: nx, z: nz }),
      },
      0.02,
    );
    if (step.jumped) jumped = true;
    if (step.landed && body.onClimbableId === tallRock.id) {
      landedOnRock = true;
      break;
    }
  }
  assert.equal(jumped, true);
  assert.equal(landedOnRock, true, `expected landing on ${tallRock.id}, got ${body.onClimbableId}`);
  assert.ok(body.y >= rockBaseY + 1.2, `expected elevated y on rock top, got ${body.y}`);

  // 2. Walking off tall rock edge triggers freefall and landing impact
  let fellAndLanded = false;
  let observedFallHeight = 0;
  for (let i = 0; i < 70; i++) {
    const step = stepPlayerExplorationBody(
      body,
      {
        wishDirX: -1,
        wishDirZ: 0,
        wishMagnitude: 1,
        maxMoveSpeed: 6.4,
        jumpRequested: false,
        resolveWorld2D: (nx, nz) => ({ x: nx, z: nz }),
      },
      0.02,
    );
    if (step.landed && step.fallHeight > 0.5) {
      fellAndLanded = true;
      observedFallHeight = step.fallHeight;
      break;
    }
  }
  assert.equal(fellAndLanded, true, 'walking off tall boulder should trigger freefall & landing');
  assert.ok(observedFallHeight > 0.8);

  // 3. Explorable interiors & staircases
  assert.equal(detectIndoorZone(0, -19), 'valdris_keep');
  assert.equal(detectIndoorZone(118, -15), 'iron_mine_cave');
  assert.equal(detectIndoorZone(-34.5, 62), 'forest_grotto');
  assert.equal(detectIndoorZone(0, 6), 'none');

  const hallSupport = sampleWorldSupportHeight(0, -19, 1.0);
  assert.equal(hallSupport.onClimbableId, 'valdris_keep_hall_floor');
  assert.ok(Math.abs(hallSupport.supportY - 0.72) < 0.02);
  assert.equal(hallSupport.isIndoor, true);

  const daisSupport = sampleWorldSupportHeight(0, -22.8, 1.4);
  assert.equal(daisSupport.onClimbableId, 'valdris_throne_dais');
  assert.ok(Math.abs(daisSupport.supportY - 1.32) < 0.02);

  // 4. Water wading & deep swimming detection (river vs bridge deck vs desert oasis)
  const riverBedY = getTerrainHeight(12, 62);
  const wading = sampleWaterState(12, 62, riverBedY);
  assert.equal(wading.inWater, true);
  assert.ok(wading.dragMultiplier < 0.9);

  // Standing on arched forest bridge at (0, 62) is elevated above water -> NOT in water
  const onBridge = sampleWaterState(0, 62, 1.15);
  assert.equal(onBridge.inWater, false);

  const oasisBedY = getTerrainHeight(-86, 12);
  const oasisWater = sampleWaterState(-86, 12, oasisBedY);
  assert.equal(oasisWater.inWater, true);

  // 5. Steep slope physics slows uphill & computes downhill slide on cliffs (>44 deg)
  const { getTerrainNormal } = await import('../world/terrainHeightfield');
  const flatSlope = computeSlopePhysics(0, 6, 1, 0);
  assert.equal(flatSlope.canClimb, true);
  assert.equal(flatSlope.slideVx, 0);
  const cliffNormal = getTerrainNormal(-31.5, 62);
  // Move directly uphill (opposite the horizontal terrain normal)
  const cliffSlope = computeSlopePhysics(-31.5, 62, -cliffNormal.nx, -cliffNormal.nz, 15);
  assert.ok(cliffSlope.slopeDeg > 15, `expected steep cliff slope > 15 deg, got ${cliffSlope.slopeDeg}`);
  assert.equal(cliffSlope.canClimb, false);
  assert.ok(Math.hypot(cliffSlope.slideVx, cliffSlope.slideVz) > 0.5);

  // 6. Camera indoorBlend brings camera smoothly closer & lowers height indoors
  const outdoorCam = computeIsometricCameraPose({
    lookX: 0,
    lookY: 0.72,
    lookZ: -19,
    yawOffsetRad: 0,
    occlusionFactor: 0,
    indoorBlend: 0,
  });
  const indoorCam = computeIsometricCameraPose({
    lookX: 0,
    lookY: 0.72,
    lookZ: -19,
    yawOffsetRad: 0,
    occlusionFactor: 0,
    indoorBlend: 1,
  });
  assert.ok(indoorCam.camY < outdoorCam.camY - 2.5);
  assert.ok(Math.hypot(indoorCam.camX, indoorCam.camZ + 19) < Math.hypot(outdoorCam.camX, outdoorCam.camZ + 19));
});



