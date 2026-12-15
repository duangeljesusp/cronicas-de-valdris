import * as THREE from 'three';
import { ProceduralTexturePack } from '../assets/proceduralTextures';
import {
  ALL_REGION_IDS,
  COLLECTIBLE_NODES,
  HIDDEN_CHESTS,
  RegionId,
  WORLD_PORTALS,
  WORLD_ZONES,
  WeatherType,
} from '../maps/mapDefinitions';
import { GraphicsProfileConfig } from '../performance/mobilePerformanceEngine';
import {
  BuiltRegionSector,
  RegionSharedAssets,
  buildRegionSector,
} from './regionBuilders';
import {
  getTerrainHeight,
  getTerrainVertexColor,
} from './terrainHeightfield';
import { WORLD_WIND_UNIFORMS } from './foliageFactory';
import { IndoorZoneId } from '../physics/worldExplorationPhysics';

export interface CollectibleVisualNode {
  id: string;
  regionId: RegionId;
  itemId: string;
  label: string;
  x: number;
  z: number;
  respawnSeconds: number;
  available: boolean;
  respawnTimer: number;
  group: THREE.Group;
  hitProxy: THREE.Mesh;
}

export interface HiddenChestVisualNode {
  id: string;
  regionId: RegionId;
  label: string;
  x: number;
  z: number;
  goldReward: number;
  expReward: number;
  itemId: string;
  itemQty: number;
  respawnSeconds: number;
  opened: boolean;
  respawnTimer: number;
  group: THREE.Group;
  lidPivot: THREE.Group;
  glowRing: THREE.Mesh;
  hitProxy: THREE.Mesh;
}

export interface DestructiblePropNode {
  id: string;
  regionId: RegionId;
  kind: 'crate' | 'barrel';
  x: number;
  y: number;
  z: number;
  radius: number;
  intact: boolean;
  respawnTimer: number;
  goldReward: number;
  mesh: THREE.Mesh;
}

export interface BuiltWorldHandles {
  groundMesh: THREE.Mesh;
  portalRings: THREE.Mesh[];
  portalHitProxies: THREE.Mesh[];
  chestHitProxies: THREE.Mesh[];
  collectibles: CollectibleVisualNode[];
  chests: HiddenChestVisualNode[];
  destructibles: DestructiblePropNode[];
  torchLights: THREE.PointLight[];
  applyQualityProfile: (profile: GraphicsProfileConfig) => void;
  getActiveTorchLightCount: () => number;
  updateStreaming: (playerX: number, playerZ: number, activeRegion: RegionId) => RegionId[];
  getStreamedRegions: () => RegionId[];
  setWeather: (weather: WeatherType) => void;
  setIndoorZone: (zone: IndoorZoneId) => void;
  updateWorldAnimations: (elapsed: number, dt: number, playerX?: number, playerZ?: number, playerY?: number) => void;
  dispose: () => void;
}

function distancePointToRect(
  px: number,
  pz: number,
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
): number {
  const dx = px < bounds.minX ? bounds.minX - px : px > bounds.maxX ? px - bounds.maxX : 0;
  const dz = pz < bounds.minZ ? bounds.minZ - pz : pz > bounds.maxZ ? pz - bounds.maxZ : 0;
  return Math.hypot(dx, dz);
}

/**
 * Builds the continuous 3D heightfield terrain mesh spanning all 6 biomes + outer alpine horizon ring,
 * baking biome-blended vertex colors (meadows, dirt trails, riverbanks, cliffs, snow, dunes, basalt).
 */
function createSculptedTerrainGeometry(): THREE.BufferGeometry {
  const width = 380;
  const depth = 340;
  const segX = 176;
  const segZ = 156;
  const centerZ = 76;

  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i);
    const wz = pos.getZ(i) + centerZ;
    const wy = getTerrainHeight(wx, wz);
    pos.setY(i, wy);
    // Tile detail UVs crisply at world scale (1 repeat per ~4.5m)
    uv.setXY(i, wx * 0.22, wz * 0.22);

    const col = getTerrainVertexColor(wx, wz, wy);
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  pos.needsUpdate = true;
  uv.needsUpdate = true;
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

