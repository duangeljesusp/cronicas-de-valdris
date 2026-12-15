import React, { useEffect, useState } from 'react';
import { Activity, X } from 'lucide-react';
import { useGameStore } from '../game/gameStore';
import { LivePerformanceMetrics, perfMetricsBus } from '../performance/mobilePerformanceEngine';

/**
 * Toggleable Real-Time Performance Diagnostic Monitor.
 * OFF by default (activated manually in Ajustes) so gameplay HUD remains clean.
 * Displays strictly measured browser/WebGL data — never fabricates unavailable memory or temperature.
 */
export const PerformanceMonitorOverlay: React.FC = () => {
  const showPerfMonitor = useGameStore((s) => s.showPerfMonitor);
  const setShowPerfMonitor = useGameStore((s) => s.setShowPerfMonitor);
  const [metrics, setMetrics] = useState<LivePerformanceMetrics | null>(() =>
    perfMetricsBus.getLatest(),
  );

  useEffect(() => {
    if (!showPerfMonitor) return;
    return perfMetricsBus.subscribe((snap) => setMetrics(snap));
  }, [showPerfMonitor]);

  if (!showPerfMonitor || !metrics) return null;

  const fpsColor =
    metrics.fps >= metrics.targetFps * 0.88
      ? 'text-emerald-400'
      : metrics.fps >= metrics.targetFps * 0.65
        ? 'text-amber-300'
        : 'text-rose-400';

  return (
    <aside
      aria-label="Monitor de Rendimiento"
      data-testid="perf-monitor-overlay"
      className="fixed left-3 top-[108px] sm:top-[116px] z-30 w-[238px] rounded border border-amber-500/35 bg-[#090d16]/92 px-2.5 py-2 text-[10px] leading-tight text-slate-200 shadow-xl pointer-events-auto select-none"
    >
      <div className="flex items-center justify-between border-b border-slate-700/70 pb-1 mb-1.5">
        <div className="flex items-center gap-1.5 font-semibold text-amber-200">
          <Activity className="w-3.5 h-3.5 text-amber-400" />
          <span>Diagnóstico 3D</span>
        </div>
        <button
          type="button"
          onClick={() => setShowPerfMonitor(false)}
          aria-label="Ocultar monitor de rendimiento"
          className="p-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
        >
          <X className="w-3 h-3" />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-x-2 gap-y-1 font-mono-num">
        <div>
          <span className="text-slate-400">FPS: </span>
          <span className={`font-bold ${fpsColor}`}>{Math.max(0, metrics.fps)}</span>
          <span className="text-slate-500">
            {' '}
            (avg {metrics.avgFps !== null ? Math.max(0, metrics.avgFps) : 'Calc.'})
          </span>
        </div>
        <div>
          <span className="text-slate-400">Frame: </span>
          <span className="text-slate-100">{metrics.frameTimeMs} ms</span>
        </div>

        <div className="col-span-2">
          <span className="text-slate-400">Render: </span>
          <span className="text-sky-300">
            {metrics.renderWidth}×{metrics.renderHeight}
          </span>
          <span className="text-slate-400">
            {' '}
            · DPR {metrics.effectiveDpr} · DRS {Math.round(metrics.renderScale * 100)}%
          </span>
        </div>

        <div>
          <span className="text-slate-400">Draws: </span>
          <span className="text-amber-200 font-semibold">{metrics.drawCalls}</span>
        </div>
        <div>
          <span className="text-slate-400">Tris: </span>
          <span className="text-amber-200 font-semibold">
            {(metrics.triangles / 1000).toFixed(1)}k
          </span>
        </div>

        <div>
          <span className="text-slate-400">Entidades: </span>
          <span>
            {metrics.visibleMonsters}/{metrics.totalMonsters}m · {metrics.visibleNpcs}n
          </span>
        </div>
        <div>
          <span className="text-slate-400">GLB Mobs: </span>
          <span>{metrics.loadedMonsterGlbs}</span>
        </div>

        <div>
          <span className="text-slate-400">Luces: </span>
          <span>{metrics.activeLights}</span>
        </div>
        <div>
          <span className="text-slate-400">Partículas: </span>
          <span>{metrics.activeParticles}</span>
        </div>
        <div>
          <span className="text-slate-400">Anim: </span>
          <span>{Math.max(0, metrics.activeAnimations ?? 0)}</span>
        </div>
        <div>
          <span className="text-slate-400">Audio: </span>
          <span>{Math.max(0, metrics.simultaneousSounds ?? 0)}</span>
        </div>
      </div>

      <div className="mt-1.5 pt-1 border-t border-slate-700/70 space-y-0.5 text-[9.5px] text-slate-300">
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Perfil:</span>
          <span className="text-amber-200 font-semibold">
            {metrics.profileLabel} ({metrics.targetFps} FPS)
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Equipo:</span>
          <span className="truncate max-w-[140px]">{metrics.tierLabel}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Heap JS / RAM:</span>
          <span className="font-mono-num">
            {metrics.jsHeapMb !== null ? `${metrics.jsHeapMb} MB` : 'No disp.'}
            {' / '}
            {metrics.deviceMemoryGb !== null ? `${metrics.deviceMemoryGb} GB` : 'No disp.'}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Batería:</span>
          <span className="font-mono-num">
            {metrics.batteryLevel !== null
              ? `${metrics.batteryLevel}%${metrics.batteryCharging ? ' ⚡' : ''}`
              : 'No disponible'}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Térmica:</span>
          <span className="text-slate-400">{metrics.thermalLabel}</span>
        </div>
      </div>
    </aside>
  );
};
