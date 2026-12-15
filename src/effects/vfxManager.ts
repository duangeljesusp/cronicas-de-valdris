import * as THREE from 'three';
import {
  CombatActionStyle,
  CombatEventPayload,
  DamageElement,
  ImpactMaterial,
  WeaponArchetype,
} from '../combat/combatEvents';
import { getWalkableGroundHeight } from '../world/terrainHeightfield';

interface PooledParticle {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  colorHex: number;
  gravity: number;
}

interface PooledSpark {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  length: number;
  colorHex: number;
}

interface PooledDebris {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  vrx: number;
  vry: number;
  scale: number;
  colorHex: number;
}

interface ActiveRingVfx {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

interface ActiveSlashArc {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  startRotY: number;
  sweepDir: number;
  sweepSpan: number;
  tiltX: number;
  tiltZ: number;
  startScale: number;
  endScale: number;
}

interface ActiveProjectile {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  colorHex: number;
  secondaryHex: number;
  element: DamageElement;
  spinSpeed: number;
  arcHeight: number;
  trailAccum: number;
}

interface ActiveRuneCircle {
  group: THREE.Group;
  outerMat: THREE.MeshBasicMaterial;
  innerMat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  targetScale: number;
  spinSpeed: number;
}

interface ActiveLightningArc {
  line: THREE.LineSegments;
  mat: THREE.LineBasicMaterial;
  positions: Float32Array;
  life: number;
  maxLife: number;
}

interface ActiveShieldDome {
  mesh: THREE.Mesh;
  wireMesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  wireMat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  baseScale: number;
}

interface ActiveGroundDecal {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  scale: number;
  baseOpacity: number;
}

interface PooledImpactLight {
  light: THREE.PointLight;
  life: number;
  maxLife: number;
  baseIntensity: number;
}

const MAX_PARTICLES = 180;
const MAX_SPARKS = 96;
const MAX_DEBRIS = 64;
const MAX_RINGS = 14;
const MAX_SLASHES = 12;
const MAX_PROJECTILES = 12;
const MAX_RUNE_CIRCLES = 6;
const MAX_LIGHTNING_ARCS = 5;
const LIGHTNING_SEGMENTS = 18;
const MAX_SHIELD_DOMES = 2;
const MAX_GROUND_DECALS = 8;
const MAX_IMPACT_LIGHTS = 2;

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _lookTarget = new THREE.Vector3();

export function elementColor(element: DamageElement, fallbackHex: number): number {
  switch (element) {
    case 'fire':
      return 0xf97316;
    case 'ice':
      return 0x67e8f9;
    case 'lightning':
      return 0x38bdf8;
    case 'earth':
      return 0xd97706;
    case 'holy':
      return 0xfde047;
    case 'void':
      return 0xa855f7;
    case 'arcane':
      return 0x818cf8;
    case 'poison':
      return 0x84cc16;
    default:
      return fallbackHex;
  }
}

export function elementSecondaryColor(element: DamageElement, primaryHex: number): number {
  switch (element) {
    case 'fire':
      return 0xfef08a;
    case 'ice':
      return 0xe0f2fe;
    case 'lightning':
      return 0xe0f2fe;
    case 'earth':
      return 0x78716c;
    case 'holy':
      return 0xffffff;
    case 'void':
      return 0xf43f5e;
    case 'arcane':
      return 0x22d3ee;
    case 'poison':
      return 0x10b981;
    default:
      return primaryHex;
  }
}

export function materialTint(material: ImpactMaterial): number {
  switch (material) {
    case 'armor':
      return 0xfbbf24;
    case 'shield':
      return 0x38bdf8;
    case 'stone':
      return 0x94a3b8;
    case 'wood':
      return 0xb45309;
    case 'bone':
      return 0xe2e8f0;
    case 'crystal':
      return 0x67e8f9;
    case 'energy':
      return 0xc084fc;
    case 'flesh':
    default:
      return 0xdc2626;
  }
}

/**
 * Builds a tapered crescent blade ribbon BufferGeometry on the XY plane (later rotated into world swing plane)
 * with vertex colors fading from white-hot outer cutting edge to soft trail and razor-sharp tips.
 */
function createTaperedSlashGeometry(
  arcSpanRad: number,
  innerRadius: number,
  outerRadius: number,
  segments: number,
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const vertCount = (segments + 1) * 2;
  const positions = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const indices: number[] = [];

  const startAngle = -arcSpanRad * 0.5;
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const angle = startAngle + u * arcSpanRad;
    const taper = Math.pow(Math.sin(u * Math.PI), 0.62);
    const width = (outerRadius - innerRadius) * taper;
    const rOuter = outerRadius - (1 - taper) * 0.14;
    const rInner = Math.max(0.25, rOuter - width);

    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    // Outer razor edge vertex (bright core)
    const oIdx = i * 2;
    positions[oIdx * 3] = cos * rOuter;
    positions[oIdx * 3 + 1] = sin * rOuter;
    positions[oIdx * 3 + 2] = 0;

    const tipFade = Math.min(1, taper * 1.25);
    colors[oIdx * 3] = tipFade;
    colors[oIdx * 3 + 1] = tipFade;
    colors[oIdx * 3 + 2] = tipFade;

    // Inner trailing edge vertex (softer wake)
    const iIdx = oIdx + 1;
    positions[iIdx * 3] = cos * rInner;
    positions[iIdx * 3 + 1] = sin * rInner;
    positions[iIdx * 3 + 2] = 0;

    const trailFade = tipFade * 0.24;
    colors[iIdx * 3] = trailFade;
    colors[iIdx * 3 + 1] = trailFade;
    colors[iIdx * 3 + 2] = trailFade;

    if (i < segments) {
      const a = oIdx;
      const b = iIdx;
      const c = oIdx + 2;
      const d = iIdx + 2;
      indices.push(a, b, c, b, d, c);
    }
  }

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Zero-GC pooled 3D VFX system for combat impacts, sparks, faceted debris,
 * tapered blade slash ribbons, material-aware hit signatures, distinct elemental magic,
 * ranged projectiles, rune circles, branched lightning, parry domes, ground decals, and impact lights.
 */
export class VfxManager {
  private particles: PooledParticle[] = [];
  private particleMesh: THREE.InstancedMesh;

  private sparks: PooledSpark[] = [];
  private sparkMesh: THREE.InstancedMesh;

  private debris: PooledDebris[] = [];
  private debrisMesh: THREE.InstancedMesh;

  private rings: ActiveRingVfx[] = [];
  private slashes: ActiveSlashArc[] = [];
  private slashCrescentGeo: THREE.BufferGeometry;
  private slashSpinGeo: THREE.BufferGeometry;
  private slashParity = 1;

  private projectiles: ActiveProjectile[] = [];
  private arrowProjGeo: THREE.BufferGeometry;
  private lanceProjGeo: THREE.BufferGeometry;
  private orbProjGeo: THREE.BufferGeometry;

  private runeCircles: ActiveRuneCircle[] = [];
  private lightningArcs: ActiveLightningArc[] = [];
  private shieldDomes: ActiveShieldDome[] = [];
  private groundDecals: ActiveGroundDecal[] = [];
  private impactLights: PooledImpactLight[] = [];

  private targetRing: THREE.Mesh;
  private clickMarker: THREE.Mesh;
  private clickMarkerLife = 0;
  private levelPillar: THREE.Mesh;
  private levelPillarLife = 0;
  private judgmentBeam: THREE.Mesh;
  private judgmentCoreBeam: THREE.Mesh;
  private judgmentBeamLife = 0;

  private particleMultiplier = 1.0;
  private maxActiveParticles = MAX_PARTICLES;
  private allowSecondaryVfx = true;
  private activeParticleCount = 0;
  private hasActiveParticles = false;
  private hasActiveSparks = false;
  private hasActiveDebris = false;
  private sceneRef: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.sceneRef = scene;

