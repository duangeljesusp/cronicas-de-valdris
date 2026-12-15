import React from 'react';
import { AetherionCrestLogo } from '../components/GameSvgIcons';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useGameStore } from '../game/gameStore';

export const TitleScreen: React.FC = () => {
  const hasSavedCharacter = useGameStore((s) => s.hasSavedCharacter);
  const setScreen = useGameStore((s) => s.setScreen);
  const loadSavedCharacter = useGameStore((s) => s.loadSavedCharacter);

  const handlePrimaryStart = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    if (hasSavedCharacter) {
      loadSavedCharacter();
    } else {
      setScreen('character_creation');
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between p-6 sm:p-10 pointer-events-none bg-gradient-to-r from-[#090d16]/90 via-[#090d16]/45 to-transparent">
      {/* Top Bar: quiet PWA install button if available */}
      <div className="flex items-center justify-end pointer-events-auto">
        <PWAInstallButton />
      </div>

      {/* Left-third negative-space anchor leaving the live 3D Bastión de Valdris visible on the right */}
      <div className="max-w-md pointer-events-auto">
        <div className="flex items-center gap-3.5 mb-3">
          <AetherionCrestLogo className="w-16 h-16 shrink-0" />
          <div>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-wider text-[#f3e3c3] hud-text-shadow leading-none">
              AETHERION
            </h1>
            <p className="font-display text-sm sm:text-base tracking-[0.22em] text-amber-400/90 mt-1">
              CRÓNICAS DE VALDRIS
            </p>
          </div>
        </div>

        <p className="text-sm text-slate-300 leading-relaxed mb-7 max-w-sm hud-text-shadow">
          Explora el Bastión de Valdris y enfréntate a las criaturas de la Pradera de los Caídos en un mundo 3D medieval oscuro.
        </p>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={handlePrimaryStart}
            className="px-7 py-3.5 rounded valdris-btn-gold font-display font-bold text-sm tracking-wider whitespace-nowrap shrink-0 cursor-pointer"
          >
            {hasSavedCharacter ? 'Continuar Aventura' : 'Crear Personaje'}
          </button>

          {hasSavedCharacter && (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                setScreen('character_creation');
              }}
              className="px-5 py-3.5 rounded border border-amber-500/45 bg-[#101624]/92 hover:bg-[#192235] text-amber-100 font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Nuevo Personaje
            </button>
          )}
        </div>

        <p className="mt-4 text-xs text-slate-400">
          Modo Local (Offline) · Guardado en navegador · Preparado para Firebase y servidor multijugador
        </p>
      </div>

      {/* Bottom flat single-line control hint */}
      <div className="text-xs text-slate-300/85 hud-text-shadow">
        Clic Mover/Atacar · 1–4 Habilidades · F Auto-Combate · R Montura · B Mapa del Reino · I Inventario
      </div>
    </div>
  );
};
