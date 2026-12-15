/**
 * Mobile & Android Performance Engine for Aetherion: Crónicas de Valdris
 *
 * Pure, deterministic device classification, 4-tier adaptive graphics profiles,
 * hysteresis-based Dynamic Resolution Scaling (DRS), animation LOD stride rules,
 * and honest real-time telemetry bus (never fabricates memory, temperature, or FPS).
 */

export type GraphicsQualityId = 'low' | 'medium' | 'high' | 'ultra';

export type DeviceTier = 'android_basic' | 'android_mid' | 'android_high' | 'pc';

export interface CompressedTextureSupport {
  astc: boolean;
  etc2: boolean;
  s3tc: boolean;
  bptc: boolean;
  webp: boolean;
}

export interface BatteryStatus {
  supported: boolean;
  level: number | null; // 0..100 integer % when available
  charging: boolean | null;
}

export interface DeviceCapabilities {
  tier: DeviceTier;
  tierLabel: string;
  recommendedQuality: GraphicsQualityId;
  isMobile: boolean;
  isAndroid: boolean;
  isCapacitor: boolean;
  isSoftwareGl: boolean;
  deviceMemoryGb: number | null;
  hardwareConcurrency: number | null;
  screenWidth: number;
  screenHeight: number;
  nativeDpr: number;
  webglVersion: 0 | 1 | 2;
  gpuRenderer: string;
  maxTextureSize: number;
  maxAnisotropy: number;
  compressedTextures: CompressedTextureSupport;
  battery: BatteryStatus;
  thermalApiAvailable: boolean;
  thermalLabel: string;
}

export interface DeviceClassificationInput {
  userAgent: string;
  maxTouchPoints: number;
  screenWidth: number;
  screenHeight: number;
  devicePixelRatio: number;
  deviceMemoryGb: number | null;
  hardwareConcurrency: number | null;
  gpuRenderer: string;
  webglVersion: 0 | 1 | 2;
  maxTextureSize: number;
}

export interface GraphicsProfileConfig {
  id: GraphicsQualityId;
  label: string;
  shortLabel: string;
  subtitle: string;
  maxDpr: number;
  initialRenderScale: number;
  minRenderScale: number;
  maxRenderScale: number;
  targetFps: number;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  shadowFrustumHalf: number;
  bloomEnabled: boolean;
  allowMobileBloom: boolean;
  textureScale: number; // 0.5 = 256px procedural, 1.0 = 512px procedural
  anisotropyCap: number;
  bumpMapsEnabled: boolean;
  maxTorchLights: number; // 0, 2, or 4 point lights
  particleMultiplier: number;
  maxActiveParticles: number;
  allowSecondaryVfx: boolean;
  firefliesEnabled: boolean;
  fireflyStride: number; // 1 = every frame, 2 = every 2nd frame
  fogDensity: number;
  drawDistance: number;
  monsterLoadRadius: number;
  lodMultiplier: number;
  treeCastShadow: boolean;
}

