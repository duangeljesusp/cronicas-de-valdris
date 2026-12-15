import { CombatEventPayload, DamageElement, ImpactMaterial, WeaponArchetype } from '../combat/combatEvents';
import type { AudioChannelVolumes } from '../game/gameStore';
import { RegionId } from '../maps/mapDefinitions';
import { MonsterTypeId } from '../monsters/monsterDefinitions';
import { AcousticSpaceId, sampleTerrainSurface } from '../physics/combatPhysics';

export type AudioBusName = 'music' | 'sfx' | 'ambient' | 'creatures' | 'ui';
export type VoicePriority = 0 | 1 | 2 | 3;

export const MAX_CONCURRENT_VOICES = 18;

export const DEFAULT_AUDIO_VOLUMES: AudioChannelVolumes = {
  master: 0.85,
  music: 0.45,
  sfx: 0.9,
  ambient: 0.55,
  creatures: 0.8,
  ui: 0.85,
};

export interface ActiveVoiceSlot {
  endMs: number;
  priority: VoicePriority;
}

export function clampAudioVolume(v: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
}

export function normalizeAudioVolumes(partial?: Partial<AudioChannelVolumes>): AudioChannelVolumes {
  return {
    master: clampAudioVolume(partial?.master ?? DEFAULT_AUDIO_VOLUMES.master),
    music: clampAudioVolume(partial?.music ?? DEFAULT_AUDIO_VOLUMES.music),
    sfx: clampAudioVolume(partial?.sfx ?? DEFAULT_AUDIO_VOLUMES.sfx),
    ambient: clampAudioVolume(partial?.ambient ?? DEFAULT_AUDIO_VOLUMES.ambient),
    creatures: clampAudioVolume(partial?.creatures ?? DEFAULT_AUDIO_VOLUMES.creatures),
    ui: clampAudioVolume(partial?.ui ?? DEFAULT_AUDIO_VOLUMES.ui),
  };
}

/**
 * Pure priority-based voice budget allocator.
 * - Prunes expired slots in-place.
 * - Allows higher-priority voices (UI/Parry/Combat) to replace the lowest-priority
 *   active slot when at capacity, preventing footsteps/ambience from starving combat.
 */
export function allocateVoiceSlot(
  slots: ActiveVoiceSlot[],
  nowMs: number,
  durationMs: number,
  priority: VoicePriority,
  maxVoices = MAX_CONCURRENT_VOICES,
): boolean {
  let writeIdx = 0;
  for (let i = 0; i < slots.length; i++) {
    if (slots[i].endMs > nowMs) {
      slots[writeIdx++] = slots[i];
    }
  }
  slots.length = writeIdx;

  const endMs = nowMs + Math.max(40, durationMs);
  if (slots.length < maxVoices) {
    slots.push({ endMs, priority });
    return true;
  }

  let victimIdx = -1;
  let lowestPriority = priority;
  let earliestEndMs = Number.POSITIVE_INFINITY;
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    if (slot.priority < lowestPriority || (slot.priority === lowestPriority && slot.priority < priority && slot.endMs < earliestEndMs)) {
      victimIdx = i;
      lowestPriority = slot.priority;
      earliestEndMs = slot.endMs;
    }
  }

  if (victimIdx >= 0) {
    slots[victimIdx] = { endMs, priority };
    return true;
  }
  return false;
}

/**
 * 100% procedural spatial 3D Web Audio API synthesizer for Aetherion: Crónicas de Valdris.
 * Zero external audio files / zero 404s.
 * Supports master + 5 independent channel buses (`music`, `sfx`, `ambient`, `creatures`, `ui`),
 * equalpower 3D panning, priority voice capping (max 18 concurrent voices),
 * per-event anti-spam cooldowns, layered zone ambience, and background page lifecycle suspension.
 */
class ProceduralSoundEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private buses: Record<AudioBusName, GainNode | null> = {
    music: null,
    sfx: null,
    ambient: null,
    creatures: null,
    ui: null,
  };
  private noiseBuffer: AudioBuffer | null = null;
  private reverbConvolver: ConvolverNode | null = null;
  private reverbSendGain: GainNode | null = null;
  private currentAcousticSpace: AcousticSpaceId = 'citadel_courtyard';

  private muted = false;
  private backgroundSuspended = false;
  private volumes: AudioChannelVolumes = { ...DEFAULT_AUDIO_VOLUMES };

  // Priority voice tracking & anti-spam cooldowns
  private activeVoices: ActiveVoiceSlot[] = [];
  private cooldownMap = new Map<string, number>();

  // Ambient zone bed & periodic regional accents
  private ambientRegion: RegionId | null = null;
  private ambientActive = false;
  private ambientNoiseSrc: AudioBufferSourceNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;
  private ambientBedGain: GainNode | null = null;
  private ambientDroneOsc: OscillatorNode | null = null;
  private ambientDroneGain: GainNode | null = null;
  private nextAmbientAccentMs = 0;

  private lifecycleBound = false;

  private handleVisibilityOrBlur = (): void => {
    if (typeof document !== 'undefined' && document.hidden) {
      this.suspendForBackground();
    } else if (typeof document !== 'undefined' && !document.hidden) {
      this.resumeFromBackground();
    }
  };

  private handleWindowBlur = (): void => {
    this.suspendForBackground();
  };

  private handleWindowFocus = (): void => {
    this.resumeFromBackground();
  };

  public bindLifecycleListeners(): void {
    if (this.lifecycleBound || typeof window === 'undefined' || typeof document === 'undefined') return;
    this.lifecycleBound = true;
    document.addEventListener('visibilitychange', this.handleVisibilityOrBlur);
    window.addEventListener('pagehide', this.handleWindowBlur);
    window.addEventListener('blur', this.handleWindowBlur);
    window.addEventListener('focus', this.handleWindowFocus);
  }

  public unbindLifecycleListeners(): void {
    if (!this.lifecycleBound || typeof window === 'undefined' || typeof document === 'undefined') return;
    this.lifecycleBound = false;
    document.removeEventListener('visibilitychange', this.handleVisibilityOrBlur);
    window.removeEventListener('pagehide', this.handleWindowBlur);
    window.removeEventListener('blur', this.handleWindowBlur);
    window.removeEventListener('focus', this.handleWindowFocus);
  }

  public suspendForBackground(): void {
    this.backgroundSuspended = true;
    this.stopAmbient();
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  public resumeFromBackground(): void {
    this.backgroundSuspended = false;
    if (this.ctx && this.ctx.state === 'suspended' && !this.muted) {
      this.ctx.resume().catch(() => {});
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined' || this.backgroundSuspended) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.16;

      this.masterGain = this.ctx.createGain();
      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      this.buses.music = this.ctx.createGain();
      this.buses.sfx = this.ctx.createGain();
      this.buses.ambient = this.ctx.createGain();
      this.buses.creatures = this.ctx.createGain();
      this.buses.ui = this.ctx.createGain();

      this.buses.music.connect(this.masterGain);
      this.buses.sfx.connect(this.masterGain);
      this.buses.ambient.connect(this.masterGain);
      this.buses.creatures.connect(this.masterGain);
      this.buses.ui.connect(this.masterGain);

      // Procedural spatial convolution reverb send for SFX & Creatures (Gothic halls vs open air)
      if (this.ctx.createConvolver) {
        this.reverbConvolver = this.ctx.createConvolver();
        this.reverbConvolver.buffer = this.buildReverbImpulseBuffer(this.ctx);
        this.reverbSendGain = this.ctx.createGain();
        this.reverbSendGain.gain.value = 0.22;
        this.buses.sfx.connect(this.reverbSendGain);
        this.buses.creatures.connect(this.reverbSendGain);
        this.reverbSendGain.connect(this.reverbConvolver);
        this.reverbConvolver.connect(this.masterGain);
      }

      this.applyVolumes();
      this.noiseBuffer = this.buildNoiseBuffer(this.ctx);
      this.bindLifecycleListeners();
    }
    if (this.ctx.state === 'suspended' && !this.backgroundSuspended) {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private buildReverbImpulseBuffer(ctx: AudioContext): AudioBuffer {
    const durationSec = 1.35;
    const length = Math.floor(ctx.sampleRate * durationSec);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const channelData = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        // Exponential stone-hall decay with subtle early reflection shimmer
        const decay = Math.pow(1 - t, 2.75);
        const earlyBoost = i < ctx.sampleRate * 0.045 ? 1.35 : 1.0;
        channelData[i] = (Math.random() * 2 - 1) * decay * earlyBoost * 0.45;
      }
    }
    return impulse;
  }

  public setAcousticSpace(space: AcousticSpaceId, wetOverride?: number): void {
    this.currentAcousticSpace = space;
    if (!this.ctx || !this.reverbSendGain) return;
    const defaultWet: Record<AcousticSpaceId, number> = {
      open_field: 0.09,
      citadel_courtyard: 0.23,
      catacomb_hall: 0.46,
      volcanic_cavern: 0.34,
    };
    const targetWet = Math.max(0.05, Math.min(0.55, wetOverride ?? defaultWet[space]));
    this.reverbSendGain.gain.setTargetAtTime(targetWet, this.ctx.currentTime, 0.35);
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 1.5);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const masterTarget = this.muted ? 0 : clampAudioVolume(this.volumes.master);
    this.masterGain.gain.setTargetAtTime(masterTarget, now, 0.025);
    if (this.buses.music) {
      this.buses.music.gain.setTargetAtTime(clampAudioVolume(this.volumes.music), now, 0.025);
    }
    if (this.buses.sfx) {
      this.buses.sfx.gain.setTargetAtTime(clampAudioVolume(this.volumes.sfx), now, 0.025);
    }
    if (this.buses.ambient) {
      this.buses.ambient.gain.setTargetAtTime(clampAudioVolume(this.volumes.ambient), now, 0.03);
    }
    if (this.buses.creatures) {
      this.buses.creatures.gain.setTargetAtTime(clampAudioVolume(this.volumes.creatures), now, 0.025);
    }
    if (this.buses.ui) {
      this.buses.ui.gain.setTargetAtTime(clampAudioVolume(this.volumes.ui), now, 0.02);
    }
  }

  private pruneVoices(): number {
    const nowMs = performance.now();
    let writeIdx = 0;
    for (let i = 0; i < this.activeVoices.length; i++) {
      if (this.activeVoices[i].endMs > nowMs) {
        this.activeVoices[writeIdx++] = this.activeVoices[i];
      }
    }
    this.activeVoices.length = writeIdx;
    return writeIdx;
  }

  private canStartVoice(
    cooldownKey: string,
    minIntervalMs: number,
    priority: VoicePriority = 2,
    reserveDurationMs = 180,
  ): boolean {
    if (this.muted || this.backgroundSuspended || this.volumes.master <= 0.005) return false;
    const nowMs = performance.now();
    const prev = this.cooldownMap.get(cooldownKey) ?? 0;
    if (nowMs - prev < minIntervalMs) return false;
    if (!allocateVoiceSlot(this.activeVoices, nowMs, reserveDurationMs, priority, MAX_CONCURRENT_VOICES)) {
      return false;
    }
    this.cooldownMap.set(cooldownKey, nowMs);
    return true;
  }

  private registerVoice(durationSec: number, priority: VoicePriority = 2): void {
    allocateVoiceSlot(
      this.activeVoices,
      performance.now(),
      Math.max(40, durationSec * 1000),
      priority,
      MAX_CONCURRENT_VOICES,
    );
  }

  public getActiveVoiceCount(): number {
    const sfxCount = this.pruneVoices();
    const ambientCount = this.ambientActive && !this.muted && !this.backgroundSuspended && this.volumes.ambient > 0.01 ? 1 : 0;
    return Math.max(0, sfxCount + ambientCount);
  }

  public updatePreferences(muted: boolean, volumes: Partial<AudioChannelVolumes>): void {
    this.muted = muted;
    this.volumes = normalizeAudioVolumes(volumes);
    this.applyVolumes();
    if (this.muted && this.ambientActive) {
      this.stopAmbient();
    }
  }

  public updateListener(x: number, y: number, z: number, facingRad: number): void {
    if (!this.ctx || this.backgroundSuspended) return;
    const listener = this.ctx.listener;
    const fx = Math.sin(facingRad);
    const fz = Math.cos(facingRad);
    if (listener.positionX) {
      const now = this.ctx.currentTime;
      listener.positionX.setTargetAtTime(x, now, 0.03);
      listener.positionY.setTargetAtTime(y, now, 0.03);
      listener.positionZ.setTargetAtTime(z, now, 0.03);
      listener.forwardX.setTargetAtTime(fx, now, 0.03);
      listener.forwardY.setTargetAtTime(-0.35, now, 0.03);
      listener.forwardZ.setTargetAtTime(fz, now, 0.03);
      listener.upX.setTargetAtTime(0, now, 0.03);
      listener.upY.setTargetAtTime(1, now, 0.03);
      listener.upZ.setTargetAtTime(0, now, 0.03);
    } else if (listener.setPosition) {
      listener.setPosition(x, y, z);
      listener.setOrientation(fx, -0.35, fz, 0, 1, 0);
    }
  }

  private getBusDestination(bus: AudioBusName, x?: number, y?: number, z?: number): AudioNode | null {
    const ctx = this.ensureContext();
    const busNode = this.buses[bus];
    if (!ctx || !busNode) return null;

    if (typeof x === 'number' && typeof z === 'number' && ctx.createPanner) {
      const panner = ctx.createPanner();
      panner.panningModel = 'equalpower';
      panner.distanceModel = 'inverse';
      panner.refDistance = 4.5;
      panner.maxDistance = 36;
      panner.rolloffFactor = 1.15;
      if (panner.positionX) {
        panner.positionX.value = x;
        panner.positionY.value = y ?? 1.2;
        panner.positionZ.value = z;
      } else if (panner.setPosition) {
        panner.setPosition(x, y ?? 1.2, z);
      }
      panner.connect(busNode);
      return panner;
    }
    return busNode;
  }

  private playFilteredNoise(
    bus: AudioBusName,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    q: number,
    gainPeak: number,
    durationSec: number,
    x?: number,
    y?: number,
    z?: number,
    priority: VoicePriority = 2,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;
    const dest = this.getBusDestination(bus, x, y, z);
    if (!dest) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(30, freqStart), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + durationSec);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.02, durationSec * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0008, now + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(now, Math.random() * 0.4, durationSec + 0.02);
    src.stop(now + durationSec + 0.02);
    this.registerVoice(durationSec, priority);
  }

  private playTone(
    bus: AudioBusName,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    gainPeak: number,
    durationSec: number,
    delaySec = 0,
    x?: number,
    y?: number,
    z?: number,
    priority: VoicePriority = 2,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const dest = this.getBusDestination(bus, x, y, z);
    if (!dest) return;

    const start = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(24, freqStart), start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, freqEnd), start + durationSec);

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(gainPeak, start + Math.min(0.015, durationSec * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0008, start + durationSec);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(start);
    osc.stop(start + durationSec + 0.02);
    this.registerVoice(delaySec + durationSec, priority);
  }

  public updateAmbientZone(regionId: RegionId, active: boolean): void {
    if (!active || this.muted || this.backgroundSuspended || this.volumes.master <= 0.005 || this.volumes.ambient <= 0.005) {
      if (this.ambientActive) this.stopAmbient();
      return;
    }

    const ctx = this.ensureContext();
    const ambientBus = this.buses.ambient;
    if (!ctx || !ambientBus || !this.noiseBuffer) return;

    const zoneProfile: Record<
      RegionId,
      { filterFreq: number; noiseGain: number; droneFreq: number; droneGain: number }
    > = {
      valdris_city: { filterFreq: 420, noiseGain: 0.032, droneFreq: 98, droneGain: 0.016 },
      whispering_forest: { filterFreq: 860, noiseGain: 0.052, droneFreq: 116.5, droneGain: 0.015 },
      iron_mountains: { filterFreq: 980, noiseGain: 0.056, droneFreq: 130.8, droneGain: 0.015 },
      ashen_desert: { filterFreq: 680, noiseGain: 0.048, droneFreq: 110, droneGain: 0.014 },
      forgotten_catacombs: { filterFreq: 260, noiseGain: 0.044, droneFreq: 65.4, droneGain: 0.024 },
      abyssal_lands: { filterFreq: 310, noiseGain: 0.055, droneFreq: 55, droneGain: 0.026 },
    };

    const profile = zoneProfile[regionId] ?? zoneProfile.whispering_forest;
    const now = ctx.currentTime;

    if (!this.ambientActive) {
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = this.noiseBuffer;
      noiseSrc.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 0.85;
      filter.frequency.setValueAtTime(profile.filterFreq, now);

      const bedGain = ctx.createGain();
      bedGain.gain.setValueAtTime(0.001, now);
      bedGain.gain.setTargetAtTime(profile.noiseGain, now, 0.35);

      const droneOsc = ctx.createOscillator();
      droneOsc.type = 'sine';
      droneOsc.frequency.setValueAtTime(profile.droneFreq, now);

      const droneGain = ctx.createGain();
      droneGain.gain.setValueAtTime(0.001, now);
      droneGain.gain.setTargetAtTime(profile.droneGain, now, 0.4);

      noiseSrc.connect(filter);
      filter.connect(bedGain);
      bedGain.connect(ambientBus);

      droneOsc.connect(droneGain);
      droneGain.connect(ambientBus);

      noiseSrc.start(now);
      droneOsc.start(now);

      this.ambientNoiseSrc = noiseSrc;
      this.ambientFilter = filter;
      this.ambientBedGain = bedGain;
      this.ambientDroneOsc = droneOsc;
      this.ambientDroneGain = droneGain;
      this.ambientActive = true;
      this.ambientRegion = regionId;
      this.nextAmbientAccentMs = performance.now() + 2600;
      return;
    }

    if (this.ambientRegion !== regionId) {
      this.ambientRegion = regionId;
      this.ambientFilter?.frequency.setTargetAtTime(profile.filterFreq, now, 0.4);
      this.ambientBedGain?.gain.setTargetAtTime(profile.noiseGain, now, 0.4);
      this.ambientDroneOsc?.frequency.setTargetAtTime(profile.droneFreq, now, 0.45);
      this.ambientDroneGain?.gain.setTargetAtTime(profile.droneGain, now, 0.45);
    }

    const nowMs = performance.now();
    if (nowMs >= this.nextAmbientAccentMs) {
      this.nextAmbientAccentMs = nowMs + 3200 + Math.random() * 3400;
      this.triggerAmbientRegionAccent(regionId);
    }
  }

  private triggerAmbientRegionAccent(regionId: RegionId): void {
    if (!this.canStartVoice(`ambient_accent_${regionId}`, 2200, 0, 260)) return;
    const j = 0.9 + Math.random() * 0.2;
    switch (regionId) {
      case 'valdris_city':
        // Distant blacksmith anvil ring
        this.playTone('ambient', 'triangle', 1040 * j, 820, 0.018, 0.24, 0, undefined, undefined, undefined, 0);
        this.playTone('ambient', 'sine', 1560 * j, 1320, 0.012, 0.28, 0.01, undefined, undefined, undefined, 0);
        break;
      case 'whispering_forest':
        // Forest breeze rustle & distant songbird harmonic
        this.playFilteredNoise('ambient', 'bandpass', 1400 * j, 920, 1.8, 0.022, 0.35, undefined, undefined, undefined, 0);
        this.playTone('ambient', 'sine', 1620 * j, 1980, 0.011, 0.14, 0.08, undefined, undefined, undefined, 0);
        break;
      case 'iron_mountains':
        // High ridge wind howl & stone clink
        this.playFilteredNoise('ambient', 'bandpass', 580 * j, 1020, 2.2, 0.026, 0.45, undefined, undefined, undefined, 0);
        break;
      case 'ashen_desert':
        // Dry sand gust
        this.playFilteredNoise('ambient', 'highpass', 1600 * j, 980, 1.3, 0.02, 0.38, undefined, undefined, undefined, 0);
        break;
      case 'forgotten_catacombs':
        // Cavern water drip echo
        this.playTone('ambient', 'sine', 1240 * j, 1860, 0.022, 0.11, 0, undefined, undefined, undefined, 0);
        this.playTone('ambient', 'sine', 1220 * j, 1820, 0.009, 0.1, 0.14, undefined, undefined, undefined, 0);
        break;
      case 'abyssal_lands':
        // Volcanic fissure rumble & ember snap
        this.playTone('ambient', 'triangle', 74 * j, 48, 0.024, 0.36, 0, undefined, undefined, undefined, 0);
        this.playFilteredNoise('ambient', 'highpass', 2400, 1200, 1.9, 0.015, 0.09, undefined, undefined, undefined, 0);
        break;
    }
  }

  public stopAmbient(): void {
    if (!this.ambientActive) return;
    try {
      this.ambientNoiseSrc?.stop();
      this.ambientNoiseSrc?.disconnect();
      this.ambientFilter?.disconnect();
      this.ambientBedGain?.disconnect();
      this.ambientDroneOsc?.stop();
      this.ambientDroneOsc?.disconnect();
      this.ambientDroneGain?.disconnect();
    } catch {
      // ignore already stopped nodes
    }
    this.ambientNoiseSrc = null;
    this.ambientFilter = null;
    this.ambientBedGain = null;
    this.ambientDroneOsc = null;
    this.ambientDroneGain = null;
    this.ambientActive = false;
    this.ambientRegion = null;
  }

  public handleCombatEvent(evt: CombatEventPayload): void {
    if (this.muted || this.backgroundSuspended || this.volumes.master <= 0.005) return;

    switch (evt.type) {
      case 'attack_windup': {
        this.playWeaponSwing(evt.weapon, evt.style === 'heavy_slam' || evt.style === 'charged_strike', evt.x, evt.z);
        break;
      }
      case 'attack_hit': {
        this.playMaterialImpact(evt.material, evt.element, evt.isCrit, evt.x, evt.y, evt.z);
        if (evt.isCrit) {
          this.playCriticalChime(evt.x, evt.y, evt.z);
        }
        break;
      }
      case 'attack_miss': {
        if (this.canStartVoice('miss', 90, 1, 110)) {
          this.playFilteredNoise('sfx', 'bandpass', 720, 320, 1.4, 0.045, 0.11, evt.x, 1.2, evt.z, 1);
        }
        break;
      }
      case 'enemy_damaged': {
        this.playCreatureVocal(evt.species, 'hit', evt.x, evt.y, evt.z);
        break;
      }
      case 'enemy_staggered': {
        this.playCreatureVocal(evt.species, 'stagger', evt.x, 1.4, evt.z);
        break;
      }
      case 'enemy_blocked': {
        this.playMaterialImpact('shield', 'physical', false, evt.x, evt.y, evt.z);
        break;
      }
      case 'enemy_dodged': {
        if (this.canStartVoice('enemy_dodge', 90, 1, 120)) {
          this.playFilteredNoise('sfx', 'highpass', 1200, 540, 1.2, 0.05, 0.12, evt.x, evt.y, evt.z, 1);
        }
        break;
      }
      case 'enemy_death': {
        this.playCreatureVocal(evt.species, 'death', evt.x, 1.2, evt.z, evt.isBoss);
        break;
      }
      case 'skill_cast': {
        this.playElementCast(evt.element, evt.style === 'heal_prayer', evt.x, evt.z);
        break;
      }
      case 'projectile_launched': {
        this.playProjectileLaunch(evt.element, evt.weapon, evt.originX, evt.originZ);
        break;
      }
      case 'projectile_impact': {
        this.playMaterialImpact(evt.element === 'physical' ? 'armor' : 'energy', evt.element, evt.isCrit, evt.x, evt.y, evt.z);
        if (evt.isCrit) this.playCriticalChime(evt.x, evt.y, evt.z);
        break;
      }
      case 'healing_applied': {
        if (this.canStartVoice('heal', 120, 2, 260)) {
          this.playTone('sfx', 'sine', 523.25, 784, 0.065, 0.22, 0, evt.x, evt.y, evt.z, 2);
          this.playTone('sfx', 'triangle', 659.25, 987.77, 0.05, 0.24, 0.05, evt.x, evt.y, evt.z, 2);
        }
        break;
      }
      case 'player_damaged': {
        if (evt.parried) {
          this.playParryClang(evt.x, evt.z);
        } else if (evt.blocked) {
          this.playMaterialImpact('shield', 'physical', false, evt.x, 1.2, evt.z);
        } else if (evt.dodged) {
          this.playDodgeWhoosh(evt.x, evt.z);
        } else if (evt.damage > 0) {
          if (this.canStartVoice('player_hurt', 90, 2, 160)) {
            this.playTone('sfx', 'sawtooth', 165, 62, 0.11, 0.16, 0, undefined, undefined, undefined, 2);
            this.playFilteredNoise('sfx', 'lowpass', 620, 180, 1.0, 0.07, 0.11, undefined, undefined, undefined, 2);
          }
        }
        break;
      }
      case 'footstep': {
        this.playFootstep(evt.regionId, evt.speedRatio, evt.mounted, evt.x, evt.z);
        break;
      }
      case 'boss_phase_shift': {
        if (this.canStartVoice(`boss_phase_${evt.targetId}`, 300, 3, 720)) {
          this.playTone('creatures', 'sawtooth', 110, 46, 0.16, 0.68, 0, evt.x, 2.0, evt.z, 3);
          this.playTone('music', 'triangle', 146.83, 130.81, 0.09, 0.72, 0.06, undefined, undefined, undefined, 3);
          this.playFilteredNoise('sfx', 'lowpass', 900, 140, 1.4, 0.11, 0.55, evt.x, 1.8, evt.z, 3);
        }
        break;
      }
      default:
        break;
    }
  }

  private playWeaponSwing(weapon: WeaponArchetype, isHeavy: boolean, x?: number, z?: number): void {
    if (!this.canStartVoice(`swing_${weapon}`, 55, 2, 220)) return;
    const pitchJitter = 0.92 + Math.random() * 0.16;

    if (weapon === 'greatsword' || weapon === 'axe' || weapon === 'warhammer') {
      this.playFilteredNoise('sfx', 'bandpass', 540 * pitchJitter, 160, 1.2, isHeavy ? 0.13 : 0.095, 0.22, x, 1.3, z, 2);
      this.playTone('sfx', 'triangle', (isHeavy ? 185 : 155) * pitchJitter, 58, 0.11, 0.18, 0, x, 1.3, z, 2);
    } else if (weapon === 'mace') {
      this.playFilteredNoise('sfx', 'lowpass', 680 * pitchJitter, 210, 1.1, 0.1, 0.17, x, 1.3, z, 2);
      this.playTone('sfx', 'triangle', 220 * pitchJitter, 76, 0.095, 0.15, 0, x, 1.3, z, 2);
    } else if (weapon === 'shield') {
      this.playTone('sfx', 'triangle', 320 * pitchJitter, 120, 0.09, 0.14, 0, x, 1.3, z, 2);
      this.playFilteredNoise('sfx', 'bandpass', 920 * pitchJitter, 340, 1.5, 0.08, 0.13, x, 1.3, z, 2);
    } else if (weapon === 'daggers') {
      this.playFilteredNoise('sfx', 'highpass', 1800 * pitchJitter, 760, 1.6, 0.07, 0.1, x, 1.3, z, 2);
      this.playTone('sfx', 'sine', 520 * pitchJitter, 240, 0.05, 0.09, 0.02, x, 1.3, z, 2);
    } else if (weapon === 'bow') {
      this.playTone('sfx', 'triangle', 310 * pitchJitter, 145, 0.08, 0.12, 0, x, 1.4, z, 2);
      this.playFilteredNoise('sfx', 'bandpass', 2200, 950, 1.8, 0.055, 0.09, x, 1.4, z, 2);
    } else if (weapon === 'crossbow') {
      this.playTone('sfx', 'square', 440 * pitchJitter, 190, 0.065, 0.075, 0, x, 1.4, z, 2);
      this.playFilteredNoise('sfx', 'highpass', 2600, 1200, 2.0, 0.065, 0.07, x, 1.4, z, 2);
    } else if (weapon === 'staff' || weapon === 'scepter') {
      this.playTone('sfx', 'sine', 380 * pitchJitter, 620, 0.06, 0.16, 0, x, 1.4, z, 2);
    } else {
      // sword_light / unarmed
      this.playFilteredNoise('sfx', 'bandpass', 1100 * pitchJitter, 340, 1.4, isHeavy ? 0.11 : 0.08, 0.15, x, 1.3, z, 2);
      this.playTone('sfx', 'triangle', (isHeavy ? 310 : 240) * pitchJitter, 82, 0.08, 0.14, 0, x, 1.3, z, 2);
    }
  }

  private playMaterialImpact(
    material: ImpactMaterial,
    element: DamageElement,
    isCrit: boolean,
    x: number,
    y: number,
    z: number,
  ): void {
    if (!this.canStartVoice(`impact_${material}`, 48, 2, 180)) return;
    const j = 0.9 + Math.random() * 0.2;
    const boost = isCrit ? 1.3 : 1.0;

    if (material === 'armor' || material === 'shield') {
      this.playTone('sfx', 'triangle', 580 * j, 340, 0.08 * boost, 0.13, 0, x, y, z, 2);
      this.playTone('sfx', 'sine', 1240 * j, 880, 0.055 * boost, 0.15, 0, x, y, z, 2);
      this.playFilteredNoise('sfx', 'highpass', 2100, 900, 1.6, 0.065 * boost, 0.09, x, y, z, 2);
    } else if (material === 'stone') {
      this.playTone('sfx', 'sine', 125 * j, 42, 0.12 * boost, 0.16, 0, x, y, z, 2);
      this.playFilteredNoise('sfx', 'lowpass', 580, 150, 0.9, 0.09 * boost, 0.14, x, y, z, 2);
    } else if (material === 'wood') {
      this.playTone('sfx', 'triangle', 260 * j, 92, 0.095 * boost, 0.11, 0, x, y, z, 2);
      this.playFilteredNoise('sfx', 'bandpass', 950, 320, 1.4, 0.075 * boost, 0.085, x, y, z, 2);
    } else if (material === 'crystal') {
      this.playTone('sfx', 'sine', 1480 * j, 2240, 0.065 * boost, 0.18, 0, x, y, z, 2);
      this.playTone('sfx', 'triangle', 2180 * j, 1760, 0.045 * boost, 0.16, 0.015, x, y, z, 2);
    } else if (material === 'bone') {
      this.playTone('sfx', 'square', 880 * j, 290, 0.06 * boost, 0.09, 0, x, y, z, 2);
      this.playFilteredNoise('sfx', 'bandpass', 1650, 620, 1.8, 0.08 * boost, 0.1, x, y, z, 2);
    } else if (material === 'energy') {
      this.playElementCast(element, false, x, z);
    } else {
      // flesh
      this.playTone('sfx', 'sine', 155 * j, 54, 0.11 * boost, 0.12, 0, x, y, z, 2);
      this.playFilteredNoise('sfx', 'lowpass', 780, 220, 1.1, 0.065 * boost, 0.09, x, y, z, 2);
    }
  }

  private playCriticalChime(x: number, y: number, z: number): void {
    if (!this.canStartVoice('crit_chime', 80, 3, 200)) return;
    this.playTone('sfx', 'sine', 987.77, 1318.5, 0.07, 0.16, 0, x, y, z, 3);
    this.playTone('sfx', 'triangle', 1480, 1975, 0.045, 0.18, 0.02, x, y, z, 3);
  }

  private playParryClang(x: number, z: number): void {
    if (!this.canStartVoice('parry', 110, 3, 340)) return;
    this.playTone('sfx', 'triangle', 1180, 880, 0.11, 0.28, 0, x, 1.3, z, 3);
    this.playTone('sfx', 'sine', 1770, 1660, 0.09, 0.34, 0, x, 1.3, z, 3);
    this.playTone('sfx', 'sine', 2360, 2210, 0.06, 0.24, 0.015, x, 1.3, z, 3);
    this.playFilteredNoise('sfx', 'highpass', 2600, 1100, 1.5, 0.08, 0.11, x, 1.3, z, 3);
  }

  private playDodgeWhoosh(x: number, z: number): void {
    if (!this.canStartVoice('dodge', 120, 2, 180)) return;
    this.playFilteredNoise('sfx', 'bandpass', 480, 1350, 1.3, 0.075, 0.18, x, 1.0, z, 2);
  }

  private playElementCast(element: DamageElement, isHeal: boolean, x: number, z: number): void {
    if (!this.canStartVoice(`cast_${element}`, 65, 2, 260)) return;
    if (isHeal || element === 'holy') {
      this.playTone('sfx', 'sine', 440, 659.25, 0.065, 0.25, 0, x, 1.4, z, 2);
      this.playTone('sfx', 'triangle', 554.37, 880, 0.05, 0.28, 0.04, x, 1.4, z, 2);
      return;
    }
    switch (element) {
      case 'fire':
        this.playFilteredNoise('sfx', 'lowpass', 920, 260, 1.0, 0.1, 0.24, x, 1.3, z, 2);
        this.playTone('sfx', 'sawtooth', 210, 88, 0.075, 0.2, 0, x, 1.3, z, 2);
        break;
      case 'ice':
        this.playTone('sfx', 'sine', 1280, 1760, 0.06, 0.18, 0, x, 1.3, z, 2);
        this.playFilteredNoise('sfx', 'highpass', 2400, 1200, 2.0, 0.055, 0.14, x, 1.3, z, 2);
        break;
      case 'lightning':
        this.playTone('sfx', 'sawtooth', 980, 220, 0.075, 0.14, 0, x, 1.4, z, 2);
        this.playFilteredNoise('sfx', 'bandpass', 3200, 900, 1.8, 0.085, 0.12, x, 1.4, z, 2);
        break;
      case 'earth':
        this.playTone('sfx', 'sine', 110, 38, 0.13, 0.28, 0, x, 1.1, z, 2);
        this.playFilteredNoise('sfx', 'lowpass', 480, 140, 0.9, 0.095, 0.24, x, 1.1, z, 2);
        break;
      case 'void':
        this.playTone('sfx', 'sawtooth', 145, 58, 0.09, 0.26, 0, x, 1.3, z, 2);
        this.playTone('sfx', 'sine', 290, 112, 0.06, 0.28, 0.02, x, 1.3, z, 2);
        break;
      case 'poison':
        this.playFilteredNoise('sfx', 'bandpass', 740, 410, 3.0, 0.07, 0.2, x, 1.2, z, 2);
        break;
      default:
        this.playTone('sfx', 'sine', 340, 680, 0.07, 0.22, 0, x, 1.4, z, 2);
        break;
    }
  }

  private playProjectileLaunch(element: DamageElement, weapon: WeaponArchetype | undefined, x: number, z: number): void {
    if (!this.canStartVoice(`proj_${element}_${weapon ?? 'orb'}`, 60, 2, 140)) return;
    if (weapon === 'crossbow') {
      this.playTone('sfx', 'square', 460, 210, 0.065, 0.075, 0, x, 1.4, z, 2);
      this.playFilteredNoise('sfx', 'highpass', 2400, 1100, 1.8, 0.055, 0.07, x, 1.4, z, 2);
    } else if (element === 'physical' || weapon === 'bow') {
      this.playTone('sfx', 'triangle', 360, 160, 0.06, 0.1, 0, x, 1.4, z, 2);
      this.playFilteredNoise('sfx', 'highpass', 1900, 880, 1.6, 0.045, 0.08, x, 1.4, z, 2);
    } else {
      this.playTone('sfx', 'sine', 520, 860, 0.055, 0.14, 0, x, 1.4, z, 2);
    }
  }

  private playCreatureVocal(
    species: MonsterTypeId,
    kind: 'hit' | 'stagger' | 'death' | 'alert',
    x: number,
    y: number,
    z: number,
    isBoss = false,
  ): void {
    if (!this.canStartVoice(`mob_${species}_${kind}`, kind === 'death' ? 110 : 140, 1, 240)) return;
    const dur = kind === 'death' ? (isBoss ? 0.58 : 0.36) : kind === 'stagger' ? 0.24 : 0.15;
    const gain = kind === 'death' ? (isBoss ? 0.14 : 0.1) : 0.065;
    const j = 0.92 + Math.random() * 0.16;

    switch (species) {
      case 'goblin':
        this.playTone('creatures', 'sawtooth', (kind === 'death' ? 420 : 520) * j, 180, gain, dur, 0, x, y, z, 1);
        this.playFilteredNoise('creatures', 'bandpass', 1650, 720, 2.0, gain * 0.45, dur * 0.7, x, y, z, 1);
        break;
      case 'wolf':
        this.playTone('creatures', 'triangle', (kind === 'death' ? 280 : 340) * j, 110, gain, dur, 0, x, y, z, 1);
        this.playFilteredNoise('creatures', 'lowpass', 620, 220, 1.4, gain * 0.5, dur * 0.8, x, y, z, 1);
        break;
      case 'spider':
        this.playFilteredNoise('creatures', 'bandpass', 2400 * j, 950, 2.8, gain, dur, x, y, z, 1);
        this.playTone('creatures', 'square', 1120 * j, 480, gain * 0.35, dur * 0.5, 0, x, y, z, 1);
        break;
      case 'skeleton':
        this.playTone('creatures', 'square', 640 * j, 210, gain * 0.7, dur * 0.75, 0, x, y, z, 1);
        this.playFilteredNoise('creatures', 'highpass', 1800, 750, 1.9, gain * 0.45, dur * 0.6, x, y, z, 1);
        break;
      case 'golem':
        this.playTone('creatures', 'sine', 95 * j, 38, gain * 1.25, dur * 1.1, 0, x, y, z, 1);
        this.playFilteredNoise('creatures', 'lowpass', 420, 110, 1.1, gain * 0.65, dur, x, y, z, 1);
        break;
      case 'dragon':
      case 'abyssal_lord':
      case 'catacomb_lord':
      case 'demon':
        this.playTone('creatures', 'sawtooth', (isBoss ? 140 : 175) * j, 48, gain * 1.15, dur, 0, x, y, z, 1);
        this.playFilteredNoise('creatures', 'bandpass', 780, 210, 1.2, gain * 0.6, dur * 0.9, x, y, z, 1);
        break;
      case 'orc':
      default:
        this.playTone('creatures', 'sawtooth', 210 * j, 82, gain, dur, 0, x, y, z, 1);
        this.playFilteredNoise('creatures', 'lowpass', 540, 180, 1.2, gain * 0.45, dur * 0.75, x, y, z, 1);
        break;
    }
  }

  private playFootstep(
    regionId: RegionId,
    speedRatio: number,
    mounted: boolean,
    x: number,
    z: number,
  ): void {
    const minInterval = mounted ? 115 : 140;
    if (!this.canStartVoice('footstep', minInterval, 0, 95)) return;
    const surface = sampleTerrainSurface(x, z, regionId);
    if (surface.acousticSpace !== this.currentAcousticSpace) {
      this.setAcousticSpace(surface.acousticSpace, surface.reverbWet);
    }

    const vol = Math.min(0.056, 0.022 + speedRatio * 0.028);
    const j = 0.88 + Math.random() * 0.24;

    if (mounted) {
      // Shod warhorse hooves clopping with stone/earth response
      this.playTone('sfx', 'triangle', 175 * j, 74, vol * 1.18, 0.065, 0, x, 0.2, z, 0);
      this.playTone('sfx', 'triangle', 208 * j, 84, vol * 0.92, 0.06, 0.052, x, 0.2, z, 0);
      if (surface.material === 'water_shallow') {
        this.playFilteredNoise('sfx', 'bandpass', 1450 * j, 520, 1.3, vol * 0.95, 0.11, x, 0.15, z, 0);
      }
      return;
    }

    switch (surface.material) {
      case 'cobblestone':
      case 'crypt_stone':
        this.playTone('sfx', 'triangle', 235 * j, 96, vol, 0.055, 0, x, 0.1, z, 0);
        this.playFilteredNoise('sfx', 'highpass', 2200 * j, 1100, 1.4, vol * 0.42, 0.04, x, 0.1, z, 0);
        break;
      case 'wood_bridge':
        this.playTone('sfx', 'sine', 148 * j, 68, vol * 1.15, 0.07, 0, x, 0.1, z, 0);
        this.playFilteredNoise('sfx', 'bandpass', 680 * j, 280, 1.6, vol * 0.6, 0.055, x, 0.1, z, 0);
        break;
      case 'water_shallow':
        this.playFilteredNoise('sfx', 'bandpass', 1550 * j, 540, 1.2, vol * 1.05, 0.12, x, 0.1, z, 0);
        this.playTone('sfx', 'sine', 420 * j, 260, vol * 0.35, 0.06, 0.015, x, 0.1, z, 0);
        break;
      case 'snow_rock':
        this.playFilteredNoise('sfx', 'highpass', 1750 * j, 880, 1.7, vol * 0.92, 0.075, x, 0.1, z, 0);
        break;
      case 'ash_sand':
        this.playFilteredNoise('sfx', 'bandpass', 1180 * j, 480, 1.1, vol * 0.88, 0.085, x, 0.1, z, 0);
        break;
      case 'obsidian':
        this.playTone('sfx', 'triangle', 310 * j, 130, vol * 0.9, 0.05, 0, x, 0.1, z, 0);
        this.playFilteredNoise('sfx', 'highpass', 2500 * j, 1350, 1.9, vol * 0.55, 0.045, x, 0.1, z, 0);
        break;
      case 'dirt_road':
      case 'grass':
      default:
        this.playFilteredNoise('sfx', 'lowpass', 640 * j, 220, 1.0, vol * 0.85, 0.075, x, 0.1, z, 0);
        break;
    }

    // Subtle metallic armor plate foley clink during fast sprinting
    if (speedRatio > 0.72) {
      this.playTone('sfx', 'sine', 2480 * j, 1920, vol * 0.24, 0.042, 0.018, x, 1.1, z, 0);
    }
  }

  public playLandingImpact(regionId: RegionId, impactSpeed: number, x: number, z: number): void {
    if (!this.canStartVoice('physics_land', 140, 1, 160)) return;
    const surface = sampleTerrainSurface(x, z, regionId);
    const intensity = Math.max(0.4, Math.min(1.4, impactSpeed / 8.5));
    const j = 0.92 + Math.random() * 0.16;
    this.playTone('sfx', 'sine', 112 * j, 42, 0.095 * intensity, 0.13, 0, x, 0.2, z, 1);
    if (surface.material === 'water_shallow') {
      this.playFilteredNoise('sfx', 'bandpass', 1350, 420, 1.1, 0.085 * intensity, 0.18, x, 0.2, z, 1);
    } else {
      this.playFilteredNoise('sfx', 'lowpass', 720, 180, 1.1, 0.07 * intensity, 0.12, x, 0.2, z, 1);
    }
    // Armor settle clank on landing
    this.playTone('sfx', 'triangle', 1640 * j, 1180, 0.03 * intensity, 0.08, 0.02, x, 1.0, z, 1);
  }

  // ---- UI & Progression helpers routed through the dedicated UI/Music buses ----

  public playUiClick(muted: boolean): void {
    if (muted) return;
    if (!this.canStartVoice('ui_click', 45, 3, 70)) return;
    this.playTone('ui', 'triangle', 740, 520, 0.045, 0.055, 0, undefined, undefined, undefined, 3);
  }

  public playUiOpen(muted: boolean): void {
    if (muted) return;
    if (!this.canStartVoice('ui_open', 90, 3, 120)) return;
    this.playTone('ui', 'sine', 440, 660, 0.048, 0.09, 0, undefined, undefined, undefined, 3);
  }

  playSwordSwing(muted: boolean, isCrit = false): void {
    if (muted) return;
    this.playWeaponSwing('sword_light', isCrit);
  }

  playSkillCast(muted: boolean, kind: 'cleave' | 'charge' | 'aegis'): void {
    if (muted) return;
    if (!this.canStartVoice(`legacy_skill_${kind}`, 70, 2, 280)) return;
    if (kind === 'cleave') {
      this.playTone('sfx', 'sawtooth', 190, 420, 0.09, 0.28, 0, undefined, undefined, undefined, 2);
    } else if (kind === 'charge') {
      this.playTone('sfx', 'square', 140, 520, 0.085, 0.22, 0, undefined, undefined, undefined, 2);
    } else {
      this.playTone('sfx', 'sine', 320, 640, 0.085, 0.28, 0, undefined, undefined, undefined, 2);
    }
  }

  playMonsterDeath(muted: boolean): void {
    if (muted) return;
    if (!this.canStartVoice('legacy_mob_death', 90, 1, 350)) return;
    this.playTone('creatures', 'sawtooth', 180, 45, 0.1, 0.35, 0, undefined, undefined, undefined, 1);
  }

  playPotion(muted: boolean): void {
    if (muted) return;
    if (!this.canStartVoice('potion', 100, 3, 200)) return;
    this.playTone('ui', 'sine', 420, 760, 0.065, 0.18, 0, undefined, undefined, undefined, 3);
    this.playTone('sfx', 'triangle', 640, 920, 0.045, 0.15, 0.03, undefined, undefined, undefined, 3);
  }

  playLevelUp(muted: boolean): void {
    if (muted) return;
    if (!this.canStartVoice('levelup', 250, 3, 600)) return;
    const notes = [392, 493.88, 587.33, 783.99];
    notes.forEach((freq, idx) => {
      this.playTone('music', 'triangle', freq, freq, 0.08, 0.34, idx * 0.085, undefined, undefined, undefined, 3);
    });
    this.playTone('ui', 'sine', 1046.5, 1567.98, 0.045, 0.28, 0.22, undefined, undefined, undefined, 3);
  }

  playPickup(muted: boolean): void {
    if (muted) return;
    if (!this.canStartVoice('pickup', 80, 3, 150)) return;
    this.playTone('ui', 'sine', 520, 880, 0.06, 0.14, 0, undefined, undefined, undefined, 3);
  }

  public dispose(): void {
    this.stopAmbient();
    this.unbindLifecycleListeners();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.activeVoices.length = 0;
  }
}

export const soundEngine = new ProceduralSoundEngine();
