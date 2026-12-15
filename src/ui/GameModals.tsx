import React from 'react';
import { Activity, BatteryCharging, Cpu, Download, RotateCcw, Save, Sliders, Volume2, VolumeX, X } from 'lucide-react';
import { authService } from '../authentication/authProvider';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { buildUnrealDataTables } from '../data/unrealDataExport';
import { persistenceService } from '../database/persistenceService';
import { AudioChannelVolumes, GraphicsQuality, useGameStore } from '../game/gameStore';
import { multiplayerClient } from '../multiplayer/multiplayerClient';
import { GRAPHICS_PROFILES } from '../performance/mobilePerformanceEngine';

export const PauseAndSettingsModal: React.FC = () => {
  const screen = useGameStore((s) => s.screen);
  const activePanel = useGameStore((s) => s.activePanel);
  const currentZone = useGameStore((s) => s.currentZone);
  const graphicsQuality = useGameStore((s) => s.graphicsQuality);
  const manualQualityOverride = useGameStore((s) => s.manualQualityOverride);
  const dynamicResolutionEnabled = useGameStore((s) => s.dynamicResolutionEnabled);
  const batterySaverMode = useGameStore((s) => s.batterySaverMode);
  const showPerfMonitor = useGameStore((s) => s.showPerfMonitor);
  const deviceCapabilities = useGameStore((s) => s.deviceCapabilities);
  const touchControlsEnabled = useGameStore((s) => s.touchControlsEnabled);
  const cameraMinZoom = useGameStore((s) => s.cameraMinZoom);
  const cameraMaxZoom = useGameStore((s) => s.cameraMaxZoom);
  const touchRotateEnabled = useGameStore((s) => s.touchRotateEnabled);
  const muted = useGameStore((s) => s.muted);
  const audioVolumes = useGameStore((s) => s.audioVolumes);
  const cameraShakeIntensity = useGameStore((s) => s.cameraShakeIntensity);

  const setScreen = useGameStore((s) => s.setScreen);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const setGraphicsQuality = useGameStore((s) => s.setGraphicsQuality);
  const resetAutoGraphicsQuality = useGameStore((s) => s.resetAutoGraphicsQuality);
  const setDynamicResolutionEnabled = useGameStore((s) => s.setDynamicResolutionEnabled);
  const setBatterySaverMode = useGameStore((s) => s.setBatterySaverMode);
  const setShowPerfMonitor = useGameStore((s) => s.setShowPerfMonitor);
  const setTouchControlsEnabled = useGameStore((s) => s.setTouchControlsEnabled);
  const setCameraZoomLimits = useGameStore((s) => s.setCameraZoomLimits);
  const setTouchRotateEnabled = useGameStore((s) => s.setTouchRotateEnabled);
  const toggleMute = useGameStore((s) => s.toggleMute);
  const setAudioVolume = useGameStore((s) => s.setAudioVolume);
  const setCameraShakeIntensity = useGameStore((s) => s.setCameraShakeIntensity);
  const resetCamera = useGameStore((s) => s.resetCamera);
  const saveProgress = useGameStore((s) => s.saveProgress);

  const isOpen = screen === 'paused' || activePanel === 'settings';
  if (!isOpen) return null;

  const mpStatus = multiplayerClient.getStatus(currentZone);
  const activeProfile = GRAPHICS_PROFILES[graphicsQuality];
  const close = () => {
    if (screen === 'paused') setScreen('playing');
    if (activePanel === 'settings') setActivePanel('none');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-4 pointer-events-auto">
      <div
        role="dialog"
        aria-label="Menú y Configuración"
        className="valdris-panel w-full max-w-md max-h-[92vh] overflow-y-auto rounded-lg"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-amber-500/25 sticky top-0 bg-[#0d121d] z-10">
          <h2 className="font-display text-lg font-bold text-amber-200">
            {screen === 'paused' ? 'Juego en Pausa' : 'Configuración y Rendimiento'}
          </h2>
          <button
            type="button"
            onClick={close}
            aria-label="Cerrar menú"
            className="p-1.5 rounded hover:bg-slate-800 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5">
          {/* Auto-Detected Device Hardware Profile */}
          <div className="rounded border border-amber-500/25 bg-[#090d16] px-3 py-2 text-[11px] space-y-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-semibold text-amber-200">
                <Cpu className="w-3.5 h-3.5 text-amber-400" />
                <span>Detectado: {deviceCapabilities.tierLabel}</span>
              </div>
              {manualQualityOverride && (
                <button
                  type="button"
                  onClick={resetAutoGraphicsQuality}
                  className="text-[10px] text-sky-300 hover:text-sky-200 underline cursor-pointer"
                >
                  Restaurar Auto
                </button>
              )}
            </div>
            <div className="text-[10px] text-slate-400 flex flex-wrap gap-x-2.5 gap-y-0.5">
              <span>WebGL {deviceCapabilities.webglVersion || 'N/A'}</span>
              <span>
                RAM:{' '}
                {deviceCapabilities.deviceMemoryGb !== null
                  ? `${deviceCapabilities.deviceMemoryGb} GB`
                  : 'No expuesta'}
              </span>
              <span>DPR: {deviceCapabilities.nativeDpr.toFixed(1)}x</span>
              <span>
                Texturas:{' '}
                {[
                  deviceCapabilities.compressedTextures.astc && 'ASTC',
                  deviceCapabilities.compressedTextures.etc2 && 'ETC2',
                  deviceCapabilities.compressedTextures.s3tc && 'S3TC',
                  deviceCapabilities.compressedTextures.webp && 'WebP',
                ]
                  .filter(Boolean)
                  .join('/') || 'Estándar'}
              </span>
            </div>
          </div>

          {/* 4 Adaptive Graphics Quality Profiles */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-amber-400" />
                Perfil Gráfico 3D ({activeProfile.label})
              </span>
              <span className="text-[10px] text-slate-400">
                {manualQualityOverride ? 'Manual' : 'Automático'}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {(['low', 'medium', 'high', 'ultra'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setGraphicsQuality(q, true)}
                  className={`py-2 rounded text-[11px] font-semibold cursor-pointer ${
                    graphicsQuality === q
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-[#0e1420] text-slate-300 border border-slate-700 hover:border-slate-500'
                  }`}
                >
                  {GRAPHICS_PROFILES[q].shortLabel}
                </button>
              ))}
            </div>
            <div className="mt-1 text-[10px] text-slate-400">
              {activeProfile.subtitle} · Sombras:{' '}
              {activeProfile.shadowsEnabled ? `${activeProfile.shadowMapSize}px` : 'Contacto'} ·
              Luces dinámicas: {activeProfile.maxTorchLights}
            </div>
          </div>

          {/* Mobile & Performance Optimization Toggles */}
          <div className="space-y-2.5 pt-1 border-t border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-slate-200">
                  Resolución Dinámica (DRS)
                </div>
                <div className="text-[10px] text-slate-400">
                  Ajusta la escala 3D automáticamente para evitar caídas de FPS
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDynamicResolutionEnabled(!dynamicResolutionEnabled)}
                aria-label="Alternar resolución dinámica"
                className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer shrink-0 ${
                  dynamicResolutionEnabled
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#0e1420] text-slate-300 border border-slate-700'
                }`}
              >
                {dynamicResolutionEnabled ? 'Activa' : 'Fija'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-slate-200 flex items-center gap-1">
                  <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Ahorro de Batería (30 FPS)</span>
                </div>
                <div className="text-[10px] text-slate-400">
                  Reduce calor y consumo en sesiones largas en Android
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBatterySaverMode(!batterySaverMode)}
                aria-label="Alternar ahorro de batería"
                className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer shrink-0 ${
                  batterySaverMode
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-[#0e1420] text-slate-300 border border-slate-700'
                }`}
              >
                {batterySaverMode ? '30 FPS' : 'Normal'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-slate-200 flex items-center gap-1">
                  <Activity className="w-3.5 h-3.5 text-sky-400" />
                  <span>Monitor de Rendimiento</span>
                </div>
                <div className="text-[10px] text-slate-400">
                  Muestra FPS reales, draw calls, triángulos y resolución
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPerfMonitor(!showPerfMonitor)}
                aria-label="Alternar monitor de rendimiento"
                className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer shrink-0 ${
                  showPerfMonitor
                    ? 'bg-sky-600 text-white'
                    : 'bg-[#0e1420] text-slate-300 border border-slate-700'
                }`}
              >
                {showPerfMonitor ? 'Visible' : 'Oculto'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-slate-200">
                  Controles Táctiles (Android)
                </div>
                <div className="text-[10px] text-slate-400">
                  Joystick virtual, ataque, habilidades y pellizco para zoom
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTouchControlsEnabled(!touchControlsEnabled)}
                aria-label="Alternar controles táctiles"
                className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer shrink-0 ${
                  touchControlsEnabled
                    ? 'bg-sky-600 text-white'
                    : 'bg-[#0e1420] text-slate-300 border border-slate-700'
                }`}
              >
                {touchControlsEnabled ? 'Activados' : 'Desactivados'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-slate-200">
                  Rotación Táctil (2 dedos)
                </div>
                <div className="text-[10px] text-slate-400">
                  Permite girar la cámara isométrica con gesto de dos dedos
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTouchRotateEnabled(!touchRotateEnabled)}
                aria-label="Alternar rotación táctil de cámara"
                className={`px-3 py-1.5 rounded text-xs font-semibold cursor-pointer shrink-0 ${
                  touchRotateEnabled
                    ? 'bg-sky-600 text-white'
                    : 'bg-[#0e1420] text-slate-300 border border-slate-700'
                }`}
              >
                {touchRotateEnabled ? 'Activa' : 'Fija'}
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-200">
                  Rango de Zoom ({cameraMinZoom.toFixed(2)}x – {cameraMaxZoom.toFixed(2)}x)
                </span>
                <button
                  type="button"
                  onClick={resetCamera}
                  className="text-[10px] text-amber-300 hover:text-amber-200 flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Restablecer cámara
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { label: 'Estándar', min: 0.55, max: 1.95 },
                  { label: 'Detalle', min: 0.7, max: 2.3 },
                  { label: 'Panorámico', min: 0.45, max: 1.85 },
                ].map((preset) => {
                  const active =
                    Math.abs(cameraMinZoom - preset.min) < 0.02 &&
                    Math.abs(cameraMaxZoom - preset.max) < 0.02;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setCameraZoomLimits(preset.min, preset.max)}
                      className={`py-1.5 rounded text-[11px] font-semibold cursor-pointer ${
                        active
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-[#0e1420] text-slate-300 border border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Audio 3D Channels & Camera Shake */}
          <div className="space-y-2.5 pt-2 border-t border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                {muted ? (
                  <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                )}
                <span>Audio Espacial 3D y Cámara</span>
              </span>
              <button
                type="button"
                onClick={toggleMute}
                aria-label="Alternar silencio general"
                className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                  muted
                    ? 'bg-rose-600 text-white'
                    : 'bg-emerald-600 text-white'
                }`}
              >
                {muted ? 'Silenciado' : 'Activo'}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              {(
                [
                  { key: 'master', label: 'Volumen General' },
                  { key: 'sfx', label: 'Efectos de Combate (SFX)' },
                  { key: 'creatures', label: 'Voces de Criaturas' },
                  { key: 'ambient', label: 'Ambiente de Zona' },
                  { key: 'music', label: 'Música / Fanfarrias' },
                  { key: 'ui', label: 'Interfaz y Notificaciones' },
                ] as Array<{ key: keyof AudioChannelVolumes; label: string }>
              ).map(({ key, label }) => {
                const pct = Math.round((audioVolumes[key] ?? 0) * 100);
                return (
                  <label key={key} className="flex items-center justify-between gap-3 text-[11px]">
                    <span className="text-slate-300 w-40 shrink-0">{label}</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={pct}
                      onChange={(e) => setAudioVolume(key, Number(e.target.value) / 100)}
                      className="w-full accent-amber-400 cursor-pointer"
                    />
                    <span className="font-mono-num text-[10px] text-amber-200 w-9 text-right">
                      {pct}%
                    </span>
                  </label>
                );
              })}

              <label className="flex items-center justify-between gap-3 text-[11px] pt-1">
                <span className="text-slate-300 w-40 shrink-0">Sacudida de Cámara</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(cameraShakeIntensity * 100)}
                  onChange={(e) => setCameraShakeIntensity(Number(e.target.value) / 100)}
                  className="w-full accent-sky-400 cursor-pointer"
                />
                <span className="font-mono-num text-[10px] text-sky-200 w-9 text-right">
                  {Math.round(cameraShakeIntensity * 100)}%
                </span>
              </label>
            </div>
          </div>

          {/* Honest Architecture, Live Server & Unreal Engine 5.9 Export */}
          <div className="rounded border border-slate-700/70 bg-[#090d16] p-2.5 space-y-1.5 text-[10.5px] text-slate-300">
            <div className="font-semibold text-amber-200">Estado de Servicios y Migración Unreal 5.9</div>
            <div>
              Red: {mpStatus.serverLabel} ({mpStatus.zoneShard})
            </div>
            <div>
              Cuenta: {authService.getModeLabel()} · Guardado: {persistenceService.backendName}
            </div>
            <div className="text-slate-400">{mpStatus.note}</div>
            <button
              type="button"
              onClick={() => {
                const bundle = buildUnrealDataTables();
                const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'aetherion_ue59_datatables.json';
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(url);
                useGameStore.getState().pushToast('DataTables JSON para Unreal Engine 5.9 exportadas.', 'gold');
              }}
              className="mt-1 w-full py-1.5 px-2.5 rounded border border-sky-500/45 bg-[#0e1829] hover:bg-[#15243d] text-sky-200 font-semibold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar DataTables JSON (Unreal Engine 5.9)</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <PWAInstallButton compact />
          </div>

          {/* Actions */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => saveProgress(false)}
              className="flex items-center justify-center gap-1.5 py-2.5 rounded border border-amber-500/45 bg-[#121928] hover:bg-[#1a2438] text-amber-200 font-semibold text-xs cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Guardar Progreso</span>
            </button>
            <button
              type="button"
              onClick={close}
              className="py-2.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xs cursor-pointer"
            >
              Reanudar
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              saveProgress(true);
              setScreen('title');
            }}
            className="w-full py-2 rounded border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-medium cursor-pointer"
          >
            Guardar y Volver al Título
          </button>
        </div>
      </div>
    </div>
  );
};