export const GRAPHICS_PROFILES: Record<GraphicsQualityId, GraphicsProfileConfig> = {
  low: {
    id: 'low',
    label: 'Modo Ahorro',
    shortLabel: 'Ahorro',
    subtitle: 'Android básico · 30 FPS · sin sombras pesadas',
    maxDpr: 1.0,
    initialRenderScale: 0.78,
    minRenderScale: 0.65,
    maxRenderScale: 0.85,
    targetFps: 30,
    shadowsEnabled: false,
    shadowMapSize: 512,
    shadowFrustumHalf: 16,
    bloomEnabled: false,
    allowMobileBloom: false,
    textureScale: 0.5,
    anisotropyCap: 1,
    bumpMapsEnabled: false,
    maxTorchLights: 0,
    particleMultiplier: 0.42,
    maxActiveParticles: 48,
    allowSecondaryVfx: false,
    firefliesEnabled: false,
    fireflyStride: 4,
    fogDensity: 0.0155,
    drawDistance: 72,
    monsterLoadRadius: 20,
    lodMultiplier: 0.72,
    treeCastShadow: false,
  },
  medium: {
    id: 'medium',
    label: 'Modo Equilibrado',
    shortLabel: 'Equilibrado',
    subtitle: 'Android gama media · 45-60 FPS · sombras suaves',
    maxDpr: 1.25,
    initialRenderScale: 0.9,
    minRenderScale: 0.72,
    maxRenderScale: 1.0,
    targetFps: 48,
    shadowsEnabled: true,
    shadowMapSize: 512,
    shadowFrustumHalf: 20,
    bloomEnabled: false,
    allowMobileBloom: false,
    textureScale: 0.5,
    anisotropyCap: 2,
    bumpMapsEnabled: true,
    maxTorchLights: 2,
    particleMultiplier: 0.68,
    maxActiveParticles: 96,
    allowSecondaryVfx: true,
    firefliesEnabled: true,
    fireflyStride: 2,
    fogDensity: 0.0128,
    drawDistance: 92,
    monsterLoadRadius: 24,
    lodMultiplier: 0.9,
    treeCastShadow: false,
  },
  high: {
    id: 'high',
    label: 'Modo Alto',
    shortLabel: 'Alto',
    subtitle: 'Android gama alta / PC · 60 FPS · efectos completos',
    maxDpr: 1.65,
    initialRenderScale: 1.0,
    minRenderScale: 0.78,
    maxRenderScale: 1.0,
    targetFps: 60,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    shadowFrustumHalf: 26,
    bloomEnabled: true,
    allowMobileBloom: false,
    textureScale: 1.0,
    anisotropyCap: 4,
    bumpMapsEnabled: true,
    maxTorchLights: 4,
    particleMultiplier: 1.0,
    maxActiveParticles: 160,
    allowSecondaryVfx: true,
    firefliesEnabled: true,
    fireflyStride: 1,
    fogDensity: 0.0112,
    drawDistance: 120,
    monsterLoadRadius: 44,
    lodMultiplier: 1.05,
    treeCastShadow: true,
  },
  ultra: {
    id: 'ultra',
    label: 'Modo Ultra',
    shortLabel: 'Ultra',
    subtitle: 'PC / Flagship · 2048px sombras · bloom HDR',
    maxDpr: 2.0,
    initialRenderScale: 1.0,
    minRenderScale: 0.85,
    maxRenderScale: 1.0,
    targetFps: 60,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    shadowFrustumHalf: 30,
    bloomEnabled: true,
    allowMobileBloom: true,
    textureScale: 1.0,
    anisotropyCap: 8,
    bumpMapsEnabled: true,
    maxTorchLights: 4,
    particleMultiplier: 1.25,
    maxActiveParticles: 220,
    allowSecondaryVfx: true,
    firefliesEnabled: true,
    fireflyStride: 1,
    fogDensity: 0.0102,
    drawDistance: 145,
    monsterLoadRadius: 56,
    lodMultiplier: 1.25,
    treeCastShadow: true,
  },
};

export const DEVICE_TIER_LABELS: Record<DeviceTier, string> = {
  android_basic: 'Android Básico',
  android_mid: 'Android Gama Media',
  android_high: 'Android Gama Alta',
  pc: 'PC / Escritorio',
};

/**
 * Pure device tier classifier. Never treats all Android phones equally:
 * inspects memory, CPU cores, WebGL version, GPU renderer family, and screen/DPR.
 */
