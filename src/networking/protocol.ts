import { CombatActionStyle, DamageElement } from '../combat/combatEvents';
import { ZoneId } from '../maps/mapDefinitions';

/**
 * Authoritative server protocol definitions ready for Colyseus / WebSocket integration.
 * Client sends player intents + frame-synced action ids; authoritative server validates
 * range, cooldowns, mana, hit-window timing, and damage.
 */
export type ClientIntentMessage =
  | { type: 'move_intent'; targetX: number; targetZ: number; zoneId: ZoneId; facing?: number }
  | { type: 'target_select'; entityId: string | null }
  | {
      type: 'basic_attack';
      targetId: string;
      actionId?: string;
      facing?: number;
      clientTimestampMs?: number;
    }
  | {
      type: 'cast_skill';
      skillId: string;
      targetId: string | null;
      actionId?: string;
      facing?: number;
      targetPoint?: { x: number; z: number };
      clientTimestampMs?: number;
    }
  | { type: 'dodge_intent'; dirX: number; dirZ: number; actionId?: string; clientTimestampMs?: number }
  | { type: 'block_intent'; active: boolean; actionId?: string; clientTimestampMs?: number }
  | {
      type: 'sync_combat_frame';
      actionId: string;
      style: CombatActionStyle;
      windupElapsedMs: number;
      targetId: string | null;
    }
  | { type: 'use_item'; itemUid: string }
  | { type: 'interact_npc'; npcId: string }
  | { type: 'chat_send'; channel: 'general' | 'party' | 'guild'; message: string };

export type ServerEventMessage =
  | {
      type: 'combat_ack';
      actionId: string;
      targetId: string | null;
      damage: number;
      isCrit: boolean;
      element: DamageElement;
      serverTimestampMs: number;
    }
  | {
      type: 'combat_rejected';
      actionId: string;
      reason: NonNullable<CombatValidationResult['reason']>;
    }
  | {
      type: 'entity_state_delta';
      entityId: string;
      hp: number;
      maxHp: number;
      x: number;
      z: number;
      facing: number;
    }
  | {
      type: 'boss_phase_sync';
      entityId: string;
      phase: 1 | 2 | 3;
      vulnerable: boolean;
    };

export interface CombatValidationResult {
  valid: boolean;
  reason?:
    | 'out_of_range'
    | 'on_cooldown'
    | 'insufficient_mana'
    | 'target_dead'
    | 'safe_zone'
    | 'attacker_incapacitated'
    | 'invalid_hit_window';
}

export function validateCombatIntent(params: {
  inRange: boolean;
  cooldownRemaining: number;
  currentMp: number;
  manaCost: number;
  targetAlive: boolean;
  targetInSafeZone: boolean;
  attackerAlive?: boolean;
  isStaggered?: boolean;
}): CombatValidationResult {
  if (params.attackerAlive === false || params.isStaggered) {
    return { valid: false, reason: 'attacker_incapacitated' };
  }
  if (!params.targetAlive) return { valid: false, reason: 'target_dead' };
  if (params.targetInSafeZone) return { valid: false, reason: 'safe_zone' };
  if (params.cooldownRemaining > 0.01) return { valid: false, reason: 'on_cooldown' };
  if (params.currentMp < params.manaCost) return { valid: false, reason: 'insufficient_mana' };
  if (!params.inRange) return { valid: false, reason: 'out_of_range' };
  return { valid: true };
}

export function verifyAuthoritativeHitWindow(params: {
  windupElapsedMs: number;
  expectedHitWindowMs: number;
  toleranceMs?: number;
}): CombatValidationResult {
  const tolerance = params.toleranceMs ?? 90;
  if (
    !Number.isFinite(params.windupElapsedMs) ||
    !Number.isFinite(params.expectedHitWindowMs) ||
    params.windupElapsedMs < Math.max(0, params.expectedHitWindowMs - tolerance)
  ) {
    return { valid: false, reason: 'invalid_hit_window' };
  }
  return { valid: true };
}
