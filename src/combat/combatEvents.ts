import { CharacterClassId } from '../classes/classDefinitions';
import { RegionId } from '../maps/mapDefinitions';
import { MonsterTypeId } from '../monsters/monsterDefinitions';

export type WeaponArchetype =
  | 'sword_light'
  | 'greatsword'
  | 'daggers'
  | 'axe'
  | 'bow'
  | 'crossbow'
  | 'mace'
  | 'warhammer'
  | 'staff'
  | 'scepter'
  | 'shield'
  | 'unarmed';

export type DamageElement =
  | 'physical'
  | 'fire'
  | 'ice'
  | 'lightning'
  | 'earth'
  | 'holy'
  | 'void'
  | 'arcane'
  | 'poison';

export type ImpactMaterial =
  | 'armor'
  | 'flesh'
  | 'stone'
  | 'wood'
  | 'bone'
  | 'crystal'
  | 'energy'
  | 'shield';

export type CombatActionStyle =
  | 'fast_slash'
  | 'heavy_slam'
  | 'charged_strike'
  | 'ranged_cast'
  | 'bow_shot'
  | 'dual_slash'
  | 'staff_channel'
  | 'heal_prayer'
  | 'summon_ritual'
  | 'aoe_spin'
  | 'shield_bash'
  | 'block_stance'
  | 'dodge_roll'
  | 'counter_strike';

export type EnemyReactionType =
  | 'none'
  | 'light_hit'
  | 'heavy_hit'
  | 'knockback'
  | 'stagger'
  | 'stun'
  | 'knockdown';

export type CombatEventPayload =
  | {
      type: 'attack_start';
      actionId: string;
      classId: CharacterClassId;
      weapon: WeaponArchetype;
      style: CombatActionStyle;
      x: number;
      z: number;
      facing: number;
    }
  | {
      type: 'attack_windup';
      actionId: string;
      classId: CharacterClassId;
      weapon: WeaponArchetype;
      style: CombatActionStyle;
      x: number;
      z: number;
      facing: number;
    }
  | {
      type: 'attack_hit';
      actionId: string;
      classId: CharacterClassId;
      weapon: WeaponArchetype;
      style?: CombatActionStyle;
      element: DamageElement;
      material: ImpactMaterial;
      x: number;
      y: number;
      z: number;
      facing: number;
      damage: number;
      isCrit: boolean;
      targetId: string;
      targetSpecies: MonsterTypeId;
      colorHex: number;
    }
  | {
      type: 'attack_miss';
      actionId: string;
      classId: CharacterClassId;
      weapon: WeaponArchetype;
      x: number;
      z: number;
      reason: 'out_of_range' | 'out_of_cone' | 'target_dead';
    }
  | {
      type: 'critical_hit';
      actionId: string;
      x: number;
      y: number;
      z: number;
      damage: number;
      element: DamageElement;
      colorHex: number;
    }
  | {
      type: 'enemy_damaged';
      actionId: string;
      targetId: string;
      species: MonsterTypeId;
      reaction: EnemyReactionType;
      damage: number;
      isCrit: boolean;
      element: DamageElement;
      material: ImpactMaterial;
      x: number;
      y: number;
      z: number;
      impulseX: number;
      impulseZ: number;
    }
  | {
      type: 'enemy_staggered';
      actionId: string;
      targetId: string;
      species: MonsterTypeId;
      reaction: EnemyReactionType;
      duration: number;
      x: number;
      z: number;
    }
  | {
      type: 'enemy_blocked';
      actionId: string;
      targetId: string;
      species: MonsterTypeId;
      x: number;
      y: number;
      z: number;
      reducedDamage: number;
    }
  | {
      type: 'enemy_dodged';
      actionId: string;
      targetId: string;
      species: MonsterTypeId;
      x: number;
      y: number;
      z: number;
    }
  | {
      type: 'enemy_death';
      actionId: string;
      targetId: string;
      species: MonsterTypeId;
      isBoss: boolean;
      x: number;
      z: number;
    }
  | {
      type: 'skill_cast';
      actionId: string;
      skillId: string;
      classId: CharacterClassId;
      element: DamageElement;
      style: CombatActionStyle;
      x: number;
      z: number;
      facing: number;
      colorHex: number;
      aoeRadius?: number;
    }
  | {
      type: 'projectile_launched';
      actionId: string;
      skillId?: string;
      classId: CharacterClassId;
      weapon?: WeaponArchetype;
      element: DamageElement;
      originX: number;
      originZ: number;
      targetX: number;
      targetZ: number;
      colorHex: number;
      scale: number;
    }
  | {
      type: 'projectile_impact';
      actionId: string;
      skillId?: string;
      element: DamageElement;
      x: number;
      y: number;
      z: number;
      colorHex: number;
      isCrit: boolean;
      aoeRadius?: number;
    }
  | {
      type: 'healing_applied';
      actionId: string;
      amount: number;
      x: number;
      y: number;
      z: number;
      source: 'skill' | 'potion' | 'lifesteal';
    }
  | {
      type: 'player_damaged';
      actionId: string;
      attackerSpecies: MonsterTypeId;
      attackerName: string;
      damage: number;
      blocked: boolean;
      parried: boolean;
      dodged: boolean;
      x: number;
      z: number;
    }
  | {
      type: 'footstep';
      actor: 'player' | 'monster';
      species?: MonsterTypeId;
      regionId: RegionId;
      x: number;
      z: number;
      speedRatio: number;
      mounted: boolean;
    }
  | {
      type: 'boss_phase_shift';
      targetId: string;
      species: MonsterTypeId;
      phase: 2 | 3;
      x: number;
      z: number;
    };

export type CombatEventType = CombatEventPayload['type'];
export type CombatEventListener = (event: CombatEventPayload) => void;

class CombatEventBus {
  private listeners = new Set<CombatEventListener>();
  private dedupSet = new Set<string>();
  private dedupOrder: string[] = [];
  private readonly maxDedupEntries = 256;

  public subscribe(listener: CombatEventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Emits a combat event. If a `dedupKey` is passed, guarantees the exact marker
   * cannot fire twice (prevents double-damage or duplicate VFX/audio per animation hit).
   */
  public emit(event: CombatEventPayload, dedupKey?: string): boolean {
    if (dedupKey) {
      if (this.dedupSet.has(dedupKey)) return false;
      this.dedupSet.add(dedupKey);
      this.dedupOrder.push(dedupKey);
      if (this.dedupOrder.length > this.maxDedupEntries) {
        const evicted = this.dedupOrder.shift();
        if (evicted) this.dedupSet.delete(evicted);
      }
    }
    for (const listener of this.listeners) {
      listener(event);
    }
    return true;
  }

  public clearDedup(): void {
    this.dedupSet.clear();
    this.dedupOrder.length = 0;
  }
}

export const combatEventBus = new CombatEventBus();