export function classifyDeviceTier(input: DeviceClassificationInput): {
  tier: DeviceTier;
  recommendedQuality: GraphicsQualityId;
  isMobile: boolean;
  isAndroid: boolean;
} {
  const ua = input.userAgent || '';
  const gpu = (input.gpuRenderer || '').toLowerCase();
  const isAndroid = /android/i.test(ua);
  const isIos = /iphone|ipad|ipod/i.test(ua);
  const smallViewport = Math.min(input.screenWidth, input.screenHeight) <= 900;
  const isMobile = isAndroid || isIos || (input.maxTouchPoints > 1 && smallViewport);

  if (!isMobile) {
    // Desktop / PC
    const weakPcGpu =
      /intel.*(hd|uhd)\s*(4|5|6)[0-9]{2}|swiftshader|llvmpipe|software/i.test(gpu);
    if (input.webglVersion <= 1) {
      return { tier: 'pc', recommendedQuality: 'medium', isMobile: false, isAndroid: false };
    }
    return {
      tier: 'pc',
      recommendedQuality: weakPcGpu ? 'medium' : 'high',
      isMobile: false,
      isAndroid: false,
    };
  }

  // Mobile / Android scoring system based on real hardware signals
  let score = 0;

  // 1. RAM signal (Chrome/Android WebView exposes navigator.deviceMemory)
  if (input.deviceMemoryGb !== null) {
    if (input.deviceMemoryGb <= 2) score -= 3;
    else if (input.deviceMemoryGb <= 4) score += 0;
    else if (input.deviceMemoryGb <= 6) score += 2;
    else score += 3;
  }

  // 2. CPU core count
  if (input.hardwareConcurrency !== null) {
    if (input.hardwareConcurrency <= 4) score -= 2;
    else if (input.hardwareConcurrency <= 6) score += 0;
    else score += 1;
  }

  // 3. WebGL2 & texture capability
  if (input.webglVersion < 2) score -= 2;
  if (input.maxTextureSize >= 8192) score += 1;
  else if (input.maxTextureSize > 0 && input.maxTextureSize <= 2048) score -= 2;

  // 4. GPU family heuristic (Adreno, Mali, Xclipse, Immortalis, PowerVR, Apple)
  const isHighGpu =
    /adreno\s*\(tm\)\s*(7[0-9]{2}|6[6-9][0-9]|8[0-9]{2})/i.test(gpu) ||
    /immortalis|mali-g(715|720|78|77|710)|xclipse|apple\s*gpu/i.test(gpu);
  const isLowGpu =
    /adreno\s*\(tm\)\s*(3[0-9]{2}|4[0-9]{2}|50[0-9]|51[0-9]|610)/i.test(gpu) ||
    /mali-(t[0-9]+|400|450|g31|g51|g52)|powervr\s*(ge8|rogue)|tegra\s*3/i.test(gpu);

  if (isHighGpu) score += 3;
  else if (isLowGpu) score -= 3;

  // 5. Screen DPR + resolution hint when GPU string is masked
  const maxDim = Math.max(input.screenWidth, input.screenHeight);
  if (input.devicePixelRatio >= 3 && maxDim >= 800 && !isLowGpu) {
    score += 1;
  } else if (input.devicePixelRatio <= 1.5 && maxDim <= 740) {
    score -= 1;
  }

  if (score <= -2) {
    return {
      tier: 'android_basic',
      recommendedQuality: 'low',
      isMobile: true,
      isAndroid,
    };
  }
  if (score >= 3) {
    return {
      tier: 'android_high',
      recommendedQuality: 'high',
      isMobile: true,
      isAndroid,
    };
  }
  return {
    tier: 'android_mid',
    recommendedQuality: 'medium',
    isMobile: true,
    isAndroid,
  };
}

/**
 * Computes animation skeleton update stride for an entity.
 * Returns:
 *   0 => skip AnimationMixer.update completely (culled / offscreen)
 *   1 => update every frame (60 Hz)
 *   2 => update every 2nd frame (~30 Hz, accumulating dt)
 *   4 => update every 4th frame (~15 Hz, accumulating dt)
 */
export function getAnimationUpdateStride(
  lodTier: 'high' | 'medium' | 'low' | 'culled',
  inFrustum: boolean,
  batterySaver: boolean,
): 0 | 1 | 2 | 4 {
  if (!inFrustum || lodTier === 'culled') return 0;
  if (lodTier === 'low') return 4;
  if (lodTier === 'medium') return batterySaver ? 4 : 2;
  return batterySaver ? 2 : 1;
}

