import React from 'react';
import { useGameStore } from '../game/gameStore';
import {
  COLLECTIBLE_NODES,
  HIDDEN_CHESTS,
  RegionId,
  WeatherType,
  WORLD_PORTALS,
  WORLD_ZONES,
} from '../maps/mapDefinitions';
import { WORLD_NPCS } from '../npc/npcDefinitions';

interface MinimapProps {
  onQuickTravel: (zone: RegionId) => void;
  onOpenWorldMap: () => void;
}

const WEATHER_LABELS: Record<WeatherType, string> = {
  clear: 'Despejado',
  cloudy: 'Nublado',
  rain: 'Lluvia',
  fog: 'Niebla',
  storm: 'Tormenta',
  snow: 'Nieve',
  sandstorm: 'Arena',
};

function formatGameClock(hours: number): string {
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const Minimap: React.FC<MinimapProps> = ({ onQuickTravel, onOpenWorldMap }) => {
  const playerPos = useGameStore((s) => s.playerPos);
  const currentZone = useGameStore((s) => s.currentZone);
  const weather = useGameStore((s) => s.weather);
  const timeOfDayHours = useGameStore((s) => s.timeOfDayHours);
  const activeWorldEvent = useGameStore((s) => s.activeWorldEvent);
  const monsters = useGameStore((s) => s.minimapMonsters);

  const mapW = 148;
  const mapH = 128;
  // Local tactical radar radius (+/- 46m centered on player so the 280x242m world is readable!)
  const radarRange = 46;

  const toLocalX = (wx: number) => mapW / 2 + ((wx - playerPos.x) / (radarRange * 2)) * mapW;
  const toLocalY = (wz: number) => mapH / 2 + ((wz - playerPos.z) / (radarRange * 2)) * mapH;
  const inRadar = (wx: number, wz: number) =>
    Math.abs(wx - playerPos.x) <= radarRange && Math.abs(wz - playerPos.z) <= radarRange;

  const zoneMeta = WORLD_ZONES[currentZone];

  return (
    <div className="valdris-panel-ornate rounded-md p-2 pointer-events-auto w-[172px]">
      <div className="flex items-center justify-between mb-1 gap-1">
        <span className="font-display text-[11px] font-bold text-amber-200 truncate">
          {zoneMeta.shortName}
        </span>
        <span className="text-[9px] font-mono-num text-slate-300 shrink-0">
          {formatGameClock(timeOfDayHours)} · {WEATHER_LABELS[weather]}
        </span>
      </div>

      <button
        type="button"
        onClick={onOpenWorldMap}
        aria-label="Abrir Mapa del Reino"
        className="w-full block rounded overflow-hidden border border-amber-500/35 hover:border-amber-400/75 transition-colors cursor-pointer"
      >
        <svg
          viewBox={`0 0 ${mapW} ${mapH}`}
          className="w-full h-[122px] block"
          style={{ backgroundColor: zoneMeta.mapColor }}
          aria-hidden="true"
        >
          {/* Subtle tactical radar rings & cardinal compass lines */}
          <line x1={mapW / 2} y1="12" x2={mapW / 2} y2={mapH - 12} stroke="#cbd5e1" strokeOpacity="0.1" />
          <line x1="12" y1={mapH / 2} x2={mapW - 12} y2={mapH / 2} stroke="#cbd5e1" strokeOpacity="0.1" />
          <circle
            cx={mapW / 2}
            cy={mapH / 2}
            r="26"
            fill="none"
            stroke="#94a3b8"
            strokeOpacity="0.18"
            strokeDasharray="3 3"
          />
          <circle
            cx={mapW / 2}
            cy={mapH / 2}
            r="52"
            fill="none"
            stroke="#94a3b8"
            strokeOpacity="0.14"
          />
          <text x={mapW / 2} y="10" textAnchor="middle" fill="#fcd34d" fontSize="8" fontWeight="700" opacity="0.88">N</text>
          <text x={mapW / 2} y={mapH - 3} textAnchor="middle" fill="#cbd5e1" fontSize="7.5" fontWeight="600" opacity="0.62">S</text>
          <text x={mapW - 6} y={mapH / 2 + 2.5} textAnchor="middle" fill="#cbd5e1" fontSize="7.5" fontWeight="600" opacity="0.62">E</text>
          <text x="6" y={mapH / 2 + 2.5} textAnchor="middle" fill="#cbd5e1" fontSize="7.5" fontWeight="600" opacity="0.62">O</text>

          {/* Portals within local radar */}
          {WORLD_PORTALS.filter((p) => inRadar(p.position.x, p.position.z)).map((p) => (
            <circle
              key={p.id}
              cx={toLocalX(p.position.x)}
              cy={toLocalY(p.position.z)}
              r="3.4"
              fill="#38bdf8"
              stroke="#e0f2fe"
              strokeWidth="0.9"
            />
          ))}

          {/* Hidden Chests within local radar */}
          {HIDDEN_CHESTS.filter((ch) => inRadar(ch.x, ch.z)).map((ch) => (
            <rect
              key={ch.id}
              x={toLocalX(ch.x) - 2.4}
              y={toLocalY(ch.z) - 2.4}
              width="4.8"
              height="4.8"
              fill="#fbbf24"
              stroke="#78350f"
              strokeWidth="0.7"
            />
          ))}

          {/* Collectibles within local radar */}
          {COLLECTIBLE_NODES.filter((c) => inRadar(c.x, c.z)).map((c) => (
            <circle key={c.id} cx={toLocalX(c.x)} cy={toLocalY(c.z)} r="1.8" fill="#7dd3fc" />
          ))}

          {/* NPCs within local radar */}
          {WORLD_NPCS.filter((npc) => inRadar(npc.position.x, npc.position.z)).map((npc) => (
            <circle
              key={npc.id}
              cx={toLocalX(npc.position.x)}
              cy={toLocalY(npc.position.z)}
              r="2.6"
              fill="#fbbf24"
            />
          ))}

          {/* Active World Event Beacon */}
          {activeWorldEvent && inRadar(activeWorldEvent.x, activeWorldEvent.z) && (
            <circle
              cx={toLocalX(activeWorldEvent.x)}
              cy={toLocalY(activeWorldEvent.z)}
              r="7.5"
              fill="#f59e0b"
              fillOpacity="0.28"
              stroke="#fbbf24"
              strokeWidth="1.2"
            />
          )}

          {/* Living Monsters & Bosses within local radar */}
          {monsters
            .filter((m) => m.alive && inRadar(m.x, m.z))
            .map((m) =>
              m.isBoss || m.type === 'abyssal_lord' || m.type === 'dragon' || m.type === 'catacomb_lord' ? (
                <polygon
                  key={m.id}
                  points={`${toLocalX(m.x)},${toLocalY(m.z) - 5} ${toLocalX(m.x) + 5},${toLocalY(m.z)} ${toLocalX(m.x)},${toLocalY(m.z) + 5} ${toLocalX(m.x) - 5},${toLocalY(m.z)}`}
                  fill="#dc2626"
                  stroke="#fde047"
                  strokeWidth="1.1"
                />
              ) : (
                <circle
                  key={m.id}
                  cx={toLocalX(m.x)}
                  cy={toLocalY(m.z)}
                  r={m.tier === 'champion' ? '3.0' : m.tier === 'elite' ? '2.6' : '2.2'}
                  fill={
                    m.tier === 'champion'
                      ? '#f59e0b'
                      : m.tier === 'elite'
                        ? '#38bdf8'
                        : '#ef4444'
                  }
                />
              ),
            )}

          {/* Centered Player Marker */}
          <circle
            cx={mapW / 2}
            cy={mapH / 2}
            r="3.8"
            fill="#ffffff"
            stroke="#38bdf8"
            strokeWidth="1.6"
          />
        </svg>
      </button>

      <div className="mt-1.5 flex items-center justify-between gap-1">
        <span className="text-[10px] text-slate-400 font-mono-num">
          {Math.round(playerPos.x)}, {Math.round(playerPos.z)}
        </span>
        <button
          type="button"
          onClick={() =>
            onQuickTravel(currentZone === 'valdris_city' ? 'whispering_forest' : 'valdris_city')
          }
          className="text-[10px] font-semibold text-sky-300 hover:text-sky-200 underline underline-offset-2 whitespace-nowrap cursor-pointer"
        >
          {currentZone === 'valdris_city' ? 'Ir al Bosque' : 'Volver a Valdris'}
        </button>
      </div>
    </div>
  );
};