export function buildMedievalWorld(
  scene: THREE.Scene,
  textures: ProceduralTexturePack,
): BuiltWorldHandles {
  // 1. Continuous sculpted 3D relief terrain covering all 6 connected regions + horizon mountain rim
  const groundMat = new THREE.MeshStandardMaterial({
    map: textures.grassMap,
    bumpMap: textures.grassBump,
    bumpScale: 0.22,
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.03,
  });
  const groundMesh = new THREE.Mesh(createSculptedTerrainGeometry(), groundMat);
  groundMesh.position.set(0, 0, 76);
  groundMesh.receiveShadow = true;
  groundMesh.userData = { entityKind: 'ground' };
  scene.add(groundMesh);

  // 2. Shared architectural & terrain PBR materials (reused across streamed sectors)
  const plazaMat = new THREE.MeshStandardMaterial({
    map: textures.cobbleMap,
    bumpMap: textures.cobbleBump,
    bumpScale: 0.16,
    color: 0xffffff,
    roughness: 0.72,
    metalness: 0.12,
  });
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.roadMap,
    bumpMap: textures.roadBump,
    bumpScale: 0.12,
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.03,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.stoneWallMap,
    bumpMap: textures.stoneWallBump,
    bumpScale: 0.2,
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.1,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x26201b,
    roughness: 0.74,
    metalness: 0.18,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodPlankMap,
    color: 0xffffff,
    roughness: 0.84,
    metalness: 0.04,
  });
  const slateRoofMat = new THREE.MeshStandardMaterial({
    map: textures.roofTileMap,
    bumpMap: textures.roofTileBump,
    bumpScale: 0.14,
    color: 0x3b4d6b,
    roughness: 0.56,
    metalness: 0.26,
  });
  const crimsonRoofMat = new THREE.MeshStandardMaterial({
    map: textures.roofTileMap,
    bumpMap: textures.roofTileBump,
    bumpScale: 0.14,
    color: 0x8f242c,
    roughness: 0.6,
    metalness: 0.18,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe6b960,
    roughness: 0.22,
    metalness: 0.9,
  });
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.25,
    roughness: 0.22,
  });
  const rockMat = new THREE.MeshStandardMaterial({
    map: textures.rockMap,
    bumpMap: textures.rockBump,
    bumpScale: 0.28,
    color: 0xb8c2cf,
    roughness: 0.88,
    metalness: 0.06,
  });
  const barkMat = new THREE.MeshStandardMaterial({
    map: textures.barkMap,
    bumpMap: textures.barkBump,
    bumpScale: 0.26,
    color: 0xc9b49c,
    roughness: 0.92,
    metalness: 0.02,
  });

  const sharedAssets: RegionSharedAssets = {
    textures,
    wallMat,
    trimMat,
    woodMat,
    slateRoofMat,
    crimsonRoofMat,
    goldMat,
    winMat,
    plazaMat,
    roadMat,
    rockMat,
    barkMat,
  };

  // 3. Sector / Chunk Streamer Root
  const sectorsRoot = new THREE.Group();
  sectorsRoot.name = 'StreamedRegionSectors';
  scene.add(sectorsRoot);
  const mountedSectors = new Map<RegionId, BuiltRegionSector>();
  let streamRadius = 64;
  let shadowsAllowed = true;

  const ensureSectorMounted = (regionId: RegionId) => {
    if (mountedSectors.has(regionId)) return;
    const built = buildRegionSector(regionId, sharedAssets);
    built.applyShadowSetting(shadowsAllowed);
    sectorsRoot.add(built.group);
    mountedSectors.set(regionId, built);
  };

  const unmountSector = (regionId: RegionId) => {
    const existing = mountedSectors.get(regionId);
    if (!existing) return;
    sectorsRoot.remove(existing.group);
    existing.dispose();
    mountedSectors.delete(regionId);
  };

  let syncStreamedProps: (() => void) | null = null;

  const updateStreaming = (playerX: number, playerZ: number, activeRegion: RegionId): RegionId[] => {
    // Always keep current region + near neighbor regions mounted; dispose distant regions to save mobile VRAM/draws
    for (const rid of ALL_REGION_IDS) {
      const zone = WORLD_ZONES[rid];
      const dist = rid === activeRegion ? 0 : distancePointToRect(playerX, playerZ, zone.bounds);
      if (dist <= streamRadius) {
        ensureSectorMounted(rid);
      } else if (dist > streamRadius + 24 && rid !== activeRegion) {
        unmountSector(rid);
      }
    }
    syncStreamedProps?.();
    return Array.from(mountedSectors.keys());
  };

  // Mount Valdris + Whispering Forest initially
  updateStreaming(0, 6.5, 'valdris_city');

  // 4. All 10 Inter-Region Arcane Portals (Shared Geometries + Instanced Stone Posts & Gold Arches)
  const portalRings: THREE.Mesh[] = [];
  const portalHitProxies: THREE.Mesh[] = [];
  const portalRegionGroups: { regionId: RegionId; group: THREE.Group }[] = [];
  const portalsRoot = new THREE.Group();
  portalsRoot.name = 'ValdrisPortals';
  scene.add(portalsRoot);

  const invisibleHitMat = new THREE.MeshBasicMaterial({ visible: false });
  const portalRunePadGeo = new THREE.PlaneGeometry(4.6, 4.6);
  const portalBaseRingGeo = new THREE.TorusGeometry(1.85, 0.14, 10, 28);
  const portalPostGeo = new THREE.CylinderGeometry(0.24, 0.34, 2.2, 8);
  const portalArchGeo = new THREE.TorusGeometry(1.75, 0.16, 10, 24, Math.PI);
  const portalVortexGeo = new THREE.CircleGeometry(1.62, 20);
  const portalHitGeo = new THREE.CylinderGeometry(2.0, 2.0, 3.2, 10);

  const portalPostsInst = new THREE.InstancedMesh(portalPostGeo, wallMat, WORLD_PORTALS.length * 2);
  const portalArchesInst = new THREE.InstancedMesh(portalArchGeo, goldMat, WORLD_PORTALS.length);
  const _wDummy = new THREE.Object3D();

  WORLD_PORTALS.forEach((pDef, pIdx) => {
    const colorHex = pDef.colorHex ?? 0x38bdf8;
    const py = getTerrainHeight(pDef.position.x, pDef.position.z);
    const pg = new THREE.Group();
    pg.position.set(pDef.position.x, py, pDef.position.z);
    portalRegionGroups.push({ regionId: pDef.regionId, group: pg });

    const runePad = new THREE.Mesh(
      portalRunePadGeo,
      new THREE.MeshBasicMaterial({
        map: textures.runeCircleTex,
        color: colorHex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );
    runePad.rotation.x = -Math.PI / 2;
    runePad.position.y = 0.08;

    const baseRing = new THREE.Mesh(
      portalBaseRingGeo,
      new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 1.4,
        roughness: 0.18,
      }),
    );
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.18;

    for (let sIdx = 0; sIdx < 2; sIdx++) {
      const sx = sIdx === 0 ? -1.75 : 1.75;
      _wDummy.position.set(pDef.position.x + sx, py + 1.1, pDef.position.z);
      _wDummy.rotation.set(0, 0, 0);
      _wDummy.scale.setScalar(1);
      _wDummy.updateMatrix();
      portalPostsInst.setMatrixAt(pIdx * 2 + sIdx, _wDummy.matrix);
    }

    _wDummy.position.set(pDef.position.x, py + 1.95, pDef.position.z);
    _wDummy.rotation.set(0, 0, 0);
    _wDummy.scale.setScalar(1);
    _wDummy.updateMatrix();
    portalArchesInst.setMatrixAt(pIdx, _wDummy.matrix);

    const vortexCurtain = new THREE.Mesh(
      portalVortexGeo,
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    vortexCurtain.position.y = 1.85;

    const hitProxy = new THREE.Mesh(portalHitGeo, invisibleHitMat);
    hitProxy.position.y = 1.6;
    hitProxy.userData = { entityKind: 'portal', portalId: pDef.id };

    pg.add(runePad, baseRing, vortexCurtain, hitProxy);
    portalsRoot.add(pg);
    portalRings.push(runePad);
    portalHitProxies.push(hitProxy);
  });
  portalPostsInst.computeBoundingSphere();
  portalArchesInst.computeBoundingSphere();
  portalsRoot.add(portalPostsInst, portalArchesInst);

  // 5. Budgeted Warm Braziers in Valdris Plaza (Instanced Stands/Bowls + distance-culled point lights)
  const torchCoords: [number, number][] = [
    [-4.8, 14.5],
    [4.8, 14.5],
    [-6.0, -4.0],
    [13.8, -6.5],
  ];
  const torchLights: THREE.PointLight[] = [];
  const torchFlames: THREE.Mesh[] = [];
  const brazierMat = new THREE.MeshStandardMaterial({ color: 0x292524, metalness: 0.78, roughness: 0.38 });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xfdba74 });
  const flameGeo = new THREE.ConeGeometry(0.28, 0.68, 7);
  const brazierGroup = new THREE.Group();
  const standInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.14, 0.28, 2.45, 8),
    brazierMat,
    torchCoords.length,
  );
  const bowlInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.44, 0.2, 0.38, 8),
    brazierMat,
    torchCoords.length,
  );
  torchCoords.forEach(([tx, tz], i) => {
    const ty = getTerrainHeight(tx, tz);
    _wDummy.position.set(tx, ty + 1.22, tz);
    _wDummy.rotation.set(0, 0, 0);
    _wDummy.scale.setScalar(1);
    _wDummy.updateMatrix();
    standInst.setMatrixAt(i, _wDummy.matrix);

    _wDummy.position.set(tx, ty + 2.5, tz);
    _wDummy.updateMatrix();
    bowlInst.setMatrixAt(i, _wDummy.matrix);

    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(tx, ty + 2.98, tz);
    brazierGroup.add(flame);
    torchFlames.push(flame);

    const pt = new THREE.PointLight(0xff9642, 8.2, 18, 1.55);
    pt.position.set(tx, ty + 3.35, tz);
    scene.add(pt);
    torchLights.push(pt);
  });
  standInst.computeBoundingSphere();
  bowlInst.computeBoundingSphere();
  brazierGroup.add(standInst, bowlInst);
  scene.add(brazierGroup);

  // 6. All 13 Regional Collectible Nodes (Shared Geometries + Cached Color Materials)
  const collectibles: CollectibleVisualNode[] = [];
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 });
  const oreBaseGeo = new THREE.DodecahedronGeometry(0.55, 0);
  const herbStemGeo = new THREE.CylinderGeometry(0.06, 0.1, 0.68, 6);
  const budGeo = new THREE.OctahedronGeometry(0.32, 0);
  const haloGeo = new THREE.RingGeometry(0.45, 0.66, 16);
  const collectibleHitGeo = new THREE.CylinderGeometry(1.0, 1.0, 1.6, 8);
  const nodeMatByColor = new Map<number, THREE.MeshStandardMaterial>();
  const haloMatByColor = new Map<number, THREE.MeshBasicMaterial>();

  for (const cDef of COLLECTIBLE_NODES) {
    const cg = new THREE.Group();
    cg.position.set(cDef.x, getTerrainHeight(cDef.x, cDef.z), cDef.z);

    let nodeMat = nodeMatByColor.get(cDef.colorHex);
    if (!nodeMat) {
      nodeMat = new THREE.MeshStandardMaterial({
        color: cDef.colorHex,
        emissive: cDef.colorHex,
        emissiveIntensity: 1.3,
        roughness: 0.2,
      });
      nodeMatByColor.set(cDef.colorHex, nodeMat);
    }
    let haloMat = haloMatByColor.get(cDef.colorHex);
    if (!haloMat) {
      haloMat = new THREE.MeshBasicMaterial({
        color: cDef.colorHex,
        transparent: true,
        opacity: 0.6,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      haloMatByColor.set(cDef.colorHex, haloMat);
    }

    const baseMesh =
      cDef.visualType === 'ore'
        ? new THREE.Mesh(oreBaseGeo, rockMat)
        : new THREE.Mesh(herbStemGeo, stemMat);
    baseMesh.position.y = cDef.visualType === 'ore' ? 0.35 : 0.34;

    const crystalOrBud = new THREE.Mesh(budGeo, nodeMat);
    crystalOrBud.position.y = 0.82;

    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.05;

    const hitProxy = new THREE.Mesh(collectibleHitGeo, invisibleHitMat);
    hitProxy.position.y = 0.8;
    hitProxy.userData = { entityKind: 'collectible', collectibleId: cDef.id };

    cg.add(baseMesh, crystalOrBud, halo, hitProxy);
    scene.add(cg);

    collectibles.push({
      ...cDef,
      available: true,
      respawnTimer: 0,
      group: cg,
      hitProxy,
    });
  }

  // 7. All 5 Interactive Hidden Treasure Chests (Shared Geometries & Glow Material)
  const chests: HiddenChestVisualNode[] = [];
  const chestHitProxies: THREE.Mesh[] = [];
  const chestBodyGeo = new THREE.BoxGeometry(1.18, 0.68, 0.78);
  const chestBandGeo = new THREE.BoxGeometry(1.22, 0.14, 0.82);
  const chestLidGeo = new THREE.BoxGeometry(1.18, 0.24, 0.78);
  const chestLockGeo = new THREE.BoxGeometry(0.2, 0.2, 0.08);
  const chestGlowGeo = new THREE.RingGeometry(0.85, 1.12, 18);
  const chestHitGeo = new THREE.CylinderGeometry(1.15, 1.15, 1.5, 8);
  const chestGlowMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  for (const chDef of HIDDEN_CHESTS) {
    const chGroup = new THREE.Group();
    chGroup.position.set(chDef.x, getTerrainHeight(chDef.x, chDef.z), chDef.z);

    const chestBody = new THREE.Mesh(chestBodyGeo, woodMat);
    chestBody.position.y = 0.34;
    chestBody.castShadow = true;
    const goldBand = new THREE.Mesh(chestBandGeo, goldMat);
    goldBand.position.y = 0.62;

    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.68, -0.39);
    const lidMesh = new THREE.Mesh(chestLidGeo, woodMat);
    lidMesh.position.set(0, 0.12, 0.39);
    const lidLock = new THREE.Mesh(chestLockGeo, goldMat);
    lidLock.position.set(0, 0.08, 0.79);
    lidPivot.add(lidMesh, lidLock);

    const glowRing = new THREE.Mesh(chestGlowGeo, chestGlowMat);
    glowRing.rotation.x = -Math.PI / 2;
    glowRing.position.y = 0.05;

    const hitProxy = new THREE.Mesh(chestHitGeo, invisibleHitMat);
    hitProxy.position.y = 0.75;
    hitProxy.userData = { entityKind: 'chest', chestId: chDef.id };

    chGroup.add(chestBody, goldBand, lidPivot, glowRing, hitProxy);
    scene.add(chGroup);
    chestHitProxies.push(hitProxy);

    chests.push({
      ...chDef,
      opened: false,
      respawnTimer: 0,
      group: chGroup,
      lidPivot,
      glowRing,
      hitProxy,
    });
  }

  // 7b. Interactive Destructible Wooden Crates & Barrels (smashable via player attacks for micro-loot!)
  const destructibles: DestructiblePropNode[] = [];
  const destructibleSpecs: Array<{
    id: string;
    regionId: RegionId;
    kind: 'crate' | 'barrel';
    x: number;
    z: number;
    goldReward: number;
  }> = [
    { id: 'crate_valdris_1', regionId: 'valdris_city', kind: 'crate', x: -12.6, z: -8.6, goldReward: 8 },
    { id: 'barrel_valdris_1', regionId: 'valdris_city', kind: 'barrel', x: 12.8, z: -8.8, goldReward: 7 },
    { id: 'crate_forest_1', regionId: 'whispering_forest', kind: 'crate', x: -20.5, z: 43.2, goldReward: 12 },
    { id: 'barrel_forest_1', regionId: 'whispering_forest', kind: 'barrel', x: -21.8, z: 44.5, goldReward: 11 },
    { id: 'crate_forest_2', regionId: 'whispering_forest', kind: 'crate', x: 5.5, z: 42.0, goldReward: 10 },
    { id: 'crate_mtn_1', regionId: 'iron_mountains', kind: 'crate', x: 111.8, z: -9.8, goldReward: 16 },
    { id: 'barrel_mtn_1', regionId: 'iron_mountains', kind: 'barrel', x: 71.2, z: 42.5, goldReward: 15 },
    { id: 'crate_desert_1', regionId: 'ashen_desert', kind: 'crate', x: -74.0, z: -12.0, goldReward: 18 },
  ];
  const destCrateGeo = new THREE.BoxGeometry(0.92, 0.92, 0.92);
  const destBarrelGeo = new THREE.CylinderGeometry(0.38, 0.42, 0.96, 10);
  const destPropsRoot = new THREE.Group();
  destPropsRoot.name = 'DestructibleWorldProps';
  for (const dDef of destructibleSpecs) {
    const gy = getTerrainHeight(dDef.x, dDef.z);
    const mesh = new THREE.Mesh(
      dDef.kind === 'crate' ? destCrateGeo : destBarrelGeo,
      woodMat,
    );
    mesh.position.set(dDef.x, gy + 0.46, dDef.z);
    mesh.rotation.y = (dDef.x * 0.7 + dDef.z * 0.3) % Math.PI;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    destPropsRoot.add(mesh);
    destructibles.push({
      id: dDef.id,
      regionId: dDef.regionId,
      kind: dDef.kind,
      x: dDef.x,
      y: gy,
      z: dDef.z,
      radius: 0.75,
      intact: true,
      respawnTimer: 0,
      goldReward: dDef.goldReward,
      mesh,
    });
  }
  scene.add(destPropsRoot);

  // Sync visibility of region-scoped portals, collectibles, hidden chests & destructibles with active streamed sectors
  syncStreamedProps = () => {
    for (let i = 0; i < portalRegionGroups.length; i++) {
      const p = portalRegionGroups[i];
      p.group.visible = mountedSectors.has(p.regionId);
    }
    for (let i = 0; i < collectibles.length; i++) {
      const c = collectibles[i];
      c.group.visible = c.available && mountedSectors.has(c.regionId);
    }
    for (let i = 0; i < chests.length; i++) {
      const ch = chests[i];
      ch.group.visible = mountedSectors.has(ch.regionId);
    }
    for (let i = 0; i < destructibles.length; i++) {
      const d = destructibles[i];
      d.mesh.visible = d.intact && mountedSectors.has(d.regionId);
    }
  };
  syncStreamedProps();

  // 8. Mobile-Optimized Weather & Ambient Particles (1 Single Points Draw Call!)
  const weatherCount = 120;
  const wPositions = new Float32Array(weatherCount * 3);
  const wSeeds: { ox: number; oy: number; oz: number; spd: number }[] = [];
  for (let i = 0; i < weatherCount; i++) {
    const ox = ((i * 19.7) % 44) - 22;
    const oy = ((i * 5.3) % 14) + 1;
    const oz = ((i * 13.9) % 44) - 22;
    wSeeds.push({ ox, oy, oz, spd: 0.7 + (i % 5) * 0.22 });
    wPositions[i * 3] = ox;
    wPositions[i * 3 + 1] = oy;
    wPositions[i * 3 + 2] = oz;
  }
  const weatherGeo = new THREE.BufferGeometry();
  weatherGeo.setAttribute('position', new THREE.BufferAttribute(wPositions, 3));
  const weatherMat = new THREE.PointsMaterial({
    size: 0.42,
    map: textures.softGlowTex,
    color: 0x93c5fd,
    transparent: true,
    opacity: 0.68,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const weatherPoints = new THREE.Points(weatherGeo, weatherMat);
  weatherPoints.frustumCulled = false;
  scene.add(weatherPoints);

  let currentWeather: WeatherType = 'clear';
  let maxAllowedTorchLights = torchLights.length;
  let visibleTorchLightsCount = torchLights.length;
  let weatherEnabled = true;
  let weatherStride = 1;
  let weatherTick = 0;

  const setWeather = (weather: WeatherType) => {
    currentWeather = weather;
    if (weather === 'rain' || weather === 'storm') {
      weatherMat.color.setHex(0x93c5fd);
      weatherMat.size = 0.36;
      weatherMat.opacity = weather === 'storm' ? 0.82 : 0.62;
    } else if (weather === 'snow') {
      weatherMat.color.setHex(0xf1f5f9);
      weatherMat.size = 0.48;
      weatherMat.opacity = 0.78;
    } else if (weather === 'sandstorm') {
      weatherMat.color.setHex(0xfbbf24);
      weatherMat.size = 0.56;
      weatherMat.opacity = 0.65;
    } else if (weather === 'fog') {
      weatherMat.color.setHex(0xc4b5fd);
      weatherMat.size = 0.68;
      weatherMat.opacity = 0.34;
    } else {
      // Gentle golden/cyan ambient fireflies in clear/cloudy weather
      weatherMat.color.setHex(0x7dd3fc);
      weatherMat.size = 0.42;
      weatherMat.opacity = 0.52;
    }
  };
  setWeather('clear');

  const bumpMaterials: { mat: THREE.MeshStandardMaterial; bump: THREE.Texture }[] = [
    { mat: groundMat, bump: textures.grassBump },
    { mat: plazaMat, bump: textures.cobbleBump },
    { mat: roadMat, bump: textures.roadBump },
    { mat: wallMat, bump: textures.stoneWallBump },
    { mat: slateRoofMat, bump: textures.roofTileBump },
    { mat: crimsonRoofMat, bump: textures.roofTileBump },
    { mat: rockMat, bump: textures.rockBump },
    { mat: barkMat, bump: textures.barkBump },
  ];

  let currentIndoorZone: IndoorZoneId = 'none';
  const setIndoorZone = (zone: IndoorZoneId) => {
    if (currentIndoorZone === zone) return;
    currentIndoorZone = zone;
    for (const sector of mountedSectors.values()) {
      sector.setIndoorZone?.(zone);
    }
  };

  const applyQualityProfile = (profile: GraphicsProfileConfig) => {
    maxAllowedTorchLights = Math.min(torchLights.length, profile.maxTorchLights);
    for (let i = 0; i < torchLights.length; i++) {
      torchLights[i].visible = i < maxAllowedTorchLights;
    }
    visibleTorchLightsCount = maxAllowedTorchLights;
    weatherEnabled = profile.firefliesEnabled;
    weatherPoints.visible = weatherEnabled;
    weatherStride = Math.max(1, profile.fireflyStride);
    shadowsAllowed = profile.shadowsEnabled && profile.treeCastShadow;
    streamRadius = profile.id === 'low' ? 46 : profile.id === 'medium' ? 58 : 74;

    for (const sector of mountedSectors.values()) {
      sector.applyShadowSetting(shadowsAllowed);
    }

    for (const entry of bumpMaterials) {
      const wantBump = profile.bumpMapsEnabled ? entry.bump : null;
      if (entry.mat.bumpMap !== wantBump) {
        entry.mat.bumpMap = wantBump;
        entry.mat.needsUpdate = true;
      }
    }
  };

  const updateWorldAnimations = (
    elapsed: number,
    dt: number,
    playerX = 0,
    playerZ = 0,
    playerY = 0,
  ) => {
    // Update shared GPU wind & player proximity bending uniforms once per frame
    WORLD_WIND_UNIFORMS.uWindTime.value = elapsed;
    WORLD_WIND_UNIFORMS.uPlayerPos.value.set(playerX, playerY, playerZ);

    for (const sector of mountedSectors.values()) {
      sector.update(elapsed, dt, playerX, playerZ);
    }

    // Respawn smashed crates/barrels after cooldown
    for (let i = 0; i < destructibles.length; i++) {
      const dp = destructibles[i];
      if (!dp.intact) {
        dp.respawnTimer -= dt;
        if (dp.respawnTimer <= 0) {
          dp.intact = true;
          dp.mesh.visible = true;
        }
      }
    }

    for (let i = 0; i < portalRings.length; i++) {
      const pDef = WORLD_PORTALS[i];
      const dx = pDef.position.x - playerX;
      const dz = pDef.position.z - playerZ;
      if (dx * dx + dz * dz <= 65 * 65) {
        portalRings[i].rotation.z = elapsed * 0.75;
      }
    }

    let litCount = 0;
    for (let i = 0; i < torchLights.length; i++) {
      const [tx, tz] = torchCoords[i];
      const dx = tx - playerX;
      const dz = tz - playerZ;
      const inLightRange = i < maxAllowedTorchLights && dx * dx + dz * dz <= 36 * 36;
      torchLights[i].visible = inLightRange;
      if (inLightRange) {
        litCount += 1;
        torchLights[i].intensity = 8.2 + Math.sin(elapsed * 9.5 + i * 2.1) * 1.1;
      }
      if (dx * dx + dz * dz <= 50 * 50) {
        const flick = 0.9 + Math.sin(elapsed * 14 + i * 1.7) * 0.18;
        torchFlames[i].scale.set(1, flick, 1);
      }
    }
    visibleTorchLightsCount = litCount;

    // Update weather & ambient particle system centered around player
    if (weatherEnabled) {
      weatherTick = (weatherTick + 1) % weatherStride;
      if (weatherTick === 0) {
        const posAttr = weatherGeo.getAttribute('position') as THREE.BufferAttribute;
        const playerGroundY = getTerrainHeight(playerX, playerZ);
        const isRain = currentWeather === 'rain' || currentWeather === 'storm';
        const isSnow = currentWeather === 'snow';
        const isSand = currentWeather === 'sandstorm';
        for (let i = 0; i < weatherCount; i++) {
          const s = wSeeds[i];
          let px = playerX + s.ox;
          let py = playerGroundY + s.oy;
          let pz = playerZ + s.oz;
          if (isRain) {
            py = playerGroundY + 14 - ((elapsed * (11.5 * s.spd) + s.oy) % 14);
            px += Math.sin(elapsed * 2 + i) * 0.4;
          } else if (isSnow) {
            py = playerGroundY + 14 - ((elapsed * (2.6 * s.spd) + s.oy) % 14);
            px += Math.sin(elapsed * 1.3 + i) * 1.8;
            pz += Math.cos(elapsed * 1.1 + i) * 1.4;
          } else if (isSand) {
            px = playerX + (((s.ox + elapsed * 14 * s.spd) % 44 + 44) % 44) - 22;
            py = playerGroundY + 0.8 + ((s.oy + Math.sin(elapsed * 2.5 + i)) % 6.5);
          } else {
            py = playerGroundY + 1.2 + (s.oy % 5.5) + Math.sin(elapsed * 1.2 * s.spd + i) * 0.45;
            px += Math.sin(elapsed * 0.7 * s.spd + i) * 1.2;
            pz += Math.cos(elapsed * 0.7 * s.spd + i) * 1.2;
          }
          posAttr.setXYZ(i, px, py, pz);
        }
        posAttr.needsUpdate = true;
      }
    }

    for (let i = 0; i < collectibles.length; i++) {
      const c = collectibles[i];
      if (!c.available) {
        c.respawnTimer -= dt;
        if (c.respawnTimer <= 0) {
          c.available = true;
          c.group.visible = true;
        }
      } else {
        const dx = c.x - playerX;
        const dz = c.z - playerZ;
        if (dx * dx + dz * dz <= 52 * 52) {
          c.group.children[1].rotation.y = elapsed * 2.4;
          c.group.children[1].position.y = 0.82 + Math.sin(elapsed * 3.1) * 0.08;
        }
      }
    }

    for (let i = 0; i < chests.length; i++) {
      const ch = chests[i];
      if (ch.opened) {
        ch.lidPivot.rotation.x = THREE.MathUtils.damp(ch.lidPivot.rotation.x, -Math.PI * 0.52, 8, dt);
        ch.glowRing.visible = false;
        ch.respawnTimer -= dt;
        if (ch.respawnTimer <= 0) {
          ch.opened = false;
          ch.glowRing.visible = true;
        }
      } else {
        const dx = ch.x - playerX;
        const dz = ch.z - playerZ;
        if (dx * dx + dz * dz <= 52 * 52) {
          ch.lidPivot.rotation.x = THREE.MathUtils.damp(ch.lidPivot.rotation.x, 0, 8, dt);
          ch.glowRing.rotation.z = elapsed * 0.8;
        }
      }
    }
  };

  const dispose = () => {
    for (const rid of Array.from(mountedSectors.keys())) {
      unmountSector(rid);
    }
    scene.remove(sectorsRoot, groundMesh, portalsRoot, brazierGroup, weatherPoints, destPropsRoot);
    groundMesh.geometry.dispose();
    groundMat.dispose();
    plazaMat.dispose();
    roadMat.dispose();
    wallMat.dispose();
    trimMat.dispose();
    woodMat.dispose();
    slateRoofMat.dispose();
    crimsonRoofMat.dispose();
    goldMat.dispose();
    winMat.dispose();
    rockMat.dispose();
    barkMat.dispose();
    destCrateGeo.dispose();
    destBarrelGeo.dispose();
    weatherGeo.dispose();
    weatherMat.dispose();
    invisibleHitMat.dispose();
    portalRunePadGeo.dispose();
    portalBaseRingGeo.dispose();
    portalPostGeo.dispose();
    portalArchGeo.dispose();
    portalVortexGeo.dispose();
    portalHitGeo.dispose();
    standInst.geometry.dispose();
    bowlInst.geometry.dispose();
    flameGeo.dispose();
    brazierMat.dispose();
    flameMat.dispose();
    stemMat.dispose();
    oreBaseGeo.dispose();
    herbStemGeo.dispose();
    budGeo.dispose();
    haloGeo.dispose();
    collectibleHitGeo.dispose();
    nodeMatByColor.forEach((m) => m.dispose());
    haloMatByColor.forEach((m) => m.dispose());
    chestBodyGeo.dispose();
    chestBandGeo.dispose();
    chestLidGeo.dispose();
    chestLockGeo.dispose();
    chestGlowGeo.dispose();
    chestHitGeo.dispose();
    chestGlowMat.dispose();
    for (const pt of torchLights) scene.remove(pt);
    for (const c of collectibles) scene.remove(c.group);
    for (const ch of chests) scene.remove(ch.group);
  };

  return {
    groundMesh,
    portalRings,
    portalHitProxies,
    chestHitProxies,
    collectibles,
    chests,
    destructibles,
    torchLights,
    applyQualityProfile,
    getActiveTorchLightCount: () => visibleTorchLightsCount,
    updateStreaming,
    getStreamedRegions: () => Array.from(mountedSectors.keys()),
    setWeather,
    setIndoorZone,
    updateWorldAnimations,
    dispose,
  };
}