/**
 * Hysteresis-based Dynamic Resolution Scaling (DRS) controller.
 * Evaluates rolling frame times over a sustained window (default 3.5s)
 * so resolution never oscillates or flickers on brief frame spikes.
 */
export class DynamicResolutionController {
  private currentScale: number;
  private minScale: number;
  private maxScale: number;
  private targetFps: number;
  private enabled: boolean;

  private sampleTimeAcc = 0;
  private sampleFrames = 0;
  private cooldownSec = 0;

  private readonly windowSec: number;
  private readonly cooldownDuration: number;

  constructor(opts: {
    initialScale: number;
    minScale: number;
    maxScale: number;
    targetFps: number;
    enabled?: boolean;
    windowSec?: number;
    cooldownDuration?: number;
  }) {
    this.minScale = opts.minScale;
    this.maxScale = opts.maxScale;
    this.currentScale = Math.max(opts.minScale, Math.min(opts.maxScale, opts.initialScale));
    this.targetFps = opts.targetFps;
    this.enabled = opts.enabled ?? true;
    this.windowSec = opts.windowSec ?? 3.2;
    this.cooldownDuration = opts.cooldownDuration ?? 2.5;
  }

  public configure(opts: {
    initialScale?: number;
    minScale: number;
    maxScale: number;
    targetFps: number;
    enabled: boolean;
  }): void {
    this.minScale = opts.minScale;
    this.maxScale = opts.maxScale;
    this.targetFps = opts.targetFps;
    this.enabled = opts.enabled;
    if (opts.initialScale !== undefined) {
      this.currentScale = Math.max(this.minScale, Math.min(this.maxScale, opts.initialScale));
    } else {
      this.currentScale = Math.max(this.minScale, Math.min(this.maxScale, this.currentScale));
    }
    this.sampleTimeAcc = 0;
    this.sampleFrames = 0;
    this.cooldownSec = 1.0;
  }

  public getScale(): number {
    return this.currentScale;
  }

  /**
   * Feeds a frame duration in seconds. Returns `{ changed: true, scale }` ONLY when
   * sustained performance crosses a hysteresis threshold.
   */
  public recordFrame(dtSec: number): { changed: boolean; scale: number } {
    if (!this.enabled) return { changed: false, scale: this.currentScale };
    // Ignore huge pause spikes or zero dt
    if (dtSec <= 0.001 || dtSec > 0.5) return { changed: false, scale: this.currentScale };

    if (this.cooldownSec > 0) {
      this.cooldownSec = Math.max(0, this.cooldownSec - dtSec);
      return { changed: false, scale: this.currentScale };
    }

    this.sampleTimeAcc += dtSec;
    this.sampleFrames += 1;

    if (this.sampleTimeAcc < this.windowSec || this.sampleFrames < 12) {
      return { changed: false, scale: this.currentScale };
    }

    const avgFps = this.sampleFrames / this.sampleTimeAcc;
    this.sampleTimeAcc = 0;
    this.sampleFrames = 0;

    const downThreshold = this.targetFps * 0.82;
    const upThreshold = this.targetFps * 0.97;

    if (avgFps < downThreshold && this.currentScale > this.minScale + 0.005) {
      const next = Math.max(this.minScale, Number((this.currentScale - 0.08).toFixed(2)));
      if (next !== this.currentScale) {
        this.currentScale = next;
        this.cooldownSec = this.cooldownDuration;
        return { changed: true, scale: this.currentScale };
      }
    } else if (avgFps > upThreshold && this.currentScale < this.maxScale - 0.005) {
      const next = Math.min(this.maxScale, Number((this.currentScale + 0.05).toFixed(2)));
      if (next !== this.currentScale) {
        this.currentScale = next;
        this.cooldownSec = this.cooldownDuration * 1.4;
        return { changed: true, scale: this.currentScale };
      }
    }

    return { changed: false, scale: this.currentScale };
  }
}

