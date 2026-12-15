import React from 'react';
import { X } from 'lucide-react';
import { CHARACTER_CLASSES } from '../classes/classDefinitions';
import { SkillIconSvg } from '../components/GameSvgIcons';
import { useGameStore } from '../game/gameStore';
import { getSkillsForClass } from '../skills/skillDefinitions';

interface SkillsPanelProps {
  onCastSkill: (skillId: string) => void;
}

export const SkillsPanel: React.FC<SkillsPanelProps> = ({ onCastSkill }) => {
  const classId = useGameStore((s) => s.classId);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const skillCooldowns = useGameStore((s) => s.skillCooldowns);

  const cls = CHARACTER_CLASSES[classId] ?? CHARACTER_CLASSES.knight;
  const classSkills = getSkillsForClass(classId);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4 pointer-events-auto">
      <div
        role="dialog"
        aria-label="Libro de Habilidades"
        className="valdris-panel-ornate w-full max-w-lg rounded-lg overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-amber-500/25">
          <div>
            <h2 className="font-display text-lg font-bold text-amber-200">
              Habilidades de {cls.name}
            </h2>
            {cls.isHybrid && cls.hybridOrigin && (
              <p className="text-[11px] text-cyan-300">Clase Híbrida · {cls.hybridOrigin}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setActivePanel('none')}
            aria-label="Cerrar habilidades"
            className="p-1.5 rounded hover:bg-slate-800 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 max-h-[80vh] overflow-y-auto valdris-scroll">
          {classSkills.map((sk) => {
            const cd = skillCooldowns[sk.id] ?? 0;
            return (
              <div
                key={sk.id}
                className="rounded border border-slate-700/70 bg-[#0a0f18] p-3 flex items-start justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded valdris-slot flex items-center justify-center shrink-0">
                    <SkillIconSvg iconKey={sk.iconKey} className="w-7 h-7" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-sm font-bold text-white">{sk.name}</h3>
                      <span className="text-[11px] font-mono-num text-amber-300">[{sk.hotkey}]</span>
                    </div>
                    <p className="text-[11px] text-sky-300 mt-0.5">
                      {sk.shortRole} · Maná: {sk.manaCost} · Enfriamiento: {sk.cooldown}s · Alcance: {sk.range}m
                    </p>
                    <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{sk.description}</p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={cd > 0.05}
                  onClick={() => {
                    setActivePanel('none');
                    onCastSkill(sk.id);
                  }}
                  className="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-slate-950 font-semibold text-xs whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {cd > 0.05 ? `${cd.toFixed(1)}s` : 'Lanzar'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