    // 1. Pooled glowing particle InstancedMesh
    const pGeo = new THREE.OctahedronGeometry(0.14, 0);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleMesh.frustumCulled = false;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        life: 0,
        maxLife: 1,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        scale: 0,
        colorHex: 0xffffff,
        gravity: 9.8,
      });
      _dummy.position.set(0, -100, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      _color.setHex(0xffffff);
      this.particleMesh.setColorAt(i, _color);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    scene.add(this.particleMesh);

    // 1b. Pooled velocity-oriented spark & splinter shard streaks
    const spGeo = new THREE.BoxGeometry(0.036, 0.036, 0.48);
    const spMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(spGeo, spMat, MAX_SPARKS);
    this.sparkMesh.frustumCulled = false;
    for (let i = 0; i < MAX_SPARKS; i++) {
      this.sparks.push({
        active: false,
        life: 0,
        maxLife: 0.25,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        length: 1,
        colorHex: 0xfbbf24,
      });
      _dummy.position.set(0, -100, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, _dummy.matrix);
      _color.setHex(0xfbbf24);
      this.sparkMesh.setColorAt(i, _color);
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    scene.add(this.sparkMesh);

    // 1c. Pooled faceted debris chunks (stone/bone/crystal/wood shrapnel)
    const debGeo = new THREE.DodecahedronGeometry(0.11, 0);
    const debMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.68,
      metalness: 0.22,
    });
    this.debrisMesh = new THREE.InstancedMesh(debGeo, debMat, MAX_DEBRIS);
    this.debrisMesh.frustumCulled = false;
    for (let i = 0; i < MAX_DEBRIS; i++) {
      this.debris.push({
        active: false,
        life: 0,
        maxLife: 0.6,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        vrx: 0,
        vry: 0,
        scale: 1,
        colorHex: 0x94a3b8,
      });
      _dummy.position.set(0, -100, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      this.debrisMesh.setMatrixAt(i, _dummy.matrix);
      _color.setHex(0x94a3b8);
      this.debrisMesh.setColorAt(i, _color);
    }
    this.debrisMesh.instanceMatrix.needsUpdate = true;
    scene.add(this.debrisMesh);

    // 2. Pooled expanding ground shockwave rings
    const ringGeo = new THREE.RingGeometry(0.72, 1.0, 32);
    for (let i = 0; i < MAX_RINGS; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      scene.add(mesh);
      this.rings.push({ mesh, mat, life: 0, maxLife: 0.45, startScale: 0.5, endScale: 4 });
    }

    // 3. Pooled tapered 3D crescent sword slash ribbons
    this.slashCrescentGeo = createTaperedSlashGeometry(Math.PI * 0.86, 1.02, 2.08, 26);
    this.slashSpinGeo = createTaperedSlashGeometry(Math.PI * 1.62, 1.18, 2.55, 34);
    for (let i = 0; i < MAX_SLASHES; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        vertexColors: true,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(this.slashCrescentGeo, mat);
      mesh.rotation.order = 'YXZ';
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      scene.add(mesh);
      this.slashes.push({
        mesh,
        mat,
        life: 0,
        maxLife: 0.24,
        startRotY: 0,
        sweepDir: 1,
        sweepSpan: 1.65,
        tiltX: -Math.PI / 2,
        tiltZ: 0,
        startScale: 0.9,
        endScale: 1.15,
      });
    }

    // 3b. Pooled ranged projectiles with 3 reusable geometries (arrow/bolt, energy lance, elemental orb)
    this.arrowProjGeo = new THREE.CylinderGeometry(0.025, 0.055, 1.15, 5);
    this.arrowProjGeo.rotateX(Math.PI / 2);
    this.lanceProjGeo = new THREE.ConeGeometry(0.14, 1.24, 6);
    this.lanceProjGeo.rotateX(Math.PI / 2);
    this.orbProjGeo = new THREE.OctahedronGeometry(0.24, 0);
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(this.lanceProjGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.projectiles.push({
        mesh,
        mat,
        life: 0,
        maxLife: 0.22,
        fromX: 0,
        fromZ: 0,
        toX: 0,
        toZ: 0,
        colorHex: 0x38bdf8,
        secondaryHex: 0xe0f2fe,
        element: 'physical',
        spinSpeed: 0,
        arcHeight: 0.28,
        trailAccum: 0,
      });
    }

    // 3c. Pooled rotating 3D magic rune circles (ground ring + inner hex ring)
    const runeOuterGeo = new THREE.RingGeometry(0.86, 1.0, 28);
    const runeInnerGeo = new THREE.RingGeometry(0.46, 0.56, 6);
    for (let i = 0; i < MAX_RUNE_CIRCLES; i++) {
      const group = new THREE.Group();
      const outerMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const innerMat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const outerMesh = new THREE.Mesh(runeOuterGeo, outerMat);
      outerMesh.rotation.x = -Math.PI / 2;
      const innerMesh = new THREE.Mesh(runeInnerGeo, innerMat);
      innerMesh.rotation.x = -Math.PI / 2;
      innerMesh.position.y = 0.015;
      group.add(outerMesh, innerMesh);
      group.visible = false;
      scene.add(group);
      this.runeCircles.push({
        group,
        outerMat,
        innerMat,
        life: 0,
        maxLife: 0.65,
        targetScale: 2.2,
        spinSpeed: 2.4,
      });
    }

    // 3d. Pooled branched 3D lightning arcs
    for (let i = 0; i < MAX_LIGHTNING_ARCS; i++) {
      const positions = new Float32Array(LIGHTNING_SEGMENTS * 2 * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.LineBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      });
      const line = new THREE.LineSegments(geo, mat);
      line.frustumCulled = false;
      line.visible = false;
      scene.add(line);
      this.lightningArcs.push({
        line,
        mat,
        positions,
        life: 0,
        maxLife: 0.22,
      });
    }

    // 3e. Pooled energy parry / block shield domes
    const domeGeo = new THREE.IcosahedronGeometry(1.12, 1);
    for (let i = 0; i < MAX_SHIELD_DOMES; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const wireMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0,
        wireframe: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(domeGeo, mat);
      const wireMesh = new THREE.Mesh(domeGeo, wireMat);
      mesh.add(wireMesh);
      mesh.visible = false;
      scene.add(mesh);
      this.shieldDomes.push({
        mesh,
        wireMesh,
        mat,
        wireMat,
        life: 0,
        maxLife: 0.34,
        baseScale: 1.0,
      });
    }

    // 3f. Pooled ground crack / scorch / poison pool decals
    const decalGeo = new THREE.RingGeometry(0.14, 1.0, 12);
    for (let i = 0; i < MAX_GROUND_DECALS; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x1e293b,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(decalGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      scene.add(mesh);
      this.groundDecals.push({
        mesh,
        mat,
        life: 0,
        maxLife: 1.6,
        scale: 1.6,
        baseOpacity: 0.62,
      });
    }

    // 3g. Pooled transient impact PointLights (guarded by allowSecondaryVfx)
    for (let i = 0; i < MAX_IMPACT_LIGHTS; i++) {
      const light = new THREE.PointLight(0xfbbf24, 0, 9.5, 1.8);
      light.visible = false;
      scene.add(light);
      this.impactLights.push({
        light,
        life: 0,
        maxLife: 0.16,
        baseIntensity: 4.5,
      });
    }

    // 4. Persistent selected enemy target ring
    this.targetRing = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.38, 32),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.targetRing.rotation.x = -Math.PI / 2;
    this.targetRing.visible = false;
    scene.add(this.targetRing);

    // 5. Click-to-move destination ground marker
    this.clickMarker = new THREE.Mesh(
      new THREE.RingGeometry(0.35, 0.58, 22),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.clickMarker.rotation.x = -Math.PI / 2;
    this.clickMarker.visible = false;
    scene.add(this.clickMarker);

    // 6. Level-up golden light pillar
    this.levelPillar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.25, 1.55, 13, 18, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.levelPillar.visible = false;
    scene.add(this.levelPillar);

    // 7. Ultimate Sky-to-Ground Beam with bright inner core
    this.judgmentBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 1.65, 16, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.44,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.judgmentCoreBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.55, 16, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.judgmentBeam.add(this.judgmentCoreBeam);
    this.judgmentBeam.visible = false;
    scene.add(this.judgmentBeam);
  }

  setQualityConfig(cfg: {
    particleMultiplier: number;
    maxActiveParticles: number;
    allowSecondaryVfx: boolean;
  }): void {
    this.particleMultiplier = Math.max(0.25, Math.min(1.5, cfg.particleMultiplier));
    this.maxActiveParticles = Math.max(24, Math.min(MAX_PARTICLES, Math.round(cfg.maxActiveParticles)));
    this.allowSecondaryVfx = cfg.allowSecondaryVfx;
  }

  getActiveParticleCount(): number {
    return this.activeParticleCount;
  }

  spawnBurst(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
    speed = 4.4,
    gravity = 9.8,
  ): void {
    const scaledCount = Math.max(2, Math.round(count * this.particleMultiplier));
    let spawned = 0;
    const limit = this.maxActiveParticles;
    _color.setHex(colorHex);
    for (let i = 0; i < limit && spawned < scaledCount; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.life = 0;
        p.maxLife = 0.24 + Math.random() * 0.34;
        p.x = x;
        p.y = y;
        p.z = z;
        const a = Math.random() * Math.PI * 2;
        const spd = speed * (0.4 + Math.random() * 0.85);
        p.vx = Math.cos(a) * spd;
        p.vy = gravity < 0 ? 1.4 + Math.random() * 2.4 : 1.6 + Math.random() * 3.4;
        p.vz = Math.sin(a) * spd;
        p.scale = 0.56 + Math.random() * 0.68;
        p.colorHex = colorHex;
        p.gravity = gravity;
        this.particleMesh.setColorAt(i, _color);
        spawned += 1;
      }
    }
    if (spawned > 0) {
      this.hasActiveParticles = true;
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  spawnSparkSpray(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
    dirX = 0,
    dirZ = 0,
    speed = 7.4,
  ): void {
    const scaledCount = Math.max(2, Math.round(count * this.particleMultiplier));
    const cap = Math.min(MAX_SPARKS, Math.max(12, Math.round(this.maxActiveParticles * 0.55)));
    let spawned = 0;
    _color.setHex(colorHex);
    for (let i = 0; i < cap && spawned < scaledCount; i++) {
      const s = this.sparks[i];
      if (!s.active) {
        s.active = true;
        s.life = 0;
        s.maxLife = 0.15 + Math.random() * 0.16;
        s.x = x;
        s.y = y;
        s.z = z;
        const spreadAngle = Math.random() * Math.PI * 2;
        const spd = speed * (0.55 + Math.random() * 0.75);
        s.vx = dirX * 2.8 + Math.cos(spreadAngle) * spd;
        s.vy = 1.6 + Math.random() * 4.0;
        s.vz = dirZ * 2.8 + Math.sin(spreadAngle) * spd;
        s.length = 0.75 + Math.random() * 0.9;
        s.colorHex = colorHex;
        this.sparkMesh.setColorAt(i, _color);
        spawned += 1;
      }
    }
    if (spawned > 0) {
      this.hasActiveSparks = true;
      if (this.sparkMesh.instanceColor) {
        this.sparkMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  spawnDebrisBurst(x: number, y: number, z: number, colorHex: number, count: number, speed = 4.2): void {
    if (!this.allowSecondaryVfx && count > 4) {
      count = 3;
    }
    const scaledCount = Math.max(2, Math.round(count * this.particleMultiplier));
    const cap = Math.min(MAX_DEBRIS, Math.max(8, Math.round(this.maxActiveParticles * 0.36)));
    let spawned = 0;
    _color.setHex(colorHex);
    for (let i = 0; i < cap && spawned < scaledCount; i++) {
      const d = this.debris[i];
      if (!d.active) {
        d.active = true;
        d.life = 0;
        d.maxLife = 0.48 + Math.random() * 0.38;
        d.x = x;
        d.y = Math.max(0.25, y);
        d.z = z;
        const a = Math.random() * Math.PI * 2;
        const spd = speed * (0.45 + Math.random() * 0.8);
        d.vx = Math.cos(a) * spd;
        d.vy = 2.6 + Math.random() * 3.4;
        d.vz = Math.sin(a) * spd;
        d.rx = Math.random() * Math.PI;
        d.ry = Math.random() * Math.PI;
        d.vrx = (Math.random() - 0.5) * 14;
        d.vry = (Math.random() - 0.5) * 14;
        d.scale = 0.75 + Math.random() * 0.75;
        d.colorHex = colorHex;
        this.debrisMesh.setColorAt(i, _color);
        spawned += 1;
      }
    }
    if (spawned > 0) {
      this.hasActiveDebris = true;
      if (this.debrisMesh.instanceColor) {
        this.debrisMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  spawnRing(x: number, z: number, colorHex: number, endScale: number, duration = 0.42): void {
    const slot = this.rings.find((r) => r.life <= 0) ?? this.rings[0];
    slot.life = duration;
    slot.maxLife = duration;
    slot.startScale = 0.48;
    slot.endScale = endScale;
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 0.9;
    slot.mesh.position.set(x, getWalkableGroundHeight(x, z) + 0.08, z);
    slot.mesh.scale.set(0.48, 0.48, 1);
    slot.mesh.visible = true;
  }

  private allocateSlashSlot(
    x: number,
    y: number,
    z: number,
    facingAngle: number,
    tint: number,
    scale: number,
    tiltX: number,
    tiltZ: number,
    sweepDir: number,
    sweepSpan: number,
    duration: number,
    isSpin: boolean,
  ): void {
    const slot = this.slashes.find((s) => s.life <= 0) ?? this.slashes[0];
    slot.mesh.geometry = isSpin ? this.slashSpinGeo : this.slashCrescentGeo;
    slot.life = duration;
    slot.maxLife = duration;
    slot.startRotY = -facingAngle + Math.PI / 2;
    slot.sweepDir = sweepDir;
    slot.sweepSpan = sweepSpan;
    slot.tiltX = tiltX;
    slot.tiltZ = tiltZ;
    slot.startScale = scale * 0.88;
    slot.endScale = scale * 1.14;
    slot.mat.color.setHex(tint);
    slot.mat.opacity = 0.96;
    slot.mesh.position.set(x, getWalkableGroundHeight(x, z) + y, z);
    slot.mesh.scale.set(slot.startScale, slot.startScale, 1);
    slot.mesh.rotation.set(slot.tiltX, slot.tiltZ, slot.startRotY - sweepSpan * 0.35 * sweepDir);
    slot.mesh.visible = true;
  }

  spawnSlashArc(
    x: number,
    z: number,
    facingAngle: number,
    colorHex: number,
    scale = 1.0,
    element: DamageElement = 'physical',
    style: CombatActionStyle = 'fast_slash',
    weapon?: WeaponArchetype,
  ): void {
    const tint = element === 'physical' ? colorHex : elementColor(element, colorHex);
    this.slashParity *= -1;

    if (style === 'dual_slash' || weapon === 'daggers') {
      // Twin X-cross quick dagger blades
      this.allocateSlashSlot(
        x,
        1.28,
        z,
        facingAngle,
        tint,
        scale * 0.92,
        -Math.PI / 2 + 0.42,
        0.48,
        1,
        1.45,
        0.19,
        false,
      );
      this.allocateSlashSlot(
        x,
        1.22,
        z,
        facingAngle,
        elementSecondaryColor(element, tint),
        scale * 0.88,
        -Math.PI / 2 - 0.36,
        -0.48,
        -1,
        1.45,
        0.21,
        false,
      );
    } else if (style === 'aoe_spin') {
      this.allocateSlashSlot(
        x,
        1.18,
        z,
        facingAngle,
        tint,
        scale * 1.18,
        -Math.PI / 2,
        0.06,
        1,
        Math.PI * 1.35,
        0.32,
        true,
      );
    } else if (style === 'heavy_slam' || weapon === 'warhammer' || weapon === 'mace') {
      // Vertical crushing overhead smash
      this.allocateSlashSlot(
        x + Math.sin(facingAngle) * 0.35,
        1.35,
        z + Math.cos(facingAngle) * 0.35,
        facingAngle,
        tint,
        scale * 1.12,
        -Math.PI * 0.32,
        Math.PI * 0.4,
        1,
        1.35,
        0.26,
        false,
      );
      if (this.allowSecondaryVfx) {
        this.spawnRing(
          x + Math.sin(facingAngle) * 1.35,
          z + Math.cos(facingAngle) * 1.35,
          element === 'earth' ? 0xd97706 : tint,
          1.75 * scale,
          0.3,
        );
      }
    } else if (style === 'shield_bash' || weapon === 'shield') {
      this.allocateSlashSlot(
        x + Math.sin(facingAngle) * 0.55,
        1.15,
        z + Math.cos(facingAngle) * 0.55,
        facingAngle,
        0x38bdf8,
        scale * 0.85,
        -Math.PI / 2 + 0.14,
        0,
        1,
        1.05,
        0.22,
        false,
      );
    } else if (style === 'counter_strike') {
      this.allocateSlashSlot(
        x,
        1.25,
        z,
        facingAngle,
        0xfef08a,
        scale * 1.18,
        -Math.PI / 2 + 0.34,
        -0.56,
        -1,
        1.75,
        0.24,
        false,
      );
    } else {
      const tiltSign = this.slashParity;
      const widthBoost = weapon === 'greatsword' || weapon === 'axe' ? 1.12 : 1.0;
      this.allocateSlashSlot(
        x,
        1.24,
        z,
        facingAngle,
        tint,
        scale * widthBoost,
        -Math.PI / 2 + tiltSign * 0.24,
        tiltSign * 0.28,
        tiltSign,
        1.65,
        0.23,
        false,
      );
    }

    if (this.allowSecondaryVfx && element !== 'physical') {
      this.spawnSparkSpray(
        x + Math.sin(facingAngle) * 1.15,
        1.25,
        z + Math.cos(facingAngle) * 1.15,
        tint,
        5,
        Math.sin(facingAngle),
        Math.cos(facingAngle),
        5.5,
      );
    }
  }

  spawnProjectile(
    fromX: number,
    fromZ: number,
    toX: number,
    toZ: number,
    colorHex: number,
    scale = 1.0,
    element: DamageElement = 'physical',
    weapon?: WeaponArchetype,
  ): void {
    const slot = this.projectiles.find((p) => p.life <= 0) ?? this.projectiles[0];
    const dist = Math.hypot(toX - fromX, toZ - fromZ);
    const duration = Math.max(0.14, Math.min(0.36, dist / 28));
    const tint = element === 'physical' ? colorHex : elementColor(element, colorHex);
    const secondary = elementSecondaryColor(element, tint);

    const isArrow = weapon === 'bow' || weapon === 'crossbow' || element === 'poison';
    const isOrb = element === 'fire' || element === 'ice' || element === 'void' || element === 'earth';

    slot.mesh.geometry = isArrow
      ? this.arrowProjGeo
      : isOrb
        ? this.orbProjGeo
        : this.lanceProjGeo;
    slot.life = duration;
    slot.maxLife = duration;
    slot.fromX = fromX;
    slot.fromZ = fromZ;
    slot.toX = toX;
    slot.toZ = toZ;
    slot.colorHex = tint;
    slot.secondaryHex = secondary;
    slot.element = element;
    slot.spinSpeed = isOrb ? 11 : isArrow ? 0 : 7;
    slot.arcHeight = isArrow ? 0.36 : 0.16;
    slot.trailAccum = 0;
    slot.mat.color.setHex(tint);
    slot.mat.opacity = 0.96;
    slot.mesh.position.set(fromX, getWalkableGroundHeight(fromX, fromZ) + 1.35, fromZ);
    slot.mesh.rotation.set(0, Math.atan2(toX - fromX, toZ - fromZ), 0);

    if (isArrow) {
      slot.mesh.scale.set(scale * 0.85, scale * 0.85, scale * 1.35);
    } else if (isOrb) {
      slot.mesh.scale.setScalar(scale * 1.12);
    } else {
      slot.mesh.scale.set(scale * 0.96, scale * 0.96, scale * 1.15);
    }
    slot.mesh.visible = true;
  }

  spawnRuneCircle(
    x: number,
    z: number,
    colorHex: number,
    targetScale = 2.4,
    duration = 0.65,
    innerColorHex = 0xfef08a,
  ): void {
    const slot = this.runeCircles.find((r) => r.life <= 0) ?? this.runeCircles[0];
    slot.life = duration;
    slot.maxLife = duration;
    slot.targetScale = targetScale;
    slot.spinSpeed = 2.2;
    slot.outerMat.color.setHex(colorHex);
    slot.innerMat.color.setHex(innerColorHex);
    slot.outerMat.opacity = 0.85;
    slot.innerMat.opacity = 0.78;
    slot.group.position.set(x, getWalkableGroundHeight(x, z) + 0.09, z);
    slot.group.scale.set(0.4, 1, 0.4);
    slot.group.rotation.y = Math.random() * Math.PI;
    slot.group.visible = true;
  }

  spawnLightningArc(
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    colorHex = 0x7dd3fc,
    duration = 0.22,
  ): void {
    if (!this.allowSecondaryVfx) return;
    const slot = this.lightningArcs.find((a) => a.life <= 0) ?? this.lightningArcs[0];
    slot.life = duration;
    slot.maxLife = duration;
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 0.96;

    const mainSegs = 10;
    let idx = 0;
    let prevX = x1;
    let prevY = y1;
    let prevZ = z1;

    for (let s = 1; s <= mainSegs; s++) {
      const t = s / mainSegs;
      const jitter = s === mainSegs ? 0 : 0.42;
      const nx = THREE.MathUtils.lerp(x1, x2, t) + (Math.random() - 0.5) * jitter;
      const ny = THREE.MathUtils.lerp(y1, y2, t) + (Math.random() - 0.5) * jitter * 0.6;
      const nz = THREE.MathUtils.lerp(z1, z2, t) + (Math.random() - 0.5) * jitter;
      slot.positions[idx++] = prevX;
      slot.positions[idx++] = prevY;
      slot.positions[idx++] = prevZ;
      slot.positions[idx++] = nx;
      slot.positions[idx++] = ny;
      slot.positions[idx++] = nz;

      if ((s === 3 || s === 6 || s === 8) && idx + 12 <= slot.positions.length) {
        const bx = nx + (Math.random() - 0.5) * 1.1;
        const by = ny - 0.2 + (Math.random() - 0.5) * 0.5;
        const bz = nz + (Math.random() - 0.5) * 1.1;
        slot.positions[idx++] = nx;
        slot.positions[idx++] = ny;
        slot.positions[idx++] = nz;
        slot.positions[idx++] = bx;
        slot.positions[idx++] = by;
        slot.positions[idx++] = bz;
      }
      prevX = nx;
      prevY = ny;
      prevZ = nz;
    }

    while (idx < slot.positions.length) {
      slot.positions[idx++] = x2;
      slot.positions[idx++] = y2;
      slot.positions[idx++] = z2;
    }

    const posAttr = slot.line.geometry.getAttribute('position') as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
    slot.line.visible = true;
  }

  spawnShieldDome(x: number, y: number, z: number, colorHex = 0x38bdf8, scale = 1.15, duration = 0.34): void {
    const slot = this.shieldDomes.find((d) => d.life <= 0) ?? this.shieldDomes[0];
    slot.life = duration;
    slot.maxLife = duration;
    slot.baseScale = scale;
    slot.mat.color.setHex(colorHex);
    slot.wireMat.color.setHex(0xe0f2fe);
    slot.mat.opacity = 0.36;
    slot.wireMat.opacity = 0.72;
    slot.mesh.position.set(x, y, z);
    slot.mesh.scale.setScalar(scale * 0.8);
    slot.mesh.visible = true;
  }

  spawnGroundDecal(
    x: number,
    z: number,
    colorHex = 0x1e293b,
    scale = 1.6,
    duration = 1.4,
    baseOpacity = 0.62,
  ): void {
    if (!this.allowSecondaryVfx) return;
    const slot = this.groundDecals.find((d) => d.life <= 0) ?? this.groundDecals[0];
    slot.life = duration;
    slot.maxLife = duration;
    slot.scale = scale;
    slot.baseOpacity = baseOpacity;
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = baseOpacity;
    slot.mesh.position.set(x, getWalkableGroundHeight(x, z) + 0.055, z);
    slot.mesh.rotation.z = Math.random() * Math.PI * 2;
    slot.mesh.scale.set(scale, scale, 1);
    slot.mesh.visible = true;
  }

  spawnImpactFlash(x: number, y: number, z: number, colorHex: number, intensity = 4.5, duration = 0.16): void {
    if (!this.allowSecondaryVfx) return;
    const slot = this.impactLights.find((l) => l.life <= 0) ?? this.impactLights[0];
    slot.life = duration;
    slot.maxLife = duration;
    slot.baseIntensity = intensity;
    slot.light.color.setHex(colorHex);
    slot.light.intensity = intensity;
    slot.light.position.set(x, y, z);
    slot.light.visible = true;
  }

  private spawnElementalSignature(
    x: number,
    y: number,
    z: number,
    element: DamageElement,
    primaryHex: number,
    intensityScale = 1.0,
  ): void {
    const secondary = elementSecondaryColor(element, primaryHex);
    switch (element) {
      case 'fire': {
        this.spawnBurst(x, y, z, 0xf97316, Math.round(10 * intensityScale), 4.6, -2.5);
        this.spawnSparkSpray(x, y, z, 0xfef08a, Math.round(7 * intensityScale), 0, 0, 7.2);
        if (intensityScale >= 1.2) this.spawnGroundDecal(x, z, 0x291509, 1.8 * intensityScale, 1.5, 0.68);
        break;
      }
      case 'ice': {
        this.spawnDebrisBurst(x, y, z, 0xa5f3fc, Math.round(7 * intensityScale), 4.6);
        this.spawnBurst(x, y, z, 0xe0f2fe, Math.round(8 * intensityScale), 3.2, 3.0);
        this.spawnRing(x, z, 0x67e8f9, 2.2 * intensityScale, 0.36);
        break;
      }
      case 'lightning': {
        this.spawnLightningArc(x, y + 2.2 * intensityScale, z, x, 0.22, z, 0x7dd3fc, 0.22);
        if (intensityScale >= 1.2) {
          this.spawnLightningArc(
            x + 0.9,
            y + 2.4,
            z - 0.6,
            x - 0.5,
            0.25,
            z + 0.7,
            0xe0f2fe,
            0.2,
          );
        }
        this.spawnSparkSpray(x, y, z, 0x38bdf8, Math.round(9 * intensityScale), 0, 0, 8.8);
        break;
      }
      case 'earth': {
        this.spawnDebrisBurst(x, y * 0.7, z, 0x78716c, Math.round(9 * intensityScale), 5.2);
        this.spawnBurst(x, 0.35, z, 0xd97706, Math.round(8 * intensityScale), 3.8, 12.0);
        this.spawnGroundDecal(x, z, 0x292524, 1.9 * intensityScale, 1.6, 0.7);
        break;
      }
      case 'holy': {
        this.spawnRuneCircle(x, z, 0xfde047, 2.0 * intensityScale, 0.6, 0xffffff);
        this.spawnBurst(x, y, z, 0xfef08a, Math.round(10 * intensityScale), 3.6, -3.2);
        break;
      }
      case 'void': {
        this.spawnRuneCircle(x, z, 0xa855f7, 2.1 * intensityScale, 0.62, 0xf43f5e);
        this.spawnBurst(x, y, z, 0x7e22ce, Math.round(10 * intensityScale), 4.0, 2.0);
        if (intensityScale >= 1.2) this.spawnGroundDecal(x, z, 0x1e1b4b, 2.0 * intensityScale, 1.6, 0.7);
        break;
      }
      case 'poison': {
        this.spawnBurst(x, y * 0.75, z, 0x84cc16, Math.round(10 * intensityScale), 3.2, -1.6);
        this.spawnGroundDecal(x, z, 0x365314, 1.9 * intensityScale, 1.7, 0.58);
        break;
      }
      case 'arcane': {
        this.spawnRuneCircle(x, z, 0x818cf8, 2.0 * intensityScale, 0.58, 0x22d3ee);
        this.spawnSparkSpray(x, y, z, secondary, Math.round(8 * intensityScale), 0, 0, 6.4);
        break;
      }
      case 'physical':
      default:
        break;
    }
  }

  private spawnMaterialImpact(
    x: number,
    y: number,
    z: number,
    material: ImpactMaterial,
    dirX: number,
    dirZ: number,
    isCrit: boolean,
  ): void {
    const mult = isCrit ? 1.55 : 1.0;
    switch (material) {
      case 'armor':
      case 'shield': {
        this.spawnSparkSpray(
          x,
          y,
          z,
          material === 'shield' ? 0x7dd3fc : 0xfde047,
          Math.round(8 * mult),
          dirX,
          dirZ,
          isCrit ? 9.4 : 7.2,
        );
        if (isCrit || material === 'shield') {
          this.spawnRing(x, z, material === 'shield' ? 0x38bdf8 : 0xfbbf24, 1.35, 0.22);
        }
        break;
      }
      case 'stone': {
        this.spawnDebrisBurst(x, y, z, 0x94a3b8, Math.round(6 * mult), 4.8);
        this.spawnBurst(x, 0.35, z, 0x64748b, Math.round(4 * mult), 2.8, 12.0);
        break;
      }
      case 'wood': {
        this.spawnSparkSpray(x, y, z, 0xd97706, Math.round(6 * mult), dirX, dirZ, 5.8);
        this.spawnDebrisBurst(x, y, z, 0x92400e, Math.round(4 * mult), 3.8);
        break;
      }
      case 'crystal': {
        this.spawnDebrisBurst(x, y, z, 0x67e8f9, Math.round(6 * mult), 5.2);
        this.spawnSparkSpray(x, y, z, 0xe0f2fe, Math.round(7 * mult), dirX, dirZ, 8.2);
        break;
      }
      case 'bone': {
        this.spawnDebrisBurst(x, y, z, 0xe2e8f0, Math.round(6 * mult), 4.8);
        this.spawnSparkSpray(x, y, z, 0xf8fafc, Math.round(4 * mult), dirX, dirZ, 5.4);
        break;
      }
      case 'energy': {
        this.spawnBurst(x, y, z, 0xc084fc, Math.round(7 * mult), 4.4, 2.0);
        this.spawnRing(x, z, 0xa855f7, 1.45, 0.24);
        break;
      }
      case 'flesh':
      default: {
        // Restrained crisp kinetic sparks + dark crimson droplets (never generic fireball blobs)
        this.spawnBurst(x, y, z, 0xdc2626, Math.round(4 * mult), 3.4, 12.5);
        this.spawnSparkSpray(x, y, z, 0xfef2f2, Math.round(3 * mult), dirX, dirZ, 5.6);
        break;
      }
    }
  }

  spawnSkyJudgment(x: number, z: number, colorHex = 0xfde047, element: DamageElement = 'holy'): void {
    const beamColor = element === 'physical' ? colorHex : elementColor(element, colorHex);
    const secondary = elementSecondaryColor(element, beamColor);
    const beamMat = this.judgmentBeam.material as THREE.MeshBasicMaterial;
    const coreMat = this.judgmentCoreBeam.material as THREE.MeshBasicMaterial;
    beamMat.color.setHex(beamColor);
    coreMat.color.setHex(secondary);

    const gY = getWalkableGroundHeight(x, z);
    this.judgmentBeam.position.set(x, gY + 9.0, z);
    this.judgmentBeam.visible = true;
    this.judgmentBeamLife = 0.85;

    this.spawnRing(x, z, beamColor, 6.2, 0.65);
    this.spawnRuneCircle(x, z, beamColor, 4.2, 0.85, secondary);
    this.spawnGroundDecal(
      x,
      z,
      element === 'poison' ? 0x365314 : element === 'void' ? 0x1e1b4b : 0x0f172a,
      2.8,
      1.9,
      0.72,
    );
    this.spawnImpactFlash(x, 2.2, z, beamColor, 6.5, 0.26);

    if (this.allowSecondaryVfx) {
      this.spawnRing(x, z, secondary, 4.4, 0.48);
      if (element === 'lightning' || element === 'holy' || element === 'arcane') {
        this.spawnLightningArc(x, 8.5, z, x + 0.3, 0.2, z - 0.2, beamColor, 0.28);
      }
    }
    this.spawnElementalSignature(x, 1.35, z, element, beamColor, 1.8);
  }

  /**
   * Event-driven VFX reactions aligned with CombatEventBus markers.
   */
  handleCombatEvent(evt: CombatEventPayload): void {
    switch (evt.type) {
      case 'attack_hit': {
        const tint = evt.isCrit ? 0xfbbf24 : elementColor(evt.element, evt.colorHex);
        const dirX = Math.sin(evt.facing);
        const dirZ = Math.cos(evt.facing);
        this.spawnMaterialImpact(evt.x, evt.y, evt.z, evt.material, dirX, dirZ, evt.isCrit);
        if (evt.element !== 'physical') {
          this.spawnElementalSignature(evt.x, evt.y, evt.z, evt.element, tint, evt.isCrit ? 1.15 : 0.8);
        }
        if (evt.isCrit) {
          this.spawnImpactFlash(evt.x, evt.y + 0.2, evt.z, tint, 5.2, 0.16);
        }
        break;
      }
      case 'critical_hit': {
        const tint = elementColor(evt.element, evt.colorHex);
        this.spawnRing(evt.x, evt.z, tint, 2.4, 0.34);
        this.spawnSparkSpray(evt.x, evt.y, evt.z, 0xfef08a, 10, 0, 0, 7.8);
        this.spawnImpactFlash(evt.x, evt.y + 0.3, evt.z, 0xfbbf24, 5.8, 0.18);
        break;
      }
      case 'enemy_damaged': {
        if (evt.reaction === 'knockback' || evt.reaction === 'knockdown') {
          this.spawnGroundDecal(evt.x, evt.z, 0x1e293b, 1.35, 1.1, 0.55);
        }
        break;
      }
      case 'enemy_staggered': {
        this.spawnRing(evt.x, evt.z, 0xfbbf24, 2.0, 0.32);
        this.spawnSparkSpray(evt.x, 1.5, evt.z, 0xfef08a, 8, 0, 0, 5.2);
        break;
      }
      case 'enemy_blocked': {
        this.spawnShieldDome(evt.x, evt.y, evt.z, 0x38bdf8, 1.05, 0.28);
        this.spawnSparkSpray(evt.x, evt.y, evt.z, 0x7dd3fc, 8, 0, 0, 6.2);
        break;
      }
      case 'enemy_dodged': {
        this.spawnBurst(evt.x, 0.65, evt.z, 0xcbd5e1, 5, 2.8, 6.0);
        break;
      }
      case 'enemy_death': {
        this.spawnRing(evt.x, evt.z, evt.isBoss ? 0xf59e0b : 0xef4444, evt.isBoss ? 5.2 : 2.5, 0.5);
        this.spawnBurst(evt.x, 1.1, evt.z, evt.isBoss ? 0xf59e0b : 0xf97316, evt.isBoss ? 22 : 10, 4.8);
        this.spawnDebrisBurst(
          evt.x,
          0.9,
          evt.z,
          evt.species === 'golem' ? 0x64748b : evt.species === 'skeleton' ? 0xe2e8f0 : 0x94a3b8,
          evt.isBoss ? 12 : 5,
          4.5,
        );
        if (evt.isBoss) {
          this.spawnGroundDecal(evt.x, evt.z, 0x0f172a, 2.8, 2.0, 0.72);
          this.spawnImpactFlash(evt.x, 1.8, evt.z, 0xf59e0b, 6.4, 0.25);
        }
        break;
      }
      case 'skill_cast': {
        const tint = elementColor(evt.element, evt.colorHex);
        const secondary = elementSecondaryColor(evt.element, tint);
        this.spawnRuneCircle(evt.x, evt.z, tint, Math.min(3.8, (evt.aoeRadius ?? 2.4) * 0.72), 0.68, secondary);
        this.spawnElementalSignature(evt.x, 1.1, evt.z, evt.element, tint, 1.1);
        if (evt.style === 'heavy_slam' || evt.style === 'aoe_spin') {
          this.spawnGroundDecal(evt.x, evt.z, 0x1e293b, 1.9, 1.3, 0.62);
        }
        this.spawnImpactFlash(evt.x, 1.5, evt.z, tint, 4.4, 0.16);
        break;
      }
      case 'projectile_impact': {
        const tint = elementColor(evt.element, evt.colorHex);
        this.spawnElementalSignature(evt.x, evt.y, evt.z, evt.element, tint, evt.isCrit ? 1.35 : 0.95);
        this.spawnSparkSpray(evt.x, evt.y, evt.z, tint, evt.isCrit ? 9 : 5, 0, 0, 6.8);
        if (evt.aoeRadius && evt.aoeRadius > 0.5) {
          this.spawnRing(evt.x, evt.z, tint, evt.aoeRadius, 0.42);
        }
        this.spawnImpactFlash(evt.x, evt.y, evt.z, tint, evt.isCrit ? 5.2 : 3.6, 0.14);
        break;
      }
      case 'healing_applied': {
        this.spawnRuneCircle(evt.x, evt.z, 0x34d399, 1.75, 0.72, 0xfef08a);
        this.spawnBurst(evt.x, 0.85, evt.z, 0x34d399, 12, 2.8, -3.5);
        break;
      }
      case 'player_damaged': {
        if (evt.parried) {
          this.spawnShieldDome(evt.x, 1.25, evt.z, 0xfbbf24, 1.28, 0.36);
          this.spawnSparkSpray(evt.x, 1.35, evt.z, 0xfde047, 14, 0, 0, 8.6);
          this.spawnRing(evt.x, evt.z, 0xfbbf24, 3.1, 0.35);
          this.spawnImpactFlash(evt.x, 1.5, evt.z, 0xfde047, 5.8, 0.18);
        } else if (evt.blocked) {
          this.spawnShieldDome(evt.x, 1.2, evt.z, 0x38bdf8, 1.12, 0.28);
          this.spawnSparkSpray(evt.x, 1.3, evt.z, 0x7dd3fc, 8, 0, 0, 6.4);
        } else if (evt.dodged) {
          this.spawnBurst(evt.x, 0.45, evt.z, 0x94a3b8, 5, 2.6, 6.0);
        } else if (evt.damage > 0) {
          this.spawnBurst(evt.x, 1.2, evt.z, 0xdc2626, 7, 3.4, 12.0);
        }
        break;
      }
      case 'boss_phase_shift': {
        const tint = evt.phase === 3 ? 0xdc2626 : 0xa855f7;
        this.spawnRuneCircle(evt.x, evt.z, tint, 4.6, 0.95, 0xfbbf24);
        this.spawnRing(evt.x, evt.z, tint, 6.2, 0.65);
        this.spawnGroundDecal(evt.x, evt.z, 0x0f172a, 3.0, 2.2, 0.72);
        this.spawnLightningArc(evt.x, 7.0, evt.z, evt.x + 0.5, 0.3, evt.z - 0.4, tint, 0.32);
        this.spawnImpactFlash(evt.x, 2.2, evt.z, tint, 6.5, 0.28);
        break;
      }
      case 'footstep': {
        if (this.allowSecondaryVfx && evt.speedRatio > 0.62) {
          const dustHex =
            evt.regionId === 'valdris_city' || evt.regionId === 'iron_mountains'
              ? 0x94a3b8
              : evt.regionId === 'ashen_desert'
                ? 0xd6d3d1
                : evt.regionId === 'abyssal_lands'
                  ? 0x7f1d1d
                  : 0x78716c;
          this.spawnBurst(evt.x, getWalkableGroundHeight(evt.x, evt.z) + 0.12, evt.z, dustHex, evt.mounted ? 3 : 2, 1.4, 8.0);
        }
        break;
      }
      default:
        break;
    }
  }

  showClickMarker(x: number, z: number): void {
    this.clickMarker.position.set(x, getWalkableGroundHeight(x, z) + 0.08, z);
    this.clickMarker.visible = true;
    this.clickMarkerLife = 0.55;
  }

  showLevelUpPillar(x: number, z: number): void {
    const gY = getWalkableGroundHeight(x, z);
    this.levelPillar.position.set(x, gY + 6.5, z);
    this.levelPillar.visible = true;
    this.levelPillarLife = 1.5;
    this.spawnRing(x, z, 0xfbbf24, 5.5, 0.78);
    this.spawnRuneCircle(x, z, 0xfbbf24, 3.2, 1.2, 0xffffff);
    this.spawnBurst(x, gY + 1.2, z, 0xfbbf24, 24, 5.0, -3.0);
  }

  setTargetRing(visible: boolean, x = 0, z = 0, elapsed = 0, scaleMult = 1.0): void {
    this.targetRing.visible = visible;
    if (visible) {
      this.targetRing.position.set(x, getWalkableGroundHeight(x, z) + 0.08, z);
      const s = scaleMult * (1 + Math.sin(elapsed * 5) * 0.07);
      this.targetRing.scale.set(s, s, 1);
      this.targetRing.rotation.z = elapsed * 1.1;
    }
  }

  update(dt: number): void {
    let activeCount = 0;

    if (this.hasActiveParticles) {
      let dirtyParticles = false;
      let stillActive = 0;
      for (let i = 0; i < MAX_PARTICLES; i++) {
        const p = this.particles[i];
        if (!p.active) continue;
        dirtyParticles = true;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          _dummy.position.set(0, -100, 0);
          _dummy.scale.set(0, 0, 0);
          _dummy.updateMatrix();
          this.particleMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        stillActive += 1;
        p.vy -= p.gravity * dt;
        p.x += p.vx * dt;
        p.y = Math.max(0.08, p.y + p.vy * dt);
        p.z += p.vz * dt;
        const frac = 1 - p.life / p.maxLife;
        const s = p.scale * frac;
        _dummy.position.set(p.x, p.y, p.z);
        _dummy.scale.set(s, s, s);
        _dummy.rotation.set(p.life * 6, p.life * 4, 0);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
      }
      this.hasActiveParticles = stillActive > 0;
      activeCount += stillActive;
      if (dirtyParticles) {
        this.particleMesh.instanceMatrix.needsUpdate = true;
      }
    }

    if (this.hasActiveSparks) {
      let dirtySparks = false;
      let stillActive = 0;
      for (let i = 0; i < MAX_SPARKS; i++) {
        const s = this.sparks[i];
        if (!s.active) continue;
        dirtySparks = true;
        s.life += dt;
        if (s.life >= s.maxLife) {
          s.active = false;
          _dummy.position.set(0, -100, 0);
          _dummy.scale.set(0, 0, 0);
          _dummy.updateMatrix();
          this.sparkMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        stillActive += 1;
        s.vy -= 12.5 * dt;
        s.x += s.vx * dt;
        s.y = Math.max(0.06, s.y + s.vy * dt);
        s.z += s.vz * dt;
        const frac = 1 - s.life / s.maxLife;
        _dummy.position.set(s.x, s.y, s.z);
        _lookTarget.set(s.x + s.vx, s.y + s.vy, s.z + s.vz);
        _dummy.lookAt(_lookTarget);
        _dummy.scale.set(frac, frac, s.length * (0.5 + frac * 0.7));
        _dummy.updateMatrix();
        this.sparkMesh.setMatrixAt(i, _dummy.matrix);
      }
      this.hasActiveSparks = stillActive > 0;
      activeCount += stillActive;
      if (dirtySparks) {
        this.sparkMesh.instanceMatrix.needsUpdate = true;
      }
    }

    if (this.hasActiveDebris) {
      let dirtyDebris = false;
      let stillActive = 0;
      for (let i = 0; i < MAX_DEBRIS; i++) {
        const d = this.debris[i];
        if (!d.active) continue;
        dirtyDebris = true;
        d.life += dt;
        if (d.life >= d.maxLife) {
          d.active = false;
          _dummy.position.set(0, -100, 0);
          _dummy.scale.set(0, 0, 0);
          _dummy.updateMatrix();
          this.debrisMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        stillActive += 1;
        d.vy -= 14.0 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        if (d.y < 0.09) {
          d.y = 0.09;
          d.vy = Math.abs(d.vy) * 0.36;
          d.vx *= 0.65;
          d.vz *= 0.65;
        }
        d.z += d.vz * dt;
        d.rx += d.vrx * dt;
        d.ry += d.vry * dt;
        const frac = Math.min(1, (1 - d.life / d.maxLife) * 1.4);
        const sc = d.scale * frac;
        _dummy.position.set(d.x, d.y, d.z);
        _dummy.rotation.set(d.rx, d.ry, 0);
        _dummy.scale.set(sc, sc, sc);
        _dummy.updateMatrix();
        this.debrisMesh.setMatrixAt(i, _dummy.matrix);
      }
      this.hasActiveDebris = stillActive > 0;
      activeCount += stillActive;
      if (dirtyDebris) {
        this.debrisMesh.instanceMatrix.needsUpdate = true;
      }
    }

    this.activeParticleCount = activeCount;

    for (const r of this.rings) {
      if (r.life <= 0) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.mesh.visible = false;
        continue;
      }
      const prog = 1 - r.life / r.maxLife;
      const eased = 1 - (1 - prog) * (1 - prog);
      const s = THREE.MathUtils.lerp(r.startScale, r.endScale, eased);
      r.mesh.scale.set(s, s, 1);
      r.mat.opacity = (1 - prog) * 0.86;
    }

    for (const sl of this.slashes) {
      if (sl.life <= 0) continue;
      sl.life -= dt;
      if (sl.life <= 0) {
        sl.mesh.visible = false;
        continue;
      }
      const prog = 1 - sl.life / sl.maxLife;
      const eased = 1 - Math.pow(1 - prog, 2.2);
      const sc = THREE.MathUtils.lerp(sl.startScale, sl.endScale, eased);
      sl.mesh.scale.set(sc, sc, 1);
      sl.mesh.rotation.set(
        sl.tiltX,
        sl.tiltZ,
        sl.startRotY - sl.sweepSpan * 0.35 * sl.sweepDir + eased * sl.sweepSpan * sl.sweepDir,
      );
      sl.mat.opacity = (1 - prog) * 0.96;
    }

    for (const pr of this.projectiles) {
      if (pr.life <= 0) continue;
      pr.life -= dt;
      if (pr.life <= 0) {
        pr.mesh.visible = false;
        continue;
      }
      const prog = 1 - pr.life / pr.maxLife;
      const curX = THREE.MathUtils.lerp(pr.fromX, pr.toX, prog);
      const curY = 1.35 + Math.sin(prog * Math.PI) * pr.arcHeight;
      const curZ = THREE.MathUtils.lerp(pr.fromZ, pr.toZ, prog);
      pr.mesh.position.set(curX, curY, curZ);
      if (pr.spinSpeed !== 0) {
        pr.mesh.rotation.z += pr.spinSpeed * dt;
      }

      if (this.allowSecondaryVfx && pr.element !== 'physical') {
        pr.trailAccum += dt;
        if (pr.trailAccum >= 0.04) {
          pr.trailAccum = 0;
          if (pr.element === 'lightning') {
            this.spawnSparkSpray(curX, curY, curZ, pr.secondaryHex, 2, 0, 0, 3.2);
          } else {
            this.spawnBurst(curX, curY, curZ, pr.secondaryHex, 2, 1.4, pr.element === 'fire' ? -2.0 : 4.0);
          }
        }
      }
    }

    for (const rc of this.runeCircles) {
      if (rc.life <= 0) continue;
      rc.life -= dt;
      if (rc.life <= 0) {
        rc.group.visible = false;
        continue;
      }
      const prog = 1 - rc.life / rc.maxLife;
      const grow = Math.min(1, prog * 3.4);
      const sc = THREE.MathUtils.lerp(0.45, rc.targetScale, grow);
      rc.group.scale.set(sc, 1, sc);
      rc.group.rotation.y += dt * rc.spinSpeed;
      const alpha = prog < 0.2 ? prog * 5 : 1 - (prog - 0.2) / 0.8;
      rc.outerMat.opacity = Math.max(0, alpha * 0.82);
      rc.innerMat.opacity = Math.max(0, alpha * 0.72);
    }

    for (const arc of this.lightningArcs) {
      if (arc.life <= 0) continue;
      arc.life -= dt;
      if (arc.life <= 0) {
        arc.line.visible = false;
        continue;
      }
      arc.mat.opacity = (arc.life / arc.maxLife) * 0.96;
    }

    for (const dome of this.shieldDomes) {
      if (dome.life <= 0) continue;
      dome.life -= dt;
      if (dome.life <= 0) {
        dome.mesh.visible = false;
        continue;
      }
      const prog = 1 - dome.life / dome.maxLife;
      const sc = dome.baseScale * (0.85 + prog * 0.35);
      dome.mesh.scale.setScalar(sc);
      dome.mesh.rotation.y += dt * 2.2;
      dome.mat.opacity = (1 - prog) * 0.36;
      dome.wireMat.opacity = (1 - prog) * 0.76;
    }

    for (const dec of this.groundDecals) {
      if (dec.life <= 0) continue;
      dec.life -= dt;
      if (dec.life <= 0) {
        dec.mesh.visible = false;
        continue;
      }
      const frac = dec.life / dec.maxLife;
      dec.mat.opacity = Math.min(dec.baseOpacity, frac * (dec.baseOpacity + 0.15));
    }

    for (const il of this.impactLights) {
      if (il.life <= 0) continue;
      il.life -= dt;
      if (il.life <= 0) {
        il.light.visible = false;
        il.light.intensity = 0;
        continue;
      }
      il.light.intensity = il.baseIntensity * (il.life / il.maxLife);
    }

    if (this.clickMarkerLife > 0) {
      this.clickMarkerLife -= dt;
      const frac = Math.max(0, this.clickMarkerLife / 0.55);
      const s = 0.65 + (1 - frac) * 0.9;
      this.clickMarker.scale.set(s, s, 1);
      (this.clickMarker.material as THREE.MeshBasicMaterial).opacity = frac * 0.85;
      if (this.clickMarkerLife <= 0) this.clickMarker.visible = false;
    }

    if (this.levelPillarLife > 0) {
      this.levelPillarLife -= dt;
      const frac = Math.max(0, this.levelPillarLife / 1.5);
      (this.levelPillar.material as THREE.MeshBasicMaterial).opacity = frac * 0.5;
      this.levelPillar.rotation.y += dt * 1.8;
      if (this.levelPillarLife <= 0) this.levelPillar.visible = false;
    }

    if (this.judgmentBeamLife > 0) {
      this.judgmentBeamLife -= dt;
      const frac = Math.max(0, this.judgmentBeamLife / 0.85);
      const sc = 0.7 + (1 - frac) * 0.85;
      this.judgmentBeam.scale.set(sc, 1, sc);
      (this.judgmentBeam.material as THREE.MeshBasicMaterial).opacity = frac * 0.68;
      (this.judgmentCoreBeam.material as THREE.MeshBasicMaterial).opacity = frac * 0.78;
      this.judgmentBeam.rotation.y += dt * 4.5;
      if (this.judgmentBeamLife <= 0) this.judgmentBeam.visible = false;
    }
  }

  dispose(): void {
    this.sceneRef.remove(
      this.particleMesh,
      this.sparkMesh,
      this.debrisMesh,
      this.targetRing,
      this.clickMarker,
      this.levelPillar,
      this.judgmentBeam,
    );
    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();
    this.sparkMesh.geometry.dispose();
    (this.sparkMesh.material as THREE.Material).dispose();
    this.debrisMesh.geometry.dispose();
    (this.debrisMesh.material as THREE.Material).dispose();

    if (this.rings.length > 0) this.rings[0].mesh.geometry.dispose();
    for (const r of this.rings) {
      this.sceneRef.remove(r.mesh);
      r.mat.dispose();
    }
    this.slashCrescentGeo.dispose();
    this.slashSpinGeo.dispose();
    for (const s of this.slashes) {
      this.sceneRef.remove(s.mesh);
      s.mat.dispose();
    }
    this.arrowProjGeo.dispose();
    this.lanceProjGeo.dispose();
    this.orbProjGeo.dispose();
    for (const p of this.projectiles) {
      this.sceneRef.remove(p.mesh);
      p.mat.dispose();
    }
    for (const rc of this.runeCircles) {
      this.sceneRef.remove(rc.group);
      rc.group.traverse((child) => {
        if ((child as THREE.Mesh).geometry) (child as THREE.Mesh).geometry.dispose();
      });
      rc.outerMat.dispose();
      rc.innerMat.dispose();
    }
    for (const arc of this.lightningArcs) {
      this.sceneRef.remove(arc.line);
      arc.line.geometry.dispose();
      arc.mat.dispose();
    }
    if (this.shieldDomes.length > 0) this.shieldDomes[0].mesh.geometry.dispose();
    for (const dome of this.shieldDomes) {
      this.sceneRef.remove(dome.mesh);
      dome.mat.dispose();
      dome.wireMat.dispose();
    }
    if (this.groundDecals.length > 0) this.groundDecals[0].mesh.geometry.dispose();
    for (const dec of this.groundDecals) {
      this.sceneRef.remove(dec.mesh);
      dec.mat.dispose();
    }
    for (const il of this.impactLights) {
      this.sceneRef.remove(il.light);
    }

    this.targetRing.geometry.dispose();
    (this.targetRing.material as THREE.Material).dispose();
    this.clickMarker.geometry.dispose();
    (this.clickMarker.material as THREE.Material).dispose();
    this.levelPillar.geometry.dispose();
    (this.levelPillar.material as THREE.Material).dispose();
    this.judgmentBeam.geometry.dispose();
    (this.judgmentBeam.material as THREE.Material).dispose();
    this.judgmentCoreBeam.geometry.dispose();
    (this.judgmentCoreBeam.material as THREE.Material).dispose();
  }
}