function detectWebpSupport(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    c.width = 2;
    c.height = 2;
    return c.toDataURL('image/webp').startsWith('data:image/webp');
  } catch {
    return false;
  }
}

let cachedCapabilities: DeviceCapabilities | null = null;

/**
 * Inspects real browser / WebGL / hardware APIs once (with optional live WebGL context).
 * Never fabricates unavailable metrics: missing RAM / Battery / Thermal APIs are marked explicitly null/unsupported.
 */
export function detectDeviceCapabilities(
  existingGl?: WebGLRenderingContext | WebGL2RenderingContext | null,
): DeviceCapabilities {
  if (cachedCapabilities && !existingGl) return cachedCapabilities;

  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    const fallback: DeviceCapabilities = {
      tier: 'pc',
      tierLabel: DEVICE_TIER_LABELS.pc,
      recommendedQuality: 'high',
      isMobile: false,
      isAndroid: false,
      isCapacitor: false,
      isSoftwareGl: false,
      deviceMemoryGb: null,
      hardwareConcurrency: null,
      screenWidth: 1440,
      screenHeight: 900,
      nativeDpr: 1,
      webglVersion: 2,
      gpuRenderer: 'Unknown',
      maxTextureSize: 4096,
      maxAnisotropy: 4,
      compressedTextures: { astc: false, etc2: false, s3tc: false, bptc: false, webp: false },
      battery: { supported: false, level: null, charging: null },
      thermalApiAvailable: false,
      thermalLabel: 'No disponible en API web',
    };
    return fallback;
  }

  let gl: WebGLRenderingContext | WebGL2RenderingContext | null = existingGl ?? null;
  let tempCanvas: HTMLCanvasElement | null = null;
  let webglVersion: 0 | 1 | 2 = 0;

  if (!gl) {
    try {
      tempCanvas = document.createElement('canvas');
      gl = tempCanvas.getContext('webgl2', { powerPreference: 'high-performance' });
      if (gl) {
        webglVersion = 2;
      } else {
        gl =
          tempCanvas.getContext('webgl') ||
          (tempCanvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
        if (gl) webglVersion = 1;
      }
    } catch {
      gl = null;
    }
  } else {
    webglVersion = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext ? 2 : 1;
  }

  let gpuRenderer = 'Desconocido';
  let maxTextureSize = 2048;
  let maxAnisotropy = 1;
  const compressedTextures: CompressedTextureSupport = {
    astc: false,
    etc2: false,
    s3tc: false,
    bptc: false,
    webp: detectWebpSupport(),
  };

  if (gl) {
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      gpuRenderer = String(
        dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      );
      maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 2048;

      const anisoExt =
        gl.getExtension('EXT_texture_filter_anisotropic') ||
        gl.getExtension('MOZ_EXT_texture_filter_anisotropic') ||
        gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
      if (anisoExt) {
        maxAnisotropy = Number(gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) || 1;
      }

      compressedTextures.astc = Boolean(gl.getExtension('WEBGL_compressed_texture_astc'));
      compressedTextures.etc2 = Boolean(gl.getExtension('WEBGL_compressed_texture_etc'));
      compressedTextures.s3tc = Boolean(gl.getExtension('WEBGL_compressed_texture_s3tc'));
      compressedTextures.bptc = Boolean(gl.getExtension('EXT_texture_compression_bptc'));
    } catch {
      // Ignore restricted WebGL parameter queries
    }
  }

  // Release temporary probe WebGL context cleanly so we never leak contexts
  if (tempCanvas && gl) {
    try {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      // ignore
    }
  }

  const navAny = navigator as Navigator & {
    deviceMemory?: number;
    getBattery?: () => Promise<{ level: number; charging: boolean }>;
  };
  const winAny = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } };

  const deviceMemoryGb =
    typeof navAny.deviceMemory === 'number' && Number.isFinite(navAny.deviceMemory)
      ? navAny.deviceMemory
      : null;
  const hardwareConcurrency =
    typeof navigator.hardwareConcurrency === 'number' && Number.isFinite(navigator.hardwareConcurrency)
      ? navigator.hardwareConcurrency
      : null;

  const screenWidth = window.screen?.width || window.innerWidth || 1280;
  const screenHeight = window.screen?.height || window.innerHeight || 720;
  const nativeDpr = window.devicePixelRatio || 1;
  const isSoftwareGl = /swiftshader|llvmpipe|software|mesa offscreen|angle.*swiftshader/i.test(
    gpuRenderer,
  );
  const isCapacitor = Boolean(winAny.Capacitor?.isNativePlatform?.());

  const classification = classifyDeviceTier({
    userAgent: navigator.userAgent || '',
    maxTouchPoints: navigator.maxTouchPoints || 0,
    screenWidth,
    screenHeight,
    devicePixelRatio: nativeDpr,
    deviceMemoryGb,
    hardwareConcurrency,
    gpuRenderer,
    webglVersion,
    maxTextureSize,
  });

  const caps: DeviceCapabilities = {
    tier: classification.tier,
    tierLabel: DEVICE_TIER_LABELS[classification.tier],
    recommendedQuality: classification.recommendedQuality,
    isMobile: classification.isMobile,
    isAndroid: classification.isAndroid,
    isCapacitor,
    isSoftwareGl,
    deviceMemoryGb,
    hardwareConcurrency,
    screenWidth,
    screenHeight,
    nativeDpr,
    webglVersion,
    gpuRenderer,
    maxTextureSize,
    maxAnisotropy,
    compressedTextures,
    battery: {
      supported: typeof navAny.getBattery === 'function',
      level: null,
      charging: null,
    },
    thermalApiAvailable: false,
    thermalLabel: 'No disponible en API web',
  };

  cachedCapabilities = caps;

  // Populate real battery status asynchronously if browser supports Battery Status API
  if (typeof navAny.getBattery === 'function') {
    navAny
      .getBattery()
      .then((bat) => {
        if (!bat) return;
        caps.battery = {
          supported: true,
          level: Math.round(bat.level * 100),
          charging: Boolean(bat.charging),
        };
      })
      .catch(() => {
        caps.battery = { supported: false, level: null, charging: null };
      });
  }

  return caps;
}

