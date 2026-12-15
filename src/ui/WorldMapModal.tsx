import React from 'react';
import { Compass, Flame, MapPin, Shield, Skull, Sparkles, X } from 'lucide-react';
import { useGameStore } from '../game/gameStore';
import {
  ALL_REGION_IDS,
  HIDDEN_CHESTS,
  POINTS_OF_INTEREST,
  RegionId,
  WORLD_LIMITS,
  WORLD_PORTALS,
  WORLD_ZONES,
} from '../maps/mapDefinitions';
import { WORLD_NPCS } from '../npc/npcDefinitions';

interface WorldMapModalProps {
  onTeleportPoint: (x: number, z: number, label: string) => void;
  onNavigateNpc: (npcId: string) => void;
}

const BOSS_WAYPOINTS = [
  {
    id: 'wp_catacomb_lord',
    name: 'Trono del Señor de las Catacumbas',
    subtitle: 'Jefe 3 Fases Nv. 8 · Catacumbas Olvidadas',
    x: -72,
    z: 162,
  },
  {
    id: 'wp_dragon',
    name: 'Nido del Dragón Ceniza Vaelgor',
    subtitle: 'Jefe Mundial Nv. 9 · Montañas de Hierro',
    x: 112,
    z: 18,
  },
  {
    id: 'wp_malakor',
    name: 'Cráter del Señor Abisal Malakor',
    subtitle: 'Jefe Mundial Nv. 10 · Tierras del Abismo',
    x: 78,
    z: 160,
  },
];

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  onTeleportPoint,
  onNavigateNpc,
}) => {
  const playerPos = useGameStore((s) => s.playerPos);
  const currentZone = useGameStore((s) => s.currentZone);
  const discoveredRegions = useGameStore((s) => s.discoveredRegions);
  const activeWorldEvent = useGameStore((s) => s.activeWorldEvent);
  const monsters = useGameStore((s) => s.minimapMonsters);
  const setActivePanel = useGameStore((s) => s.setActivePanel);

  const mapW = 420;
  const mapH = 366;

  const toMapX = (wx: number) =>
    ((wx - WORLD_LIMITS.minX) / (WORLD_LIMITS.maxX - WORLD_LIMITS.minX)) * mapW;
  const toMapY = (wz: number) =>
    ((wz - WORLD_LIMITS.minZ) / (WORLD_LIMITS.maxZ - WORLD_LIMITS.minZ)) * mapH;

  // Road & region connection paths across the 6 regions
  const regionLinks: [RegionId, RegionId][] = [
    ['valdris_city', 'whispering_forest'],
    ['valdris_city', 'iron_mountains'],
    ['valdris_city', 'ashen_desert'],
    ['whispering_forest', 'forgotten_catacombs'],
    ['whispering_forest', 'abyssal_lands'],
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-3 sm:p-6 pointer-events-auto">
      <div
        role="dialog"
        aria-label="Mapa del Reino de Valdris"
        className="valdris-panel-ornate w-full max-w-5xl max-h-[92vh] rounded-lg flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-amber-500/30">
          <div className="flex items-center gap-2.5">
            <Compass className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-amber-200 leading-tight">
                Mapa del Reino de Valdris — 6 Regiones
              </h2>
              <p className="text-[11px] text-slate-400">
                Regiones descubiertas: {discoveredRegions.length}/6 · Haz clic en cualquier región, jefe o evento para viajar.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActivePanel('none')}
            aria-label="Cerrar mapa"
            className="p-1.5 rounded hover:bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 p-4 overflow-y-auto valdris-scroll">
          {/* Interactive 6-Region Continent Map */}
          <div className="md:col-span-7 flex flex-col items-center">
            <div className="w-full rounded-md border border-amber-500/35 bg-[#090e16] p-2">
              <svg
                viewBox={`0 0 ${mapW} ${mapH}`}
                className="w-full h-auto max-h-[390px] rounded block"
                aria-label="Mapa interactivo de las 6 regiones de Valdris"
              >
                <rect x="0" y="0" width={mapW} height={mapH} fill="#0b1019" />

                {/* Inter-region road/portal connectors */}
                {regionLinks.map(([a, b]) => {
                  const za = WORLD_ZONES[a];
                  const zb = WORLD_ZONES[b];
                  return (
                    <line
                      key={`${a}_${b}`}
                      x1={toMapX(za.center.x)}
                      y1={toMapY(za.center.z)}
                      x2={toMapX(zb.center.x)}
                      y2={toMapY(zb.center.z)}
                      stroke="#64748b"
                      strokeWidth="2.5"
                      strokeDasharray="5 4"
                      opacity="0.55"
                    />
                  );
                })}

                {/* All 6 Region Territories (clickable to travel!) */}
                {ALL_REGION_IDS.map((rid) => {
                  const z = WORLD_ZONES[rid];
                  const discovered = discoveredRegions.includes(rid);
                  const isHere = currentZone === rid;
                  const rx = toMapX(z.bounds.minX);
                  const ry = toMapY(z.bounds.minZ);
                  const rw = toMapX(z.bounds.maxX) - rx;
                  const rh = toMapY(z.bounds.maxZ) - ry;
                  return (
                    <g
                      key={rid}
                      onClick={() => {
                        setActivePanel('none');
                        onTeleportPoint(
                          z.waypoint.x,
                          z.waypoint.z,
                          `Teletransportado a: ${z.name} (${z.levelRange})`,
                        );
                      }}
                      style={{ cursor: 'pointer' }}
                    >
                      <rect
                        x={rx + 2}
                        y={ry + 2}
                        width={Math.max(10, rw - 4)}
                        height={Math.max(10, rh - 4)}
                        rx="6"
                        fill={z.mapColor}
                        fillOpacity={discovered ? 0.92 : 0.45}
                        stroke={isHere ? '#fbbf24' : z.mapBorderColor}
                        strokeWidth={isHere ? '2.4' : '1.4'}
                      />
                      {!discovered && (
                        <rect
                          x={rx + 2}
                          y={ry + 2}
                          width={Math.max(10, rw - 4)}
                          height={Math.max(10, rh - 4)}
                          rx="6"
                          fill="#05080f"
                          fillOpacity="0.46"
                        />
                      )}
                      <text
                        x={rid === 'whispering_forest' ? rx + rw - 8 : rx + rw / 2}
                        y={ry + 16}
                        textAnchor={rid === 'whispering_forest' ? 'end' : 'middle'}
                        fill={discovered ? '#f8fafc' : '#94a3b8'}
                        stroke="#090e16"
                        strokeWidth="3"
                        paintOrder="stroke"
                        fontSize="10"
                        fontWeight="700"
                      >
                        {z.shortName.toUpperCase()}
                      </text>
                      <text
                        x={rid === 'whispering_forest' ? rx + rw - 8 : rx + rw / 2}
                        y={ry + 27}
                        textAnchor={rid === 'whispering_forest' ? 'end' : 'middle'}
                        fill={discovered ? '#fde68a' : '#64748b'}
                        stroke="#090e16"
                        strokeWidth="2.5"
                        paintOrder="stroke"
                        fontSize="8.5"
                      >
                        {z.levelRange} {!discovered ? '· Sin explorar' : ''}
                      </text>
                    </g>
                  );
                })}

                {/* Whispering Forest River visual detail */}
                <path
                  d={`M ${toMapX(-44)} ${toMapY(62)} Q ${toMapX(0)} ${toMapY(66)} ${toMapX(44)} ${toMapY(62)}`}
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="3.5"
                  opacity="0.7"
                />

                {/* Hidden Treasure Chests */}
                {HIDDEN_CHESTS.map((ch) => (
                  <rect
                    key={ch.id}
                    x={toMapX(ch.x) - 3}
                    y={toMapY(ch.z) - 3}
                    width="6"
                    height="6"
                    fill="#fbbf24"
                    stroke="#78350f"
                    strokeWidth="1"
                  />
                ))}

                {/* Portals */}
                {WORLD_PORTALS.map((p) => (
                  <circle
                    key={p.id}
                    cx={toMapX(p.position.x)}
                    cy={toMapY(p.position.z)}
                    r="3.8"
                    fill="#0284c7"
                    stroke="#bae6fd"
                    strokeWidth="1.2"
                  />
                ))}

                {/* POIs (subtle landmarks) */}
                {POINTS_OF_INTEREST.map((poi) => (
                  <circle
                    key={poi.id}
                    cx={toMapX(poi.x)}
                    cy={toMapY(poi.z)}
                    r="2.2"
                    fill="#e2e8f0"
                    opacity="0.55"
                  />
                ))}

                {/* Active Dynamic World Event Beacon */}
                {activeWorldEvent && (
                  <g
                    onClick={() => {
                      setActivePanel('none');
                      onTeleportPoint(
                        activeWorldEvent.x,
                        activeWorldEvent.z - 6,
                        `Viajando al evento: ${activeWorldEvent.title}`,
                      );
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    <circle
                      cx={toMapX(activeWorldEvent.x)}
                      cy={toMapY(activeWorldEvent.z)}
                      r="11"
                      fill="#f59e0b"
                      fillOpacity="0.25"
                      stroke="#fbbf24"
                      strokeWidth="1.8"
                    />
                    <circle
                      cx={toMapX(activeWorldEvent.x)}
                      cy={toMapY(activeWorldEvent.z)}
                      r="4"
                      fill="#fbbf24"
                    />
                  </g>
                )}

                {/* Living Monsters & 3 Bosses */}
                {monsters
                  .filter((m) => m.alive)
                  .map((m) =>
                    m.isBoss || m.type === 'abyssal_lord' || m.type === 'dragon' || m.type === 'catacomb_lord' ? (
                      <polygon
                        key={m.id}
                        points={`${toMapX(m.x)},${toMapY(m.z) - 6.5} ${toMapX(m.x) + 6.5},${toMapY(m.z)} ${toMapX(m.x)},${toMapY(m.z) + 6.5} ${toMapX(m.x) - 6.5},${toMapY(m.z)}`}
                        fill={
                          m.type === 'dragon'
                            ? '#ea580c'
                            : m.type === 'catacomb_lord'
                              ? '#9333ea'
                              : '#dc2626'
                        }
                        stroke="#fde047"
                        strokeWidth="1.4"
                      />
                    ) : (
                      <circle
                        key={m.id}
                        cx={toMapX(m.x)}
                        cy={toMapY(m.z)}
                        r={m.tier === 'champion' ? '3.4' : m.tier === 'elite' ? '2.8' : '2.2'}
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

                {/* Player Marker */}
                <circle
                  cx={toMapX(playerPos.x)}
                  cy={toMapY(playerPos.z)}
                  r="5.5"
                  fill="#ffffff"
                  stroke="#38bdf8"
                  strokeWidth="2.2"
                />
              </svg>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-center gap-3.5 text-[11px] text-slate-300">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-white border border-sky-400" />
                Tú
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-400" />
                Portales / Élites
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-amber-400 border border-amber-900" />
                Cofres Ocultos
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
                Enemigos
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rotate-45 bg-red-600 border border-yellow-300" />
                Jefes (3 Fases)
              </span>
            </div>
          </div>

          {/* Right: 6 Regions Fast Travel, Bosses, Active World Event & NPCs */}
          <div className="md:col-span-5 flex flex-col gap-3.5">
            {activeWorldEvent && (
              <div className="rounded border border-amber-400/60 bg-amber-950/35 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-xs font-bold text-amber-200 flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    EVENTO ACTIVO
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setActivePanel('none');
                      onTeleportPoint(
                        activeWorldEvent.x,
                        activeWorldEvent.z - 6,
                        `Viajando al evento: ${activeWorldEvent.title}`,
                      );
                    }}
                    className="px-2 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[10px] cursor-pointer"
                  >
                    Ir al Evento
                  </button>
                </div>
                <div className="text-xs font-semibold text-white mt-1">{activeWorldEvent.title}</div>
                <p className="text-[11px] text-amber-100/80 mt-0.5">
                  {WORLD_ZONES[activeWorldEvent.regionId].name} · {activeWorldEvent.defeated}/{activeWorldEvent.required} derrotados ({activeWorldEvent.remainingSec}s)
                </p>
              </div>
            )}

            <div>
              <h3 className="font-display text-xs font-bold text-amber-300 tracking-wider mb-1.5 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                LAS 6 REGIONES DEL MUNDO
              </h3>
              <div className="space-y-1.5">
                {ALL_REGION_IDS.map((rid) => {
                  const z = WORLD_ZONES[rid];
                  const discovered = discoveredRegions.includes(rid);
                  const isCurrent = currentZone === rid;
                  return (
                    <button
                      key={rid}
                      type="button"
                      onClick={() => {
                        setActivePanel('none');
                        onTeleportPoint(
                          z.waypoint.x,
                          z.waypoint.z,
                          `Teletransportado a: ${z.name} (${z.levelRange})`,
                        );
                      }}
                      className={`w-full text-left rounded p-2 border transition-colors cursor-pointer ${
                        isCurrent
                          ? 'border-amber-400/75 bg-amber-950/35'
                          : z.safeZone
                            ? 'border-amber-500/35 bg-amber-950/20 hover:bg-amber-950/35'
                            : 'border-slate-700/75 bg-[#0c121e] hover:border-sky-400/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-xs font-bold text-slate-100 flex items-center gap-1.5 truncate">
                          {z.safeZone ? (
                            <Shield className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          ) : (
                            <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                          )}
                          {z.name}
                        </span>
                        <span className="text-[10px] font-mono-num text-amber-300 shrink-0">
                          {z.levelRange} · {discovered ? 'Viajar' : 'Explorar'}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-0.5 truncate">{z.subtitle}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <h3 className="font-display text-xs font-bold text-rose-300 tracking-wider mb-1.5 flex items-center gap-1.5">
                <Skull className="w-3.5 h-3.5 text-rose-400" />
                JEFES DE 3 FASES
              </h3>
              <div className="space-y-1.5">
                {BOSS_WAYPOINTS.map((wp) => (
                  <button
                    key={wp.id}
                    type="button"
                    onClick={() => {
                      setActivePanel('none');
                      onTeleportPoint(wp.x, wp.z, `Teletransportado a: ${wp.name}`);
                    }}
                    className="w-full text-left rounded p-2 border border-rose-600/50 bg-rose-950/30 hover:bg-rose-950/50 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-xs font-bold text-rose-100 truncate">
                        {wp.name}
                      </span>
                      <span className="text-[10px] font-semibold text-amber-300 shrink-0">
                        Desafiar
                      </span>
                    </div>
                    <p className="text-[10px] text-rose-200/75 mt-0.5">{wp.subtitle}</p>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h3 className="font-display text-xs font-bold text-amber-300 tracking-wider mb-1.5">
                HABITANTES DE VALDRIS
              </h3>
              <div className="grid grid-cols-2 gap-1.5">
                {WORLD_NPCS.map((npc) => (
                  <button
                    key={npc.id}
                    type="button"
                    onClick={() => {
                      setActivePanel('none');
                      onNavigateNpc(npc.id);
                    }}
                    className="valdris-slot rounded px-2 py-1.5 text-left flex items-center justify-between gap-1 cursor-pointer"
                  >
                    <span className="text-[11px] font-semibold text-amber-100 truncate">
                      {npc.name}
                    </span>
                    <span className="text-[10px] text-sky-300 font-medium shrink-0">Ir</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
