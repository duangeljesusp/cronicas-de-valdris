import React, { useEffect, useState } from 'react';
import {
  Backpack,
  BookOpen,
  Bot,
  ChevronDown,
  ChevronUp,
  Coins,
  Compass,
  Eye,
  EyeOff,
  Flame,
  Map,
  Pause,
  RotateCcw,
  Save,
  ScrollText,
  Settings,
  Shield,
  Skull,
  Sparkles,
  User,
  Users,
  Volume2,
  VolumeX,
  Wind,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { CHARACTER_CLASSES } from '../classes/classDefinitions';
import { calculateCombatPower } from '../combat/combatMath';
import { HeroPortraitSvg, SkillIconSvg } from '../components/GameSvgIcons';
import { Minimap } from '../components/Minimap';
import { useGameStore } from '../game/gameStore';
import { countItemInInventory } from '../inventory/inventoryLogic';
import { RegionId, WORLD_ZONES } from '../maps/mapDefinitions';
import { MONSTER_ARCHETYPES } from '../monsters/monsterDefinitions';
import { INITIAL_QUESTS } from '../quests/questDefinitions';
import { getSkillsForClass } from '../skills/skillDefinitions';

interface GameHUDProps {
  onBasicAttack: () => void;
  onCastSkill: (skillId: string) => void;
  onDodge?: () => void;
  onBlock?: () => void;
  onJump?: () => void;
  onQuickTravel: (zone: RegionId) => void;
  onTeleportPoint: (x: number, z: number, label: string) => void;
  onNavigateNpc: (npcId: string) => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  onBasicAttack,
  onCastSkill,
  onDodge,
  onBlock,
  onJump,
  onQuickTravel,
  onTeleportPoint,
  onNavigateNpc,
}) => {
  const name = useGameStore((s) => s.name);
  const classId = useGameStore((s) => s.classId);
  const level = useGameStore((s) => s.level);
  const exp = useGameStore((s) => s.exp);
  const expToNext = useGameStore((s) => s.expToNext);
  const hp = useGameStore((s) => s.hp);
  const mp = useGameStore((s) => s.mp);
  const gold = useGameStore((s) => s.gold);
  const statPoints = useGameStore((s) => s.statPoints);
  const derived = useGameStore((s) => s.derived);
  const selectedMonster = useGameStore((s) => s.selectedMonsterSnapshot);
  const activeBoss = useGameStore((s) => s.activeBossSnapshot);
  const skillCooldowns = useGameStore((s) => s.skillCooldowns);
  const basicAttackCooldown = useGameStore((s) => s.basicAttackCooldown);
  const dodgeCooldown = useGameStore((s) => s.dodgeCooldown);
  const isBlocking = useGameStore((s) => s.isBlocking);
  const counterReadyRemaining = useGameStore((s) => s.counterReadyRemaining);
  const aegisBuffRemaining = useGameStore((s) => s.aegisBuffRemaining);
  const aegisDefenseBonus = useGameStore((s) => s.aegisDefenseBonus);
  const playerSlowTimer = useGameStore((s) => s.playerSlowTimer);
  const playerStunTimer = useGameStore((s) => s.playerStunTimer);
  const activeWorldEvent = useGameStore((s) => s.activeWorldEvent);
  const mounted = useGameStore((s) => s.mounted);
  const hasMountItem = useGameStore((s) => Boolean(s.equipment.mount));
  const autoCombatEnabled = useGameStore((s) => s.autoCombatEnabled);
  const inventory = useGameStore((s) => s.inventory);
  const quests = useGameStore((s) => s.quests);
  const toasts = useGameStore((s) => s.toasts);
  const combatLog = useGameStore((s) => s.combatLog);
  const muted = useGameStore((s) => s.muted);
  const activePanel = useGameStore((s) => s.activePanel);
  const currentZone = useGameStore((s) => s.currentZone);
  const touchControlsEnabled = useGameStore((s) => s.touchControlsEnabled);
  const hudHidden = useGameStore((s) => s.hudHidden);
  const mobilePlayerExpanded = useGameStore((s) => s.mobilePlayerExpanded);
  const cameraYawOffset = useGameStore((s) => s.cameraYawOffset);

  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const setScreen = useGameStore((s) => s.setScreen);
  const toggleMute = useGameStore((s) => s.toggleMute);
  const toggleMount = useGameStore((s) => s.toggleMount);
  const toggleAutoCombat = useGameStore((s) => s.toggleAutoCombat);
  const saveProgress = useGameStore((s) => s.saveProgress);
  const adjustZoom = useGameStore((s) => s.adjustZoom);
  const resetCamera = useGameStore((s) => s.resetCamera);
  const toggleHudHidden = useGameStore((s) => s.toggleHudHidden);
  const toggleMobilePlayerExpanded = useGameStore((s) => s.toggleMobilePlayerExpanded);
  const useQuickPotion = useGameStore((s) => s.useQuickPotion);

  const [logExpanded, setLogExpanded] = useState(true);
  const blockCanvasPointer = (e: React.PointerEvent) => {
    e.stopPropagation();
  };

  const hpPct = Math.max(0, Math.min(100, (hp / Math.max(1, derived.maxHp)) * 100));
  const mpPct = Math.max(0, Math.min(100, (mp / Math.max(1, derived.maxMp)) * 100));
  const expPct = Math.max(0, Math.min(100, (exp / Math.max(1, expToNext)) * 100));
  const [trailHpPct, setTrailHpPct] = useState(hpPct);
  useEffect(() => {
    if (hpPct >= trailHpPct) {
      setTrailHpPct(hpPct);
      return;
    }
    const timer = window.setTimeout(() => setTrailHpPct(hpPct), 260);
    return () => window.clearTimeout(timer);
  }, [hpPct, trailHpPct]);
  const combatPower = calculateCombatPower(derived, level);
  const activeClass = CHARACTER_CLASSES[classId] ?? CHARACTER_CLASSES.knight;
  const classSkills = getSkillsForClass(classId);

  const hpPotionCount =
    countItemInInventory(inventory, 'hp_potion_small') +
    countItemInInventory(inventory, 'hp_potion_major');
  const mpPotionCount = countItemInInventory(inventory, 'mp_potion_small');

  const trackedQuests = INITIAL_QUESTS.filter((q) => {
    const st = quests[q.id];
    return st && (st.status === 'active' || st.status === 'ready');
  }).slice(0, 2);

  const bossMeta = activeBoss ? MONSTER_ARCHETYPES[activeBoss.type] : null;
  const showRegularTarget =
    selectedMonster &&
    selectedMonster.alive &&
    (!activeBoss || selectedMonster.id !== activeBoss.id);

  if (hudHidden) {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 safe-hud-container flex items-start justify-end">
        <div
          onPointerDown={blockCanvasPointer}
          className="pointer-events-auto flex items-center gap-1.5"
        >
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              resetCamera();
            }}
            aria-label="Restablecer cámara"
            title="Restablecer cámara"
            className="w-9 h-9 rounded valdris-slot flex items-center justify-center text-slate-200 hover:text-amber-300 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              toggleHudHidden();
            }}
            aria-label="Mostrar interfaz HUD"
            title="Mostrar HUD"
            className="px-2.5 h-9 rounded valdris-panel-ornate flex items-center gap-1.5 text-xs font-semibold text-amber-200 hover:text-amber-100 cursor-pointer"
          >
            <Eye className="w-4 h-4 text-amber-400" />
            <span>Mostrar HUD</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between safe-hud-container">
      {/* Low-HP subtle peripheral red vignette */}
      {hpPct < 28 && hp > 0 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 95px rgba(185, 28, 28, 0.58)',
          }}
        />
      )}

      {/* TOP ROW: Player Frame (Left) · Boss/Target Frame (Center) · Minimap & Quest Tracker (Right) */}
      <div className="flex items-start justify-between gap-2">
        {/* MOBILE DEDICATED ULTRA-COMPACT COLLAPSIBLE PLAYER STRIP (never covers character face) */}
        <div
          data-testid="mobile-player-hud"
          onPointerDown={blockCanvasPointer}
          className="md:hidden pointer-events-auto w-[156px]"
        >
          <div className="valdris-panel rounded-md px-1.5 py-1.5">
            <div className="flex items-center gap-1.5">
              <div className="relative shrink-0">
                <HeroPortraitSvg
                  classId={classId}
                  className="w-7 h-7 rounded border border-amber-400/75"
                />
                <span className="absolute -bottom-1 -right-1 px-1 rounded bg-[#0a0e16] border border-amber-400/80 font-mono-num text-[8.5px] font-bold text-amber-300 leading-tight">
                  {level}
                </span>
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-display text-[11px] font-bold text-amber-100 truncate leading-none">
                    {name}
                  </span>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      toggleMobilePlayerExpanded();
                    }}
                    aria-label={mobilePlayerExpanded ? 'Minimizar panel de jugador' : 'Expandir panel de jugador'}
                    aria-expanded={mobilePlayerExpanded}
                    className="w-5 h-5 rounded flex items-center justify-center text-amber-300 hover:bg-slate-800/80 cursor-pointer shrink-0"
                  >
                    {mobilePlayerExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {/* Micro HP Bar */}
                <div className="mt-0.5 h-2 rounded-sm bg-[#1c1014] border border-rose-900/70 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-rose-700 to-rose-500 transition-all duration-150"
                    style={{ width: `${hpPct}%` }}
                  />
                </div>
                {/* Micro MP Bar */}
                <div className="mt-0.5 h-1.5 rounded-sm bg-[#0c1626] border border-sky-900/70 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-blue-700 to-cyan-400 transition-all duration-150"
                    style={{ width: `${mpPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Expandable Secondary Details Drawer (only on tap — keeps center viewport open) */}
            {mobilePlayerExpanded && (
              <div className="mt-1.5 pt-1.5 border-t border-amber-500/20 space-y-1 text-[10px]">
                <div className="flex items-center justify-between text-slate-300">
                  <span className="truncate">{activeClass.name}</span>
                  <span className="font-mono-num text-amber-300 font-semibold shrink-0">
                    PC {combatPower}
                  </span>
                </div>
                <div className="flex items-center justify-between font-mono-num text-[9.5px]">
                  <span className="text-rose-200">
                    HP {Math.round(hp)}/{derived.maxHp}
                  </span>
                  <span className="text-sky-200">
                    MP {Math.round(mp)}/{derived.maxMp}
                  </span>
                </div>
                <div className="flex items-center justify-between text-amber-300 font-mono-num">
                  <span className="flex items-center gap-1 font-bold">
                    <Coins className="w-3 h-3 text-amber-400" />
                    {gold}
                  </span>
                  <span className="text-[9.5px] text-slate-400 truncate">
                    {WORLD_ZONES[currentZone].shortName}
                  </span>
                </div>
                {(aegisBuffRemaining > 0.1 ||
                  playerSlowTimer > 0.1 ||
                  playerStunTimer > 0.1 ||
                  mounted ||
                  autoCombatEnabled) && (
                  <div className="flex flex-wrap gap-1 pt-0.5 text-[9px] font-mono-num">
                    {aegisBuffRemaining > 0.1 && (
                      <span className="px-1 py-0.5 rounded bg-sky-950/80 text-sky-200">
                        +{aegisDefenseBonus || 18} DEF
                      </span>
                    )}
                    {playerSlowTimer > 0.1 && (
                      <span className="px-1 py-0.5 rounded bg-lime-950/80 text-lime-200">
                        Enredado
                      </span>
                    )}
                    {playerStunTimer > 0.1 && (
                      <span className="px-1 py-0.5 rounded bg-rose-950/85 text-rose-200">
                        Aturdido
                      </span>
                    )}
                    {autoCombatEnabled && (
                      <span className="px-1 py-0.5 rounded bg-emerald-950/80 text-emerald-200">
                        Auto
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* PC / TABLET TOP-LEFT: Ornate Character Portrait, Level, Power Score, HP/MP Bars, Gold */}
        <div
          onPointerDown={blockCanvasPointer}
          className="hidden md:block valdris-panel-ornate rounded-md p-2.5 pointer-events-auto w-[274px]"
        >
          <div className="flex items-center gap-2.5">
            <div className="relative shrink-0">
              <HeroPortraitSvg
                classId={classId}
                className="w-12 h-12 rounded border border-amber-400/75"
              />
              <span className="absolute -bottom-1 -right-1 px-1.5 py-0.2 rounded bg-[#0a0e16] border border-amber-400/80 font-mono-num text-[10px] font-bold text-amber-300">
                {level}
              </span>
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-1">
                <span className="font-display text-xs sm:text-sm font-bold text-amber-100 truncate">
                  {name}
                </span>
                <span className="flex items-center gap-1 text-[11px] font-mono-num font-bold text-amber-300 shrink-0">
                  <Coins className="w-3 h-3 text-amber-400" />
                  {gold}
                </span>
              </div>

              <div className="hidden sm:flex items-center justify-between text-[10px] text-slate-400 mt-0.5">
                <span className="truncate">
                  {activeClass.name}
                  {activeClass.isHybrid ? ' · Híbrido' : ''}
                </span>
                <span className="font-mono-num text-amber-300/90 font-semibold shrink-0">
                  PC {combatPower}
                </span>
              </div>

              {/* HP Bar with delayed trailing ghost damage bar */}
              <div className="mt-1">
                <div className="relative h-3.5 rounded-sm bg-[#1c1014] border border-rose-900/80 overflow-hidden">
                  <div
                    className="absolute inset-y-0 left-0 bg-amber-300/75 transition-all duration-500 ease-out"
                    style={{ width: `${trailHpPct}%` }}
                  />
                  <div
                    className="relative h-full bg-gradient-to-r from-rose-800 via-red-600 to-rose-500 transition-all duration-150"
                    style={{ width: `${hpPct}%` }}
                  />
                  <span className="absolute inset-0 flex items-center justify-center text-[10px] font-mono-num font-bold text-white hud-text-shadow">
                    HP {Math.round(hp)} / {derived.maxHp}
                  </span>
                </div>
              </div>

              {/* MP Bar */}
              <div className="mt-1">
                <div className="relative h-3 rounded-sm bg-[#0c1626] border border-sky-900/80 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-blue-800 via-sky-600 to-cyan-400 transition-all duration-150"
                    style={{ width: `${mpPct}%` }}
                  />
                  <span className="absolute inset-0 flex items-center justify-center text-[9px] font-mono-num font-bold text-white hud-text-shadow">
                    MP {Math.round(mp)} / {derived.maxMp}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Compact Active Buff & Debuff Row */}
          {(aegisBuffRemaining > 0.1 ||
            playerSlowTimer > 0.1 ||
            playerStunTimer > 0.1 ||
            mounted ||
            autoCombatEnabled) && (
            <div className="mt-1.5 flex items-center flex-wrap gap-1 text-[10px] font-mono-num">
              {aegisBuffRemaining > 0.1 && (
                <span className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-950/75 border border-sky-500/45 text-sky-200">
                  <Shield className="w-2.5 h-2.5 text-sky-400 shrink-0" />
                  +{aegisDefenseBonus || 18} DEF · {aegisBuffRemaining.toFixed(0)}s
                </span>
              )}
              {playerSlowTimer > 0.1 && (
                <span className="px-1.5 py-0.5 rounded bg-lime-950/80 border border-lime-500/55 text-lime-200">
                  Enredado {playerSlowTimer.toFixed(0)}s
                </span>
              )}
              {playerStunTimer > 0.1 && (
                <span className="px-1.5 py-0.5 rounded bg-rose-950/85 border border-rose-500/60 text-rose-200">
                  Aturdido {playerStunTimer.toFixed(1)}s
                </span>
              )}
              {mounted && hasMountItem && (
                <span className="px-1.5 py-0.5 rounded bg-amber-950/75 border border-amber-500/45 text-amber-200">
                  Corcel +30%
                </span>
              )}
              {autoCombatEnabled && (
                <span className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-950/75 border border-emerald-500/45 text-emerald-200">
                  <Bot className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                  Auto-Caza
                </span>
              )}
            </div>
          )}
        </div>

        {/* Top-Center: Dedicated World Boss Bar, Regular Enemy Target Frame & System Toasts */}
        <div className="hidden sm:flex flex-col items-center gap-2 max-w-md flex-1">
          {activeBoss && activeBoss.alive && (
            <div
              data-testid="boss-frame"
              className="valdris-boss-panel rounded-md px-4 py-2 w-[380px] max-w-full pointer-events-auto"
            >
              <div className="flex items-center justify-between gap-2 mb-0.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Skull className="w-4 h-4 text-rose-400 shrink-0" />
                  <span className="font-display text-xs font-bold tracking-wider text-amber-200 truncate">
                    {activeBoss.name.toUpperCase()}
                  </span>
                </div>
                <span className="font-mono-num text-[11px] font-bold text-rose-300 shrink-0">
                  Nv.{activeBoss.level} · FASE {activeBoss.bossPhase ?? 1}/3
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[10px] mb-1">
                <span className="text-rose-200/80 truncate">{bossMeta?.title ?? 'Jefe de 3 Fases'}</span>
                {activeBoss.aiIntentLabel && (
                  <span
                    className={`font-semibold shrink-0 ${
                      activeBoss.aiState === 'vulnerable'
                        ? 'text-amber-300'
                        : activeBoss.isEnraged
                          ? 'text-rose-400'
                          : 'text-sky-300'
                    }`}
                  >
                    {activeBoss.aiIntentLabel}
                  </span>
                )}
              </div>
              <div className="relative h-4 rounded-sm bg-[#16080b] border border-amber-500/45 overflow-hidden">
                <div
                  className="absolute inset-y-0 left-0 bg-amber-300/70 transition-all duration-500 ease-out"
                  style={{
                    width: `${Math.max(0, (activeBoss.hp / Math.max(1, activeBoss.maxHp)) * 100)}%`,
                  }}
                />
                <div
                  className="relative h-full bg-gradient-to-r from-red-900 via-rose-600 to-orange-500 transition-all duration-120"
                  style={{
                    width: `${Math.max(0, (activeBoss.hp / Math.max(1, activeBoss.maxHp)) * 100)}%`,
                  }}
                />
                <span className="absolute inset-0 flex items-center justify-center text-[10px] font-mono-num font-bold text-white hud-text-shadow">
                  {activeBoss.hp} / {activeBoss.maxHp} HP
                </span>
              </div>
            </div>
          )}

          {showRegularTarget && selectedMonster && (
            <div
              data-testid="target-frame"
              className="valdris-panel rounded-md px-3.5 py-2 w-72 pointer-events-auto"
            >
              <div className="flex items-center justify-between gap-1 text-xs mb-0.5">
                <span className="font-display font-bold text-rose-200 truncate">
                  {selectedMonster.name}
                </span>
                <span className="font-mono-num text-[11px] text-amber-300 shrink-0">
                  Nv.{selectedMonster.level}
                  {selectedMonster.tier && selectedMonster.tier !== 'normal'
                    ? ` · ${selectedMonster.tier === 'elite' ? 'ÉLITE' : selectedMonster.tier === 'champion' ? 'CAMPEÓN' : 'JEFE'}`
                    : ''}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[10px] mb-1">
                <span className="text-slate-400 truncate">
                  {selectedMonster.personalityTrait ?? 'Hostil'}
                </span>
                {selectedMonster.aiIntentLabel && (
                  <span
                    className={`font-semibold shrink-0 ${
                      selectedMonster.isGuarding
                        ? 'text-sky-300'
                        : selectedMonster.isEnraged
                          ? 'text-rose-400'
                          : 'text-amber-300'
                    }`}
                  >
                    {selectedMonster.aiIntentLabel}
                  </span>
                )}
              </div>
              <div className="relative h-3.5 rounded-sm bg-[#1a0f12] border border-rose-800/80 overflow-hidden">
                <div
                  className="absolute inset-y-0 left-0 bg-amber-300/65 transition-all duration-500 ease-out"
                  style={{
                    width: `${Math.max(0, (selectedMonster.hp / Math.max(1, selectedMonster.maxHp)) * 100)}%`,
                  }}
                />
                <div
                  className="relative h-full bg-gradient-to-r from-red-700 to-rose-500 transition-all duration-100"
                  style={{
                    width: `${Math.max(0, (selectedMonster.hp / Math.max(1, selectedMonster.maxHp)) * 100)}%`,
                  }}
                />
                <span className="absolute inset-0 flex items-center justify-center text-[10px] font-mono-num font-bold text-white hud-text-shadow">
                  {selectedMonster.hp} / {selectedMonster.maxHp}
                </span>
              </div>
            </div>
          )}

          {/* Reward & System Toasts */}
          <div className="flex flex-col items-center gap-1">
            {toasts.map((t) => (
              <div
                key={t.id}
                className={`px-3 py-1 rounded text-xs font-medium hud-text-shadow border ${
                  t.tone === 'gold'
                    ? 'bg-[#21190c]/95 border-amber-500/65 text-amber-200'
                    : t.tone === 'warning'
                      ? 'bg-[#261114]/95 border-rose-500/65 text-rose-200'
                      : t.tone === 'combat'
                        ? 'bg-[#0e1929]/95 border-sky-500/55 text-sky-200'
                        : 'bg-[#101622]/95 border-slate-600/55 text-slate-200'
                }`}
              >
                {t.text}
              </div>
            ))}
          </div>
        </div>

        {/* Top-Right: Utility Icon Strip + Minimap + Compact Active Quest Tracker */}
        <div className="flex flex-col items-end gap-1.5 md:gap-2">
          <div
            onPointerDown={blockCanvasPointer}
            className="flex items-center gap-1 pointer-events-auto"
          >
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                adjustZoom(0.18);
              }}
              aria-label="Acercar cámara"
              title="Acercar cámara (+)"
              className="w-8 h-8 rounded valdris-slot flex items-center justify-center text-slate-200 hover:text-amber-300 cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                adjustZoom(-0.18);
              }}
              aria-label="Alejar cámara"
              title="Alejar cámara (-)"
              className="w-8 h-8 rounded valdris-slot flex items-center justify-center text-slate-200 hover:text-amber-300 cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                resetCamera();
              }}
              aria-label="Restablecer cámara"
              title="Restablecer cámara isométrica [Home]"
              className={`w-8 h-8 rounded valdris-slot flex items-center justify-center hover:text-amber-300 cursor-pointer ${
                Math.abs(cameraYawOffset) > 0.05 ? 'border-amber-400 text-amber-300' : 'text-slate-200'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                toggleHudHidden();
              }}
              aria-label="Ocultar interfaz HUD"
              title="Ocultar HUD temporalmente"
              className="w-8 h-8 rounded valdris-slot flex items-center justify-center text-slate-200 hover:text-amber-300 cursor-pointer"
            >
              <EyeOff className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                toggleMute();
              }}
              aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
              className="hidden sm:flex w-8 h-8 rounded valdris-slot items-center justify-center text-slate-200 hover:text-amber-300 cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                saveProgress(false);
              }}
              aria-label="Guardar progreso"
              className="hidden md:flex w-8 h-8 rounded valdris-slot items-center justify-center text-slate-200 hover:text-amber-300 cursor-pointer"
            >
              <Save className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                setActivePanel('settings');
              }}
              aria-label="Configuración"
              className="w-8 h-8 rounded valdris-slot flex items-center justify-center text-slate-200 hover:text-amber-300 cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                setScreen('paused');
              }}
              aria-label="Pausar juego"
              className="hidden sm:flex w-8 h-8 rounded valdris-slot items-center justify-center text-slate-200 hover:text-amber-300 cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          <div className="hidden md:block">
            <Minimap
              onQuickTravel={onQuickTravel}
              onOpenWorldMap={() => setActivePanel('world_map')}
            />
          </div>

          {/* Live Dynamic World Event Indicator (Desktop) */}
          {activeWorldEvent && (
            <div className="hidden lg:block valdris-panel rounded-md p-2 w-[172px] border border-amber-400/55 pointer-events-auto">
              <div className="flex items-center justify-between gap-1 mb-0.5">
                <span className="font-display text-[10px] font-bold text-amber-300 flex items-center gap-1 truncate">
                  <Flame className="w-3 h-3 text-amber-400 shrink-0" />
                  EVENTO
                </span>
                <span className="font-mono-num text-[10px] text-amber-200 shrink-0">
                  {activeWorldEvent.defeated}/{activeWorldEvent.required}
                </span>
              </div>
              <div className="text-[11px] font-semibold text-white truncate">
                {activeWorldEvent.title}
              </div>
              <div className="mt-1 flex items-center justify-between gap-1 text-[10px]">
                <span className="text-slate-400 truncate">
                  {WORLD_ZONES[activeWorldEvent.regionId].shortName} · {activeWorldEvent.remainingSec}s
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onTeleportPoint(
                      activeWorldEvent.x,
                      activeWorldEvent.z - 6,
                      `Viajando al evento: ${activeWorldEvent.title}`,
                    )
                  }
                  className="text-amber-300 hover:text-amber-200 font-semibold underline cursor-pointer shrink-0"
                >
                  Ir
                </button>
              </div>
            </div>
          )}

          {/* Compact Active Quest Tracker (Desktop) */}
          {trackedQuests.length > 0 && (
            <div className="hidden lg:block valdris-panel rounded-md p-2 w-[172px] pointer-events-auto">
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-display text-[10px] font-bold tracking-wider text-amber-300">
                  MISIONES ACTIVAS
                </span>
                <button
                  type="button"
                  onClick={() => setActivePanel('quests')}
                  className="text-[10px] text-slate-400 hover:text-amber-200 cursor-pointer"
                >
                  [L]
                </button>
              </div>
              <div className="space-y-1.5">
                {trackedQuests.map((q) => {
                  const st = quests[q.id];
                  const ready = st.status === 'ready';
                  return (
                    <div
                      key={q.id}
                      className="rounded bg-[#0a0f18] border border-slate-800 px-2 py-1.5"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-semibold text-slate-100 truncate">
                          {q.title}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px]">
                        <span className={ready ? 'text-emerald-400 font-semibold' : 'text-amber-300 font-mono-num'}>
                          {ready ? 'Lista' : `${st.progress}/${q.requiredCount}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => onNavigateNpc(q.giverNpcId)}
                          className="text-sky-300 hover:text-sky-200 underline cursor-pointer"
                        >
                          Ir
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Mobile quick zone travel + Auto-Combat toggle */}
          <div
            onPointerDown={blockCanvasPointer}
            className="md:hidden flex items-center gap-1 pointer-events-auto"
          >
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                toggleAutoCombat();
              }}
              aria-label="Alternar combate automático"
              className={`valdris-slot rounded px-2 py-1 flex items-center gap-1 text-[10.5px] font-medium cursor-pointer ${
                autoCombatEnabled ? 'border-emerald-400 text-emerald-300' : 'text-slate-200'
              }`}
            >
              <Bot className="w-3 h-3 shrink-0" />
              <span>Auto</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                setActivePanel('world_map');
              }}
              aria-label="Abrir Mapa del Reino"
              className="valdris-slot rounded px-2 py-1 flex items-center gap-1 text-[10.5px] font-medium text-amber-200 cursor-pointer"
            >
              <Compass className="w-3 h-3 text-sky-400 shrink-0" />
              <span>{WORLD_ZONES[currentZone].shortName}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile compact Boss / Target bar tucked high below top HUD row (keeps center character face clear) */}
      {(activeBoss?.alive || (selectedMonster && selectedMonster.alive)) && (
        <div
          data-testid="mobile-target-frame"
          onPointerDown={blockCanvasPointer}
          className={`md:hidden fixed top-[74px] left-1/2 -translate-x-1/2 rounded px-2.5 py-1 w-[228px] max-w-[calc(100vw-24px)] pointer-events-auto ${
            activeBoss?.alive ? 'valdris-boss-panel' : 'valdris-panel'
          }`}
        >
          {(() => {
            const mob = activeBoss?.alive ? activeBoss : selectedMonster!;
            return (
              <>
                <div className="flex items-center justify-between gap-1.5 text-[10px] mb-0.5">
                  <span className="font-display font-bold text-rose-200 truncate">
                    {mob.name}
                  </span>
                  <span className="font-mono-num text-amber-300 shrink-0">
                    Nv.{mob.level}
                    {mob.isBoss ? ` · F${mob.bossPhase ?? 1}` : ''}
                  </span>
                </div>
                <div className="relative h-2.5 rounded-sm bg-[#1a0f12] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-red-700 to-rose-500 transition-all duration-100"
                    style={{
                      width: `${Math.max(0, (mob.hp / Math.max(1, mob.maxHp)) * 100)}%`,
                    }}
                  />
                  <span className="absolute inset-0 flex items-center justify-center text-[8.5px] font-mono-num font-bold text-white hud-text-shadow">
                    {mob.hp}/{mob.maxHp}
                  </span>
                </div>
              </>
            );
          })()}
        </div>
      )}

      {/* BOTTOM-LEFT: Collapsible Live Combat Log (Desktop, positioned cleanly above the Action Dock) */}
      <div className="hidden xl:flex fixed left-4 bottom-[104px] z-20 flex-col w-[256px] pointer-events-auto">
        <div className="valdris-panel rounded-md overflow-hidden">
          <button
            type="button"
            onClick={() => setLogExpanded((v) => !v)}
            className="w-full px-2.5 py-1.5 flex items-center justify-between text-[10px] font-display font-bold tracking-wider text-amber-300 border-b border-amber-500/20 hover:bg-slate-800/40 cursor-pointer"
          >
            <span>REGISTRO DE COMBATE</span>
            {logExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
          {logExpanded && (
            <div className="p-2 space-y-1 max-h-[112px] overflow-y-auto valdris-scroll text-[11px] leading-snug">
              {combatLog.slice(-6).map((entry) => (
                <div
                  key={entry.id}
                  className={
                    entry.tone === 'gold'
                      ? 'text-amber-300'
                      : entry.tone === 'danger'
                        ? 'text-rose-300'
                        : entry.tone === 'combat'
                          ? 'text-sky-200'
                          : 'text-slate-300'
                  }
                >
                  <span className="font-mono-num text-[10px] text-slate-500 mr-1.5">
                    [{entry.time}]
                  </span>
                  {entry.text}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* BOTTOM UNIFIED ACTION & MENU DOCK */}
      <div className="flex flex-col items-center gap-1.5 pointer-events-none">
        <div
          onPointerDown={blockCanvasPointer}
          className="valdris-panel-ornate rounded-md px-2 sm:px-2.5 py-1.5 sm:py-2 pointer-events-auto max-w-full"
        >
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Desktop Skill, Auto-Combat & Mount Slots */}
            {!touchControlsEnabled && (
              <div className="flex items-center gap-1.5 pr-2 border-r border-amber-500/25">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onBasicAttack();
                  }}
                  title="Ataque Básico [Espacio]"
                  aria-label="Ataque Básico"
                  className="relative w-11 h-11 rounded valdris-slot flex items-center justify-center cursor-pointer"
                >
                  <SkillIconSvg iconKey="basic" className="w-6 h-6" />
                  <span className="absolute top-0.5 left-1 text-[9px] font-mono-num text-amber-300">
                    SPC
                  </span>
                  {basicAttackCooldown > 0.05 && (
                    <span className="absolute inset-0 rounded bg-black/65 flex items-center justify-center text-xs font-mono-num font-bold text-white">
                      {basicAttackCooldown.toFixed(1)}
                    </span>
                  )}
                </button>

                {classSkills.map((sk) => {
                  const cd = skillCooldowns[sk.id] ?? 0;
                  const lowMana = mp < sk.manaCost;
                  const isUltimate = sk.effectType === 'sky_judgment';
                  return (
                    <button
                      key={sk.id}
                      type="button"
                      tabIndex={-1}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onCastSkill(sk.id);
                      }}
                      title={`${sk.name} (${sk.manaCost} MP) [${sk.hotkey}]`}
                      aria-label={sk.name}
                      className={`relative w-11 h-11 rounded valdris-slot flex items-center justify-center cursor-pointer ${
                        lowMana ? 'opacity-60' : ''
                      } ${isUltimate ? 'border-amber-400/80' : ''}`}
                    >
                      <SkillIconSvg iconKey={sk.iconKey} className="w-6 h-6" />
                      <span className="absolute top-0.5 left-1 text-[9px] font-mono-num text-amber-300">
                        {sk.hotkey}
                      </span>
                      <span className="absolute bottom-0.5 right-1 text-[9px] font-mono-num text-sky-300">
                        {sk.manaCost}
                      </span>
                      {cd > 0.05 && (
                        <span className="absolute inset-0 rounded bg-black/72 flex items-center justify-center text-xs font-mono-num font-bold text-white">
                          {cd.toFixed(1)}
                        </span>
                      )}
                    </button>
                  );
                })}

                {/* Dodge Roll [Shift] */}
                {onDodge && (
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onDodge();
                    }}
                    title="Esquiva Rápida [Shift]"
                    aria-label="Esquivar"
                    className="relative w-11 h-11 rounded valdris-slot flex flex-col items-center justify-center text-sky-200 cursor-pointer"
                  >
                    <Wind className="w-4 h-4" />
                    <span className="text-[8px] font-mono-num mt-0.5">ESQ</span>
                    <span className="absolute top-0.5 left-1 text-[8px] font-mono-num text-amber-300">
                      SHF
                    </span>
                    {dodgeCooldown > 0.05 && (
                      <span className="absolute inset-0 rounded bg-black/72 flex items-center justify-center text-xs font-mono-num font-bold text-white">
                        {dodgeCooldown.toFixed(1)}
                      </span>
                    )}
                  </button>
                )}

                {/* Guard / Parry [G] */}
                {onBlock && (
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onBlock();
                    }}
                    title="Bloqueo y Parada [G]"
                    aria-label="Bloquear"
                    className={`relative w-11 h-11 rounded valdris-slot flex flex-col items-center justify-center cursor-pointer ${
                      counterReadyRemaining > 0.05
                        ? 'border-amber-400 text-amber-300'
                        : isBlocking
                          ? 'border-sky-400 text-sky-300'
                          : 'text-slate-200'
                    }`}
                  >
                    <Shield className="w-4 h-4" />
                    <span className="text-[8px] font-mono-num mt-0.5">
                      {counterReadyRemaining > 0.05 ? 'CTR' : 'PAR'}
                    </span>
                    <span className="absolute top-0.5 left-1 text-[8px] font-mono-num text-amber-300">
                      G
                    </span>
                  </button>
                )}

                {/* Jump / Climb Rocks [J] */}
                {onJump && (
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onJump();
                    }}
                    title="Saltar y escalar rocas [J / X]"
                    aria-label="Saltar"
                    className="relative w-11 h-11 rounded valdris-slot flex flex-col items-center justify-center text-emerald-200 cursor-pointer"
                  >
                    <ChevronUp className="w-4 h-4" />
                    <span className="text-[8px] font-mono-num mt-0.5">SALT</span>
                    <span className="absolute top-0.5 left-1 text-[8px] font-mono-num text-amber-300">
                      J
                    </span>
                  </button>
                )}

                {/* Auto-Combat Toggle [F] */}
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    toggleAutoCombat();
                  }}
                  title="Combate Automático [F]"
                  aria-label="Combate Automático"
                  className={`relative w-11 h-11 rounded valdris-slot flex flex-col items-center justify-center cursor-pointer ${
                    autoCombatEnabled ? 'border-emerald-400 text-emerald-300' : 'text-slate-300'
                  }`}
                >
                  <Bot className="w-4 h-4" />
                  <span className="text-[8px] font-mono-num mt-0.5">
                    {autoCombatEnabled ? 'ON' : 'AUTO'}
                  </span>
                  <span className="absolute top-0.5 left-1 text-[8px] font-mono-num text-amber-300">
                    F
                  </span>
                </button>

                {/* Mount Toggle [R] */}
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    toggleMount();
                  }}
                  title="Invocar Corcel Blindado [R]"
                  aria-label="Invocar Montura"
                  className={`relative w-11 h-11 rounded valdris-slot flex flex-col items-center justify-center cursor-pointer ${
                    mounted && hasMountItem
                      ? 'border-amber-400 text-amber-300'
                      : hasMountItem
                        ? 'text-slate-200'
                        : 'text-slate-500'
                  }`}
                >
                  <Zap className="w-4 h-4" />
                  <span className="text-[8px] font-mono-num mt-0.5">CORCEL</span>
                  <span className="absolute top-0.5 left-1 text-[8px] font-mono-num text-amber-300">
                    R
                  </span>
                </button>
              </div>
            )}

            {/* Quick Potions (Desktop/Tablet — mobile uses dedicated touch potion buttons above joystick) */}
            <div className="hidden md:flex items-center gap-1.5 pr-2 border-r border-amber-500/25">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  if (useQuickPotion('hp')) soundEngine.playPotion(muted);
                }}
                title="Poción de Vida [Q]"
                aria-label="Usar poción de vida"
                className="relative w-10 h-10 sm:w-11 sm:h-11 rounded valdris-slot flex flex-col items-center justify-center cursor-pointer"
              >
                <span className="w-4 h-4 rounded-full bg-rose-600 border border-rose-300" />
                <span className="text-[9px] font-mono-num text-rose-200 mt-0.5">Q · {hpPotionCount}</span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  if (useQuickPotion('mp')) soundEngine.playPotion(muted);
                }}
                title="Poción de Maná [E]"
                aria-label="Usar poción de maná"
                className="relative w-10 h-10 sm:w-11 sm:h-11 rounded valdris-slot flex flex-col items-center justify-center cursor-pointer"
              >
                <span className="w-4 h-4 rounded-full bg-sky-600 border border-sky-300" />
                <span className="text-[9px] font-mono-num text-sky-200 mt-0.5">E · {mpPotionCount}</span>
              </button>
            </div>

            {/* MMORPG Menu Buttons */}
            <div className="flex items-center gap-1 sm:gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setActivePanel('world_map');
                }}
                aria-label="Abrir Mapa del Reino"
                className={`px-2 sm:px-2.5 py-2 rounded valdris-slot flex items-center gap-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  activePanel === 'world_map' ? 'border-amber-400 text-amber-200' : 'text-slate-200'
                }`}
              >
                <Map className="w-4 h-4 text-emerald-400" />
                <span className="hidden lg:inline">Mapa</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setActivePanel('inventory');
                }}
                aria-label="Abrir Inventario"
                className={`px-2 sm:px-2.5 py-2 rounded valdris-slot flex items-center gap-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  activePanel === 'inventory' ? 'border-amber-400 text-amber-200' : 'text-slate-200'
                }`}
              >
                <Backpack className="w-4 h-4 text-amber-400" />
                <span className="hidden lg:inline">Inventario</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setActivePanel('character');
                }}
                aria-label="Abrir Personaje"
                className={`relative px-2 sm:px-2.5 py-2 rounded valdris-slot flex items-center gap-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  activePanel === 'character' ? 'border-amber-400 text-amber-200' : 'text-slate-200'
                }`}
              >
                <User className="w-4 h-4 text-sky-400" />
                <span className="hidden lg:inline">Personaje</span>
                {statPoints > 0 && (
                  <span className="font-mono-num text-[10px] font-bold text-emerald-400">
                    +{statPoints}
                  </span>
                )}
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setActivePanel('skills');
                }}
                aria-label="Abrir Habilidades"
                className={`px-2 sm:px-2.5 py-2 rounded valdris-slot flex items-center gap-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  activePanel === 'skills' ? 'border-amber-400 text-amber-200' : 'text-slate-200'
                }`}
              >
                <BookOpen className="w-4 h-4 text-orange-400" />
                <span className="hidden lg:inline">Habilidades</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setActivePanel('quests');
                }}
                aria-label="Abrir Misiones"
                className={`px-2 sm:px-2.5 py-2 rounded valdris-slot flex items-center gap-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  activePanel === 'quests' ? 'border-amber-400 text-amber-200' : 'text-slate-200'
                }`}
              >
                <ScrollText className="w-4 h-4 text-amber-300" />
                <span className="hidden lg:inline">Misiones</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setActivePanel('bestiary');
                }}
                aria-label="Abrir Bestiario 3D"
                className={`px-2 sm:px-2.5 py-2 rounded valdris-slot flex items-center gap-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  activePanel === 'bestiary' ? 'border-amber-400 text-amber-200' : 'text-slate-200'
                }`}
              >
                <Skull className="w-4 h-4 text-rose-400" />
                <span className="hidden lg:inline">Bestiario</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setActivePanel('social');
                }}
                aria-label="Abrir Comunidad, Gremios y Mercado"
                className={`px-2 sm:px-2.5 py-2 rounded valdris-slot flex items-center gap-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  activePanel === 'social' ? 'border-amber-400 text-amber-200' : 'text-slate-200'
                }`}
              >
                <Users className="w-4 h-4 text-cyan-400" />
                <span className="hidden lg:inline">Comunidad</span>
              </button>
            </div>
          </div>

          {/* Slim EXP Bar along bottom edge of dock */}
          <div className="mt-2 flex items-center gap-2">
            <span className="text-[10px] font-mono-num text-amber-300 flex items-center gap-1 shrink-0">
              <Sparkles className="w-3 h-3 text-amber-400" />
              EXP
            </span>
            <div className="flex-1 h-1.5 rounded-sm bg-[#090d14] border border-amber-500/25 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-amber-600 via-amber-400 to-yellow-200 transition-all duration-200"
                style={{ width: `${expPct}%` }}
              />
            </div>
            <span className="text-[10px] font-mono-num text-slate-400 shrink-0">
              {exp}/{expToNext}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