// === REAL-TIME PERFORMANCE METRICS BUS (ZERO 60HZ REACT RE-RENDERS) ===

export interface LivePerformanceMetrics {
  fps: number;
  avgFps: number | null;
  frameTimeMs: number;
  renderWidth: number;
  renderHeight: number;
  cssWidth: number;
  cssHeight: number;
  effectiveDpr: number;
  renderScale: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  visibleMonsters: number;
  totalMonsters: number;
  loadedMonsterGlbs: number;
  visibleNpcs: number;
  activeParticles: number;
  activeLights: number;
  activeAnimations: number;
  simultaneousSounds: number;
  profileId: GraphicsQualityId;
  profileLabel: string;
  targetFps: number;
  batterySaver: boolean;
  drsEnabled: boolean;
  bloomActive: boolean;
  shadowsActive: boolean;
  jsHeapMb: number | null; // ONLY populated if browser exposes performance.memory
  deviceMemoryGb: number | null;
  batteryLevel: number | null;
  batteryCharging: boolean | null;
  tierLabel: string;
  gpuRenderer: string;
  thermalLabel: string;
}

type PerfListener = (metrics: LivePerformanceMetrics) => void;

class PerfMetricsBus {
  private latest: LivePerformanceMetrics | null = null;
  private listeners = new Set<PerfListener>();

  public publish(metrics: LivePerformanceMetrics): void {
    this.latest = metrics;
    for (const listener of this.listeners) {
      listener(metrics);
    }
  }

  public getLatest(): LivePerformanceMetrics | null {
    return this.latest;
  }

  public subscribe(listener: PerfListener): () => void {
    this.listeners.add(listener);
    if (this.latest) listener(this.latest);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const perfMetricsBus = new PerfMetricsBus();
