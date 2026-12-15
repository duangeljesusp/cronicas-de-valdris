import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Crown, RotateCcw, Shield, Skull, Sparkles, Swords, X } from 'lucide-react';
import { useGameStore } from '../game/gameStore';
import { ITEM_CATALOG } from '../items/itemCatalog';
import { WORLD_ZONES } from '../maps/mapDefinitions';
import {
  INITIAL_MONSTER_SPAWNS,
  MONSTER_ARCHETYPES,
  MonsterBehaviorPolicy,
  MonsterTypeId,
} from '../monsters/monsterDefinitions';
import { buildMonsterRig, MonsterMeshRig } from '../monsters/monsterMeshBuilder';

const BEHAVIOR_DESCRIPTIONS: Record<MonsterBehaviorPolicy, { title: string; detail: string }> = {
  skirmisher_flank: {
    title: 'Hostigador de Flanco',
    detail: 'Rodea al jugador en manada, busca ángulos laterales y pide refuerzos si detecta aliados cerca.',
  },
  dash_charger: {
    title: 'Depredador de Embestida',
    detail: 'Acecha a media distancia y ejecuta embestidas veloces tras un breve aviso en el suelo.',
  },
  shielded_bruiser: {
    title: 'Luchador con Guardia',
    detail: 'Alterna ataques firmes con postura defensiva y teje trampas o frenos tácticos en combate.',
  },
  heavy_cleaver: {
    title: 'Bruto Demoledor',
    detail: 'Golpes lentos de gran arco capaces de empujar al héroe; entra en furia al perder salud.',
  },
  stone_juggernaut: {
    title: 'Coloso Acorazado',
    detail: 'Alta masa física y resistencia al retroceso; golpea el suelo generando ondas de choque.',
  },
  abyssal_caster: {
    title: 'Conjurador Abisal',
    detail: 'Mantiene distancia óptima, se reposiciona y lanza proyectiles arcanos de energía oscura.',
  },
  catacomb_boss: {
    title: 'Señor de Catacumbas (Jefe)',
    detail: 'Combate multifase con invocación de guardias no-muertos y oleadas arcanas en área.',
  },
  dragon_aerial: {
    title: 'Dragón Ancestral (Jefe)',
    detail: 'Desata aliento ígneo de largo alcance, barridos de cola y fases de furia dracónica.',
  },
  abyssal_boss: {
    title: 'Señor del Abismo (Jefe Mundial)',
    detail: 'Tres fases de combate, fisuras volcánicas, proyectiles demoníacos y ventanas de vulnerabilidad.',
  },
};

const SPECIES_LORE: Record<MonsterTypeId, string> = {
  goblin: 'Saqueadores astutos que acampan en los claros del Bosque de los Susurros, armados con dagas oxidadas y garrotes.',
  wolf: 'Cazadores veloces de pelaje sombrío que patrullan en jauría cerca de la guarida occidental del bosque.',
  spider: 'Arácnidos gigantes que acechan entre las ruinas cubiertas de musgo y tejen trampas pegajosas.',
  skeleton: 'Restos animados de antiguos centinelas de Valdris, juramentados a custodiar las catacumbas.',
  orc: 'Guerreros de las tierras altas y laderas férreas, temidos por su fuerza bruta y embestidas de hacha.',
  golem: 'Autómatas de granito y runas arcanas forjados para proteger los pasos de las Montañas de Hierro.',
  demon: 'Entidades ígneas surgidas de las grietas volcánicas del Abismo, canalizando llamas malditas.',
  catacomb_lord: 'El soberano espectral del Trono de Huesos, maestro de la nigromancia en las Catacumbas Olvidadas.',
  dragon: 'Bestia alada legendaria que anida en la cima helada y escarpada de las Montañas de Hierro.',
  abyssal_lord: 'Malakor, heraldo supremo de las Tierras del Abismo, cuya presencia enciende la ceniza y la lava.',
};

type PreviewStance = 'idle' | 'chase' | 'attack';

function createPreviewContactShadow(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 58);
  g.addColorStop(0, 'rgba(0,0,0,0.72)');
  g.addColorStop(0.65, 'rgba(0,0,0,0.28)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface CreatureStage3DProps {
  species: MonsterTypeId;
  stance: PreviewStance;
  yawOffset: number;
  onDragYaw: (delta: number) => void;
}

