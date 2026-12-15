import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Box,
  Camera,
  Feather,
  Flame,
  Loader2,
  Play,
  RotateCcw,
  RotateCw,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  Upload,
  User,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  AgeLook,
  BEARD_STYLE_OPTIONS,
  CharacterAppearance,
  EquipmentTierPreview,
  GENDER_BUILD_OPTIONS,
  getDefaultAppearanceForClass,
  HAIR_COLORS,
  HAIR_STYLE_OPTIONS,
  HairColorId,
  HeroAnimationPreview,
  SCAR_STYLE_OPTIONS,
  SKIN_TONES,
  SkinToneId,
  StudioCameraPreset,
  WING_STYLE_OPTIONS,
} from '../characters/characterAppearance';
import {
  BASE_CLASS_LIST,
  CHARACTER_CLASSES,
  CharacterClassId,
  HYBRID_CLASS_LIST,
} from '../classes/classDefinitions';
import {
  clearCustomClassGlb,
  saveCustomClassGlb,
} from '../characters/glbAssetManager';
import { HeroGlbStatusEvent } from '../characters/knightMeshBuilder';
import { CharacterForgeCanvas } from '../components/CharacterForgeCanvas';
import { HeroPortraitSvg, SkillIconSvg } from '../components/GameSvgIcons';
import { useGameStore } from '../game/gameStore';
import { getSkillsForClass } from '../skills/skillDefinitions';

type ForgeTabId = 'classes' | 'appearance' | 'gear';

const CAMERA_PRESETS: { id: StudioCameraPreset; label: string }[] = [
  { id: 'front', label: 'Frontal' },
  { id: 'side', label: 'Lateral' },
  { id: 'back', label: 'Trasera' },
  { id: 'face', label: 'Rostro' },
  { id: 'equipment', label: 'Equipo' },
];

const ANIMATION_BUTTONS: { id: HeroAnimationPreview; label: string }[] = [
  { id: 'idle', label: 'Idle' },
  { id: 'walk', label: 'Caminar' },
  { id: 'run', label: 'Correr' },
  { id: 'attack', label: 'Atacar' },
  { id: 'defend', label: 'Defender' },
  { id: 'skill', label: 'Habilidad' },
  { id: 'hit', label: 'Daño' },
  { id: 'die', label: 'Morir' },
  { id: 'celebrate', label: 'Celebrar' },
  { id: 'jump', label: 'Saltar' },
];

const EYE_COLOR_SWATCHES: { label: string; hex: number; css: string }[] = [
  { label: 'Azul Acero', hex: 0x3b82f6, css: '#3b82f6' },
  { label: 'Esmeralda', hex: 0x10b981, css: '#10b981' },
  { label: 'Ámbar', hex: 0xf59e0b, css: '#f59e0b' },
  { label: 'Castaño', hex: 0x784421, css: '#784421' },
  { label: 'Violeta', hex: 0xa855f7, css: '#a855f7' },
  { label: 'Carmesí', hex: 0xf43f5e, css: '#f43f5e' },
  { label: 'Cian Arcano', hex: 0x22d3ee, css: '#22d3ee' },
];

