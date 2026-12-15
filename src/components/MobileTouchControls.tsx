import React, { useRef, useState } from 'react';
import { ArrowUp, Crosshair, FlaskConical, Hand, Shield, Wind } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { useGameStore } from '../game/gameStore';
import { countItemInInventory } from '../inventory/inventoryLogic';
import { getSkillsForClass } from '../skills/skillDefinitions';
import { SkillIconSvg } from './GameSvgIcons';

interface MobileTouchControlsProps {
  onMoveVector: (x: number, y: number) => void;
  onBasicAttack: () => void;
  onCastSkill: (skillId: string) => void;
  onDodge?: () => void;
  onBlock?: () => void;
  onJump?: () => void;
  onSelectTarget: () => void;
  onInteractNearest: () => void;
}

/**
 * Ergonomic Android / Mobile touch controls:
 * - Left thumb: virtual analog joystick + quick HP/MP potions (>= 48px targets)
 * - Right thumb: primary Attack + 4 class skills + Jump + Dodge + Guard/Parry + Target Lock + Context Interact
 * - Keeps center combat viewport completely clear; pinch-to-zoom is handled directly by canvas.
 */
export const MobileTouchControls: React.FC<MobileTouchControlsProps> = ({
  onMoveVector,
  onBasicAttack,
  onCastSkill,
  onDodge,
  onBlock,
  onJump,
  onSelectTarget,
  onInteractNearest,
}) => {
  const classId = useGameStore((s) => s.classId);
  const skillCooldowns = useGameStore((s) => s.skillCooldowns);
  const dodgeCooldown = useGameStore((s) => s.dodgeCooldown);
  const isBlocking = useGameStore((s) => s.isBlocking);
  const mp = useGameStore((s) => s.mp);
  const inventory = useGameStore((s) => s.inventory);
  const muted = useGameStore((s) => s.muted);
  const hudHidden = useGameStore((s) => s.hudHidden);
  const useQuickPotion = useGameStore((s) => s.useQuickPotion);
  const classSkills = getSkillsForClass(classId);

  const hpPotionCount =
    countItemInInventory(inventory, 'hp_potion_small') +
    countItemInInventory(inventory, 'hp_potion_major');
  const mpPotionCount = countItemInInventory(inventory, 'mp_potion_small');

  const baseRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });

  if (hudHidden) return null;

  const maxRadius = 40;

  const blockCanvasPointer = (e: React.PointerEvent) => {
    e.stopPropagation();
  };

  const updateStick = (clientX: number, clientY: number) => {
    const base = baseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnobOffset({ x: dx, y: dy });
    onMoveVector(dx / maxRadius, dy / maxRadius);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    activePointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateStick(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    activePointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onMoveVector(0, 0);
  };

  return (
    <div
      data-testid="mobile-touch-controls"
      className="pointer-events-none fixed inset-x-0 safe-touch-cluster z-20 flex items-end justify-between select-none"
    >
      {/* Left Thumb Cluster: Quick Potions + Virtual Analog Joystick */}
      <div
        onPointerDown={blockCanvasPointer}
        onPointerMove={blockCanvasPointer}
        onPointerUp={blockCanvasPointer}
        className="pointer-events-auto flex flex-col items-start gap-2.5 touch-none"
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onPointerDown={blockCanvasPointer}
            onClick={() => {
              if (useQuickPotion('hp')) soundEngine.playPotion(muted);
            }}
            aria-label="Poción rápida de vida"
            className={`relative w-12 h-12 rounded-full border border-rose-400/55 bg-[#1a0d12]/88 flex flex-col items-center justify-center active:scale-95 shadow-md cursor-pointer ${
              hpPotionCount === 0 ? 'opacity-45' : ''
            }`}
          >
            <FlaskConical className="w-4 h-4 text-rose-400" />
            <span className="font-mono-num text-[10px] font-bold text-rose-200 leading-none mt-0.5">
              {hpPotionCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (useQuickPotion('mp')) soundEngine.playPotion(muted);
            }}
            aria-label="Poción rápida de maná"
            className={`relative w-12 h-12 rounded-full border border-sky-400/55 bg-[#0c1424]/88 flex flex-col items-center justify-center active:scale-95 shadow-md cursor-pointer ${
              mpPotionCount === 0 ? 'opacity-45' : ''
            }`}
          >
            <FlaskConical className="w-4 h-4 text-sky-400" />
            <span className="font-mono-num text-[10px] font-bold text-sky-200 leading-none mt-0.5">
              {mpPotionCount}
            </span>
          </button>
        </div>

        <div
          ref={baseRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          role="application"
          aria-label="Joystick de movimiento"
          className="relative w-[104px] h-[104px] sm:w-28 sm:h-28 rounded-full border-2 border-amber-500/45 bg-[#0b101a]/75 flex items-center justify-center touch-none"
        >
          <div className="w-11 h-11 rounded-full border border-amber-400/20" />
          <div
            style={{
              transform: `translate(${Math.round(knobOffset.x)}px, ${Math.round(knobOffset.y)}px)`,
            }}
            className="absolute w-11 h-11 rounded-full bg-amber-500/85 border-2 border-amber-200 shadow-lg"
          />
        </div>
      </div>

      {/* Right Thumb Cluster: Compact Utility Row + 2x2 Skills + Primary Attack (fits comfortably on 360px+ phones) */}
      <div
        onPointerDown={blockCanvasPointer}
        onPointerMove={blockCanvasPointer}
        onPointerUp={blockCanvasPointer}
        className="pointer-events-auto flex flex-col items-end gap-2 touch-none shrink-0"
      >
        {/* Utility strip: Jump, Guard/Parry, Dodge, Interact, Target Lock */}
        <div className="flex items-center gap-1">
          {onJump && (
            <button
              type="button"
              onClick={onJump}
              aria-label="Saltar"
              className="w-10 h-10 rounded-full valdris-slot flex flex-col items-center justify-center text-emerald-200 active:scale-95 cursor-pointer"
            >
              <ArrowUp className="w-3.5 h-3.5" />
              <span className="text-[7px] font-bold leading-none mt-0.5">SALT</span>
            </button>
          )}

          {onBlock && (
            <button
              type="button"
              onClick={onBlock}
              aria-label="Bloquear o parar ataque"
              className={`w-10 h-10 rounded-full valdris-slot flex flex-col items-center justify-center active:scale-95 cursor-pointer ${
                isBlocking ? 'border-sky-400 text-sky-300' : 'text-slate-200'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              <span className="text-[7px] font-bold leading-none mt-0.5">PAR</span>
            </button>
          )}

          {onDodge && (
            <button
              type="button"
              onClick={onDodge}
              aria-label="Esquivar"
              className="relative w-10 h-10 rounded-full valdris-slot flex flex-col items-center justify-center text-sky-200 active:scale-95 cursor-pointer"
            >
              <Wind className="w-3.5 h-3.5" />
              <span className="text-[7px] font-bold leading-none mt-0.5">ESQ</span>
              {dodgeCooldown > 0.05 && (
                <span className="absolute inset-0 rounded-full bg-black/75 flex items-center justify-center text-[10px] font-mono-num font-bold text-white">
                  {dodgeCooldown.toFixed(1)}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onInteractNearest}
            aria-label="Interactuar con NPC o portal cercano"
            className="w-10 h-10 rounded-full valdris-slot flex flex-col items-center justify-center text-emerald-300 active:scale-95 cursor-pointer"
          >
            <Hand className="w-3.5 h-3.5" />
            <span className="text-[7px] font-bold leading-none mt-0.5">USAR</span>
          </button>

          <button
            type="button"
            onClick={onSelectTarget}
            aria-label="Seleccionar enemigo cercano"
            className="w-10 h-10 rounded-full valdris-slot flex flex-col items-center justify-center text-amber-300 active:scale-95 cursor-pointer"
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span className="text-[7px] font-bold leading-none mt-0.5">OBJ</span>
          </button>
        </div>

        {/* Core combat cluster: 2x2 Skills + Large Attack Button */}
        <div className="flex items-end gap-2">
          <div className="grid grid-cols-2 gap-1.5">
            {classSkills.map((sk) => {
              const cd = skillCooldowns[sk.id] ?? 0;
              const disabled = cd > 0.05 || mp < sk.manaCost;
              return (
                <button
                  key={sk.id}
                  type="button"
                  onClick={() => onCastSkill(sk.id)}
                  aria-label={`Usar habilidad ${sk.name}`}
                  className={`relative w-11 h-11 rounded-full valdris-slot flex items-center justify-center active:scale-95 cursor-pointer ${
                    disabled ? 'opacity-55' : ''
                  }`}
                >
                  <SkillIconSvg iconKey={sk.iconKey} className="w-5 h-5" />
                  {cd > 0.05 && (
                    <span className="absolute inset-0 rounded-full bg-black/75 flex items-center justify-center text-xs font-mono-num font-bold text-white">
                      {cd.toFixed(0)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onBasicAttack}
            aria-label="Ataque básico"
            className="w-[60px] h-[60px] rounded-full border-2 border-amber-200 valdris-btn-gold active:scale-95 flex flex-col items-center justify-center font-bold shadow-lg cursor-pointer shrink-0"
          >
            <SkillIconSvg iconKey="basic" className="w-5 h-5" />
            <span className="text-[9px] leading-none font-display mt-0.5">ATACAR</span>
          </button>
        </div>
      </div>
    </div>
  );
};
