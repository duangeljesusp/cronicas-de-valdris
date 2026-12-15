import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CharacterAppearance,
  EquipmentTierPreview,
  HeroAnimationPreview,
  StudioCameraPreset,
  WingStyleId,
} from '../characters/characterAppearance';
import {
  computeStudioCameraFraming,
  ModelBoundsMetrics,
  StudioCameraTarget,
} from '../characters/glbFramingMath';
import {
  buildKnightCharacterRig,
  HeroCharacterRig,
  HeroGlbStatusEvent,
} from '../characters/knightMeshBuilder';
import { CharacterClassId } from '../classes/classDefinitions';
import { EquipmentState } from '../equipment/equipmentSystem';
import { useGameStore } from '../game/gameStore';
import { GRAPHICS_PROFILES } from '../performance/mobilePerformanceEngine';

interface CharacterForgeCanvasProps {
  classId: CharacterClassId;
  appearance: CharacterAppearance;
  equipment: EquipmentState;
  previewTier: EquipmentTierPreview;
  cameraPreset: StudioCameraPreset;
  animationPreview: HeroAnimationPreview;
  zoomFactor: number;
  yawCommand: { seq: number; delta: number };
  glbReloadSeq?: number;
  onGlbStatusChange?: (status: HeroGlbStatusEvent) => void;
}