const CreatureStage3D: React.FC<CreatureStage3DProps> = ({
  species,
  stance,
  yawOffset,
  onDragYaw,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stanceRef = useRef<PreviewStance>(stance);
  const yawRef = useRef<number>(yawOffset);
  const dragRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });

  stanceRef.current = stance;
  yawRef.current = yawOffset;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = Math.max(120, container.clientWidth);
    const height = Math.max(160, container.clientHeight);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const arch = MONSTER_ARCHETYPES[species];
    const isLarge = Boolean(arch.isBoss) || species === 'golem';

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 60);
    camera.position.set(0, isLarge ? 2.6 : 1.75, isLarge ? 6.8 : 4.5);
    camera.lookAt(0, isLarge ? 1.55 : 0.98, 0);

    const hemi = new THREE.HemisphereLight(0xcbe2ff, 0x262030, 0.95);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffe5bd, 2.2);
    key.position.set(4.5, 7.5, 5.5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(arch.accentColor, 1.4);
    rim.position.set(-5.0, 3.8, -4.5);
    scene.add(rim);

    // Sculpted stone exhibition dais
    const daisGeo = new THREE.CylinderGeometry(isLarge ? 2.1 : 1.35, isLarge ? 2.35 : 1.55, 0.28, 28);
    const daisMat = new THREE.MeshStandardMaterial({
      color: 0x272d3d,
      roughness: 0.78,
      metalness: 0.22,
    });
    const dais = new THREE.Mesh(daisGeo, daisMat);
    dais.position.y = -0.14;
    scene.add(dais);

    const ringGeo = new THREE.RingGeometry(isLarge ? 1.85 : 1.15, isLarge ? 2.02 : 1.28, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: arch.isBoss ? 0xf59e0b : 0x38bdf8,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.015;
    scene.add(ring);

    const shadowTex = createPreviewContactShadow();
    const rig: MonsterMeshRig = buildMonsterRig(
      `bestiary_${species}`,
      species,
      shadowTex,
      arch.isBoss ? 'boss' : 'normal',
    );
    const displayScale = Math.min(1.45, Math.max(0.82, arch.scale * (isLarge ? 0.78 : 1.0)));
    rig.root.scale.setScalar(displayScale);
    rig.hpBarGroup.visible = false;
    rig.ensureGlbLoaded();
    scene.add(rig.root);

    let rafId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      rig.root.rotation.y = yawRef.current + elapsed * 0.28;
      rig.updateAnimation({
        dt,
        elapsed,
        aiState: stanceRef.current === 'attack' ? 'attack' : stanceRef.current === 'chase' ? 'chase' : 'idle',
        dyingProgress: 0,
        telegraphProgress: 0,
        hpRatio: 1,
        inFrustum: true,
        animStride: 1,
        moveSpeedRatio: stanceRef.current === 'chase' ? 0.95 : 0,
        isEnraged: Boolean(arch.isBoss) && stanceRef.current === 'attack',
      });

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    const onResize = () => {
      if (!container || disposed) return;
      const w = Math.max(120, container.clientWidth);
      const h = Math.max(160, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      rig.dispose?.();
      daisGeo.dispose();
      daisMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      shadowTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [species]);

  return (
    <div
      ref={mountRef}
      onPointerDown={(e) => {
        dragRef.current = { active: true, lastX: e.clientX };
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!dragRef.current.active) return;
        const dx = e.clientX - dragRef.current.lastX;
        dragRef.current.lastX = e.clientX;
        onDragYaw(dx * 0.012);
      }}
      onPointerUp={(e) => {
        dragRef.current.active = false;
        try {
          (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
        } catch {
          // ignore if capture already ended
        }
      }}
      className="w-full h-[220px] sm:h-[290px] rounded-md border border-amber-500/35 bg-gradient-to-b from-[#131b2c] via-[#0c1220] to-[#080c15] cursor-grab active:cursor-grabbing overflow-hidden relative"
    />
  );
};

export const BestiaryModal: React.FC = () => {
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const [filter, setFilter] = useState<'all' | 'normal' | 'boss'>('all');
  const [selectedSpecies, setSelectedSpecies] = useState<MonsterTypeId>('goblin');
  const [stance, setStance] = useState<PreviewStance>('idle');
  const [yawOffset, setYawOffset] = useState<number>(0);

  const speciesList = useMemo(() => {
    const all = Object.values(MONSTER_ARCHETYPES);
    if (filter === 'boss') return all.filter((m) => Boolean(m.isBoss));
    if (filter === 'normal') return all.filter((m) => !m.isBoss);
    return all;
  }, [filter]);

  const active = MONSTER_ARCHETYPES[selectedSpecies] ?? MONSTER_ARCHETYPES.goblin;
  const behaviorMeta = BEHAVIOR_DESCRIPTIONS[active.behavior];

  const habitats = useMemo(() => {
    const regions = new Set(
      INITIAL_MONSTER_SPAWNS.filter((s) => s.type === selectedSpecies).map((s) => s.regionId),
    );
    return Array.from(regions).map((id) => WORLD_ZONES[id]?.name ?? id);
  }, [selectedSpecies]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-3 sm:p-5 pointer-events-auto"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        role="dialog"
        aria-label="Bestiario de Valdris"
        className="valdris-panel-ornate w-full max-w-5xl max-h-[92vh] rounded-lg flex flex-col overflow-hidden"
      >
        {/* Ornate Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-amber-500/30 bg-[#0d1320]">
          <div className="flex items-center gap-2.5">
            <Skull className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-amber-200 leading-tight">
                Bestiario de Valdris
              </h2>
              <p className="text-[11px] text-slate-400">
                Enciclopedia 3D de criaturas, patrones tácticos de IA y tablas de botín
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActivePanel('none')}
            aria-label="Cerrar Bestiario"
            className="w-8 h-8 rounded valdris-slot flex items-center justify-center text-slate-300 hover:text-amber-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto valdris-scroll p-3 sm:p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Column: Filterable Creature Roster */}
          <div className="lg:col-span-4 flex flex-col gap-2">
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['all', 'Todos (10)'],
                  ['normal', 'Criaturas'],
                  ['boss', 'Jefes'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setFilter(key);
                    const next = Object.values(MONSTER_ARCHETYPES).filter((m) =>
                      key === 'boss' ? Boolean(m.isBoss) : key === 'normal' ? !m.isBoss : true,
                    );
                    if (next.length > 0 && !next.some((m) => m.id === selectedSpecies)) {
                      setSelectedSpecies(next[0].id);
                      setYawOffset(0);
                    }
                  }}
                  className={`py-1.5 px-2 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                    filter === key
                      ? 'valdris-btn-gold'
                      : 'valdris-slot text-slate-300 hover:text-amber-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-1 gap-1.5 max-h-[210px] lg:max-h-[430px] overflow-y-auto valdris-scroll pr-1">
              {speciesList.map((mob) => {
                const isSelected = mob.id === selectedSpecies;
                return (
                  <button
                    key={mob.id}
                    type="button"
                    onClick={() => {
                      setSelectedSpecies(mob.id);
                      setYawOffset(0);
                    }}
                    className={`w-full text-left px-3 py-2 rounded valdris-slot flex items-center justify-between gap-2 cursor-pointer ${
                      isSelected ? 'border-amber-400 bg-amber-950/35' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {mob.isBoss && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                        <span className="font-display text-xs font-bold text-amber-100 truncate">
                          {mob.name}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400 block truncate">
                        {BEHAVIOR_DESCRIPTIONS[mob.behavior].title}
                      </span>
                    </div>
                    <span className="font-mono-num text-[10px] px-1.5 py-0.5 rounded bg-slate-900 border border-amber-500/35 text-amber-300 shrink-0">
                      Nv.{mob.level}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Center + Right: 3D Creature Turntable & Tactical Dossier */}
          <div className="lg:col-span-8 flex flex-col gap-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              {/* Interactive 3D Preview Stage */}
              <div className="md:col-span-6 flex flex-col gap-2">
                <div className="relative">
                  <CreatureStage3D
                    species={selectedSpecies}
                    stance={stance}
                    yawOffset={yawOffset}
                    onDragYaw={(d) => setYawOffset((prev) => prev + d)}
                  />
                  <span className="pointer-events-none absolute top-2 left-2 px-2 py-0.5 rounded bg-black/65 border border-amber-500/35 text-[10px] text-amber-200">
                    Arrastra para rotar 360°
                  </span>
                  <button
                    type="button"
                    onClick={() => setYawOffset(0)}
                    aria-label="Restablecer ángulo 3D"
                    className="absolute top-2 right-2 w-7 h-7 rounded valdris-slot flex items-center justify-center text-slate-300 hover:text-amber-200 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Animation Preview Controls */}
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['idle', 'Reposo'],
                      ['chase', 'Acecho'],
                      ['attack', 'Ataque'],
                    ] as const
                  ).map(([st, lbl]) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStance(st)}
                      className={`py-1.5 rounded text-[11px] font-semibold cursor-pointer ${
                        stance === st ? 'valdris-btn-gold' : 'valdris-slot text-slate-300'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {/* Creature Stats & Tactical AI Card */}
              <div className="md:col-span-6 flex flex-col gap-2.5">
                <div className="valdris-panel-subtle rounded-md p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-bold text-amber-200">
                        {active.name}
                      </h3>
                      {active.title && (
                        <p className="text-[11px] text-amber-400/90 font-medium">{active.title}</p>
                      )}
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono-num font-bold border ${
                        active.isBoss
                          ? 'bg-rose-950/85 border-rose-500/60 text-rose-200'
                          : 'bg-slate-900 border-amber-500/40 text-amber-300'
                      }`}
                    >
                      {active.isBoss ? 'JEFE' : 'CRIATURA'} · NV.{active.level}
                    </span>
                  </div>

                  <p className="mt-2 text-xs text-slate-300 leading-relaxed">
                    {SPECIES_LORE[selectedSpecies]}
                  </p>

                  <div className="mt-2.5 valdris-crest-divider" />

                  <div className="mt-2.5 grid grid-cols-3 gap-2 font-mono-num text-[11px]">
                    <div className="bg-slate-950/80 border border-slate-700/60 rounded p-1.5">
                      <span className="text-[9.5px] text-slate-400 block">SALUD</span>
                      <span className="text-rose-300 font-bold">{active.maxHp}</span>
                    </div>
                    <div className="bg-slate-950/80 border border-slate-700/60 rounded p-1.5">
                      <span className="text-[9.5px] text-slate-400 block flex items-center gap-1">
                        <Swords className="w-2.5 h-2.5 text-amber-400" /> ATAQUE
                      </span>
                      <span className="text-amber-200 font-bold">{active.attack}</span>
                    </div>
                    <div className="bg-slate-950/80 border border-slate-700/60 rounded p-1.5">
                      <span className="text-[9.5px] text-slate-400 block flex items-center gap-1">
                        <Shield className="w-2.5 h-2.5 text-sky-400" /> DEFENSA
                      </span>
                      <span className="text-sky-200 font-bold">{active.defense}</span>
                    </div>
                    <div className="bg-slate-950/80 border border-slate-700/60 rounded p-1.5">
                      <span className="text-[9.5px] text-slate-400 block">VELOCIDAD</span>
                      <span className="text-emerald-300 font-bold">{active.moveSpeed.toFixed(1)}m/s</span>
                    </div>
                    <div className="bg-slate-950/80 border border-slate-700/60 rounded p-1.5">
                      <span className="text-[9.5px] text-slate-400 block">EXPERIENCIA</span>
                      <span className="text-purple-300 font-bold">+{active.expReward}</span>
                    </div>
                    <div className="bg-slate-950/80 border border-slate-700/60 rounded p-1.5">
                      <span className="text-[9.5px] text-slate-400 block">ORO</span>
                      <span className="text-amber-300 font-bold">
                        {active.goldMin}-{active.goldMax}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Tactical AI & Habitat */}
                <div className="valdris-panel-subtle rounded-md p-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-200">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    <span>IA Táctica: {behaviorMeta.title}</span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">{behaviorMeta.detail}</p>
                  {habitats.length > 0 && (
                    <div className="pt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span className="text-slate-400">Hábitat:</span>
                      {habitats.map((regionName) => (
                        <span
                          key={regionName}
                          className="px-2 py-0.5 rounded bg-slate-900 border border-amber-500/30 text-amber-200"
                        >
                          {regionName}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Loot Drop Table */}
            <div className="valdris-panel-subtle rounded-md p-3">
              <h4 className="font-display text-xs font-bold text-amber-200 uppercase tracking-wider mb-2">
                Botín Posible
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                {active.lootTable.map((rule) => {
                  const item = ITEM_CATALOG[rule.itemId];
                  const pct = Math.round(rule.chance * 100);
                  return (
                    <div
                      key={rule.itemId}
                      className="px-2.5 py-2 rounded bg-slate-950/80 border border-slate-700/60 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-slate-100 block truncate">
                          {item?.name ?? rule.itemId}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono-num">
                          Cant. {rule.minQty === rule.maxQty ? rule.minQty : `${rule.minQty}-${rule.maxQty}`}
                        </span>
                      </div>
                      <span className="font-mono-num text-[11px] font-bold text-amber-300 shrink-0">
                        {pct}%
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