export const DefeatModal: React.FC = () => {
  const screen = useGameStore((s) => s.screen);
  const name = useGameStore((s) => s.name);
  const level = useGameStore((s) => s.level);
  const killsCount = useGameStore((s) => s.killsCount);
  const gold = useGameStore((s) => s.gold);
  const respawnInCity = useGameStore((s) => s.respawnInCity);

  if (screen !== 'gameover') return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 pointer-events-auto">
      <div
        role="dialog"
        aria-label="Derrota en combate"
        className="valdris-panel w-full max-w-md rounded-lg p-6 text-center space-y-4"
      >
        <h2 className="font-display text-2xl font-bold text-rose-400">Has Caído en Combate</h2>
        <p className="text-xs text-slate-300 leading-relaxed">
          {name}, las fuerzas de la Pradera de los Caídos te han superado. Tu espíritu puede regresar al Bastión de Valdris sin perder tu equipo.
        </p>

        <div className="grid grid-cols-3 gap-2">
          <div className="rounded bg-[#0a0f18] p-2.5">
            <div className="text-[10px] text-slate-400">Nivel</div>
            <div className="font-mono-num text-base font-bold text-amber-300">{level}</div>
          </div>
          <div className="rounded bg-[#0a0f18] p-2.5">
            <div className="text-[10px] text-slate-400">Derrotados</div>
            <div className="font-mono-num text-base font-bold text-white">{killsCount}</div>
          </div>
          <div className="rounded bg-[#0a0f18] p-2.5">
            <div className="text-[10px] text-slate-400">Oro</div>
            <div className="font-mono-num text-base font-bold text-amber-300">{gold}</div>
          </div>
        </div>

        <button
          type="button"
          data-start="true"
          onClick={respawnInCity}
          className="w-full py-3 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Revivir en Bastión de Valdris</span>
        </button>
      </div>
    </div>
  );
};