const DEFAULT_HERO_BOUNDS: ModelBoundsMetrics = {
  height: 1.88,
  width: 0.9,
  depth: 0.65,
  radius: 1.05,
  centerY: 0.94,
  headY: 1.68,
};

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createStudioContactShadow(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  g.addColorStop(0, 'rgba(0,0,0,0.72)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.28)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStudioStoneTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#181d27';
  ctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    const y = row * 32;
    const off = (row % 2) * 32;
    for (let col = -1; col < 5; col++) {
      const x = col * 64 + off;
      const shade = 26 + ((row * 7 + col * 13) & 15);
      ctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 11})`;
      ctx.fillRect(x + 2, y + 2, 60, 28);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

function createPedestalRuneTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  ctx.translate(128, 128);
  ctx.strokeStyle = 'rgba(235, 188, 96, 0.72)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 110, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 92, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 94, Math.sin(a) * 94);
    ctx.lineTo(Math.cos(a) * 108, Math.sin(a) * 108);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Dedicated isolated 3D Studio Showcase Viewport for "Forja tu Personaje".
 * Renders ONLY the selected rigged .GLB hero on a carved medieval stone pedestal with
 * exact BoundingBox/BoundingSphere auto-framing and balanced 3-point studio lighting.
 */
export const CharacterForgeCanvas: React.FC<CharacterForgeCanvasProps> = ({
  classId,
  appearance,
  equipment,
  previewTier,
  cameraPreset,
  animationPreview,
  zoomFactor,
  yawCommand,
  glbReloadSeq = 0,
  onGlbStatusChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<HeroCharacterRig | null>(null);
  const cameraPresetRef = useRef<StudioCameraPreset>(cameraPreset);
  const zoomRef = useRef<number>(zoomFactor);
  const userYawRef = useRef<number>(0.14);
  const targetYawRef = useRef<number>(0.14);
  const lastYawSeqRef = useRef<number>(0);
  const lastReloadSeqRef = useRef<number>(glbReloadSeq);
  const onGlbStatusRef = useRef(onGlbStatusChange);
  const boundsRef = useRef<ModelBoundsMetrics>(DEFAULT_HERO_BOUNDS);
  const aspectRef = useRef<number>(1.15);
  const presetsRef = useRef<Record<StudioCameraPreset, StudioCameraTarget>>(
    computeStudioCameraFraming(DEFAULT_HERO_BOUNDS, 34, 1.15),
  );

  cameraPresetRef.current = cameraPreset;
  zoomRef.current = zoomFactor;
  onGlbStatusRef.current = onGlbStatusChange;

  // Apply explicit rotate button commands
  useEffect(() => {
    if (yawCommand.seq !== lastYawSeqRef.current) {
      lastYawSeqRef.current = yawCommand.seq;
      targetYawRef.current += yawCommand.delta;
    }
  }, [yawCommand]);

  // Reset hero yaw cleanly when switching camera presets
  useEffect(() => {
    targetYawRef.current = presetsRef.current[cameraPreset].heroYaw;
  }, [cameraPreset]);

  // Live sync hero class, customization, helmet, wings & equipment tier
  useEffect(() => {
    const rig = rigRef.current;
    if (!rig) return;
    rig.applyClassAppearance(classId, appearance);
    rig.applyEquipmentVisuals(
      equipment,
      appearance.wingStyle !== 'none',
      previewTier,
      appearance.wingStyle as WingStyleId,
    );
  }, [classId, appearance, equipment, previewTier]);

  // Force GLB reload when user uploads or resets a custom .GLB override
  useEffect(() => {
    if (glbReloadSeq !== lastReloadSeqRef.current) {
      lastReloadSeqRef.current = glbReloadSeq;
      rigRef.current?.reloadClassGlb(classId);
    }
  }, [glbReloadSeq, classId]);

  // Live sync studio animation preview
  useEffect(() => {
    rigRef.current?.playStudioPreviewClip(animationPreview);
  }, [animationPreview]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    aspectRef.current = width / height;
    presetsRef.current = computeStudioCameraFraming(boundsRef.current, 34, aspectRef.current);

    const activeProfile = GRAPHICS_PROFILES[useGameStore.getState().graphicsQuality];
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && activeProfile.id !== 'low',
      powerPreference: useGameStore.getState().batterySaverMode ? 'low-power' : 'high-performance',
      stencil: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, activeProfile.maxDpr),
    );
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl && activeProfile.shadowsEnabled;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0f17);
    scene.fog = new THREE.FogExp2(0x0b0f17, 0.048);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.08, 60);
    const initialTarget = presetsRef.current[cameraPresetRef.current];
    camera.position.set(...initialTarget.pos);
    camera.lookAt(...initialTarget.look);

    // === BALANCED 3-POINT DARK-FANTASY STUDIO LIGHTING (Controlled IBL, Warm Key, Cool Fill, Rim) ===
    const hemiLight = new THREE.HemisphereLight(0xc2d8f0, 0x251e18, 0.58);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1de, 1.62);
    keyLight.position.set(3.0, 4.8, 4.2);
    keyLight.castShadow = !isSoftwareGl && activeProfile.shadowsEnabled;
    const forgeShadowSize = Math.min(1024, activeProfile.shadowMapSize);
    keyLight.shadow.mapSize.set(forgeShadowSize, forgeShadowSize);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 16;
    keyLight.shadow.camera.left = -2.4;
    keyLight.shadow.camera.right = 2.4;
    keyLight.shadow.camera.top = 2.8;
    keyLight.shadow.camera.bottom = -1.0;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x82b4e8, 0.72);
    fillLight.position.set(-3.6, 2.3, 3.0);
    scene.add(fillLight);

    const faceLight = new THREE.DirectionalLight(0xffeed9, 0.36);
    faceLight.position.set(0.3, 1.85, 3.4);
    scene.add(faceLight);

    const rimLight = new THREE.DirectionalLight(0xf3c06c, 1.15);
    rimLight.position.set(-1.8, 3.6, -4.0);
    scene.add(rimLight);

    const underGlow = new THREE.PointLight(0x38bdf8, 0.75, 5.5, 1.8);
    underGlow.position.set(0, 0.22, 0.35);
    scene.add(underGlow);

    // === MEDIEVAL EXHIBITION ALCOVE & CARVED STONE PEDESTAL (ISOLATED FROM WORLD) ===
    const stoneTex = createStudioStoneTexture();
    const runeTex = createPedestalRuneTexture();
    const shadowTex = createStudioContactShadow();

    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x28303e,
      map: stoneTex,
      roughness: 0.82,
      metalness: 0.12,
    });
    const trimGoldMat = new THREE.MeshStandardMaterial({
      color: 0xc59746,
      roughness: 0.32,
      metalness: 0.78,
    });

    const plinthBase = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.68, 0.22, 8), stoneMat);
    plinthBase.position.y = -0.22;
    plinthBase.receiveShadow = true;
    const plinthTop = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.36, 0.14, 8), stoneMat);
    plinthTop.position.y = -0.07;
    plinthTop.receiveShadow = true;
    const plinthTrim = new THREE.Mesh(new THREE.TorusGeometry(1.24, 0.028, 8, 8), trimGoldMat);
    plinthTrim.rotation.x = Math.PI / 2;
    plinthTrim.rotation.z = Math.PI / 8;
    plinthTrim.position.y = 0.0;

    const runeDisc = new THREE.Mesh(
      new THREE.CircleGeometry(1.12, 32),
      new THREE.MeshBasicMaterial({
        map: runeTex,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      }),
    );
    runeDisc.rotation.x = -Math.PI / 2;
    runeDisc.position.y = 0.008;

    const studioFloor = new THREE.Mesh(
      new THREE.CircleGeometry(14, 32),
      new THREE.MeshStandardMaterial({ color: 0x0f141f, roughness: 0.92, metalness: 0.08 }),
    );
    studioFloor.rotation.x = -Math.PI / 2;
    studioFloor.position.y = -0.33;
    studioFloor.receiveShadow = true;

    const backdropGroup = new THREE.Group();
    const colPositions: [number, number][] = [
      [-3.4, -3.4],
      [3.4, -3.4],
      [-5.6, -1.8],
      [5.6, -1.8],
    ];
    for (const [cx, cz] of colPositions) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 6.2, 10), stoneMat);
      col.position.set(cx, 2.7, cz);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.32, 0.28, 10), trimGoldMat);
      cap.position.set(cx, 5.65, cz);
      backdropGroup.add(col, cap);
    }
    const backArch = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.22, 8, 28, Math.PI), stoneMat);
    backArch.position.set(0, 2.6, -3.4);
    backdropGroup.add(backArch);

    scene.add(plinthBase, plinthTop, plinthTrim, runeDisc, studioFloor, backdropGroup);

    // Subtle floating golden dust motes
    const moteCount = 32;
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const ang = (i / moteCount) * Math.PI * 2;
      const r = 1.15 + (i % 5) * 0.44;
      motePos[i * 3] = Math.cos(ang) * r;
      motePos[i * 3 + 1] = 0.3 + ((i * 37) % 100) * 0.024;
      motePos[i * 3 + 2] = Math.sin(ang) * r;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const motes = new THREE.Points(
      moteGeo,
      new THREE.PointsMaterial({
        color: 0xfde68a,
        size: 0.04,
        transparent: true,
        opacity: 0.48,
      }),
    );
    scene.add(motes);

    // === HERO RIG (EXACT SAME RIGGED .GLB MODEL AS LIVE GAME!) ===
    const heroRig = buildKnightCharacterRig(shadowTex);
    heroRig.setGlbStatusListener((ev) => {
      if (ev.bounds) {
        boundsRef.current = ev.bounds;
        presetsRef.current = computeStudioCameraFraming(ev.bounds, 34, aspectRef.current);
      }
      onGlbStatusRef.current?.(ev);
    });
    heroRig.applyClassAppearance(classId, appearance);
    heroRig.applyEquipmentVisuals(
      equipment,
      appearance.wingStyle !== 'none',
      previewTier,
      appearance.wingStyle as WingStyleId,
    );
    heroRig.playStudioPreviewClip(animationPreview);
    heroRig.root.position.set(0, 0, 0);
    scene.add(heroRig.root);
    rigRef.current = heroRig;

    // Interactive pointer drag to rotate hero 360°
    let dragging = false;
    let lastX = 0;
    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      renderer.domElement.setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      targetYawRef.current += dx * 0.012;
    };
    const onPointerUp = (e: PointerEvent) => {
      dragging = false;
      if (renderer.domElement.hasPointerCapture(e.pointerId)) {
        renderer.domElement.releasePointerCapture(e.pointerId);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);

    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      aspectRef.current = w / h;
      presetsRef.current = computeStudioCameraFraming(boundsRef.current, 34, aspectRef.current);
      camera.aspect = aspectRef.current;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let disposed = false;
    let frameId = 0;
    let lastTs = performance.now();
    let elapsed = 0;

    const currentCamPos = new THREE.Vector3(...initialTarget.pos);
    const currentLook = new THREE.Vector3(...initialTarget.look);
    const desiredCamPos = new THREE.Vector3();
    const desiredLook = new THREE.Vector3();

    const step = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      elapsed += dt;

      // Smooth damped BoundingBox-framed camera preset & zoom
      const presetCfg = presetsRef.current[cameraPresetRef.current];
      const zScale = 1 / Math.max(0.65, Math.min(1.65, zoomRef.current));
      desiredLook.set(...presetCfg.look);
      desiredCamPos
        .set(...presetCfg.pos)
        .sub(desiredLook)
        .multiplyScalar(zScale)
        .add(desiredLook);

      const damp = 1 - Math.exp(-8 * dt);
      currentCamPos.lerp(desiredCamPos, damp);
      currentLook.lerp(desiredLook, damp);
      camera.position.copy(currentCamPos);
      camera.lookAt(currentLook);

      // Smooth damped hero rotation
      userYawRef.current += (targetYawRef.current - userYawRef.current) * Math.min(1, dt * 10);
      heroRig.root.rotation.y = userYawRef.current;

      heroRig.updateAnimation({
        dt,
        elapsed,
        speedRatio: 0,
        attackAnimTimer: 0,
        skillAnimType: 'none',
        aegisActive: false,
        mounted: false,
        hurtFlash: 0,
        studioMode: true,
      });

      runeDisc.rotation.z = elapsed * 0.16;
      motes.rotation.y = elapsed * 0.12;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (gl && typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed) {
              if (sync) gl.deleteSync(sync);
              return;
            }
            const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
            if (status === gl.UNSIGNALED) {
              frameId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl.deleteSync(sync);
              frameId = window.setTimeout(() => step(performance.now()), 75);
            }
          };
          frameId = window.setTimeout(poll, 5);
        } else {
          frameId = window.setTimeout(() => step(performance.now()), 85);
        }
      } else {
        frameId = requestAnimationFrame(step);
      }
    };

    let bgPaused = false;
    const pauseBg = () => {
      bgPaused = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
    };
    const resumeBg = () => {
      if (!bgPaused || disposed) return;
      bgPaused = false;
      lastTs = performance.now();
      frameId = isSoftwareGl
        ? window.setTimeout(() => step(performance.now()), 75)
        : requestAnimationFrame(step);
    };
    const onVisChange = () => {
      if (document.hidden) pauseBg();
      else resumeBg();
    };
    document.addEventListener('visibilitychange', onVisChange);
    document.addEventListener('pause', pauseBg);
    document.addEventListener('resume', resumeBg);

    renderer.render(scene, camera);
    frameId = isSoftwareGl
      ? window.setTimeout(() => step(performance.now()), 75)
      : requestAnimationFrame(step);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisChange);
      document.removeEventListener('pause', pauseBg);
      document.removeEventListener('resume', resumeBg);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      heroRig.setGlbStatusListener(null);
      heroRig.dispose();
      stoneTex.dispose();
      runeTex.dispose();
      shadowTex.dispose();
      envTex.dispose();
      renderer.dispose();
      rigRef.current = null;
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      data-testid="character-forge-studio-3d"
      className="w-full h-full cursor-grab active:cursor-grabbing select-none"
    />
  );
};