export const CharacterCreation: React.FC = () => {
  const setScreen = useGameStore((s) => s.setScreen);
  const createNewCharacter = useGameStore((s) => s.createNewCharacter);
  const previewClassId = useGameStore((s) => s.previewClassId);
  const setPreviewClassId = useGameStore((s) => s.setPreviewClassId);
  const equipment = useGameStore((s) => s.equipment);

  const [selectedClass, setSelectedClass] = useState<CharacterClassId>(previewClassId ?? 'knight');
  const [appearance, setAppearance] = useState<CharacterAppearance>(() =>
    getDefaultAppearanceForClass(previewClassId ?? 'knight'),
  );
  const [activeTab, setActiveTab] = useState<ForgeTabId>('classes');
  const [previewTier, setPreviewTier] = useState<EquipmentTierPreview>('starter');
  const [cameraPreset, setCameraPreset] = useState<StudioCameraPreset>('front');
  const [animationPreview, setAnimationPreview] = useState<HeroAnimationPreview>('idle');
  const [zoomFactor, setZoomFactor] = useState<number>(1.0);
  const [yawCommand, setYawCommand] = useState<{ seq: number; delta: number }>({ seq: 0, delta: 0 });
  const [heroName, setHeroName] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [glbStatus, setGlbStatus] = useState<HeroGlbStatusEvent>({
    loading: true,
    stats: null,
    bounds: null,
  });
  const [glbReloadSeq, setGlbReloadSeq] = useState(0);
  const [glbUploadMsg, setGlbUploadMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setPreviewClassId(selectedClass);
  }, [selectedClass, setPreviewClassId]);

  const handleSelectClass = (clsId: CharacterClassId) => {
    setSelectedClass(clsId);
    setAppearance(getDefaultAppearanceForClass(clsId));
    setErrorMsg(null);
    setGlbUploadMsg(null);
  };

  const handleUploadCustomGlb = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/\.glb$/i.test(file.name)) {
      setGlbUploadMsg('Selecciona un archivo .glb válido (glTF binario).');
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      await saveCustomClassGlb(selectedClass, file.name, buffer);
      setGlbReloadSeq((n) => n + 1);
      setGlbUploadMsg(`Modelo ${file.name} aplicado a ${CHARACTER_CLASSES[selectedClass].name}.`);
    } catch {
      setGlbUploadMsg('No se pudo leer el archivo .glb seleccionado.');
    }
  };

  const handleResetCustomGlb = async () => {
    await clearCustomClassGlb(selectedClass);
    setGlbReloadSeq((n) => n + 1);
    setGlbUploadMsg('Restaurado el modelo .GLB oficial de Valdris.');
  };

  const patchAppearance = (patch: Partial<CharacterAppearance>) => {
    setAppearance((prev) => ({ ...prev, ...patch }));
  };

  const currentClassDef = CHARACTER_CLASSES[selectedClass] ?? CHARACTER_CLASSES.knight;
  const classSkills = getSkillsForClass(selectedClass);
  const isFemaleBuild =
    appearance.genderBuild === 'athletic_female' || appearance.genderBuild === 'slender_female';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = heroName.trim();
    if (cleaned.length < 2) {
      setErrorMsg('Introduce un nombre de héroe de al menos 2 caracteres.');
      return;
    }
    setErrorMsg(null);
    createNewCharacter(cleaned, selectedClass, appearance);
  };

  return (
    <div className="fixed inset-0 z-30 flex flex-col lg:flex-row bg-[#080b12] pointer-events-auto overflow-hidden">
      {/* LEFT PANEL: Class Selection, Anatomical Face/Body Forge & Equipment/Wings */}
      <aside className="w-full lg:w-[500px] xl:w-[530px] shrink-0 h-[54vh] lg:h-full bg-[#0b101a] border-b lg:border-b-0 lg:border-r border-amber-500/30 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 pt-3.5 pb-2.5 border-b border-slate-800/90 shrink-0">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <button
              type="button"
              onClick={() => setScreen('title')}
              className="flex items-center gap-1.5 text-xs text-slate-300 hover:text-amber-300 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Volver al Título</span>
            </button>
            <span className="text-[11px] text-emerald-300 font-semibold">
              10 Clases · Estudio 3D en Vivo
            </span>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-amber-200 leading-tight">
            Forja tu Personaje
          </h2>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Personaliza anatomía, rostro, peinado, armadura y alas. El modelo 3D que forjes aquí será tu héroe en Valdris.
          </p>

          {/* 3 Forge Tabs */}
          <div className="grid grid-cols-3 gap-1.5 mt-3">
            <button
              type="button"
              onClick={() => setActiveTab('classes')}
              className={`py-1.5 px-2 rounded text-xs font-display font-bold flex items-center justify-center gap-1.5 cursor-pointer border transition-colors ${
                activeTab === 'classes'
                  ? 'border-amber-400 bg-amber-950/55 text-amber-200'
                  : 'border-slate-700/80 bg-[#0e1422] text-slate-300 hover:border-slate-500'
              }`}
            >
              <Swords className="w-3.5 h-3.5" />
              <span>Clases (10)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('appearance');
                setCameraPreset('face');
              }}
              className={`py-1.5 px-2 rounded text-xs font-display font-bold flex items-center justify-center gap-1.5 cursor-pointer border transition-colors ${
                activeTab === 'appearance'
                  ? 'border-sky-400 bg-sky-950/55 text-sky-200'
                  : 'border-slate-700/80 bg-[#0e1422] text-slate-300 hover:border-slate-500'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>Rostro y Cuerpo</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('gear');
                setCameraPreset('equipment');
              }}
              className={`py-1.5 px-2 rounded text-xs font-display font-bold flex items-center justify-center gap-1.5 cursor-pointer border transition-colors ${
                activeTab === 'gear'
                  ? 'border-amber-400 bg-amber-950/55 text-amber-200'
                  : 'border-slate-700/80 bg-[#0e1422] text-slate-300 hover:border-slate-500'
              }`}
            >
              <Feather className="w-3.5 h-3.5" />
              <span>Equipo y Alas</span>
            </button>
          </div>
        </div>

        {/* Scrollable Tab Body */}
        <div className="flex-1 overflow-y-auto valdris-scroll px-4 py-3 space-y-3">
          {activeTab === 'classes' && (
            <>
              {/* 6 Base Classes */}
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-display font-bold tracking-wider text-amber-300 mb-1.5">
                  <Swords className="w-3.5 h-3.5" />
                  <span>CLASES BASE (6)</span>
                </div>
                <div
                  className="grid grid-cols-2 sm:grid-cols-3 gap-1.5"
                  role="radiogroup"
                  aria-label="Selector de clases base"
                >
                  {BASE_CLASS_LIST.map((cls) => {
                    const isSelected = cls.id === selectedClass;
                    return (
                      <button
                        key={cls.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => handleSelectClass(cls.id)}
                        className={`text-left p-2 rounded border transition-colors cursor-pointer flex items-center gap-2 ${
                          isSelected
                            ? 'border-amber-400 bg-amber-950/45'
                            : 'border-slate-700/70 bg-[#0e1422] hover:border-slate-500'
                        }`}
                      >
                        <HeroPortraitSvg
                          classId={cls.id}
                          className="w-8 h-8 rounded border border-slate-700 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-display text-xs font-bold text-slate-100 truncate">
                            {cls.name}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {cls.combatStyle === 'ranged' ? 'Distancia' : 'Cuerpo a cuerpo'}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4 Hybrid Classes */}
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-display font-bold tracking-wider text-cyan-300 mb-1.5">
                  <Flame className="w-3.5 h-3.5" />
                  <span>CLASES HÍBRIDAS (4)</span>
                </div>
                <div
                  className="grid grid-cols-1 sm:grid-cols-2 gap-1.5"
                  role="radiogroup"
                  aria-label="Selector de clases híbridas"
                >
                  {HYBRID_CLASS_LIST.map((cls) => {
                    const isSelected = cls.id === selectedClass;
                    return (
                      <button
                        key={cls.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => handleSelectClass(cls.id)}
                        className={`text-left p-2 rounded border transition-colors cursor-pointer flex items-center gap-2 ${
                          isSelected
                            ? 'border-cyan-400 bg-cyan-950/45'
                            : 'border-cyan-500/30 bg-[#0d1424] hover:border-cyan-400/70'
                        }`}
                      >
                        <HeroPortraitSvg
                          classId={cls.id}
                          className="w-8 h-8 rounded border border-cyan-400/50 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-display text-xs font-bold text-white truncate">
                              {cls.name}
                            </span>
                            <span className="text-[9px] font-semibold text-cyan-300 shrink-0">
                              HÍBRIDO
                            </span>
                          </div>
                          <div className="text-[10px] text-amber-200/85 truncate">
                            {cls.hybridOrigin}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Selected Class Overview + Stats + 4 Skills */}
              <div className="rounded border border-amber-500/25 bg-[#090d16] p-3 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold text-amber-200">
                      {currentClassDef.name} — {currentClassDef.title}
                    </h3>
                    <p className="text-[11px] text-slate-300 leading-snug mt-0.5">
                      {currentClassDef.description}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-1.5 text-center">
                  <div className="rounded bg-[#111827] py-1 px-1 border border-slate-800">
                    <div className="text-[10px] text-slate-400">Fuerza</div>
                    <div className="font-mono-num text-xs font-bold text-amber-300">
                      {currentClassDef.baseAttributes.strength}
                    </div>
                  </div>
                  <div className="rounded bg-[#111827] py-1 px-1 border border-slate-800">
                    <div className="text-[10px] text-slate-400">Agilidad</div>
                    <div className="font-mono-num text-xs font-bold text-emerald-300">
                      {currentClassDef.baseAttributes.agility}
                    </div>
                  </div>
                  <div className="rounded bg-[#111827] py-1 px-1 border border-slate-800">
                    <div className="text-[10px] text-slate-400">Inteligencia</div>
                    <div className="font-mono-num text-xs font-bold text-sky-300">
                      {currentClassDef.baseAttributes.intelligence}
                    </div>
                  </div>
                  <div className="rounded bg-[#111827] py-1 px-1 border border-slate-800">
                    <div className="text-[10px] text-slate-400">Vitalidad</div>
                    <div className="font-mono-num text-xs font-bold text-rose-300">
                      {currentClassDef.baseAttributes.vitality}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {classSkills.map((sk) => (
                    <div
                      key={sk.id}
                      className="flex items-center gap-1.5 rounded bg-[#0e1422] border border-slate-800 px-2 py-1"
                    >
                      <SkillIconSvg iconKey={sk.iconKey} className="w-4 h-4 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-slate-100 truncate">
                          [{sk.hotkey}] {sk.name}
                        </div>
                        <div className="text-[9px] text-slate-400 truncate">{sk.shortRole}</div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span className="flex items-center gap-1">
                    <Shield className="w-3.5 h-3.5 text-amber-400" />
                    {currentClassDef.weaponStyle}
                  </span>
                </div>
              </div>
            </>
          )}

          {activeTab === 'appearance' && (
            <div className="space-y-3">
              {/* Body Build / Gender */}
              <div>
                <div className="text-[11px] font-display font-bold text-amber-300 mb-1.5">
                  COMPLEXIÓN Y GÉNERO
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {GENDER_BUILD_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => patchAppearance({ genderBuild: opt.id })}
                      className={`py-1.5 px-2.5 rounded text-xs font-medium border cursor-pointer ${
                        appearance.genderBuild === opt.id
                          ? 'border-sky-400 bg-sky-950/55 text-white'
                          : 'border-slate-700 bg-[#0e1422] text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Skin Tone Swatches */}
              <div>
                <div className="text-[11px] font-display font-bold text-amber-300 mb-1.5">
                  TONO DE PIEL
                </div>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(SKIN_TONES) as SkinToneId[]).map((id) => {
                    const tone = SKIN_TONES[id];
                    const selected = appearance.skinTone === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => patchAppearance({ skinTone: id })}
                        title={tone.label}
                        className={`flex items-center gap-1.5 px-2 py-1 rounded border text-[11px] cursor-pointer ${
                          selected
                            ? 'border-amber-400 bg-amber-950/45 text-white'
                            : 'border-slate-700 bg-[#0e1422] text-slate-300'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-black/50 shrink-0"
                          style={{ backgroundColor: tone.baseHex }}
                        />
                        <span>{tone.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Age & Elven Ears */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="text-[11px] font-display font-bold text-amber-300 mb-1.5">
                    EDAD FACIAL
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {([
                      ['young', 'Joven'],
                      ['seasoned', 'Adulto'],
                      ['elder', 'Sabio'],
                    ] as [AgeLook, string][]).map(([id, lbl]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => patchAppearance({ ageLook: id })}
                        className={`py-1 rounded text-[11px] border cursor-pointer ${
                          appearance.ageLook === id
                            ? 'border-sky-400 bg-sky-950/55 text-white'
                            : 'border-slate-700 bg-[#0e1422] text-slate-300'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-display font-bold text-amber-300 mb-1.5">
                    RASGOS DE OREJAS
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => patchAppearance({ pointedEars: false })}
                      className={`py-1 rounded text-[11px] border cursor-pointer ${
                        !appearance.pointedEars
                          ? 'border-sky-400 bg-sky-950/55 text-white'
                          : 'border-slate-700 bg-[#0e1422] text-slate-300'
                      }`}
                    >
                      Humanas
                    </button>
                    <button
                      type="button"
                      onClick={() => patchAppearance({ pointedEars: true })}
                      className={`py-1 rounded text-[11px] border cursor-pointer ${
                        appearance.pointedEars
                          ? 'border-emerald-400 bg-emerald-950/55 text-emerald-200'
                          : 'border-slate-700 bg-[#0e1422] text-slate-300'
                      }`}
                    >
                      Élficas
                    </button>
                  </div>
                </div>
              </div>

              {/* Hair Style & Hair Color */}
              <div>
                <div className="text-[11px] font-display font-bold text-amber-300 mb-1.5">
                  PEINADO 3D
                </div>
                <div className="grid grid-cols-3 gap-1.5 mb-2">
                  {HAIR_STYLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => patchAppearance({ hairStyle: opt.id })}
                      className={`py-1.5 px-2 rounded text-[11px] border cursor-pointer ${
                        appearance.hairStyle === opt.id
                          ? 'border-sky-400 bg-sky-950/55 text-white'
                          : 'border-slate-700 bg-[#0e1422] text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(HAIR_COLORS) as HairColorId[]).map((cid) => {
                    const hc = HAIR_COLORS[cid];
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => patchAppearance({ hairColor: cid })}
                        className={`flex items-center gap-1.5 px-2 py-1 rounded border text-[11px] cursor-pointer ${
                          appearance.hairColor === cid
                            ? 'border-amber-400 bg-amber-950/45 text-white'
                            : 'border-slate-700 bg-[#0e1422] text-slate-300'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full border border-white/30"
                          style={{ backgroundColor: hc.css }}
                        />
                        <span>{hc.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Eye Color */}
              <div>
                <div className="text-[11px] font-display font-bold text-amber-300 mb-1.5">
                  COLOR DE OJOS (IRIS)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {EYE_COLOR_SWATCHES.map((sw) => (
                    <button
                      key={sw.label}
                      type="button"
                      onClick={() => patchAppearance({ eyeColorHex: sw.hex })}
                      className={`flex items-center gap-1.5 px-2 py-1 rounded border text-[11px] cursor-pointer ${
                        appearance.eyeColorHex === sw.hex
                          ? 'border-sky-400 bg-sky-950/55 text-white'
                          : 'border-slate-700 bg-[#0e1422] text-slate-300'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-white/40"
                        style={{ backgroundColor: sw.css }}
                      />
                      <span>{sw.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Beard (Male Builds) & Scars */}
              {!isFemaleBuild && (
                <div>
                  <div className="text-[11px] font-display font-bold text-amber-300 mb-1.5">
                    BARBA
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1">
                    {BEARD_STYLE_OPTIONS.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => patchAppearance({ beardStyle: b.id })}
                        className={`py-1.5 px-1 rounded text-[11px] border cursor-pointer ${
                          appearance.beardStyle === b.id
                            ? 'border-amber-400 bg-amber-950/55 text-white'
                            : 'border-slate-700 bg-[#0e1422] text-slate-300'
                        }`}
                      >
                        {b.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="text-[11px] font-display font-bold text-amber-300 mb-1.5">
                  CICATRICES Y MARCAS FACIALES
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {SCAR_STYLE_OPTIONS.map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => patchAppearance({ scarStyle: sc.id })}
                      className={`py-1.5 px-2 rounded text-[11px] border cursor-pointer ${
                        appearance.scarStyle === sc.id
                          ? 'border-rose-400 bg-rose-950/45 text-white'
                          : 'border-slate-700 bg-[#0e1422] text-slate-300'
                      }`}
                    >
                      {sc.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'gear' && (
            <div className="space-y-3.5">
              {/* Headgear & Cape Visibility */}
              <div>
                <div className="text-[11px] font-display font-bold text-amber-300 mb-1.5">
                  PIEZAS MODULARES VISIBLES
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => patchAppearance({ showHelm: !appearance.showHelm })}
                    className={`py-2 px-3 rounded border text-xs font-semibold cursor-pointer ${
                      appearance.showHelm
                        ? 'border-amber-400 bg-amber-950/50 text-amber-200'
                        : 'border-slate-700 bg-[#0e1422] text-slate-300'
                    }`}
                  >
                    Casco / Tocado: {appearance.showHelm ? 'Visible' : 'Oculto (Ver Rostro)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => patchAppearance({ showCape: !appearance.showCape })}
                    className={`py-2 px-3 rounded border text-xs font-semibold cursor-pointer ${
                      appearance.showCape
                        ? 'border-amber-400 bg-amber-950/50 text-amber-200'
                        : 'border-slate-700 bg-[#0e1422] text-slate-300'
                    }`}
                  >
                    Capa de Tela 3D: {appearance.showCape ? 'Equipada' : 'Oculta'}
                  </button>
                </div>
              </div>

              {/* Equipment Tier Preview */}
              <div>
                <div className="text-[11px] font-display font-bold text-amber-300 mb-1.5">
                  VISTA PREVIA DE NIVEL DE ARMADURA
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    ['starter', 'Acero Inicial'],
                    ['veteran', 'Templada +5'],
                    ['sovereign', 'Éter Soberano'],
                  ] as [EquipmentTierPreview, string][]).map(([tier, label]) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => setPreviewTier(tier)}
                      className={`py-2 px-2 rounded border text-xs font-semibold cursor-pointer ${
                        previewTier === tier
                          ? 'border-sky-400 bg-sky-950/55 text-sky-200'
                          : 'border-slate-700 bg-[#0e1422] text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 6 Sculpted 3D Wing Styles */}
              <div>
                <div className="text-[11px] font-display font-bold text-amber-300 mb-1.5">
                  ALAS 3D ESCULPIDAS (6 ESTILOS)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {WING_STYLE_OPTIONS.map((w) => {
                    const selected = appearance.wingStyle === w.id;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => patchAppearance({ wingStyle: w.id })}
                        className={`p-2 rounded border text-left cursor-pointer transition-colors flex items-center gap-2 ${
                          selected
                            ? 'border-amber-400 bg-amber-950/45'
                            : 'border-slate-700/80 bg-[#0e1422] hover:border-slate-500'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/30"
                          style={{ backgroundColor: w.accentHex }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-display font-bold text-white truncate">
                            {w.label}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">{w.subtitle}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Real 3D .GLB Model Inspector & Custom Drop-In Loader */}
              <div className="rounded border border-sky-500/30 bg-[#09101d] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-display font-bold text-sky-300">
                    <Box className="w-3.5 h-3.5" />
                    <span>MODELO 3D RIGGED (.GLB)</span>
                  </div>
                  {glbStatus.stats && (
                    <span className="text-[10px] font-mono-num text-emerald-300">
                      {glbStatus.stats.triangleCount.toLocaleString()} tris · {glbStatus.stats.boneCount} huesos
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-300 leading-snug">
                  {glbStatus.stats
                    ? `${glbStatus.stats.sourceLabel} · ${glbStatus.stats.clipCount} animaciones capturadas · ${glbStatus.stats.heightMeters}m`
                    : 'Cargando modelo tridimensional PBR con esqueleto completo...'}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".glb"
                    onChange={handleUploadCustomGlb}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-sky-400/50 bg-sky-950/50 hover:bg-sky-900/60 text-sky-200 text-xs font-semibold cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Cargar .GLB Propio</span>
                  </button>
                  {glbStatus.stats?.isCustomUpload && (
                    <button
                      type="button"
                      onClick={handleResetCustomGlb}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-rose-500/40 bg-rose-950/40 hover:bg-rose-900/50 text-rose-200 text-xs font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Restaurar Oficial</span>
                    </button>
                  )}
                </div>
                {glbUploadMsg && (
                  <p className="text-[11px] text-amber-300">{glbUploadMsg}</p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Sticky Form */}
        <form
          onSubmit={handleSubmit}
          className="px-4 py-3 border-t border-amber-500/25 bg-[#080c15] space-y-2 shrink-0"
        >
          <div className="flex items-center gap-2">
            <div className="flex-1">
              <label htmlFor="hero-name-input" className="sr-only">
                Nombre del personaje
              </label>
              <input
                id="hero-name-input"
                type="text"
                maxLength={18}
                value={heroName}
                onChange={(e) => {
                  setHeroName(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="Nombre del héroe (ej. Aldric, Lyra, Kael)..."
                className="w-full rounded border border-amber-500/45 bg-[#0d1320] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2 rounded valdris-btn-gold font-display font-bold text-sm tracking-wide whitespace-nowrap shrink-0 cursor-pointer"
            >
              Entrar al Mundo
            </button>
          </div>
          {errorMsg ? (
            <p role="alert" className="text-xs text-rose-400 font-medium">
              {errorMsg}
            </p>
          ) : (
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>Arrastra el visor derecho para rotar 360° · Puedes cambiar de clase también en juego.</span>
            </div>
          )}
        </form>
      </aside>

      {/* RIGHT PANEL: DEDICATED 3D STUDIO CHARACTER SHOWCASE (NEVER THE CITY FOUNTAIN!) */}
      <section
        aria-label="Visor 3D de Exhibición del Personaje"
        className="relative flex-1 min-h-[46vh] lg:min-h-full bg-[#0c1018] overflow-hidden"
      >
        <CharacterForgeCanvas
          classId={selectedClass}
          appearance={appearance}
          equipment={equipment}
          previewTier={previewTier}
          cameraPreset={cameraPreset}
          animationPreview={animationPreview}
          zoomFactor={zoomFactor}
          yawCommand={yawCommand}
          glbReloadSeq={glbReloadSeq}
          onGlbStatusChange={setGlbStatus}
        />

        {/* Loading Overlay while async .GLB model hydrates */}
        {glbStatus.loading && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#0b0f17]/45">
            <div className="flex items-center gap-2.5 px-4 py-2.5 rounded border border-amber-500/40 bg-[#0a0f1a]/95 text-amber-200 text-xs font-display font-semibold">
              <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
              <span>Cargando modelo 3D PBR ({currentClassDef.name})...</span>
            </div>
          </div>
        )}

        {/* Top-left Hero Identity Banner */}
        <div className="pointer-events-none absolute top-3.5 left-4 z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded bg-[#0a0f1a]/92 border border-amber-500/35">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display text-sm sm:text-base font-bold text-amber-200">
                  {currentClassDef.name}
                </span>
                {currentClassDef.isHybrid && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-950 border border-cyan-400/50 text-cyan-200 font-semibold">
                    {currentClassDef.hybridOrigin}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-300">{currentClassDef.title}</div>
            </div>
          </div>
        </div>

        {/* Top-right Camera Presets + Rotate + Zoom */}
        <div className="absolute top-3.5 right-4 z-10 flex flex-wrap items-center justify-end gap-1.5 max-w-[70%]">
          <div className="flex items-center gap-1 bg-[#0a0f1a]/92 border border-slate-700/80 rounded p-1">
            <Camera className="w-3.5 h-3.5 text-amber-400 ml-1 mr-0.5 hidden sm:block" />
            {CAMERA_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setCameraPreset(preset.id)}
                className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                  cameraPreset === preset.id
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-200 hover:bg-slate-800'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 bg-[#0a0f1a]/92 border border-slate-700/80 rounded p-1">
            <button
              type="button"
              onClick={() => setYawCommand((c) => ({ seq: c.seq + 1, delta: -0.65 }))}
              aria-label="Rotar izquierda"
              className="p-1.5 rounded text-slate-200 hover:bg-slate-800 hover:text-amber-300 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setYawCommand((c) => ({ seq: c.seq + 1, delta: 0.65 }))}
              aria-label="Rotar derecha"
              className="p-1.5 rounded text-slate-200 hover:bg-slate-800 hover:text-amber-300 cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoomFactor((z) => Math.min(1.55, Number((z + 0.15).toFixed(2))))}
              aria-label="Acercar cámara"
              className="p-1.5 rounded text-slate-200 hover:bg-slate-800 hover:text-amber-300 cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoomFactor((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
              aria-label="Alejar cámara"
              className="p-1.5 rounded text-slate-200 hover:bg-slate-800 hover:text-amber-300 cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Bottom Animation Preview Bar */}
        <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-10 max-w-[94%]">
          <div className="flex items-center gap-1 bg-[#0a0f1a]/94 border border-amber-500/30 rounded px-2 py-1.5 overflow-x-auto">
            <Play className="w-3.5 h-3.5 text-amber-400 shrink-0 mr-0.5" />
            {ANIMATION_BUTTONS.map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setAnimationPreview(btn.id)}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  animationPreview === btn.id
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-200 hover:bg-slate-800'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
