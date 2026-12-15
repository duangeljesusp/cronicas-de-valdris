import React, { useEffect, useRef } from 'react';
import { useGameStore } from '../game/gameStore';
import { WORLD_PORTALS } from '../maps/mapDefinitions';
import { WORLD_NPCS } from '../npc/npcDefinitions';
import { WorldActionBridge, WorldSceneManager } from './WorldSceneManager';

interface GameViewport3DProps {
  onBridgeReady: (bridge: WorldActionBridge) => void;
}

export const GameViewport3D: React.FC<GameViewport3DProps> = ({ onBridgeReady }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const bridgeRef = useRef<WorldActionBridge | null>(null);
  const onBridgeReadyRef = useRef(onBridgeReady);
  onBridgeReadyRef.current = onBridgeReady;

  const screen = useGameStore((s) => s.screen);
  const activePanel = useGameStore((s) => s.activePanel);
  const activeNpcId = useGameStore((s) => s.activeNpcId);
  const playerPos = useGameStore((s) => s.playerPos);
  const cameraZoom = useGameStore((s) => s.cameraZoom);
  const minimapMonsters = useGameStore((s) => s.minimapMonsters);
  const floatingDamages = useGameStore((s) => s.floatingDamages);
  void cameraZoom;
  void minimapMonsters;

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const manager = new WorldSceneManager(el);
    bridgeRef.current = manager.bridge;
    onBridgeReadyRef.current(manager.bridge);

    return () => {
      bridgeRef.current = null;
      manager.dispose();
    };
  }, []);

  const showWorldLabels = screen === 'playing' && activePanel === 'none' && !activeNpcId;
  const viewW = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const viewH = typeof window !== 'undefined' ? window.innerHeight : 720;

  return (
    <div className="fixed inset-0 z-0 overflow-hidden bg-[#0b0e14]">
      {/* Dedicated isolated WebGL canvas container */}
      <div
        ref={mountRef}
        data-testid="world-canvas-container"
        className="w-full h-full cursor-crosshair"
      />

      {/* World-projected NPC & Portal floating nameplates */}
      {showWorldLabels && bridgeRef.current && (
        <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
          {WORLD_NPCS.map((npc) => {
            const dist = Math.hypot(npc.position.x - playerPos.x, npc.position.z - playerPos.z);
            if (dist > 26) return null;
            const proj = bridgeRef.current?.projectToScreen(npc.position.x, 2.7, npc.position.z);
            if (
              !proj ||
              !proj.visible ||
              proj.x < 56 ||
              proj.x > viewW - 56 ||
              proj.y < 76 ||
              proj.y > viewH - 110
            ) {
              return null;
            }
            return (
              <div
                key={npc.id}
                style={{
                  transform: `translate(${Math.round(proj.x)}px, ${Math.round(proj.y)}px) translate(-50%, -100%)`,
                }}
                className="absolute left-0 top-0 flex flex-col items-center text-center whitespace-nowrap"
              >
                <span className="px-1.5 py-0.5 rounded bg-[#0a0e16]/85 border border-amber-500/40 text-[10px] font-display font-bold text-amber-200 hud-text-shadow">
                  {npc.name}
                </span>
                <span className="text-[9px] text-slate-300 hud-text-shadow leading-tight">
                  {npc.title}
                </span>
              </div>
            );
          })}

          {WORLD_PORTALS.map((portal) => {
            const dist = Math.hypot(portal.position.x - playerPos.x, portal.position.z - playerPos.z);
            if (dist > 28) return null;
            const proj = bridgeRef.current?.projectToScreen(portal.position.x, 3.85, portal.position.z);
            if (
              !proj ||
              !proj.visible ||
              proj.x < 64 ||
              proj.x > viewW - 64 ||
              proj.y < 76 ||
              proj.y > viewH - 110
            ) {
              return null;
            }
            return (
              <div
                key={portal.id}
                style={{
                  transform: `translate(${Math.round(proj.x)}px, ${Math.round(proj.y)}px) translate(-50%, -100%)`,
                }}
                className="absolute left-0 top-0 px-2 py-0.5 rounded bg-[#091526]/88 border border-sky-400/55 text-[10px] font-display font-bold text-sky-200 whitespace-nowrap hud-text-shadow"
              >
                {portal.label}
              </div>
            );
          })}
        </div>
      )}

      {/* World-projected floating damage, status & heal numbers */}
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
        {floatingDamages.map((fd) => {
          const proj = bridgeRef.current?.projectToScreen(fd.x, fd.y, fd.z);
          if (!proj || !proj.visible) return null;
          const tone = fd.tone ?? (fd.isHeal ? 'heal' : fd.isPlayerHurt ? 'player_hurt' : fd.isCrit ? 'crit' : 'damage');
          const toneClass =
            tone === 'crit'
              ? 'text-amber-300 text-xl tracking-wide drop-shadow-[0_2px_6px_rgba(251,191,36,0.65)]'
              : tone === 'heal'
                ? 'text-emerald-300 text-sm'
                : tone === 'block'
                  ? 'text-sky-300 text-xs uppercase tracking-wider px-1.5 py-0.5 rounded bg-sky-950/75 border border-sky-400/50'
                  : tone === 'dodge'
                    ? 'text-slate-200 text-xs uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-900/75 border border-slate-400/45'
                    : tone === 'stun'
                      ? 'text-amber-200 text-xs uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-950/80 border border-amber-400/60'
                      : tone === 'frost'
                        ? 'text-cyan-300 text-sm'
                        : tone === 'poison'
                          ? 'text-lime-400 text-sm'
                          : tone === 'buff'
                            ? 'text-yellow-300 text-xs uppercase tracking-wider'
                            : tone === 'debuff'
                              ? 'text-purple-300 text-xs uppercase tracking-wider'
                              : tone === 'player_hurt'
                                ? 'text-rose-400 text-base'
                                : 'text-white text-base';
          return (
            <div
              key={fd.id}
              style={{
                transform: `translate(${Math.round(proj.x)}px, ${Math.round(proj.y)}px) translate(-50%, -100%)`,
              }}
              className={`absolute left-0 top-0 font-mono-num font-bold hud-text-shadow whitespace-nowrap will-change-transform ${toneClass}`}
            >
              {fd.text}
            </div>
          );
        })}
      </div>
    </div>
  );
};
