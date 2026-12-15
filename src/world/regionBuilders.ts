import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ProceduralTexturePack } from '../assets/proceduralTextures';
import { RegionId, WORLD_PORTALS } from '../maps/mapDefinitions';
import {
  getForestRoadCenterX,
  getRiverCenterZ,
  getTerrainHeight,
} from './terrainHeightfield';
import {
  InstancedTransform,
  applyWindSwayShader,
  createAncientSpiritTreeGeometries,
  createCraggyRockGeometry,
  createDeadGnarledTreeGeometry,
  createDesertPalmGeometries,
  createFallenLogGeometry,
  createFernRosetteGeometry,
  createGrassTuftGeometry,
  createInstancedBatch,
  createLayeredRockGeometry,
  createMountainRidgeGeometry,
  createMountainSpruceGeometries,
  createMushroomClusterGeometry,
  createOakTreeGeometries,
  createPebbleScatterGeometry,
  createPineTreeGeometries,
  createRiverReedGeometry,
  createShrubBushGeometry,
  createWildflowerClusterGeometry,
} from './foliageFactory';
import {
  IndoorZoneId,
  WORLD_CLIMBABLE_SURFACES,
} from '../physics/worldExplorationPhysics';

export interface RegionSharedAssets {
  textures: ProceduralTexturePack;
  wallMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  woodMat: THREE.MeshStandardMaterial;
  slateRoofMat: THREE.MeshStandardMaterial;
  crimsonRoofMat: THREE.MeshStandardMaterial;
  goldMat: THREE.MeshStandardMaterial;
  winMat: THREE.MeshStandardMaterial;
  plazaMat: THREE.MeshStandardMaterial;
  roadMat: THREE.MeshStandardMaterial;
  rockMat: THREE.MeshStandardMaterial;
  barkMat: THREE.MeshStandardMaterial;
}

export interface BuiltRegionSector {
  regionId: RegionId;
  group: THREE.Group;
  update: (elapsed: number, dt: number, playerX?: number, playerZ?: number) => void;
  setIndoorZone?: (zone: IndoorZoneId) => void;
  applyShadowSetting: (enabled: boolean) => void;
  dispose: () => void;
}

const _invRootMat = new THREE.Matrix4();
const _relMat = new THREE.Matrix4();
const _flatStdMatCache = new Map<string, THREE.MeshStandardMaterial>();

function getCachedFlatStdMat(colorHex: number, roughness = 0.84, metalness = 0.04): THREE.MeshStandardMaterial {
  const key = `${colorHex}_${roughness}_${metalness}`;
  let mat = _flatStdMatCache.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness, metalness });
    _flatStdMatCache.set(key, mat);
  }
  return mat;
}

function normalizeGeometryForMerge(
  src: THREE.BufferGeometry,
  relTransform: THREE.Matrix4,
  keepUv: boolean,
): THREE.BufferGeometry {
  const geo = src.index ? src.toNonIndexed() : src.clone();
  for (const attrName of Object.keys(geo.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && !(keepUv && attrName === 'uv')) {
      geo.deleteAttribute(attrName);
    }
  }
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  if (keepUv && !geo.attributes.uv) {
    const vertCount = geo.attributes.position.count;
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vertCount * 2), 2));
  }
  geo.applyMatrix4(relTransform);
  return geo;
}

/**
 * Merges static non-instanced THREE.Mesh children inside `root` by
 * (material, castShadow, receiveShadow) so each region renders with minimal draw calls.
 * Animated or dynamic objects listed in `skipObjects` remain separate.
 */
function mergeStaticMeshesByMaterial(
  root: THREE.Group,
  skipObjects: Set<THREE.Object3D>,
  disposeOriginals = true,
): THREE.Mesh[] {
  root.updateMatrixWorld(true);
  _invRootMat.copy(root.matrixWorld).invert();

  const isSkipped = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== root) {
      if (skipObjects.has(cur)) return true;
      cur = cur.parent;
    }
    return false;
  };

  interface Bucket {
    material: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    isGround: boolean;
    geos: THREE.BufferGeometry[];
    meshes: THREE.Mesh[];
  }
  const buckets = new Map<string, Bucket>();

  root.traverse((obj) => {
    if (obj === root || isSkipped(obj)) return;
    if ((obj as THREE.InstancedMesh).isInstancedMesh || (obj as THREE.Points).isPoints) return;
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry || Array.isArray(mesh.material)) return;
    const mat = mesh.material;
    if (!mat || mat.visible === false) return;

    const isGround = mesh.userData?.entityKind === 'ground';
    const key = `${mat.uuid}|${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}|${isGround ? 1 : 0}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        material: mat,
        castShadow: mesh.castShadow,
        receiveShadow: mesh.receiveShadow,
        isGround,
        geos: [],
        meshes: [],
      };
      buckets.set(key, bucket);
    }
    _relMat.multiplyMatrices(_invRootMat, mesh.matrixWorld);
    bucket.geos.push(normalizeGeometryForMerge(mesh.geometry, _relMat, true));
    bucket.meshes.push(mesh);
  });

  const mergedShadowCasters: THREE.Mesh[] = [];
  for (const bucket of buckets.values()) {
    if (bucket.meshes.length <= 1) {
      for (const g of bucket.geos) g.dispose();
      if (bucket.meshes.length === 1 && bucket.castShadow) {
        mergedShadowCasters.push(bucket.meshes[0]);
      }
      continue;
    }

    const mergedGeo = mergeGeometries(bucket.geos, false);
    for (const g of bucket.geos) g.dispose();
    if (!mergedGeo) continue;

    mergedGeo.computeBoundingSphere();
    const mergedMesh = new THREE.Mesh(mergedGeo, bucket.material);
    mergedMesh.castShadow = bucket.castShadow;
    mergedMesh.receiveShadow = bucket.receiveShadow;
    if (bucket.isGround) {
      mergedMesh.userData = { entityKind: 'ground' };
    }

    for (const orig of bucket.meshes) {
      orig.parent?.remove(orig);
      if (disposeOriginals) orig.geometry.dispose();
    }
    root.add(mergedMesh);
    if (bucket.castShadow) {
      mergedShadowCasters.push(mergedMesh);
    }
  }

  return mergedShadowCasters;
}

function disposeLocalSubtree(root: THREE.Object3D, sharedMats: Set<THREE.Material>): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  const cachedMats = new Set<THREE.Material>(_flatStdMatCache.values());
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh || (obj as THREE.Points).isPoints) {
      if (m.geometry && !geos.has(m.geometry)) {
        geos.add(m.geometry);
        m.geometry.dispose();
      }
      const list = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of list) {
        if (mat && !sharedMats.has(mat) && !cachedMats.has(mat) && !mats.has(mat)) {
          mats.add(mat);
          mat.dispose();
        }
      }
    }
  });
}

function makeSharedMatSet(shared: RegionSharedAssets): Set<THREE.Material> {
  return new Set<THREE.Material>([
    shared.wallMat,
    shared.trimMat,
    shared.woodMat,
    shared.slateRoofMat,
    shared.crimsonRoofMat,
    shared.goldMat,
    shared.winMat,
    shared.plazaMat,
    shared.roadMat,
    shared.rockMat,
    shared.barkMat,
  ]);
}

/**
 * Generates rich stratified 3D climbable rock meshes matching `WORLD_CLIMBABLE_SURFACES`
 * for a region 1:1 so stepping/jumping onto boulders aligns seamlessly with physics colliders.
 * Meshes share the given rock material so `mergeStaticMeshesByMaterial` collapses them into 1 draw call.
 */
function addClimbableRocksToRegion(
  regionId: RegionId,
  group: THREE.Group,
  rockMat: THREE.Material,
): void {
  for (const s of WORLD_CLIMBABLE_SURFACES) {
    if (s.regionId !== regionId || s.rockSeed === undefined) continue;
    const style = s.shape === 'plateau' ? 'plateau' : 'dome';
    const geo = createLayeredRockGeometry(s.rockSeed, style);
    const mesh = new THREE.Mesh(geo, rockMat);
    const baseY = getTerrainHeight(s.x, s.z);
    mesh.position.set(s.x, baseY, s.z);
    mesh.scale.set(s.radiusX, s.heightAboveTerrain, s.radiusZ);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { entityKind: 'ground', climbableId: s.id };
    group.add(mesh);
  }
}

export type MedievalBuildingStyle =
  | 'half_timber'
  | 'stone_guild'
  | 'forge'
  | 'arcane_tower'
  | 'stable';

/** Builds a true pitched triangular gable roof prism along Z with overhanging eaves */
function createGableRoofGeometry(width: number, roofHeight: number, depth: number): THREE.BufferGeometry {
  const hw = width * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(0, roofHeight);
  shape.lineTo(hw, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    steps: 1,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  return geo;
}

export function buildGothicBuilding(params: {
  width: number;
  height: number;
  depth: number;
  wallMat: THREE.Material;
  trimMat: THREE.Material;
  woodMat: THREE.Material;
  roofMat: THREE.Material;
  goldMat: THREE.Material;
  winMat: THREE.Material;
  plasterMat?: THREE.Material;
  style?: MedievalBuildingStyle;
  hasChimney?: boolean;
  hasAwning?: boolean;
  awningColor?: number;
  hasSpire?: boolean;
  hasBalcony?: boolean;
  hasDormer?: boolean;
  bannerColor?: number;
}): THREE.Group {
  const g = new THREE.Group();
  const hx = params.width / 2;
  const hz = params.depth / 2;
  const style = params.style ?? (params.hasSpire ? 'arcane_tower' : 'half_timber');
  const upperMat =
    style === 'half_timber' && params.plasterMat
      ? params.plasterMat
      : params.wallMat;

  // 1. Stepped stone foundation plinth + entrance steps
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(params.width + 0.9, 0.65, params.depth + 0.9),
    params.wallMat,
  );
  plinth.position.y = 0.325;
  plinth.receiveShadow = true;

  const step1 = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.24, 0.95), params.wallMat);
  step1.position.set(0, 0.12, hz + 0.72);
  const step2 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.44, 0.52), params.wallMat);
  step2.position.set(0, 0.22, hz + 0.44);
  g.add(plinth, step1, step2);

  // 2. Ground floor stone base + overhanging half-timbered upper story (jetty)
  const lowerH = style === 'stable' ? params.height : params.height * 0.48;
  const upperH = style === 'stable' ? 0 : params.height - lowerH;

  const lowerWalls = new THREE.Mesh(
    new THREE.BoxGeometry(params.width, lowerH, params.depth),
    params.wallMat,
  );
  lowerWalls.position.y = 0.65 + lowerH * 0.5;
  lowerWalls.castShadow = true;
  lowerWalls.receiveShadow = true;
  g.add(lowerWalls);

  const upperOverhang = style === 'half_timber' ? 0.46 : 0.08;
  const uw = params.width + upperOverhang;
  const ud = params.depth + upperOverhang;
  const uhx = uw * 0.5;
  const uhz = ud * 0.5;

  if (upperH > 0.1) {
    // Timber floor joist beam band separating lower & upper stories
    const floorBeam = new THREE.Mesh(
      new THREE.BoxGeometry(uw + 0.2, 0.28, ud + 0.2),
      params.trimMat,
    );
    floorBeam.position.y = 0.65 + lowerH;
    g.add(floorBeam);

    const upperWalls = new THREE.Mesh(
      new THREE.BoxGeometry(uw, upperH, ud),
      upperMat,
    );
    upperWalls.position.y = 0.65 + lowerH + upperH * 0.5;
    upperWalls.castShadow = true;
    upperWalls.receiveShadow = true;
    g.add(upperWalls);

    // Timber-frame corner & mid posts + diagonal braces for authentic medieval silhouette
    const postGeo = new THREE.BoxGeometry(0.26, upperH + 0.12, 0.26);
    const beamY = 0.65 + lowerH + upperH * 0.5;
    for (const [cx, cz] of [
      [-uhx, -uhz],
      [uhx, -uhz],
      [-uhx, uhz],
      [uhx, uhz],
      [0, uhz],
      [0, -uhz],
      [-uhx, 0],
      [uhx, 0],
    ]) {
      const post = new THREE.Mesh(postGeo, params.trimMat);
      post.position.set(cx, beamY, cz);
      g.add(post);
    }

    // Corbel support brackets under overhanging upper story
    if (style === 'half_timber') {
      const corbelGeo = new THREE.BoxGeometry(0.22, 0.42, 0.34);
      for (const bx of [-hx * 0.68, 0, hx * 0.68]) {
        const corbel = new THREE.Mesh(corbelGeo, params.trimMat);
        corbel.position.set(bx, 0.65 + lowerH - 0.18, hz + 0.14);
        corbel.rotation.x = 0.35;
        g.add(corbel);
      }
    }
  }

  // Stone corner buttresses on guild halls & stone buildings
  if (style === 'stone_guild' || style === 'arcane_tower') {
    const buttressGeo = new THREE.BoxGeometry(0.55, params.height * 0.92, 0.55);
    for (const [bx, bz] of [
      [-hx - 0.12, -hz - 0.12],
      [hx + 0.12, -hz - 0.12],
      [-hx - 0.12, hz + 0.12],
      [hx + 0.12, hz + 0.12],
    ]) {
      const bt = new THREE.Mesh(buttressGeo, params.wallMat);
      bt.position.set(bx, 0.65 + params.height * 0.44, bz);
      bt.castShadow = true;
      g.add(bt);
    }
  }

  // Eave cornice
  const cornice = new THREE.Mesh(
    new THREE.BoxGeometry(uw + 0.65, 0.28, ud + 0.65),
    params.trimMat,
  );
  cornice.position.y = 0.65 + params.height;
  g.add(cornice);

  // 3. True Pitched Gable Roof with overhanging eaves, ridge beam & timber bargeboards
  const roofH = style === 'stable' ? params.height * 0.55 : params.height * 0.68;
  const roofW = uw + 1.05;
  const roofD = ud + 1.05;
  const gableGeo = createGableRoofGeometry(roofW, roofH, roofD);
  const roof = new THREE.Mesh(gableGeo, params.roofMat);
  roof.position.y = 0.65 + params.height + 0.08;
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);

  // Ridge crest beam + gold ridge finials
  const ridgeBeam = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.28, roofD + 0.3),
    params.trimMat,
  );
  ridgeBeam.position.y = 0.65 + params.height + roofH + 0.08;
  g.add(ridgeBeam);

  for (const fz of [-roofD * 0.5, roofD * 0.5]) {
    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), params.goldMat);
    finial.position.set(0, 0.65 + params.height + roofH + 0.42, fz);
    finial.scale.set(0.65, 1.55, 0.65);
    g.add(finial);
  }

  // Optional Roof Dormer Window (breaks roof silhouette beautifully)
  if (params.hasDormer) {
    const dormerBox = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.15, 1.35), upperMat);
    dormerBox.position.set(uw * 0.28, 0.65 + params.height + roofH * 0.44, 0);
    const dormerRoof = new THREE.Mesh(
      createGableRoofGeometry(1.85, 0.85, 1.75),
      params.roofMat,
    );
    dormerRoof.rotation.y = Math.PI / 2;
    dormerRoof.position.set(uw * 0.28 + 0.05, 0.65 + params.height + roofH * 0.44 + 0.55, 0);
    const dormerGlass = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.68, 0.72), params.winMat);
    dormerGlass.position.set(uw * 0.28 + 0.7, 0.65 + params.height + roofH * 0.44, 0);
    g.add(dormerBox, dormerRoof, dormerGlass);
  }

  // 4. Mullioned Leaded-Glass Windows with Wooden Shutters (Front & Side facades)
  const frameGeo = new THREE.BoxGeometry(1.06, 1.28, 0.2);
  const paneGeo = new THREE.BoxGeometry(0.78, 1.02, 0.24);
  const mullionV = new THREE.BoxGeometry(0.08, 1.04, 0.27);
  const mullionH = new THREE.BoxGeometry(0.82, 0.08, 0.27);
  const shutterGeo = new THREE.BoxGeometry(0.32, 1.16, 0.09);

  const winY = 0.65 + (upperH > 0.1 ? lowerH + upperH * 0.52 : params.height * 0.58);
  for (const wx of [-uhx * 0.52, uhx * 0.52]) {
    const frame = new THREE.Mesh(frameGeo, params.trimMat);
    frame.position.set(wx, winY, uhz + 0.04);
    const pane = new THREE.Mesh(paneGeo, params.winMat);
    pane.position.set(wx, winY, uhz + 0.05);
    const mv = new THREE.Mesh(mullionV, params.trimMat);
    mv.position.set(wx, winY, uhz + 0.06);
    const mh = new THREE.Mesh(mullionH, params.trimMat);
    mh.position.set(wx, winY, uhz + 0.06);
    const shL = new THREE.Mesh(shutterGeo, params.woodMat);
    shL.position.set(wx - 0.65, winY, uhz + 0.08);
    const shR = new THREE.Mesh(shutterGeo, params.woodMat);
    shR.position.set(wx + 0.65, winY, uhz + 0.08);
    g.add(frame, pane, mv, mh, shL, shR);
  }
  // Side glowing windows so buildings look alive from isometric angles!
  for (const side of [-1, 1]) {
    const sFrame = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.16, 1.02), params.trimMat);
    sFrame.position.set(side * (uhx + 0.04), winY, 0);
    const sPane = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.92, 0.76), params.winMat);
    sPane.position.set(side * (uhx + 0.05), winY, 0);
    g.add(sFrame, sPane);
  }

  // 5. Recessed Iron-Bound Arched Timber Doorway + Stone Arch Surround
  const doorArch = new THREE.Mesh(new THREE.BoxGeometry(2.24, 2.86, 0.36), params.trimMat);
  doorArch.position.set(0, 2.02, hz + 0.06);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.64, 2.48, 0.26), params.woodMat);
  door.position.set(0, 1.88, hz + 0.14);
  const doorBand1 = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.11, 0.3), params.trimMat);
  doorBand1.position.set(0, 2.48, hz + 0.16);
  const doorBand2 = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.11, 0.3), params.trimMat);
  doorBand2.position.set(0, 1.28, hz + 0.16);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.34, 0.55), params.trimMat);
  lintel.position.set(0, 3.45, hz + 0.16);
  g.add(doorArch, door, doorBand1, doorBand2, lintel);

  // 6. Optional Cantilevered Wooden Balcony
  if (params.hasBalcony && upperH > 0.1) {
    const balcY = 0.65 + lowerH + 0.05;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(params.width * 0.62, 0.18, 1.25), params.woodMat);
    deck.position.set(0, balcY, uhz + 0.58);
    const railFront = new THREE.Mesh(new THREE.BoxGeometry(params.width * 0.62, 0.12, 0.12), params.trimMat);
    railFront.position.set(0, balcY + 0.85, uhz + 1.15);
    g.add(deck, railFront);
    for (const rx of [-params.width * 0.28, 0, params.width * 0.28]) {
      const baluster = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.85, 0.12), params.trimMat);
      baluster.position.set(rx, balcY + 0.44, uhz + 1.15);
      g.add(baluster);
    }
  }

  // 7. Tall Stone Chimney Stack with Tapered Cap
  if (params.hasChimney) {
    const chH = params.height + roofH * 0.65 + 1.4;
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.25, chH, 1.25), params.wallMat);
    chimney.position.set(hx * 0.58, chH * 0.5 + 0.5, -hz * 0.32);
    chimney.castShadow = true;
    const chimCap = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.26, 1.55), params.trimMat);
    chimCap.position.set(hx * 0.58, chH + 0.55, -hz * 0.32);
    g.add(chimney, chimCap);
  }

  // 8. Forge Open Timber Work-Shed Porch
  if (style === 'forge') {
    const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(params.width * 0.92, 0.18, 2.7), params.roofMat);
    shedRoof.position.set(0, 3.35, hz + 1.35);
    shedRoof.rotation.x = 0.26;
    shedRoof.castShadow = true;
    g.add(shedRoof);
    for (const sx of [-hx * 0.78, hx * 0.78]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.05, 0.24), params.trimMat);
      post.position.set(sx, 1.52, hz + 2.45);
      g.add(post);
    }
  }

  // 9. Octagonal Arcane Observatory Turret & Glowing Crystal
  if (params.hasSpire) {
    const tx = -hx * 0.62;
    const tz = -hz * 0.3;
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.32, params.height + 2.8, 8), params.wallMat);
    turret.position.set(tx, (params.height + 2.8) * 0.5 + 0.4, tz);
    turret.castShadow = true;
    const corbelRing = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.12, 0.52, 8), params.trimMat);
    corbelRing.position.set(tx, params.height + 3.0, tz);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(1.52, 3.3, 8), params.roofMat);
    spire.position.set(tx, params.height + 4.9, tz);
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.4, 0),
      new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        emissive: 0x0284c7,
        emissiveIntensity: 1.65,
        roughness: 0.15,
      }),
    );
    orb.position.set(tx, params.height + 6.8, tz);
    g.add(turret, corbelRing, spire, orb);
  }

  // 10. Striped Cloth Market Awning
  if (params.hasAwning) {
    const awningMat = getCachedFlatStdMat(params.awningColor ?? 0x7f1d1d, 0.85);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(params.width * 0.88, 0.14, 2.35), awningMat);
    awning.position.set(0, 3.25, hz + 1.12);
    awning.rotation.x = 0.25;
    for (const px of [-params.width * 0.39, params.width * 0.39]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.9, 6), params.woodMat);
      pole.position.set(px, 1.45, hz + 2.08);
      g.add(pole);
    }
    g.add(awning);
  }

  // 11. Heraldic Guild Banner with Gold Crossbar
  if (params.bannerColor) {
    const bBar = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.1, 0.1), params.goldMat);
    bBar.position.set(0, 0.65 + params.height * 0.94, uhz + 0.2);
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(0.78, 1.95, 0.06),
      getCachedFlatStdMat(params.bannerColor, 0.82),
    );
    banner.position.set(0, 0.65 + params.height * 0.74, uhz + 0.2);
    g.add(bBar, banner);
  }

  return g;
}

interface AmbientWalker {
  root: THREE.Group;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  waypoints: [number, number][];
  segment: number;
  t: number;
  speed: number;
}

interface TownspersonSharedPool {
  trimGoldMat: THREE.MeshStandardMaterial;
  guardArmorMat: THREE.MeshStandardMaterial;
  guardClothMat: THREE.MeshStandardMaterial;
  villagerClothMat: THREE.MeshStandardMaterial;
  leatherMat: THREE.MeshStandardMaterial;
  skinMat: THREE.MeshStandardMaterial;
  hairMat: THREE.MeshStandardMaterial;
  accentMats: Map<number, THREE.MeshStandardMaterial>;
  torsoGeo: THREE.CylinderGeometry;
  beltGeo: THREE.CylinderGeometry;
  buckleGeo: THREE.BoxGeometry;
  skirtGeo: THREE.CylinderGeometry;
  neckGeo: THREE.CylinderGeometry;
  headGeo: THREE.SphereGeometry;
  thighGeo: THREE.CylinderGeometry;
  bootGeo: THREE.CylinderGeometry;
  pauldronGeo: THREE.SphereGeometry;
  sleeveGeo: THREE.CylinderGeometry;
  handGeo: THREE.SphereGeometry;
  helmGeo: THREE.SphereGeometry;
  visorGeo: THREE.BoxGeometry;
  plumeGeo: THREE.BoxGeometry;
  cloakGeo: THREE.BoxGeometry;
  shieldGeo: THREE.BoxGeometry;
  shieldTrimGeo: THREE.BoxGeometry;
  halberdShaftGeo: THREE.CylinderGeometry;
  halberdHeadGeo: THREE.ConeGeometry;
  halberdAxeGeo: THREE.BoxGeometry;
  hairGeo: THREE.SphereGeometry;
  shawlGeo: THREE.CylinderGeometry;
}

function createTownspersonSharedPool(): TownspersonSharedPool {
  return {
    trimGoldMat: new THREE.MeshStandardMaterial({ color: 0xd4a650, metalness: 0.78, roughness: 0.32 }),
    guardArmorMat: new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.72, roughness: 0.34 }),
    guardClothMat: new THREE.MeshStandardMaterial({ color: 0x8b1d1d, roughness: 0.88 }),
    villagerClothMat: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88 }),
    leatherMat: new THREE.MeshStandardMaterial({ color: 0x3e2723, roughness: 0.86 }),
    skinMat: new THREE.MeshStandardMaterial({ color: 0xdfb292, roughness: 0.76 }),
    hairMat: new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 }),
    accentMats: new Map(),
    torsoGeo: new THREE.CylinderGeometry(0.23, 0.18, 0.56, 10),
    beltGeo: new THREE.CylinderGeometry(0.2, 0.21, 0.1, 10),
    buckleGeo: new THREE.BoxGeometry(0.08, 0.07, 0.05),
    skirtGeo: new THREE.CylinderGeometry(0.2, 0.27, 0.32, 10),
    neckGeo: new THREE.CylinderGeometry(0.065, 0.08, 0.12, 8),
    headGeo: new THREE.SphereGeometry(0.145, 10, 8),
    thighGeo: new THREE.CylinderGeometry(0.078, 0.065, 0.44, 7),
    bootGeo: new THREE.CylinderGeometry(0.068, 0.072, 0.36, 7),
    pauldronGeo: new THREE.SphereGeometry(0.11, 8, 6),
    sleeveGeo: new THREE.CylinderGeometry(0.068, 0.055, 0.48, 7),
    handGeo: new THREE.SphereGeometry(0.052, 6, 6),
    helmGeo: new THREE.SphereGeometry(0.165, 10, 8),
    visorGeo: new THREE.BoxGeometry(0.22, 0.06, 0.08),
    plumeGeo: new THREE.BoxGeometry(0.05, 0.18, 0.24),
    cloakGeo: new THREE.BoxGeometry(0.42, 0.94, 0.06),
    shieldGeo: new THREE.BoxGeometry(0.06, 0.56, 0.36),
    shieldTrimGeo: new THREE.BoxGeometry(0.075, 0.14, 0.14),
    halberdShaftGeo: new THREE.CylinderGeometry(0.025, 0.028, 2.25, 6),
    halberdHeadGeo: new THREE.ConeGeometry(0.07, 0.34, 5),
    halberdAxeGeo: new THREE.BoxGeometry(0.03, 0.24, 0.2),
    hairGeo: new THREE.SphereGeometry(0.155, 10, 8),
    shawlGeo: new THREE.CylinderGeometry(0.24, 0.27, 0.16, 8),
  };
}

function buildAmbientTownsperson(
  isGuard: boolean,
  accentHex: number,
  pool: TownspersonSharedPool,
): {
  root: THREE.Group;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
} {
  const root = new THREE.Group();
  let armorMat: THREE.MeshStandardMaterial;
  if (isGuard) {
    armorMat = pool.guardArmorMat;
  } else {
    let cached = pool.accentMats.get(accentHex);
    if (!cached) {
      cached = new THREE.MeshStandardMaterial({ color: accentHex, metalness: 0.06, roughness: 0.84 });
      pool.accentMats.set(accentHex, cached);
    }
    armorMat = cached;
  }
  const trimGoldMat = pool.trimGoldMat;
  const clothMat = isGuard ? pool.guardClothMat : pool.villagerClothMat;
  const leatherMat = pool.leatherMat;
  const skinMat = pool.skinMat;

  // Sculpted torso cuirass/tunic + waist belt + tunic skirt (shared static geometries)
  const torso = new THREE.Mesh(pool.torsoGeo, armorMat);
  torso.position.y = 1.16;
  torso.castShadow = true;
  const belt = new THREE.Mesh(pool.beltGeo, leatherMat);
  belt.position.y = 0.88;
  const buckle = new THREE.Mesh(pool.buckleGeo, trimGoldMat);
  buckle.position.set(0, 0.88, 0.2);
  const skirt = new THREE.Mesh(pool.skirtGeo, clothMat);
  skirt.position.y = 0.72;

  const neck = new THREE.Mesh(pool.neckGeo, skinMat);
  neck.position.y = 1.48;
  const head = new THREE.Mesh(pool.headGeo, skinMat);
  head.scale.set(0.92, 1.08, 0.96);
  head.position.y = 1.63;

  // Articulated legs with leather boots
  const legL = new THREE.Group();
  legL.position.set(-0.11, 0.78, 0);
  const thighL = new THREE.Mesh(pool.thighGeo, clothMat);
  thighL.position.y = -0.22;
  const bootL = new THREE.Mesh(pool.bootGeo, leatherMat);
  bootL.position.y = -0.58;
  legL.add(thighL, bootL);

  const legR = new THREE.Group();
  legR.position.set(0.11, 0.78, 0);
  const thighR = new THREE.Mesh(pool.thighGeo, clothMat);
  thighR.position.y = -0.22;
  const bootR = new THREE.Mesh(pool.bootGeo, leatherMat);
  bootR.position.y = -0.58;
  legR.add(thighR, bootR);

  // Articulated arms with pauldrons/sleeves & hands
  const armL = new THREE.Group();
  armL.position.set(-0.27, 1.38, 0);
  const pauldronL = new THREE.Mesh(pool.pauldronGeo, armorMat);
  const sleeveL = new THREE.Mesh(pool.sleeveGeo, armorMat);
  sleeveL.position.y = -0.24;
  const handL = new THREE.Mesh(pool.handGeo, skinMat);
  handL.position.y = -0.51;
  armL.add(pauldronL, sleeveL, handL);

  const armR = new THREE.Group();
  armR.position.set(0.27, 1.38, 0);
  const pauldronR = new THREE.Mesh(pool.pauldronGeo, armorMat);
  const sleeveR = new THREE.Mesh(pool.sleeveGeo, armorMat);
  sleeveR.position.y = -0.24;
  const handR = new THREE.Mesh(pool.handGeo, skinMat);
  handR.position.y = -0.51;
  armR.add(pauldronR, sleeveR, handR);

  root.add(torso, belt, buckle, skirt, neck, head, legL, legR, armL, armR);

  if (isGuard) {
    const helm = new THREE.Mesh(pool.helmGeo, armorMat);
    helm.scale.set(0.95, 1.12, 1.05);
    helm.position.y = 1.66;
    const visor = new THREE.Mesh(pool.visorGeo, leatherMat);
    visor.position.set(0, 1.63, 0.13);
    const plume = new THREE.Mesh(pool.plumeGeo, clothMat);
    plume.position.set(0, 1.84, -0.02);
    const cloak = new THREE.Mesh(pool.cloakGeo, clothMat);
    cloak.position.set(0, 0.96, -0.22);
    cloak.rotation.x = 0.08;

    const shield = new THREE.Mesh(pool.shieldGeo, armorMat);
    shield.position.set(-0.08, -0.28, 0.1);
    const shieldTrim = new THREE.Mesh(pool.shieldTrimGeo, trimGoldMat);
    shieldTrim.position.set(-0.08, -0.25, 0.1);
    armL.add(shield, shieldTrim);

    const halberdShaft = new THREE.Mesh(pool.halberdShaftGeo, leatherMat);
    halberdShaft.position.set(0.04, -0.05, 0.18);
    const halberdHead = new THREE.Mesh(pool.halberdHeadGeo, armorMat);
    halberdHead.position.set(0.04, 1.15, 0.18);
    const halberdAxe = new THREE.Mesh(pool.halberdAxeGeo, armorMat);
    halberdAxe.position.set(0.04, 0.92, 0.26);
    armR.add(halberdShaft, halberdHead, halberdAxe);

    root.add(helm, visor, plume, cloak);
  } else {
    const hair = new THREE.Mesh(pool.hairGeo, pool.hairMat);
    hair.scale.set(0.98, 0.85, 1.04);
    hair.position.set(0, 1.69, -0.03);
    const shawl = new THREE.Mesh(pool.shawlGeo, clothMat);
    shawl.position.y = 1.4;
    root.add(hair, shawl);
  }

  // Merge static sub-meshes within torso and each articulated arm without disposing shared pool geos
  const emptySkip = new Set<THREE.Object3D>();
  mergeStaticMeshesByMaterial(root, new Set<THREE.Object3D>([legL, legR, armL, armR]), false);
  mergeStaticMeshesByMaterial(armL, emptySkip, false);
  mergeStaticMeshesByMaterial(armR, emptySkip, false);

  return { root, legL, legR, armL, armR };
}

// ============================================================================
// REGION 1: CIUDADELA DE VALDRIS (Expanded Capital + Patrols + Villagers)
// ============================================================================
export function buildValdrisCitySector(shared: RegionSharedAssets): BuiltRegionSector {
  const group = new THREE.Group();
  group.name = 'Sector_valdris_city';
  const sharedSet = makeSharedMatSet(shared);

  // Warm medieval cream-stone plaster material for half-timbered upper stories
  const plasterMat = new THREE.MeshStandardMaterial({
    color: 0xd9cbb8,
    roughness: 0.88,
    metalness: 0.02,
  });

  // Expanded walled capital flagstone plaza (78m x 52m) seated flush at plaza elevation
  const cityPlaza = new THREE.Mesh(new THREE.BoxGeometry(78, 0.16, 52), shared.plazaMat);
  cityPlaza.position.set(0, -0.05, -2.5);
  cityPlaza.receiveShadow = true;
  cityPlaza.userData = { entityKind: 'ground' };
  group.add(cityPlaza);

  // Ceremonial Royal Runner leading north from Sanctuary Fountain up to the Grand Citadel Steps
  const avenueMat = getCachedFlatStdMat(0x6e1f27, 0.86, 0.04);
  const royalRunner = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.05, 8.8), avenueMat);
  royalRunner.position.set(0, 0.032, -8.4);
  royalRunner.receiveShadow = true;
  const runnerTrimL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 8.85), shared.goldMat);
  runnerTrimL.position.set(-1.38, 0.034, -8.4);
  const runnerTrimR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 8.85), shared.goldMat);
  runnerTrimR.position.set(1.38, 0.034, -8.4);
  // Subtle carved limestone curb borders framing the South Gate approach (flush with plaza cobblestones)
  const southCurbL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 11.5), shared.wallMat);
  southCurbL.position.set(-3.4, 0.04, 13.4);
  const southCurbR = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 11.5), shared.wallMat);
  southCurbR.position.set(3.4, 0.04, 13.4);
  group.add(royalRunner, runnerTrimL, runnerTrimR, southCurbL, southCurbR);

  // Sanctuary Fountain (0, 0) with stepped stone basin, gold trim, floating arcane crystal & ring
  const fountain = new THREE.Group();
  const runeFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(11.8, 11.8),
    new THREE.MeshBasicMaterial({
      map: shared.textures.runeCircleTex,
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
  );
  runeFloor.rotation.x = -Math.PI / 2;
  runeFloor.position.y = 0.055;

  const fSteps = new THREE.Mesh(new THREE.CylinderGeometry(3.85, 4.15, 0.3, 12), shared.wallMat);
  fSteps.position.y = 0.15;
  fSteps.receiveShadow = true;
  const fBase = new THREE.Mesh(new THREE.CylinderGeometry(3.15, 3.45, 0.8, 12), shared.wallMat);
  fBase.position.y = 0.56;
  fBase.castShadow = true;
  const fRim = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.17, 10, 24), shared.goldMat);
  fRim.rotation.x = Math.PI / 2;
  fRim.position.y = 0.96;
  const fWater = new THREE.Mesh(
    new THREE.CylinderGeometry(2.92, 2.92, 0.12, 20),
    new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0369a1,
      emissiveIntensity: 0.78,
      roughness: 0.1,
      metalness: 0.36,
    }),
  );
  fWater.position.y = 0.86;
  const fPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.92, 3.55, 10), shared.wallMat);
  fPillar.position.y = 2.1;
  fPillar.castShadow = true;
  const fBowl = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 0.65, 0.36, 12), shared.wallMat);
  fBowl.position.y = 2.35;
  const fCrown = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.085, 8, 20), shared.goldMat);
  fCrown.rotation.x = Math.PI / 2;
  fCrown.position.y = 3.62;
  const fCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.7, 0),
    new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.7,
      roughness: 0.08,
      metalness: 0.35,
    }),
  );
  fCrystal.position.y = 4.55;
  fCrystal.scale.set(0.85, 1.38, 0.85);
  const fOrbitRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.22, 0.048, 8, 28),
    new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xd97706,
      emissiveIntensity: 1.25,
      roughness: 0.2,
      metalness: 0.85,
    }),
  );
  fOrbitRing.position.y = 4.55;
  fOrbitRing.rotation.x = 0.65;
  fountain.add(runeFloor, fSteps, fBase, fRim, fWater, fPillar, fBowl, fCrown, fCrystal, fOrbitRing);
  group.add(fountain);

  // Grand Gothic Citadel Keep (0, -18.5) — GENUINELY EXPLORABLE ROYAL THRONE HALL + SWINGING DOORS + RETRACTABLE ROOF
  const keep = new THREE.Group();
  keep.position.set(0, 0, -18.5);

  // 1. Walkable Grand Stone Entrance Steps (world z: -10.6..-14.4 rising from y=0.04 to y=0.72)
  for (let s = 0; s < 5; s++) {
    const t = s / 4;
    const stH = 0.14 + t * 0.58;
    const st = new THREE.Mesh(new THREE.BoxGeometry(7.2 - s * 0.25, stH, 0.92), shared.wallMat);
    st.position.set(0, stH * 0.5, 7.6 - s * 0.85);
    st.receiveShadow = true;
    st.userData = { entityKind: 'ground' };
    keep.add(st);
  }

  // 2. Walkable Royal Throne Hall Flagstone Floor (world y = 0.72, matching valdris_keep_hall_floor)
  const hallFloor = new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.72, 11.4), shared.plazaMat);
  hallFloor.position.set(0, 0.36, -0.4);
  hallFloor.receiveShadow = true;
  hallFloor.userData = { entityKind: 'ground' };
  keep.add(hallFloor);

  // Interior Crimson Royal Carpet & Gold Trim leading to the Royal Throne Dais
  const hallCarpet = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.04, 8.8), avenueMat);
  hallCarpet.position.set(0, 0.74, -0.4);
  hallCarpet.receiveShadow = true;
  const hallTrimL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 8.8), shared.goldMat);
  hallTrimL.position.set(-1.66, 0.745, -0.4);
  const hallTrimR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 8.8), shared.goldMat);
  hallTrimR.position.set(1.66, 0.745, -0.4);
  keep.add(hallCarpet, hallTrimL, hallTrimR);

  // Raised Royal Throne Dais (world z = -22.8, top y = 1.32 matching valdris_throne_dais) + Carved Gothic Throne
  const throneDais = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.6, 3.4), shared.wallMat);
  throneDais.position.set(0, 1.02, -4.3);
  throneDais.receiveShadow = true;
  throneDais.userData = { entityKind: 'ground' };
  const throneStep = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.3, 0.9), shared.wallMat);
  throneStep.position.set(0, 0.87, -2.25);
  throneStep.receiveShadow = true;
  const throneSeat = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.75, 1.25), shared.trimMat);
  throneSeat.position.set(0, 1.68, -4.75);
  const throneBack = new THREE.Mesh(new THREE.BoxGeometry(1.85, 3.1, 0.34), shared.trimMat);
  throneBack.position.set(0, 2.85, -5.28);
  const throneCushion = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.18, 0.95), avenueMat);
  throneCushion.position.set(0, 2.1, -4.7);
  const throneCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), shared.goldMat);
  throneCrest.position.set(0, 4.6, -5.22);
  keep.add(throneDais, throneStep, throneSeat, throneBack, throneCushion, throneCrest);

  // Hollow Perimeter Hall Walls (Open South Gothic Archway x: -2.3..2.3!)
  const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(0.95, 5.2, 11.4), shared.wallMat);
  wallLeft.position.set(-6.5, 3.1, -0.4);
  wallLeft.castShadow = true;
  wallLeft.receiveShadow = true;
  const wallRight = new THREE.Mesh(new THREE.BoxGeometry(0.95, 5.2, 11.4), shared.wallMat);
  wallRight.position.set(6.5, 3.1, -0.4);
  wallRight.castShadow = true;
  wallRight.receiveShadow = true;
  const wallBack = new THREE.Mesh(new THREE.BoxGeometry(14.0, 5.6, 1.1), shared.wallMat);
  wallBack.position.set(0, 3.2, -5.9);
  wallBack.castShadow = true;
  wallBack.receiveShadow = true;
  const frontWallL = new THREE.Mesh(new THREE.BoxGeometry(4.5, 5.2, 1.0), shared.wallMat);
  frontWallL.position.set(-4.55, 3.1, 4.8);
  frontWallL.castShadow = true;
  const frontWallR = new THREE.Mesh(new THREE.BoxGeometry(4.5, 5.2, 1.0), shared.wallMat);
  frontWallR.position.set(4.55, 3.1, 4.8);
  frontWallR.castShadow = true;
  const archLintel = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.95, 1.18), shared.trimMat);
  archLintel.position.set(0, 5.2, 4.8);
  keep.add(wallLeft, wallRight, wallBack, frontWallL, frontWallR, archLintel);

  // 6 Interior Nave Stone Columns + Warm Wall Torch Sconces
  for (const cx of [-4.4, 4.4]) {
    for (const cz of [2.1, -0.7, -3.5]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 4.8, 8), shared.wallMat);
      col.position.set(cx, 3.1, cz);
      col.castShadow = true;
      const sconce = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), shared.winMat);
      sconce.position.set(cx + (cx < 0 ? 0.58 : -0.58), 3.3, cz);
      keep.add(col, sconce);
    }
  }

  // Interactive Swinging Double Oak-and-Iron Citadel Doors (swing open smoothly when hero approaches!)
  const keepDoorPivotL = new THREE.Group();
  keepDoorPivotL.position.set(-2.2, 0.72, 4.8);
  const doorLeafL = new THREE.Mesh(new THREE.BoxGeometry(2.1, 4.0, 0.24), shared.woodMat);
  doorLeafL.position.set(1.05, 2.0, 0);
  const doorBandL = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.18, 0.3), shared.goldMat);
  doorBandL.position.set(1.05, 2.6, 0);
  keepDoorPivotL.add(doorLeafL, doorBandL);

  const keepDoorPivotR = new THREE.Group();
  keepDoorPivotR.position.set(2.2, 0.72, 4.8);
  const doorLeafR = new THREE.Mesh(new THREE.BoxGeometry(2.1, 4.0, 0.24), shared.woodMat);
  doorLeafR.position.set(-1.05, 2.0, 0);
  const doorBandR = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.18, 0.3), shared.goldMat);
  doorBandR.position.set(-1.05, 2.6, 0);
  keepDoorPivotR.add(doorLeafR, doorBandR);
  keep.add(keepDoorPivotL, keepDoorPivotR);

  // Flanking Twin Citadel Towers (x = ±8.2, leaving the Throne Hall open between them!)
  for (const sx of [-8.2, 8.2]) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.55, 14.6, 12), shared.wallMat);
    tower.position.set(sx, 7.3, 1.8);
    tower.castShadow = true;
    const tRing = new THREE.Mesh(new THREE.CylinderGeometry(2.58, 2.24, 0.7, 12), shared.trimMat);
    tRing.position.set(sx, 14.4, 1.8);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.9, 5.6, 12), shared.crimsonRoofMat);
    spire.position.set(sx, 17.5, 1.8);
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), shared.goldMat);
    tip.position.set(sx, 20.5, 1.8);
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 3.8, 0.08),
      getCachedFlatStdMat(0x991b1b, 0.8),
    );
    banner.position.set(sx, 8.6, 4.25);
    keep.add(tower, tRing, spire, tip, banner);
  }

  // Separate Retractable Upper Citadel Roof & Rose Window Facade (hides smoothly when hero enters Throne Hall!)
  const keepRoofGroup = new THREE.Group();
  keepRoofGroup.name = 'ValdrisKeepRetractableRoof';
  const upperKeepBlock = new THREE.Mesh(new THREE.BoxGeometry(14.0, 5.4, 11.4), shared.wallMat);
  upperKeepBlock.position.set(0, 8.3, -0.4);
  upperKeepBlock.castShadow = true;
  const keepCornice = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.48, 12.2), shared.trimMat);
  keepCornice.position.set(0, 11.1, -0.4);
  keepRoofGroup.add(upperKeepBlock, keepCornice);

  for (let mx = -6.4; mx <= 6.4; mx += 1.6) {
    const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.65), shared.wallMat);
    merlon.position.set(mx, 11.7, 5.35);
    keepRoofGroup.add(merlon);
  }
  const centralTower = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.75, 11.4, 12), shared.wallMat);
  centralTower.position.set(0, 13.6, -2.0);
  centralTower.castShadow = true;
  const centralCorbel = new THREE.Mesh(new THREE.CylinderGeometry(2.78, 2.38, 0.75, 12), shared.trimMat);
  centralCorbel.position.set(0, 19.2, -2.0);
  const centralSpire = new THREE.Mesh(new THREE.ConeGeometry(3.15, 6.8, 12), shared.slateRoofMat);
  centralSpire.position.set(0, 22.7, -2.0);
  const centralCrown = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), shared.goldMat);
  centralCrown.position.set(0, 26.3, -2.0);
  const roseFrame = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.18, 8, 20), shared.goldMat);
  roseFrame.position.set(0, 8.2, 5.42);
  const roseWindow = new THREE.Mesh(new THREE.CircleGeometry(1.42, 16), shared.winMat);
  roseWindow.position.set(0, 8.2, 5.38);
  const roseCross1 = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 0.14), shared.trimMat);
  roseCross1.position.set(0, 8.2, 5.45);
  const roseCross2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.8, 0.14), shared.trimMat);
  roseCross2.position.set(0, 8.2, 5.45);
  keepRoofGroup.add(
    centralTower, centralCorbel, centralSpire, centralCrown,
    roseFrame, roseWindow, roseCross1, roseCross2,
  );
  keep.add(keepRoofGroup);
  group.add(keep);

  // Explorable East Rampart Stone Staircase (x=13.6, z: 14..21) + Scenic Lookout Walkway (17.2, 21.8, y=3.35)
  for (let i = 0; i < 10; i++) {
    const t = (i + 1) / 10;
    const stepH = t * 3.35;
    const stepZ = 14.35 + i * 0.7;
    const rampStep = new THREE.Mesh(new THREE.BoxGeometry(2.8, stepH, 0.75), shared.wallMat);
    rampStep.position.set(13.6, stepH * 0.5, stepZ);
    rampStep.castShadow = true;
    rampStep.receiveShadow = true;
    rampStep.userData = { entityKind: 'ground' };
    group.add(rampStep);
  }
  const rampartWalkway = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.55, 2.9), shared.wallMat);
  rampartWalkway.position.set(17.2, 3.08, 21.8);
  rampartWalkway.receiveShadow = true;
  rampartWalkway.userData = { entityKind: 'ground' };
  const rampartRail = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.82, 0.32), shared.trimMat);
  rampartRail.position.set(17.2, 3.74, 20.42);
  group.add(rampartWalkway, rampartRail);

  // Climbable Courtyard Garden Boulder (1:1 aligned with WORLD_CLIMBABLE_SURFACES)
  addClimbableRocksToRegion('valdris_city', group, shared.rockMat);

  // Core 4 District Buildings (Forge, Merchant Hall, Alchemist Observatory, Guild Warehouse)
  const forgeHouse = buildGothicBuilding({
    width: 6.6, height: 4.8, depth: 5.8,
    wallMat: shared.wallMat, trimMat: shared.trimMat, woodMat: shared.woodMat,
    roofMat: shared.crimsonRoofMat, goldMat: shared.goldMat, winMat: shared.winMat,
    plasterMat, style: 'forge', hasChimney: true, bannerColor: 0x9a3412,
  });
  forgeHouse.position.set(17.5, getTerrainHeight(17.5, -6.5), -6.5);
  forgeHouse.rotation.y = -Math.PI / 2;

  const anvilBase = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.5, 8), shared.woodMat);
  anvilBase.position.set(13.2, 0.25, -4.0);
  const anvilTop = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.36, 0.54),
    new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.9, roughness: 0.26 }),
  );
  anvilTop.position.set(13.2, 0.66, -4.0);
  const hearthCoals = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 0.32, 1.2),
    new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xea580c, emissiveIntensity: 2.1 }),
  );
  hearthCoals.position.set(14.5, 0.65, -8.2);
  group.add(forgeHouse, anvilBase, anvilTop, hearthCoals);

  const merchantHouse = buildGothicBuilding({
    width: 6.6, height: 4.8, depth: 5.8,
    wallMat: shared.wallMat, trimMat: shared.trimMat, woodMat: shared.woodMat,
    roofMat: shared.slateRoofMat, goldMat: shared.goldMat, winMat: shared.winMat,
    plasterMat, style: 'half_timber', hasAwning: true, awningColor: 0x166534,
    hasDormer: true, bannerColor: 0x14532d,
  });
  merchantHouse.position.set(-17.5, getTerrainHeight(-17.5, -8.0), -8.0);
  merchantHouse.rotation.y = Math.PI / 2;
  group.add(merchantHouse);

  const alchemistHouse = buildGothicBuilding({
    width: 6.0, height: 5.0, depth: 5.4,
    wallMat: shared.wallMat, trimMat: shared.trimMat, woodMat: shared.woodMat,
    roofMat: shared.slateRoofMat, goldMat: shared.goldMat, winMat: shared.winMat,
    plasterMat, style: 'arcane_tower', hasAwning: true, awningColor: 0x581c87,
    hasSpire: true, bannerColor: 0x4c1d95,
  });
  alchemistHouse.position.set(-17.0, getTerrainHeight(-17.0, 6.5), 6.5);
  alchemistHouse.rotation.y = Math.PI / 2;
  group.add(alchemistHouse);

  const warehouseHouse = buildGothicBuilding({
    width: 6.6, height: 4.7, depth: 5.8,
    wallMat: shared.wallMat, trimMat: shared.trimMat, woodMat: shared.woodMat,
    roofMat: shared.slateRoofMat, goldMat: shared.goldMat, winMat: shared.winMat,
    plasterMat, style: 'stone_guild', hasDormer: true, bannerColor: 0x1e3a5f,
  });
  warehouseHouse.position.set(17.0, getTerrainHeight(17.0, 6.5), 6.5);
  warehouseHouse.rotation.y = -Math.PI / 2;
  group.add(warehouseHouse);

  // Expanded Valdris Districts: Golden Griffin Inn (with balcony!), Royal Barracks, Royal Stables, Garden Cottage
  const innHouse = buildGothicBuilding({
    width: 7.5, height: 5.4, depth: 6.4,
    wallMat: shared.wallMat, trimMat: shared.trimMat, woodMat: shared.woodMat,
    roofMat: shared.crimsonRoofMat, goldMat: shared.goldMat, winMat: shared.winMat,
    plasterMat, style: 'half_timber', hasChimney: true, hasAwning: true,
    awningColor: 0x92400e, hasBalcony: true, hasDormer: true, bannerColor: 0xb45309,
  });
  innHouse.position.set(-29.0, getTerrainHeight(-29.0, -16.0), -16.0);
  innHouse.rotation.y = Math.PI * 0.25;
  group.add(innHouse);

  const barracksHall = buildGothicBuilding({
    width: 7.4, height: 5.2, depth: 6.2,
    wallMat: shared.wallMat, trimMat: shared.trimMat, woodMat: shared.woodMat,
    roofMat: shared.slateRoofMat, goldMat: shared.goldMat, winMat: shared.winMat,
    plasterMat, style: 'stone_guild', hasDormer: true, bannerColor: 0x991b1b,
  });
  barracksHall.position.set(29.0, getTerrainHeight(29.0, -16.0), -16.0);
  barracksHall.rotation.y = -Math.PI * 0.25;
  group.add(barracksHall);

  const stables = buildGothicBuilding({
    width: 6.5, height: 3.7, depth: 5.2,
    wallMat: shared.woodMat, trimMat: shared.trimMat, woodMat: shared.woodMat,
    roofMat: shared.crimsonRoofMat, goldMat: shared.goldMat, winMat: shared.winMat,
    style: 'stable', hasAwning: true, awningColor: 0x78350f,
  });
  stables.position.set(29.0, getTerrainHeight(29.0, 14.5), 14.5);
  stables.rotation.y = -Math.PI * 0.72;
  group.add(stables);

  const gardenCottage = buildGothicBuilding({
    width: 6.0, height: 4.3, depth: 5.0,
    wallMat: shared.wallMat, trimMat: shared.trimMat, woodMat: shared.woodMat,
    roofMat: shared.slateRoofMat, goldMat: shared.goldMat, winMat: shared.winMat,
    plasterMat, style: 'half_timber', hasChimney: true, hasBalcony: true, bannerColor: 0x065f46,
  });
  gardenCottage.position.set(-29.0, getTerrainHeight(-29.0, 14.5), 14.5);
  gardenCottage.rotation.y = Math.PI * 0.72;
  group.add(gardenCottage);

  // Lush Courtyard Ornamental Oaks, Manicured Broadleaf Shrubs & Hillside Treeline Backdrop (GPU Wind Sway!)
  const cityOakGeos = createOakTreeGeometries();
  const cityLeafMat = applyWindSwayShader(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 }),
    { strength: 0.14, speed: 1.5, baseHeight: 2.2, flexSpan: 3.4 },
  );
  const cityTreeTransforms: InstancedTransform[] = [
    // Courtyards & Gardens
    { x: -24.0, y: getTerrainHeight(-24.0, 17.5), z: 17.5, scaleX: 0.85, scaleY: 0.88, scaleZ: 0.85, rotY: 0.4, tintHex: 0x2f6a3b },
    { x: 24.0, y: getTerrainHeight(24.0, 17.5), z: 17.5, scaleX: 0.82, scaleY: 0.84, scaleZ: 0.82, rotY: 1.9, tintHex: 0x3b7a42 },
    { x: -34.2, y: getTerrainHeight(-34.2, -3.5), z: -3.5, scaleX: 0.9, scaleY: 0.95, scaleZ: 0.9, rotY: 2.7, tintHex: 0x2c6334 },
    { x: 34.2, y: getTerrainHeight(34.2, -3.5), z: -3.5, scaleX: 0.88, scaleY: 0.92, scaleZ: 0.88, rotY: 4.1, tintHex: 0x36703c },
    // Scenic foothill oaks framing the north castle ridge behind the walls
    { x: -24, y: getTerrainHeight(-24, -35), z: -35, scaleX: 1.25, scaleY: 1.3, scaleZ: 1.25, rotY: 0.8, tintHex: 0x285a32 },
    { x: -12, y: getTerrainHeight(-12, -36), z: -36, scaleX: 1.15, scaleY: 1.2, scaleZ: 1.15, rotY: 2.2, tintHex: 0x336d3a },
    { x: 14, y: getTerrainHeight(14, -36), z: -36, scaleX: 1.22, scaleY: 1.25, scaleZ: 1.22, rotY: 3.6, tintHex: 0x2d6236 },
    { x: 26, y: getTerrainHeight(26, -35), z: -35, scaleX: 1.3, scaleY: 1.35, scaleZ: 1.3, rotY: 5.1, tintHex: 0x24522d },
  ];
  const cityOakTrunks = createInstancedBatch(cityOakGeos.trunk, shared.barkMat, cityTreeTransforms, {
    castShadow: true,
    name: 'ValdrisOakTrunks',
  });
  const cityOakCanopies = createInstancedBatch(cityOakGeos.canopy, cityLeafMat, cityTreeTransforms, {
    castShadow: true,
    hasColorVariation: true,
    name: 'ValdrisOakCanopies',
  });
  group.add(cityOakTrunks, cityOakCanopies);

  // Organic Broadleaf Courtyard Shrubs (with GPU breeze + player proximity rustle)
  const shrubMat = applyWindSwayShader(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 }),
    { strength: 0.08, speed: 1.9, playerBendRadius: 1.35, baseHeight: 0.05, flexSpan: 0.8 },
  );
  const hedgeCoords: [number, number][] = [
    [-24, 10], [-24, 18.5], [-34, 10], [-34, 18.5],
    [-11.5, -13.5], [11.5, -13.5], [-23.5, -4], [23.5, -4],
    [-12.5, 19.2], [12.5, 19.2],
  ];
  const hedgeInst = createInstancedBatch(
    createShrubBushGeometry(),
    shrubMat,
    hedgeCoords.map(([hx, hz], i) => ({
      x: hx,
      y: getTerrainHeight(hx, hz),
      z: hz,
      scaleX: 1.25,
      scaleY: 1.05,
      scaleZ: 1.25,
      rotY: i * 0.9,
      tintHex: i % 2 === 0 ? 0x265c38 : 0x326e41,
    })),
    { hasColorVariation: true, name: 'ValdrisShrubs' },
  );
  group.add(hedgeInst);

  // Fortified Battlement Walls + Machicolated Watchtowers + Arched South Gatehouse Bridge
  const gateTowers: [number, number, number, boolean][] = [
    [-10.5, 22.5, 8.2, true],
    [10.5, 22.5, 8.2, true],
    [-22.5, 22.5, 6.2, false],
    [22.5, 22.5, 6.2, false],
    [-38, 22.5, 7.0, true],
    [38, 22.5, 7.0, true],
    [-38, -28, 7.2, true],
    [38, -28, 7.2, true],
  ];
  for (const [gx, gz, gh, hasSpire] of gateTowers) {
    const gy = getTerrainHeight(gx, gz);
    const t = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.45, gh, 12), shared.wallMat);
    t.position.set(gx, gy + gh / 2, gz);
    t.castShadow = true;
    const machicolation = new THREE.Mesh(new THREE.CylinderGeometry(2.45, 2.18, 0.72, 12), shared.trimMat);
    machicolation.position.set(gx, gy + gh - 0.1, gz);
    group.add(t, machicolation);
    if (hasSpire) {
      const cap = new THREE.Mesh(new THREE.ConeGeometry(2.75, 3.4, 12), shared.slateRoofMat);
      cap.position.set(gx, gy + gh + 1.85, gz);
      const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), shared.goldMat);
      tip.position.set(gx, gy + gh + 3.65, gz);
      group.add(cap, tip);
    }
  }

  // Grand Arched South Gatehouse Bridge spanning between (-10.5, 22.5) and (10.5, 22.5)
  const gateArchDeck = new THREE.Mesh(new THREE.BoxGeometry(18.5, 1.9, 2.6), shared.wallMat);
  gateArchDeck.position.set(0, 6.1, 22.5);
  gateArchDeck.castShadow = true;
  const gateCrestBacking = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.35, 0.22), shared.trimMat);
  gateCrestBacking.position.set(0, 6.2, 23.82);
  const gateCrestEmblem = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.92, 0.28), shared.goldMat);
  gateCrestEmblem.position.set(0, 6.2, 23.86);
  group.add(gateArchDeck, gateCrestBacking, gateCrestEmblem);

  const wallSegDefs: [number, number, number, number][] = [
    [-24.2, 22.5, 24.5, 1.9], // South-West wall
    [24.2, 22.5, 24.5, 1.9],  // South-East wall
    [0, -32.0, 76.0, 2.1],    // North perimeter wall
    [-38.5, -13.0, 1.9, 30.0], // West-North wall (leaves gate open Z: 2..10)
    [38.5, -13.0, 1.9, 30.0],  // East-North wall (leaves gate open Z: 2..10)
    [-38.5, 16.5, 1.9, 12.0],  // West-South wall
    [38.5, 16.5, 1.9, 12.0],   // East-South wall
  ];
  const merlonTransforms: InstancedTransform[] = [];
  for (const [wx, wz, ww, wd] of wallSegDefs) {
    const wy = getTerrainHeight(wx, wz);
    const seg = new THREE.Mesh(new THREE.BoxGeometry(ww, 4.4, wd), shared.wallMat);
    seg.position.set(wx, wy + 2.2, wz);
    seg.castShadow = true;
    seg.receiveShadow = true;
    group.add(seg);

    // Populate crenellation merlons along wall parapet tops
    if (ww > wd) {
      for (let mx = wx - ww * 0.45; mx <= wx + ww * 0.45; mx += 2.6) {
        merlonTransforms.push({ x: mx, y: wy + 4.75, z: wz });
      }
    } else {
      for (let mz = wz - wd * 0.44; mz <= wz + wd * 0.44; mz += 2.6) {
        merlonTransforms.push({ x: wx, y: wy + 4.75, z: mz, rotY: Math.PI / 2 });
      }
    }
  }
  const merlonInst = createInstancedBatch(
    new THREE.BoxGeometry(1.15, 0.85, 0.85),
    shared.wallMat,
    merlonTransforms,
    { name: 'ValdrisMerlons' },
  );
  group.add(merlonInst);

  // Rich Medieval City Props: Market Stalls, Wooden Carts, Barrels, Crates, Benches, Lanterns, Monument & Flowers
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.78, roughness: 0.35 });
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.85,
    roughness: 0.2,
  });

  // Two Market Stalls with canopies & produce baskets
  for (const [mx, mz, canopyHex, ry] of [
    [-11.5, -10.8, 0x991b1b, 0.25],
    [11.5, -10.8, 0x1d4ed8, -0.25],
  ] as [number, number, number, number][]) {
    const stall = new THREE.Group();
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.0, 1.35), shared.woodMat);
    counter.position.y = 0.5;
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(3.5, 0.14, 1.9),
      new THREE.MeshStandardMaterial({ color: canopyHex, roughness: 0.86 }),
    );
    canopy.position.set(0, 2.55, 0.05);
    canopy.rotation.x = 0.18;
    stall.add(counter, canopy);
    for (const px of [-1.45, 1.45]) {
      for (const pz of [-0.55, 0.55]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 2.6, 6), shared.woodMat);
        post.position.set(px, 1.3, pz);
        stall.add(post);
      }
    }
    for (const [gx, col] of [
      [-0.85, 0xdc2626],
      [0, 0xd97706],
      [0.85, 0x16a34a],
    ] as [number, number][]) {
      const basket = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.25, 0.28, 8),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.78 }),
      );
      basket.position.set(gx, 1.12, 0);
      stall.add(basket);
    }
    stall.position.set(mx, getTerrainHeight(mx, mz), mz);
    stall.rotation.y = ry;
    group.add(stall);
  }

  // Wooden Merchant Carts with Wheels
  for (const [cx, cz, ry] of [
    [-23.5, 2.2, 0.4],
    [23.5, -1.2, -0.5],
  ]) {
    const cart = new THREE.Group();
    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.65, 1.45), shared.woodMat);
    bed.position.y = 0.92;
    cart.add(bed);
    for (const wx of [-0.85, 0.85]) {
      for (const wz of [-0.8, 0.8]) {
        const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.08, 6, 12), shared.woodMat);
        wheel.position.set(wx, 0.45, wz);
        cart.add(wheel);
      }
    }
    cart.position.set(cx, getTerrainHeight(cx, cz), cz);
    cart.rotation.y = ry;
    group.add(cart);
  }

  // Batched Instanced Barrels & Supply Crates (2 draw calls)
  const barrelCoords: [number, number][] = [
    [-14.2, -5.8], [-14.8, -5.0], [-14.0, 4.5], [14.2, 4.2], [14.9, 5.1],
    [-25.5, -13.5], [-26.2, -12.6], [25.5, 12.2], [26.3, 13.0], [15.0, -10.0],
    [-13.5, 8.8], [13.5, 8.8],
  ];
  const barrelInst = createInstancedBatch(
    new THREE.CylinderGeometry(0.32, 0.36, 0.88, 10),
    shared.woodMat,
    barrelCoords.map(([bx, bz], i) => {
      const s = 0.95 + (i % 3) * 0.08;
      return { x: bx, y: getTerrainHeight(bx, bz) + 0.44 * s, z: bz, scaleX: s, scaleY: s, scaleZ: s, rotY: i * 0.5 };
    }),
  );

  const crateCoords: [number, number][] = [
    [-14.5, -10.2], [14.5, 9.2], [15.4, 9.5], [-26.0, 12.0], [25.0, -13.0],
    [25.9, -12.4], [-25.0, -12.0], [14.6, -2.2], [-14.8, 2.2], [25.6, 11.2],
    [-33.0, 16.5], [33.0, 16.5],
  ];
  const crateInst = createInstancedBatch(
    new THREE.BoxGeometry(0.84, 0.84, 0.84),
    shared.woodMat,
    crateCoords.map(([cx, cz], i) => {
      const s = 0.9 + (i % 3) * 0.12;
      return { x: cx, y: getTerrainHeight(cx, cz) + 0.42 * s, z: cz, scaleX: s, scaleY: s, scaleZ: s, rotY: i * 0.35 };
    }),
  );
  group.add(barrelInst, crateInst);

  // Wrought-Iron Plaza Lanterns
  const lanternCoords: [number, number][] = [
    [-7.6, -7.6], [7.6, -7.6], [-7.6, 12.2], [7.6, 12.2],
    [-20.5, 2.0], [20.5, 2.0], [-7.2, 20.0], [7.2, 20.0],
  ];
  const lanternPoles = createInstancedBatch(
    new THREE.CylinderGeometry(0.07, 0.11, 3.6, 7),
    ironMat,
    lanternCoords.map(([lx, lz]) => ({ x: lx, y: getTerrainHeight(lx, lz) + 1.8, z: lz })),
  );
  const lanternOrbs = createInstancedBatch(
    new THREE.OctahedronGeometry(0.24, 0),
    lanternGlowMat,
    lanternCoords.map(([lx, lz]) => ({ x: lx, y: getTerrainHeight(lx, lz) + 3.72, z: lz })),
  );
  group.add(lanternPoles, lanternOrbs);

  // Wooden Plaza Benches framing the Fountain Square
  for (const [bx, bz, ry] of [
    [-8.5, 0, Math.PI / 2],
    [8.5, 0, -Math.PI / 2],
    [0, -8.5, 0],
    [-24.5, 14.0, 0.3],
  ]) {
    const bench = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 0.62), shared.woodMat);
    seat.position.y = 0.52;
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.45, 0.1), shared.woodMat);
    back.position.set(0, 0.8, -0.26);
    const legA = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.56), ironMat);
    legA.position.set(-0.82, 0.25, 0);
    const legB = legA.clone();
    legB.position.x = 0.82;
    bench.add(seat, back, legA, legB);
    bench.position.set(bx, getTerrainHeight(bx, bz), bz);
    bench.rotation.y = ry;
    group.add(bench);
  }

  // Stone Hero Monument Statues flanking Citadel Steps
  for (const sx of [-12.5, 12.5]) {
    const sy = getTerrainHeight(sx, -16.5);
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.35, 2.2), shared.trimMat);
    plinth.position.set(sx, sy + 0.68, -16.5);
    const statueTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 1.4, 8), shared.wallMat);
    statueTorso.position.set(sx, sy + 2.05, -16.5);
    const statueHead = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), shared.wallMat);
    statueHead.position.set(sx, sy + 2.95, -16.5);
    const statueSword = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.7, 0.08), shared.goldMat);
    statueSword.position.set(sx, sy + 2.2, -15.88);
    group.add(plinth, statueTorso, statueHead, statueSword);
  }

  // Wildflower Garden Planters around Courtyard (1 InstancedMesh)
  const flowerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 });
  const flowerTransforms: InstancedTransform[] = [];
  for (let i = 0; i < 36; i++) {
    const cluster = i < 18 ? [-24.5, 14.5] : [24.5, 14.5];
    const angle = (i % 18) * 0.38;
    const rad = 1.2 + (i % 4) * 0.68;
    const fx = cluster[0] + Math.cos(angle) * rad;
    const fz = cluster[1] + Math.sin(angle) * rad;
    flowerTransforms.push({
      x: fx,
      y: getTerrainHeight(fx, fz),
      z: fz,
      scaleX: 0.9 + (i % 3) * 0.2,
      scaleY: 0.9 + (i % 3) * 0.2,
      scaleZ: 0.9 + (i % 3) * 0.2,
      rotY: i,
      tintHex: i % 3 === 0 ? 0xf43f5e : i % 3 === 1 ? 0xfbbf24 : 0x38bdf8,
    });
  }
  const flowerInst = createInstancedBatch(createWildflowerClusterGeometry(), flowerMat, flowerTransforms, {
    hasColorVariation: true,
  });
  group.add(flowerInst);

  // Living City: 3 Patrolling Royal Guards + 3 Strolling Villagers (grounded to terrain!)
  const walkers: AmbientWalker[] = [];
  const walkerSkipSet = new Set<THREE.Object3D>([
    fCrystal,
    fOrbitRing,
    runeFloor,
    keepRoofGroup,
    keepDoorPivotL,
    keepDoorPivotR,
  ]);
  const personPool = createTownspersonSharedPool();
  const walkerRoutes: { isGuard: boolean; color: number; speed: number; pts: [number, number][] }[] = [
    { isGuard: true, color: 0x64748b, speed: 1.75, pts: [[-9, 14], [9, 14], [9, 6], [-9, 6]] },
    { isGuard: true, color: 0x64748b, speed: 1.65, pts: [[22, -6], [22, 12], [11, 12], [11, -6]] },
    { isGuard: true, color: 0x64748b, speed: 1.65, pts: [[-22, -6], [-22, 12], [-11, 12], [-11, -6]] },
    { isGuard: false, color: 0x2563eb, speed: 1.35, pts: [[-8, -5], [8, -5], [8, 9], [-8, 9]] },
    { isGuard: false, color: 0x15803d, speed: 1.25, pts: [[-23, -12], [-12, -12], [-12, -2], [-23, -2]] },
    { isGuard: false, color: 0x9a3412, speed: 1.3, pts: [[12, -11], [23, -11], [23, 2], [12, 2]] },
  ];
  walkerRoutes.forEach((wr, idx) => {
    const built = buildAmbientTownsperson(wr.isGuard, wr.color, personPool);
    built.root.position.set(wr.pts[0][0], getTerrainHeight(wr.pts[0][0], wr.pts[0][1]), wr.pts[0][1]);
    group.add(built.root);
    walkerSkipSet.add(built.root);
    walkers.push({
      ...built,
      waypoints: wr.pts,
      segment: idx % wr.pts.length,
      t: 0,
      speed: wr.speed,
    });
  });

  // Avenue Royal Pennants framing the Grand Plaza & South Gate (GPU cloth wind flutter)
  const bannerCoords: [number, number, number][] = [
    [-6.2, -13.0, 0], [6.2, -13.0, 0],
    [-11.0, -2.5, Math.PI / 2], [11.0, -2.5, -Math.PI / 2],
    [-11.0, 12.5, Math.PI / 2], [11.0, 12.5, -Math.PI / 2],
    [-6.6, 19.2, 0], [6.6, 19.2, 0],
    [-21.0, -10.0, 0.35], [21.0, -10.0, -0.35],
  ];
  const pennantPoleInst = createInstancedBatch(
    new THREE.CylinderGeometry(0.055, 0.075, 4.4, 6),
    ironMat,
    bannerCoords.map(([bx, bz, bry]) => ({ x: bx, y: getTerrainHeight(bx, bz) + 2.2, z: bz, rotY: bry })),
  );
  const pennantClothMat = applyWindSwayShader(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 }),
    { strength: 0.12, speed: 2.8, baseHeight: -0.9, flexSpan: 1.8 },
  );
  const pennantClothInst = createInstancedBatch(
    new THREE.BoxGeometry(0.72, 1.75, 0.05),
    pennantClothMat,
    bannerCoords.map(([bx, bz, bry], i) => ({
      x: bx,
      y: getTerrainHeight(bx, bz) + 3.25,
      z: bz + 0.14 * Math.cos(bry),
      rotX: 0.05,
      rotY: bry,
      tintHex: i % 2 === 0 ? 0x991b1b : 0x1e3a8a,
    })),
    { hasColorVariation: true },
  );
  group.add(pennantPoleInst, pennantClothInst);

  // Merge all static architectural meshes in Valdris by material & shadow flags
  const emptySkip = new Set<THREE.Object3D>();
  const mergedShadowCasters = [
    ...mergeStaticMeshesByMaterial(group, walkerSkipSet),
    ...mergeStaticMeshesByMaterial(keepRoofGroup, emptySkip),
    ...mergeStaticMeshesByMaterial(keepDoorPivotL, emptySkip),
    ...mergeStaticMeshesByMaterial(keepDoorPivotR, emptySkip),
  ];

  let doorOpenAmount = 0;
  const setIndoorZone = (zone: IndoorZoneId) => {
    keepRoofGroup.visible = zone !== 'valdris_keep';
  };

  const update = (elapsed: number, dt: number, playerX = 0, playerZ = 0) => {
    fCrystal.rotation.y = elapsed * 1.1;
    fCrystal.position.y = 4.55 + Math.sin(elapsed * 2.2) * 0.18;
    fOrbitRing.rotation.z = elapsed * 1.4;
    fOrbitRing.rotation.y = elapsed * 0.7;
    runeFloor.rotation.z = elapsed * 0.15;
    lanternGlowMat.emissiveIntensity = 1.7 + Math.sin(elapsed * 5.2) * 0.25;

    // Interactive Grand Citadel Double Doors swing open when hero nears the archway or is inside the hall
    const distToKeepDoor = Math.hypot(playerX - 0, playerZ - -13.7);
    const wantDoorsOpen = distToKeepDoor < 6.4 || (Math.abs(playerX) < 6.8 && playerZ < -13.5 && playerZ > -25.0);
    doorOpenAmount = THREE.MathUtils.damp(doorOpenAmount, wantDoorsOpen ? 1 : 0, 5.5, dt);
    keepDoorPivotL.rotation.y = -doorOpenAmount * Math.PI * 0.56;
    keepDoorPivotR.rotation.y = doorOpenAmount * Math.PI * 0.56;

    for (let wi = 0; wi < walkers.length; wi++) {
      const w = walkers[wi];
      const a = w.waypoints[w.segment];
      const b = w.waypoints[(w.segment + 1) % w.waypoints.length];
      const dist = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      w.t += (w.speed * dt) / dist;
      if (w.t >= 1) {
        w.t = 0;
        w.segment = (w.segment + 1) % w.waypoints.length;
      }
      const nx = THREE.MathUtils.lerp(a[0], b[0], w.t);
      const nz = THREE.MathUtils.lerp(a[1], b[1], w.t);
      const pdx = nx - playerX;
      const pdz = nz - playerZ;
      const visible = pdx * pdx + pdz * pdz <= 48 * 48;
      w.root.visible = visible;
      if (!visible) continue;
      w.root.position.set(nx, getTerrainHeight(nx, nz), nz);
      w.root.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]);
      const swing = Math.sin(elapsed * 6.5 + w.speed * 4) * 0.42;
      w.legL.rotation.x = swing;
      w.legR.rotation.x = -swing;
      w.armL.rotation.x = -swing * 0.65;
      w.armR.rotation.x = swing * 0.55;
    }
  };

  return {
    regionId: 'valdris_city',
    group,
    update,
    setIndoorZone,
    applyShadowSetting: (enabled) => {
      cityOakTrunks.castShadow = enabled;
      cityOakCanopies.castShadow = enabled;
      for (const m of mergedShadowCasters) {
        m.castShadow = enabled;
      }
    },
    dispose: () => disposeLocalSubtree(group, sharedSet),
  };
}

// ============================================================================
// REGION 2: BOSQUE DE LOS SUSURROS (Hero Forest: Winding River, Arched Bridge,
// Terraced Waterfall, Multi-Species Trees, Lush Ground Flora, Camps & Ruins)
// ============================================================================
export function buildWhisperingForestSector(shared: RegionSharedAssets): BuiltRegionSector {
  const group = new THREE.Group();
  group.name = 'Sector_whispering_forest';
  const sharedSet = makeSharedMatSet(shared);

  // 1. Terrain-Conforming Curved Dirt Trail Ribbon (Z: 24..108)
  const roadGeo = new THREE.PlaneGeometry(7.2, 84, 6, 48);
  roadGeo.rotateX(-Math.PI / 2);
  const rPos = roadGeo.getAttribute('position');
  for (let i = 0; i < rPos.count; i++) {
    const lx = rPos.getX(i);
    const wz = rPos.getZ(i) + 66;
    const wx = lx + getForestRoadCenterX(wz);
    const wy = getTerrainHeight(wx, wz) + 0.06;
    rPos.setXYZ(i, wx, wy, wz - 66);
  }
  rPos.needsUpdate = true;
  roadGeo.computeVertexNormals();
  const mainRoad = new THREE.Mesh(roadGeo, shared.roadMat);
  mainRoad.position.set(0, 0, 66);
  mainRoad.receiveShadow = true;
  mainRoad.userData = { entityKind: 'ground' };
  group.add(mainRoad);

  // 2. Winding Translucent Crystal River Ribbon crossing Forest along getRiverCenterZ(x)
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x0369a1,
    emissiveIntensity: 0.42,
    roughness: 0.12,
    metalness: 0.42,
    transparent: true,
    opacity: 0.84,
  });
  const riverGeo = new THREE.PlaneGeometry(92, 6.8, 44, 6);
  riverGeo.rotateX(-Math.PI / 2);
  const wPos = riverGeo.getAttribute('position');
  for (let i = 0; i < wPos.count; i++) {
    const wx = wPos.getX(i);
    const lz = wPos.getZ(i);
    const wz = getRiverCenterZ(wx) + lz;
    wPos.setXYZ(i, wx, -0.24, wz - 62);
  }
  wPos.needsUpdate = true;
  riverGeo.computeVertexNormals();
  const river = new THREE.Mesh(riverGeo, waterMat);
  river.position.set(0, 0, 62);
  group.add(river);

  // 3. Arched Medieval Stone-and-Timber Bridge spanning River at (X: 0, Z: 62)
  const bridgeGroup = new THREE.Group();
  const bridgeDeckGeo = new THREE.BoxGeometry(7.6, 0.38, 10.8, 4, 1, 12);
  const bdPos = bridgeDeckGeo.getAttribute('position');
  for (let i = 0; i < bdPos.count; i++) {
    const bz = bdPos.getZ(i);
    const arch = Math.cos((bz / 5.4) * (Math.PI * 0.5)) * 0.82;
    bdPos.setY(i, bdPos.getY(i) + Math.max(0, arch));
  }
  bdPos.needsUpdate = true;
  bridgeDeckGeo.computeVertexNormals();
  const bridgeDeck = new THREE.Mesh(bridgeDeckGeo, shared.woodMat);
  bridgeDeck.position.set(0, 0.25, 62);
  bridgeDeck.castShadow = true;
  bridgeDeck.receiveShadow = true;
  bridgeGroup.add(bridgeDeck);

  // Stone bridge abutments & arched masonry piers seated firmly in riverbed
  for (const bz of [56.8, 67.2]) {
    const abut = new THREE.Mesh(new THREE.BoxGeometry(8.6, 2.2, 1.8), shared.wallMat);
    abut.position.set(0, -0.45, bz);
    abut.castShadow = true;
    bridgeGroup.add(abut);
  }
  const bridgeLanternMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.75,
    roughness: 0.2,
  });
  for (const bx of [-3.65, 3.65]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.92, 10.6), shared.trimMat);
    rail.position.set(bx, 1.15, 62);
    bridgeGroup.add(rail);
    for (const bz of [57.2, 62.0, 66.8]) {
      const postH = bz === 62.0 ? 1.85 : 1.55;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.52, postH, 0.52), shared.wallMat);
      post.position.set(bx, 0.4 + postH * 0.5, bz);
      bridgeGroup.add(post);
      if (bz !== 62.0) {
        const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), bridgeLanternMat);
        lantern.position.set(bx, 0.4 + postH + 0.28, bz);
        bridgeGroup.add(lantern);
      }
    }
  }
  group.add(bridgeGroup);

  // 4. Terraced Craggy Waterfall Cliff & Explorable Waterfall Grotto (-34.5, 62)
  const cliffRockGeo = createLayeredRockGeometry(41, 'crag');
  const cliffMain = new THREE.Mesh(cliffRockGeo, shared.rockMat);
  cliffMain.scale.set(6.8, 8.4, 6.2);
  cliffMain.position.set(-41.5, getTerrainHeight(-41.5, 62) - 1.2, 62);
  cliffMain.castShadow = true;
  cliffMain.receiveShadow = true;
  const cliffLedgeN = new THREE.Mesh(cliffRockGeo, shared.rockMat);
  cliffLedgeN.scale.set(4.5, 5.4, 4.4);
  cliffLedgeN.position.set(-36.8, getTerrainHeight(-36.8, 56.2) - 0.6, 56.2);
  cliffLedgeN.rotation.y = 1.4;
  const cliffLedgeS = new THREE.Mesh(cliffRockGeo, shared.rockMat);
  cliffLedgeS.scale.set(4.8, 5.8, 4.5);
  cliffLedgeS.position.set(-36.8, getTerrainHeight(-36.8, 67.8) - 0.6, 67.8);
  cliffLedgeS.rotation.y = 2.6;
  // Grotto crystal shrine hidden right behind the waterfall curtain!
  const grottoCrystalMat = new THREE.MeshStandardMaterial({
    color: 0x67e8f9,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.55,
    roughness: 0.18,
  });
  for (let gc = 0; gc < 3; gc++) {
    const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.42 + gc * 0.12, 0), grottoCrystalMat);
    cr.scale.set(0.65, 2.2, 0.65);
    cr.position.set(-35.2 - gc * 0.55, 0.9 + gc * 0.15, 61.1 + gc * 0.85);
    cr.rotation.z = (gc - 1) * 0.24;
    group.add(cr);
  }
  group.add(cliffMain, cliffLedgeN, cliffLedgeS);

  const waterfallMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  const waterfallStream = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 9.8), waterfallMat);
  waterfallStream.position.set(-32.4, 4.4, 62);
  waterfallStream.rotation.y = Math.PI / 2;
  waterfallStream.rotation.z = -0.1;

  const splashFoam = new THREE.Mesh(
    new THREE.RingGeometry(1.1, 3.4, 20),
    new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  splashFoam.rotation.x = -Math.PI / 2;
  splashFoam.position.set(-30.8, -0.14, 62);

  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  const waterfallMist = createInstancedBatch(
    new THREE.IcosahedronGeometry(0.85, 0),
    mistMat,
    Array.from({ length: 8 }, (_, i) => ({
      x: -30.8 + Math.cos(i * 0.9) * 1.6,
      y: 0.35 + (i % 3) * 0.55,
      z: 62 + Math.sin(i * 1.1) * 2.2,
      scaleX: 0.8 + (i % 3) * 0.35,
      scaleY: 0.6 + (i % 2) * 0.25,
      scaleZ: 0.8 + (i % 3) * 0.35,
    })),
  );
  group.add(waterfallStream, splashFoam, waterfallMist);

  // 5. Goblin Camp with Leather Tents, Timber Palisade Stakes & Campfire (-25, 44)
  const tentMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.92 });
  for (const [tx, tz, ry] of [
    [-25, 44, 0.5],
    [-29, 48, 1.2],
  ]) {
    const ty = getTerrainHeight(tx, tz);
    const tent = new THREE.Mesh(new THREE.ConeGeometry(2.4, 2.8, 5), tentMat);
    tent.position.set(tx, ty + 1.4, tz);
    tent.rotation.y = ry;
    tent.castShadow = true;
    group.add(tent);
  }
  // Wooden palisade stakes protecting goblin camp
  for (let s = 0; s < 8; s++) {
    const ang = -1.1 + s * 0.34;
    const sx = -25 + Math.cos(ang) * 5.2;
    const sz = 45 + Math.sin(ang) * 5.2;
    const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 2.2, 5), shared.woodMat);
    stake.position.set(sx, getTerrainHeight(sx, sz) + 1.0, sz);
    group.add(stake);
  }
  const campY = getTerrainHeight(-22, 46);
  const campFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.45, 1.15, 6),
    new THREE.MeshBasicMaterial({ color: 0xf97316 }),
  );
  campFlame.position.set(-22, campY + 0.65, 46);
  group.add(campFlame);

  // 6. Wolf Den Craggy Rock Cavern (28, 50)
  const den = new THREE.Mesh(createCraggyRockGeometry(77, 1), shared.rockMat);
  den.scale.set(3.8, 2.7, 3.2);
  den.position.set(28, getTerrainHeight(28, 50) - 0.3, 50);
  den.castShadow = true;
  group.add(den);

  // 7. Mossy Ancient Ruins (-28, 78 & -18, 86) with Broken Arch & Ancient Forest Altar (24, 88)
  for (const [rx, rz, h] of [
    [-28, 78, 4.8],
    [-18, 86, 4.0],
    [-23, 82, 3.2],
    [24, 88, 3.5],
  ]) {
    const ry = getTerrainHeight(rx, rz);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.32, h, 8), shared.wallMat);
    pillar.position.set(rx, ry + h * 0.5, rz);
    pillar.castShadow = true;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.45, 2.7), shared.trimMat);
    plinth.position.set(rx, ry + 0.22, rz);
    group.add(pillar, plinth);
  }
  // Fallen carved lintel beam across ancient ruins
  const fallenLintel = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.85, 1.25), shared.wallMat);
  fallenLintel.position.set(-25.5, getTerrainHeight(-25.5, 80) + 0.45, 80);
  fallenLintel.rotation.set(0.12, 0.62, 0.08);
  group.add(fallenLintel);

  const altarGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 7.2),
    new THREE.MeshBasicMaterial({
      map: shared.textures.runeCircleTex,
      color: 0x34d399,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    }),
  );
  altarGlow.rotation.x = -Math.PI / 2;
  altarGlow.position.set(24, getTerrainHeight(24, 88) + 0.08, 88);
  group.add(altarGlow);

  // 8. MULTI-SPECIES FOREST (Oaks, Serrated Pines, Giant Ancient Spirit Trees, Dead Gnarled Trees)
  const pineTransforms: InstancedTransform[] = [];
  const oakTransforms: InstancedTransform[] = [];
  const deadTransforms: InstancedTransform[] = [];

  for (let i = 0; i < 110; i++) {
    const x = -44 + ((i * 29.7) % 88);
    const z = 29 + ((i * 19.3) % 79);
    const roadX = getForestRoadCenterX(z);
    if (Math.abs(x - roadX) < 7.2) continue; // Keep curved trail open
    if (Math.abs(z - getRiverCenterZ(x)) < 5.8) continue; // Keep winding river open
    if (Math.hypot(x - -25, z - 44) < 8.0) continue;
    if (Math.hypot(x - 28, z - 50) < 7.8) continue;
    if (Math.hypot(x - -23, z - 82) < 9.0 || Math.hypot(x - 24, z - 88) < 7.2) continue;
    if (Math.hypot(x - -38, z - 62) < 9.5) continue;
    let nearPortal = false;
    for (const p of WORLD_PORTALS) {
      if (Math.hypot(x - p.position.x, z - p.position.z) < 7.8) {
        nearPortal = true;
        break;
      }
    }
    if (nearPortal) continue;

    const ty = getTerrainHeight(x, z);
    const s = 0.88 + (i % 5) * 0.14;
    const rotY = (i * 1.37) % (Math.PI * 2);

    if (i % 11 === 0) {
      deadTransforms.push({ x, y: ty - 0.12, z, scaleX: s, scaleY: s * 1.05, scaleZ: s, rotY });
    } else if (i % 3 === 0) {
      const tintPalette = [0x2d6a3e, 0x3b7a3c, 0x4b8538, 0x265934];
      oakTransforms.push({
        x,
        y: ty - 0.1,
        z,
        scaleX: s,
        scaleY: s * (0.94 + (i % 3) * 0.08),
        scaleZ: s,
        rotY,
        tintHex: tintPalette[i % tintPalette.length],
      });
    } else {
      const pinePalette = [0x1c472f, 0x225236, 0x193c28, 0x295c3a];
      pineTransforms.push({
        x,
        y: ty - 0.1,
        z,
        scaleX: s,
        scaleY: s * (0.96 + (i % 4) * 0.1),
        scaleZ: s,
        rotY,
        tintHex: pinePalette[i % pinePalette.length],
      });
    }
  }

  const deadBarkMat = new THREE.MeshStandardMaterial({
    map: shared.textures.barkMap,
    bumpMap: shared.textures.barkBump,
    bumpScale: 0.22,
    color: 0x6b6055,
    roughness: 0.95,
  });
  const pineCanopyMat = applyWindSwayShader(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84 }),
    { strength: 0.16, speed: 1.55, baseHeight: 1.8, flexSpan: 4.5 },
  );
  const oakCanopyMat = applyWindSwayShader(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 }),
    { strength: 0.18, speed: 1.45, baseHeight: 2.2, flexSpan: 3.6 },
  );

  const pineGeos = createPineTreeGeometries();
  const oakGeos = createOakTreeGeometries();
  const spiritGeos = createAncientSpiritTreeGeometries();

  const pineTrunks = createInstancedBatch(pineGeos.trunk, shared.barkMat, pineTransforms, { castShadow: true });
  const pineCanopies = createInstancedBatch(pineGeos.canopy, pineCanopyMat, pineTransforms, {
    castShadow: true,
    hasColorVariation: true,
  });
  const oakTrunks = createInstancedBatch(oakGeos.trunk, shared.barkMat, oakTransforms, { castShadow: true });
  const oakCanopies = createInstancedBatch(oakGeos.canopy, oakCanopyMat, oakTransforms, {
    castShadow: true,
    hasColorVariation: true,
  });
  const deadTrees = createInstancedBatch(createDeadGnarledTreeGeometry(), deadBarkMat, deadTransforms, {
    castShadow: true,
  });

  // 3 Giant Landmark Ancient Spirit Trees with gnarled buttress roots & bioluminescent blossoms
  const spiritLeafMat = applyWindSwayShader(
    new THREE.MeshStandardMaterial({
      color: 0x1e5c42,
      emissive: 0x064e3b,
      emissiveIntensity: 0.14,
      roughness: 0.78,
    }),
    { strength: 0.2, speed: 1.35, baseHeight: 3.5, flexSpan: 4.4 },
  );
  const spiritBloomMat = applyWindSwayShader(
    new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.95,
      roughness: 0.25,
    }),
    { strength: 0.22, speed: 1.4, baseHeight: 3.2, flexSpan: 4.2 },
  );
  const spiritTransforms: InstancedTransform[] = [
    { x: 18.5, y: getTerrainHeight(18.5, 84.0) - 0.15, z: 84.0, scaleX: 1.15, scaleY: 1.2, scaleZ: 1.15, rotY: 0.5 },
    { x: -26.0, y: getTerrainHeight(-26.0, 54.5) - 0.15, z: 54.5, scaleX: 1.05, scaleY: 1.12, scaleZ: 1.05, rotY: 2.3 },
    { x: 22.0, y: getTerrainHeight(22.0, 36.0) - 0.15, z: 36.0, scaleX: 0.95, scaleY: 1.0, scaleZ: 0.95, rotY: 4.1 },
  ];
  const spiritTrunks = createInstancedBatch(spiritGeos.trunk, shared.barkMat, spiritTransforms, { castShadow: true });
  const spiritCanopies = createInstancedBatch(spiritGeos.canopy, spiritLeafMat, spiritTransforms, { castShadow: true });
  const spiritBlooms = createInstancedBatch(spiritGeos.accent!, spiritBloomMat, spiritTransforms);

  // Mossy Fallen Forest Logs (1 InstancedMesh draw call)
  const fallenLogSpecs: Array<[number, number, number, number]> = [
    [-12.5, 48.0, 0.65, 1.05],
    [13.5, 53.5, -0.45, 0.95],
    [-16.0, 72.0, 1.1, 1.12],
    [16.5, 74.5, 2.3, 0.98],
    [9.2, 35.5, 0.35, 0.88],
    [-18.5, 92.0, -0.8, 1.08],
    [20.0, 96.0, 1.6, 0.94],
    [-8.5, 84.0, 0.92, 0.9],
  ];
  const fallenLogsInst = createInstancedBatch(
    createFallenLogGeometry(),
    shared.barkMat,
    fallenLogSpecs.map(([lx, lz, rotY, sc]) => ({
      x: lx,
      y: getTerrainHeight(lx, lz) - 0.06,
      z: lz,
      scaleX: sc,
      scaleY: sc,
      scaleZ: sc,
      rotY,
    })),
    { castShadow: true, name: 'ForestFallenLogs' },
  );

  // Subtle Volumetric Forest Sunlight God-Ray Shafts filtering through the canopy (1 InstancedMesh!)
  const godRayMat = new THREE.MeshBasicMaterial({
    color: 0xfef3c7,
    transparent: true,
    opacity: 0.065,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const godRayGeo = new THREE.CylinderGeometry(1.1, 3.2, 16.5, 8, 1, true);
  const godRayInst = createInstancedBatch(
    godRayGeo,
    godRayMat,
    [
      { x: 6.5, y: getTerrainHeight(6.5, 42.0) + 7.2, z: 42.0, rotZ: -0.22, rotX: 0.1 },
      { x: -12.0, y: getTerrainHeight(-12.0, 56.0) + 7.4, z: 56.0, rotZ: -0.22, rotX: 0.1 },
      { x: 15.0, y: getTerrainHeight(15.0, 74.0) + 7.5, z: 74.0, rotZ: -0.22, rotX: 0.1 },
      { x: -8.0, y: getTerrainHeight(-8.0, 86.0) + 7.2, z: 86.0, rotZ: -0.22, rotX: 0.1 },
      { x: 22.0, y: getTerrainHeight(22.0, 88.0) + 7.4, z: 88.0, rotZ: -0.22, rotX: 0.1 },
    ],
    { castShadow: false, receiveShadow: false, name: 'ForestGodRays' },
  );

  // Wooden Road Signpost at Forest Entry
  const signY = getTerrainHeight(5.8, 34.5);
  const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.4, 6), shared.woodMat);
  signPost.position.set(5.8, signY + 1.2, 34.5);
  const signBoard1 = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.32, 0.1), shared.woodMat);
  signBoard1.position.set(6.25, signY + 2.05, 34.5);
  const signBoard2 = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.3, 0.1), shared.woodMat);
  signBoard2.position.set(5.45, signY + 1.68, 34.5);
  signBoard2.rotation.y = 0.45;
  group.add(signPost, signBoard1, signBoard2);

  // 9. LUSH INSTANCED GROUND VEGETATION & CRAGGY MOSSY BOULDERS (All grounded to getTerrainHeight!)
  const grassTransforms: InstancedTransform[] = [];
  const fernTransforms: InstancedTransform[] = [];
  const shrubTransforms: InstancedTransform[] = [];
  const flowerTransforms: InstancedTransform[] = [];
  const mushTransforms: InstancedTransform[] = [];

  const isNearPortal = (px: number, pz: number): boolean => {
    for (const p of WORLD_PORTALS) {
      if (Math.hypot(px - p.position.x, pz - p.position.z) < 4.2) return true;
    }
    return false;
  };

  for (let i = 0; i < 155; i++) {
    const gx = -42 + ((i * 17.9 + 5.3) % 84);
    const gz = 28 + ((i * 23.1 + 3.7) % 79);
    if (Math.abs(gx - getForestRoadCenterX(gz)) < 3.4) continue;
    if (Math.abs(gz - getRiverCenterZ(gx)) < 3.8) continue;
    if (isNearPortal(gx, gz)) continue;
    const gy = getTerrainHeight(gx, gz);
    const gs = 0.85 + (i % 4) * 0.22;
    grassTransforms.push({
      x: gx,
      y: gy - 0.04,
      z: gz,
      scaleX: gs,
      scaleY: gs * (0.9 + (i % 3) * 0.18),
      scaleZ: gs,
      rotY: i * 1.1,
      tintHex: i % 3 === 0 ? 0x3b7d3c : i % 3 === 1 ? 0x4f9141 : 0x2c6633,
    });
    if (i % 2 === 0 && fernTransforms.length < 68) {
      fernTransforms.push({
        x: gx + 0.8,
        y: getTerrainHeight(gx + 0.8, gz - 0.6),
        z: gz - 0.6,
        scaleX: 0.9 + (i % 3) * 0.25,
        scaleY: 0.85 + (i % 3) * 0.2,
        scaleZ: 0.9 + (i % 3) * 0.25,
        rotY: i * 0.85,
        tintHex: i % 2 === 0 ? 0x286638 : 0x377a42,
      });
    }
    if (i % 4 === 0 && shrubTransforms.length < 38) {
      shrubTransforms.push({
        x: gx - 1.1,
        y: getTerrainHeight(gx - 1.1, gz + 0.7) - 0.05,
        z: gz + 0.7,
        scaleX: 0.85 + (i % 3) * 0.28,
        scaleY: 0.78 + (i % 3) * 0.22,
        scaleZ: 0.85 + (i % 3) * 0.28,
        rotY: i * 0.7,
        tintHex: i % 2 === 0 ? 0x235733 : 0x31693b,
      });
    }
    if (i % 3 === 0 && flowerTransforms.length < 44) {
      flowerTransforms.push({
        x: gx + 0.4,
        y: gy,
        z: gz + 0.5,
        scaleX: 0.85 + (i % 3) * 0.2,
        scaleY: 0.85 + (i % 3) * 0.2,
        scaleZ: 0.85 + (i % 3) * 0.2,
        rotY: i,
        tintHex: i % 4 === 0 ? 0xfbbf24 : i % 4 === 1 ? 0x38bdf8 : i % 4 === 2 ? 0xf472b6 : 0xfef08a,
      });
    }
    if (i % 5 === 0 && mushTransforms.length < 32) {
      mushTransforms.push({
        x: gx - 0.5,
        y: gy - 0.02,
        z: gz - 0.4,
        scaleX: 0.75 + (i % 3) * 0.22,
        scaleY: 0.75 + (i % 3) * 0.22,
        scaleZ: 0.75 + (i % 3) * 0.22,
        rotY: i * 1.4,
      });
    }
  }

  const grassMat = applyWindSwayShader(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, side: THREE.DoubleSide }),
    { strength: 0.15, speed: 2.2, playerBendRadius: 1.55, baseHeight: 0.04, flexSpan: 0.65 },
  );
  const fernMat = applyWindSwayShader(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, side: THREE.DoubleSide }),
    { strength: 0.12, speed: 1.9, playerBendRadius: 1.45, baseHeight: 0.04, flexSpan: 0.65 },
  );
  const shrubMat = applyWindSwayShader(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 }),
    { strength: 0.09, speed: 1.7, playerBendRadius: 1.35, baseHeight: 0.08, flexSpan: 0.85 },
  );
  const flowerMat = applyWindSwayShader(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 }),
    { strength: 0.14, speed: 2.3, playerBendRadius: 1.25, baseHeight: 0.05, flexSpan: 0.5 },
  );
  const mushMat = new THREE.MeshStandardMaterial({
    color: 0x5eead4,
    emissive: 0x0d9488,
    emissiveIntensity: 0.78,
    roughness: 0.35,
  });

  const grassInst = createInstancedBatch(createGrassTuftGeometry(), grassMat, grassTransforms, { hasColorVariation: true });
  const fernInst = createInstancedBatch(createFernRosetteGeometry(), fernMat, fernTransforms, { hasColorVariation: true });
  const shrubInst = createInstancedBatch(createShrubBushGeometry(), shrubMat, shrubTransforms, { hasColorVariation: true });
  const flowerInst = createInstancedBatch(createWildflowerClusterGeometry(), flowerMat, flowerTransforms, { hasColorVariation: true });
  const mushInst = createInstancedBatch(createMushroomClusterGeometry(), mushMat, mushTransforms);

  // Stratified Mossy PBR Boulders + ALL 8 Climbable Forest Stepping-Stone Rocks & Waterfall Ledges!
  const mossyRockMat = new THREE.MeshStandardMaterial({
    map: shared.textures.rockMap,
    bumpMap: shared.textures.rockBump,
    bumpScale: 0.3,
    color: 0x6f8573,
    roughness: 0.9,
    metalness: 0.04,
  });
  addClimbableRocksToRegion('whispering_forest', group, mossyRockMat);

  const boulderTransforms: InstancedTransform[] = [];
  for (let i = 0; i < 36; i++) {
    const bx = -40 + ((i * 23.1) % 80);
    const riverZ = getRiverCenterZ(bx);
    const bz = i < 20 ? riverZ + (i % 2 === 0 ? -4.1 : 4.1) : 34 + ((i * 15.7) % 68);
    if (Math.abs(bx - getForestRoadCenterX(bz)) < 5.5) continue;
    const by = getTerrainHeight(bx, bz);
    boulderTransforms.push({
      x: bx,
      y: by - 0.12,
      z: bz,
      scaleX: 0.85 + (i % 3) * 0.42,
      scaleY: 0.62 + (i % 2) * 0.32,
      scaleZ: 0.8 + (i % 4) * 0.26,
      rotY: i * 1.1,
    });
  }
  const boulderInst = createInstancedBatch(createLayeredRockGeometry(19, 'crag'), mossyRockMat, boulderTransforms);

  // Scattered Ground Pebbles & River Stones (1 InstancedMesh draw call)
  const pebbleTransforms: InstancedTransform[] = [];
  for (let i = 0; i < 42; i++) {
    const px = -36 + ((i * 19.7 + 4.1) % 72);
    const pz = 30 + ((i * 17.3 + 2.5) % 74);
    pebbleTransforms.push({
      x: px,
      y: getTerrainHeight(px, pz) - 0.02,
      z: pz,
      scaleX: 0.75 + (i % 3) * 0.25,
      scaleY: 0.7 + (i % 2) * 0.2,
      scaleZ: 0.75 + (i % 4) * 0.18,
      rotY: i * 1.3,
    });
  }
  const pebblesInst = createInstancedBatch(createPebbleScatterGeometry(), mossyRockMat, pebbleTransforms, {
    name: 'ForestPebbles',
  });

  // Winding Riverbank Reeds following getRiverCenterZ(x) (GPU wind sway + player bend)
  const reedMat = applyWindSwayShader(
    new THREE.MeshStandardMaterial({ color: 0x3f7a44, roughness: 0.85 }),
    { strength: 0.16, speed: 2.1, playerBendRadius: 1.4, baseHeight: 0.05, flexSpan: 1.1 },
  );
  const reedTransforms: InstancedTransform[] = [];
  for (let i = 0; i < 48; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const rx = side * (5.6 + (i % 16) * 2.3);
    const riverZ = getRiverCenterZ(rx);
    const rz = riverZ + (i % 3 === 0 ? -3.3 : 3.3);
    reedTransforms.push({
      x: rx,
      y: getTerrainHeight(rx, rz) - 0.08,
      z: rz,
      scaleX: 0.85 + (i % 3) * 0.22,
      scaleY: 0.85 + (i % 4) * 0.2,
      scaleZ: 0.85,
      rotY: i * 0.9,
    });
  }
  const reedsInst = createInstancedBatch(createRiverReedGeometry(), reedMat, reedTransforms);

  // Floating Spirit Fireflies around Altar & Ancient Trees
  const fireflyClusterMat = new THREE.MeshStandardMaterial({
    color: 0xa7f3d0,
    emissive: 0x34d399,
    emissiveIntensity: 1.65,
    roughness: 0.2,
  });
  const forestFireflies = createInstancedBatch(
    new THREE.OctahedronGeometry(0.09, 0),
    fireflyClusterMat,
    Array.from({ length: 24 }, (_, i) => {
      const aroundAltar = i < 12;
      const cx = aroundAltar ? 24 : 18.5;
      const cz = aroundAltar ? 88 : 84;
      const angle = (i / 12) * Math.PI * 2;
      const rad = 2.4 + (i % 4) * 1.15;
      const fx = cx + Math.cos(angle) * rad;
      const fz = cz + Math.sin(angle) * rad;
      return {
        x: fx,
        y: getTerrainHeight(fx, fz) + 1.4 + (i % 5) * 0.45,
        z: fz,
        scaleX: 0.85 + (i % 3) * 0.25,
        scaleY: 0.85 + (i % 3) * 0.25,
        scaleZ: 0.85 + (i % 3) * 0.25,
        rotY: i,
      };
    }),
  );

  group.add(
    pineTrunks,
    pineCanopies,
    oakTrunks,
    oakCanopies,
    deadTrees,
    spiritTrunks,
    spiritCanopies,
    spiritBlooms,
    fallenLogsInst,
    godRayInst,
    grassInst,
    fernInst,
    shrubInst,
    flowerInst,
    mushInst,
    boulderInst,
    pebblesInst,
    reedsInst,
    forestFireflies,
  );

  // Ambient Forest Wildlife: 4 Soaring Birds + 3 Hopping Rabbits (grounded to terrain!)
  const birds: { grp: THREE.Group; cx: number; cz: number; r: number; h: number; spd: number; phase: number }[] = [];
  const birdMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 });
  for (let i = 0; i < 4; i++) {
    const bg = new THREE.Group();
    const wL = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.05, 0.26), birdMat);
    wL.position.x = -0.36;
    const wR = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.05, 0.26), birdMat);
    wR.position.x = 0.36;
    bg.add(wL, wR);
    group.add(bg);
    birds.push({
      grp: bg,
      cx: -14 + i * 10,
      cz: 46 + i * 11,
      r: 8 + i * 2.5,
      h: 10.5 + (i % 2) * 2.5,
      spd: 0.45 + i * 0.08,
      phase: i * 1.6,
    });
  }

  const rabbits: { mesh: THREE.Mesh; bx: number; bz: number; phase: number }[] = [];
  const rabbitMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.85 });
  for (const [rx, rz, ph] of [
    [-8, 34, 0],
    [9, 48, 2.1],
    [-10, 72, 4.2],
  ]) {
    const r = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), rabbitMat);
    r.scale.set(0.9, 0.85, 1.35);
    r.position.set(rx, getTerrainHeight(rx, rz) + 0.24, rz);
    group.add(r);
    rabbits.push({ mesh: r, bx: rx, bz: rz, phase: ph });
  }

  const forestSkip = new Set<THREE.Object3D>([
    waterfallStream,
    splashFoam,
    waterfallMist,
    campFlame,
    altarGlow,
    river,
    ...birds.map((b) => b.grp),
    ...rabbits.map((r) => r.mesh),
  ]);
  const forestShadowCasters = mergeStaticMeshesByMaterial(group, forestSkip);

  const update = (elapsed: number, _dt: number, playerX = 0, playerZ = 60) => {
    waterMat.emissiveIntensity = 0.40 + Math.sin(elapsed * 2.4) * 0.09;
    waterfallStream.position.y = 4.35 + Math.sin(elapsed * 9.5) * 0.16;
    splashFoam.rotation.z = elapsed * 0.7;
    splashFoam.scale.setScalar(0.95 + Math.sin(elapsed * 4.2) * 0.08);
    waterfallMist.position.y = Math.sin(elapsed * 2.6) * 0.28;
    campFlame.scale.set(1, 0.85 + Math.sin(elapsed * 13) * 0.22, 1);
    altarGlow.rotation.z = elapsed * 0.22;

    // Subtle sunbeam shimmer + fireflies (tree/grass/reed sway now runs organically in GPU vertex shader!)
    godRayMat.opacity = 0.055 + Math.sin(elapsed * 0.85) * 0.018;
    forestFireflies.position.y = Math.sin(elapsed * 1.8) * 0.24;
    fireflyClusterMat.emissiveIntensity = 1.35 + Math.sin(elapsed * 3.4) * 0.45;
    bridgeLanternMat.emissiveIntensity = 1.65 + Math.sin(elapsed * 5.0) * 0.25;

    for (const b of birds) {
      const bx = b.cx + Math.cos(elapsed * b.spd + b.phase) * b.r;
      const bz = b.cz + Math.sin(elapsed * b.spd + b.phase) * b.r;
      const inRange = (bx - playerX) ** 2 + (bz - playerZ) ** 2 <= 54 * 54;
      b.grp.visible = inRange;
      if (!inRange) continue;
      const a = elapsed * b.spd + b.phase;
      b.grp.position.set(bx, b.h + Math.sin(elapsed * 1.6 + b.phase) * 0.6, bz);
      b.grp.rotation.y = -a;
      const flap = Math.sin(elapsed * 8.5 + b.phase) * 0.45;
      b.grp.children[0].rotation.z = flap;
      b.grp.children[1].rotation.z = -flap;
    }
    for (const rb of rabbits) {
      const inRange = (rb.bx - playerX) ** 2 + (rb.bz - playerZ) ** 2 <= 44 * 44;
      rb.mesh.visible = inRange;
      if (!inRange) continue;
      const hop = Math.abs(Math.sin(elapsed * 3.4 + rb.phase));
      const rx = rb.bx + Math.cos(elapsed * 0.6 + rb.phase) * 2.2;
      const rz = rb.bz + Math.sin(elapsed * 0.6 + rb.phase) * 2.2;
      rb.mesh.position.set(rx, getTerrainHeight(rx, rz) + 0.22 + hop * 0.32, rz);
    }
  };

  return {
    regionId: 'whispering_forest',
    group,
    update,
    applyShadowSetting: (enabled) => {
      pineCanopies.castShadow = enabled;
      oakCanopies.castShadow = enabled;
      spiritCanopies.castShadow = enabled;
      for (const m of forestShadowCasters) {
        m.castShadow = enabled;
      }
    },
    dispose: () => disposeLocalSubtree(group, sharedSet),
  };
}

// ============================================================================
// REGION 3: MONTAÑAS DE HIERRO (Stratified Alpine Massifs, Snow Spruces,
// Timbered Mine, Suspension Rope Bridge, Orc Hall, Dragon Nest)
// ============================================================================
export function buildIronMountainsSector(shared: RegionSharedAssets): BuiltRegionSector {
  const group = new THREE.Group();
  group.name = 'Sector_iron_mountains';
  const sharedSet = makeSharedMatSet(shared);

  // Stratified Multi-Ridge Alpine Peaks with real Granite Rock PBR Map & Bump (ZERO flat cones!)
  const peakMat = new THREE.MeshStandardMaterial({
    map: shared.textures.rockMap,
    bumpMap: shared.textures.rockBump,
    bumpScale: 0.34,
    color: 0x8090a6,
    roughness: 0.88,
    metalness: 0.08,
  });
  const snowRidgeMat = new THREE.MeshStandardMaterial({
    color: 0xe2eefc,
    roughness: 0.72,
    metalness: 0.04,
  });
  const peakSpecs: [number, number, number, number, number][] = [
    [86, -24, 22, 16.5, 20],
    [60, -28, 18, 14.5, 17],
    [126, -26, 24, 19.0, 22],
    [134, 34, 22, 17.5, 21],
    [128, 72, 22, 17.8, 20],
    [54, 76, 17, 13.5, 16],
  ];
  const ridgeGeo = createMountainRidgeGeometry(33, 1, 1, 1);
  const peakInst = createInstancedBatch(
    ridgeGeo,
    peakMat,
    peakSpecs.map(([px, pz, pw, ph, pd], idx) => ({
      x: px,
      y: getTerrainHeight(px, pz) - 1.2,
      z: pz,
      scaleX: pw,
      scaleY: ph,
      scaleZ: pd,
      rotY: idx * 0.9,
    })),
    { castShadow: true },
  );
  // High alpine snow cap ridges draped cleanly onto the peak crests
  const snowCapInst = createInstancedBatch(
    ridgeGeo,
    snowRidgeMat,
    peakSpecs.map(([px, pz, pw, ph, pd], idx) => ({
      x: px,
      y: getTerrainHeight(px, pz) + ph * 0.42,
      z: pz,
      scaleX: pw * 0.48,
      scaleY: ph * 0.56,
      scaleZ: pd * 0.48,
      rotY: idx * 0.9,
    })),
  );
  group.add(peakInst, snowCapInst);

  // Ragged Multi-Bough Snow-Laden Alpine Spruces (GPU Wind Sway + Furrowed Bark!)
  const spruceGeos = createMountainSpruceGeometries();
  const spruceLeafMat = applyWindSwayShader(
    new THREE.MeshStandardMaterial({ color: 0x1d4237, roughness: 0.86 }),
    { strength: 0.14, speed: 1.5, baseHeight: 1.8, flexSpan: 4.5 },
  );
  const spruceSnowMat = applyWindSwayShader(
    new THREE.MeshStandardMaterial({ color: 0xe2eefc, roughness: 0.72 }),
    { strength: 0.14, speed: 1.5, baseHeight: 1.8, flexSpan: 4.5 },
  );
  const spruceTransforms: InstancedTransform[] = [];
  for (let i = 0; i < 36; i++) {
    const sx = 48 + ((i * 23.7) % 82);
    const sz = -26 + ((i * 19.1) % 102);
    if (Math.hypot(sx - 120, sz - 16) < 12) continue;
    if (Math.hypot(sx - 74, sz - 46) < 9 || Math.hypot(sx - 93, sz - 18) < 12) continue;
    if (Math.hypot(sx - 58, sz - 6) < 8 || Math.hypot(sx - 118, sz - -14) < 11) continue;
    const s = 0.85 + (i % 4) * 0.14;
    spruceTransforms.push({
      x: sx,
      y: getTerrainHeight(sx, sz) - 0.15,
      z: sz,
      scaleX: s,
      scaleY: s * 1.1,
      scaleZ: s,
      rotY: i * 1.3,
    });
  }
  const spruceTrunks = createInstancedBatch(spruceGeos.trunk, shared.barkMat, spruceTransforms);
  const spruceLeaves = createInstancedBatch(spruceGeos.canopy, spruceLeafMat, spruceTransforms, { castShadow: true });
  const spruceSnow = createInstancedBatch(spruceGeos.accent!, spruceSnowMat, spruceTransforms);
  group.add(spruceTrunks, spruceLeaves, spruceSnow);

  // ALL 7 Climbable Stepping-Stone Mountain Crags & Summit Overlook Plateau (1:1 Physics Match!)
  addClimbableRocksToRegion('iron_mountains', group, peakMat);

  // Craggy Stratified Granite Outcrops
  const mtnBoulderTransforms: InstancedTransform[] = [];
  for (let i = 0; i < 24; i++) {
    const bx = 50 + ((i * 19.3) % 78);
    const bz = -20 + ((i * 17.7) % 94);
    if (Math.hypot(bx - 120, bz - 16) < 10 || Math.hypot(bx - 93, bz - 18) < 10) continue;
    if (Math.hypot(bx - 118, bz - -14) < 10) continue;
    mtnBoulderTransforms.push({
      x: bx,
      y: getTerrainHeight(bx, bz) - 0.16,
      z: bz,
      scaleX: 1.1 + (i % 3) * 0.5,
      scaleY: 0.78 + (i % 3) * 0.35,
      scaleZ: 1.0 + (i % 4) * 0.3,
      rotY: i * 1.2,
    });
  }
  group.add(createInstancedBatch(createLayeredRockGeometry(51, 'crag'), peakMat, mtnBoulderTransforms));

  // EXPLORABLE Mina de Hierro Estelar Cave Tunnel (118, -10..-21) with Timber Supports, Ore Veins & Retractable Roof
  const mineFloorY = getTerrainHeight(118, -14);
  const mineCaveFloor = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.3, 12.0), shared.plazaMat);
  mineCaveFloor.position.set(118, mineFloorY + 0.02, -15.5);
  mineCaveFloor.receiveShadow = true;
  mineCaveFloor.userData = { entityKind: 'ground' };
  const mineWallL = new THREE.Mesh(createLayeredRockGeometry(61, 'crag'), peakMat);
  mineWallL.scale.set(2.4, 5.4, 6.2);
  mineWallL.position.set(113.5, mineFloorY - 0.4, -15.2);
  const mineWallR = new THREE.Mesh(createLayeredRockGeometry(62, 'crag'), peakMat);
  mineWallR.scale.set(2.4, 5.4, 6.2);
  mineWallR.position.set(122.5, mineFloorY - 0.4, -15.2);
  const mineBackWall = new THREE.Mesh(createLayeredRockGeometry(63, 'crag'), peakMat);
  mineBackWall.scale.set(5.2, 5.8, 2.8);
  mineBackWall.position.set(118, mineFloorY - 0.4, -21.5);
  group.add(mineCaveFloor, mineWallL, mineWallR, mineBackWall);

  // Heavy Timber Support A-Frames & Iron Mine Cart Rails leading into the cave
  for (const tz of [-10.4, -14.2, -18.0]) {
    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.2, 0.42), shared.woodMat);
    postL.position.set(115.6, mineFloorY + 2.1, tz);
    const postR = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.2, 0.42), shared.woodMat);
    postR.position.set(120.4, mineFloorY + 2.1, tz);
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.45, 0.48), shared.woodMat);
    crossBeam.position.set(118, mineFloorY + 4.2, tz);
    group.add(postL, postR, crossBeam);
  }
  for (const rx of [117.2, 118.8]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 11.4), shared.trimMat);
    rail.position.set(rx, mineFloorY + 0.19, -15.0);
    group.add(rail);
  }

  // Retractable Rock Overhang Roof over the Mine Tunnel (hides when player walks inside!)
  const mineRoofGroup = new THREE.Group();
  mineRoofGroup.name = 'IronMineRetractableRoof';
  const mineRoofRock = new THREE.Mesh(createLayeredRockGeometry(64, 'plateau'), peakMat);
  mineRoofRock.scale.set(6.2, 3.2, 6.6);
  mineRoofRock.position.set(118, mineFloorY + 4.3, -15.6);
  mineRoofGroup.add(mineRoofRock);
  group.add(mineRoofGroup);

  // Suspension Rope Bridge (X: 84..102, Z: 18) with Sculpted Stratified Crag Abutments & Timber Anchor Posts
  const bridgeY = getTerrainHeight(93, 18);
  for (const [bIdx, bx] of ([84, 102] as const).entries()) {
    const py = getTerrainHeight(bx, 18);
    const cragAbut = new THREE.Mesh(createLayeredRockGeometry(71 + bIdx, 'crag'), peakMat);
    cragAbut.scale.set(2.35, 1.75, 3.15);
    cragAbut.position.set(bx, py - 0.15, 18);
    cragAbut.castShadow = true;
    cragAbut.receiveShadow = true;
    group.add(cragAbut);
    for (const pz of [15.85, 20.15]) {
      const anchorPost = new THREE.Mesh(new THREE.BoxGeometry(0.34, 2.25, 0.34), shared.woodMat);
      anchorPost.position.set(bx + (bx < 93 ? 1.1 : -1.1), bridgeY + 1.0, pz);
      anchorPost.castShadow = true;
      group.add(anchorPost);
    }
  }
  const bridgePlanks = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.36, 4.6), shared.woodMat);
  bridgePlanks.position.set(93, bridgeY + 0.32, 18);
  bridgePlanks.receiveShadow = true;
  for (const rz of [15.85, 20.15]) {
    const cable = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.14, 0.14), shared.trimMat);
    cable.position.set(93, bridgeY + 1.35, rz);
    group.add(cable);
  }
  group.add(bridgePlanks);

  // Orc War Camp Hall (74, 46)
  const orcHall = buildGothicBuilding({
    width: 6.4, height: 4.1, depth: 5.2,
    wallMat: shared.woodMat, trimMat: shared.trimMat, woodMat: shared.woodMat,
    roofMat: shared.crimsonRoofMat, goldMat: shared.goldMat, winMat: shared.winMat,
    style: 'stone_guild', bannerColor: 0x7f1d1d,
  });
  orcHall.position.set(74, getTerrainHeight(74, 46), 46);
  group.add(orcHall);

  // Runic Golem Monolith Plateau (118, 52)
  const monoY = getTerrainHeight(118, 52);
  const monolith = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.4, 7.8, 6), peakMat);
  monolith.position.set(118, monoY + 3.9, 52);
  const monolithRune = new THREE.Mesh(
    new THREE.TorusGeometry(2.6, 0.14, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.6 }),
  );
  monolithRune.rotation.x = Math.PI / 2;
  monolithRune.position.set(118, monoY + 4.4, 52);
  group.add(monolith, monolithRune);

  // Stellar-Iron Crystal Clusters & Mine Ore Cart
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.15,
    roughness: 0.22,
    metalness: 0.45,
  });
  const crystalInst = createInstancedBatch(
    new THREE.OctahedronGeometry(0.65, 0),
    crystalMat,
    Array.from({ length: 14 }, (_, i) => {
      const cx = i < 7 ? 108 + (i % 4) * 3.5 : 112 + (i % 4) * 3.2;
      const cz = i < 7 ? -10 + Math.floor(i / 4) * 4.5 : 46 + Math.floor((i - 7) / 4) * 5.2;
      return {
        x: cx,
        y: getTerrainHeight(cx, cz) + 0.65,
        z: cz,
        scaleX: 0.65,
        scaleY: 1.55 + (i % 3) * 0.4,
        scaleZ: 0.65,
        rotX: 0.18 * ((i % 3) - 1),
        rotY: i * 0.7,
        rotZ: 0.14,
      };
    }),
  );

  const oreCart = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.9, 1.1), shared.trimMat);
  oreCart.position.set(110.5, getTerrainHeight(110.5, -8.5) + 0.6, -8.5);
  oreCart.rotation.y = Math.PI * 0.25;
  group.add(crystalInst, oreCart);

  // Dragon Nest Charred Crater (120, 16)
  const nestRing = new THREE.Mesh(
    new THREE.PlaneGeometry(14.5, 14.5),
    new THREE.MeshBasicMaterial({
      map: shared.textures.runeCircleTex,
      color: 0xf97316,
      transparent: true,
      opacity: 0.54,
      depthWrite: false,
    }),
  );
  nestRing.rotation.x = -Math.PI / 2;
  nestRing.position.set(120, getTerrainHeight(120, 16) + 0.08, 16);
  group.add(nestRing);

  // Mine & Bridge Lantern Posts
  const mineLanternMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.75,
    roughness: 0.2,
  });
  const mineLanternCoords: [number, number, number][] = [
    [111.5, 2.3, -11.5], [116.2, 2.3, -8.5],
    [85.5, 2.1, 15.8], [85.5, 2.1, 20.2],
    [100.5, 2.1, 15.8], [100.5, 2.1, 20.2],
  ];
  const mineLanternInst = createInstancedBatch(
    new THREE.OctahedronGeometry(0.22, 0),
    mineLanternMat,
    mineLanternCoords.map(([lx, ly, lz], i) => {
      const gy = getTerrainHeight(lx, lz);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, ly - 0.1, 6), shared.woodMat);
      post.position.set(lx, gy + (ly - 0.1) * 0.5, lz);
      group.add(post);
      return { x: lx, y: gy + ly, z: lz, rotY: i * 0.5 };
    }),
  );
  group.add(mineLanternInst);

  mergeStaticMeshesByMaterial(group, new Set<THREE.Object3D>([monolithRune, nestRing, mineRoofGroup]));

  const setIndoorZone = (zone: IndoorZoneId) => {
    mineRoofGroup.visible = zone !== 'iron_mine_cave';
  };

  const update = (elapsed: number) => {
    monolithRune.rotation.z = elapsed * 0.9;
    monolithRune.position.y = monoY + 4.4 + Math.sin(elapsed * 2.2) * 0.35;
    nestRing.rotation.z = -elapsed * 0.18;
    mineLanternMat.emissiveIntensity = 1.55 + Math.sin(elapsed * 4.6) * 0.28;
  };

  return {
    regionId: 'iron_mountains',
    group,
    update,
    setIndoorZone,
    applyShadowSetting: () => {},
    dispose: () => disposeLocalSubtree(group, sharedSet),
  };
}

// ============================================================================
// REGION 4: DESIERTO DE LAS CENIZAS (3D Wind-Carved Dunes, Sandstone Crags,
// Emerald Oasis with Curved Multi-Frond Palms, Stepped Sun Pyramid Temple)
// ============================================================================
export function buildAshenDesertSector(shared: RegionSharedAssets): BuiltRegionSector {
  const group = new THREE.Group();
  group.name = 'Sector_ashen_desert';
  const sharedSet = makeSharedMatSet(shared);

  const sandstoneMat = new THREE.MeshStandardMaterial({
    map: shared.textures.stoneWallMap,
    color: 0xd4a36a,
    roughness: 0.84,
    metalness: 0.05,
  });
  const redRockMat = new THREE.MeshStandardMaterial({
    map: shared.textures.rockMap,
    bumpMap: shared.textures.rockBump,
    bumpScale: 0.3,
    color: 0xc28056,
    roughness: 0.88,
  });

  // Climbable Sandstone Mesas & Stepping Outcrops (1:1 Physics Match!)
  addClimbableRocksToRegion('ashen_desert', group, redRockMat);

  // Sculpted Sandstone Canyon Crags & Desert Rock Spires
  const cragSpecs: [number, number, number, number][] = [
    [-64, -22, 5.2, 6.2],
    [-116, -18, 6.5, 8.0],
    [-128, 12, 6.0, 7.5],
    [-126, 74, 7.2, 9.2],
    [-66, 74, 5.4, 6.0],
    [-104, -24, 4.8, 5.8],
  ];
  group.add(
    createInstancedBatch(
      createLayeredRockGeometry(88, 'crag'),
      redRockMat,
      cragSpecs.map(([dx, dz, sx, sy], i) => ({
        x: dx,
        y: getTerrainHeight(dx, dz) - 0.5,
        z: dz,
        scaleX: sx,
        scaleY: sy,
        scaleZ: sx * 0.85,
        rotY: i * 1.15,
      })),
    ),
  );

  // Oasis de la Media Luna (-86, 12) seated naturally in the terrain depression
  const oasisPool = new THREE.Mesh(
    new THREE.CircleGeometry(7.8, 24),
    new THREE.MeshStandardMaterial({
      color: 0x14b8a6,
      emissive: 0x0f766e,
      emissiveIntensity: 0.45,
      roughness: 0.1,
      metalness: 0.3,
      transparent: true,
      opacity: 0.88,
    }),
  );
  oasisPool.rotation.x = -Math.PI / 2;
  oasisPool.position.set(-86, -0.32, 12);
  const oasisRock = new THREE.Mesh(createLayeredRockGeometry(93, 'crag'), sandstoneMat);
  oasisRock.scale.set(3.2, 2.2, 2.9);
  oasisRock.position.set(-86, -0.25, 12);
  group.add(oasisPool, oasisRock);

  // Curved Multi-Frond Desert Palms around Oasis (GPU Wind Sway + Furrowed Bark!)
  const palmGeos = createDesertPalmGeometries();
  const palmLeafMat = applyWindSwayShader(
    new THREE.MeshStandardMaterial({ color: 0x22783d, roughness: 0.78 }),
    { strength: 0.22, speed: 1.85, baseHeight: 3.4, flexSpan: 2.2 },
  );
  const palmCoords: [number, number][] = [
    [-93, 9], [-92, 16], [-79, 10], [-81, 18], [-88, 4], [-96, 22], [-91, 27],
  ];
  const palmTransforms: InstancedTransform[] = palmCoords.map(([px, pz], i) => ({
    x: px,
    y: getTerrainHeight(px, pz) - 0.1,
    z: pz,
    scaleX: 0.95 + (i % 3) * 0.14,
    scaleY: 0.92 + (i % 3) * 0.16,
    scaleZ: 0.95 + (i % 3) * 0.14,
    rotY: i * 1.25,
  }));
  group.add(
    createInstancedBatch(palmGeos.trunk, shared.barkMat, palmTransforms, { castShadow: true }),
    createInstancedBatch(palmGeos.canopy, palmLeafMat, palmTransforms, { castShadow: true }),
  );

  // Dead Gnarled Desert Scrub Trees across arid flats
  const desertDeadTransforms: InstancedTransform[] = [
    [-68, 4], [-78, 52], [-108, 12], [-112, 66], [-62, 46],
  ].map(([dx, dz], i) => ({
    x: dx,
    y: getTerrainHeight(dx, dz) - 0.1,
    z: dz,
    scaleX: 0.85,
    scaleY: 0.8,
    scaleZ: 0.85,
    rotY: i * 1.4,
  }));
  group.add(createInstancedBatch(createDeadGnarledTreeGeometry(), shared.barkMat, desertDeadTransforms));

  // Stepped Sandstone Sun Pyramid Temple (-118, 48) + Sun Orb + Broken Arch + Sun Obelisk
  const templeY = getTerrainHeight(-118, 48);
  for (let tier = 0; tier < 4; tier++) {
    const w = 13.5 - tier * 2.6;
    const h = 1.9;
    const step = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), sandstoneMat);
    step.position.set(-118, templeY + tier * h + h * 0.5, 48);
    step.castShadow = true;
    step.receiveShadow = true;
    group.add(step);
  }
  const sunOrb = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.15, 0),
    new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 1.85 }),
  );
  sunOrb.position.set(-118, templeY + 9.2, 48);
  group.add(sunOrb);

  const archY = getTerrainHeight(-72, 32);
  const archPillar = new THREE.Mesh(new THREE.BoxGeometry(3.6, 5.4, 1.8), sandstoneMat);
  archPillar.position.set(-72, archY + 2.7, 32);
  const obeliskY = getTerrainHeight(-96, 68);
  const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 1.45, 7.6, 4), sandstoneMat);
  obelisk.position.set(-96, obeliskY + 3.8, 68);
  const campY = getTerrainHeight(-76, -14);
  const campWreck = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.6, 2.4), shared.woodMat);
  campWreck.position.set(-76, campY + 0.8, -14);
  campWreck.rotation.y = 0.55;
  group.add(archPillar, obelisk, campWreck);

  // Oasis Reeds & Caravan Amphorae (GPU Wind Sway + Player Bend)
  const desertFloraMat = applyWindSwayShader(
    new THREE.MeshStandardMaterial({ color: 0x3f7a2c, roughness: 0.85 }),
    { strength: 0.16, speed: 2.1, playerBendRadius: 1.35, baseHeight: 0.05, flexSpan: 1.1 },
  );
  const desertFloraInst = createInstancedBatch(
    createRiverReedGeometry(),
    desertFloraMat,
    Array.from({ length: 20 }, (_, i) => {
      const angle = (i / 20) * Math.PI * 2;
      const rad = 7.4 + (i % 3) * 0.9;
      const rx = -86 + Math.cos(angle) * rad;
      const rz = 12 + Math.sin(angle) * rad;
      return {
        x: rx,
        y: getTerrainHeight(rx, rz) - 0.05,
        z: rz,
        scaleX: 0.9,
        scaleY: 0.85 + (i % 3) * 0.2,
        scaleZ: 0.9,
        rotY: i * 0.7,
      };
    }),
  );
  group.add(desertFloraInst);

  for (const [ax, az] of [
    [-74.5, -12.5], [-77.4, -15.2], [-73.6, -15.4],
  ]) {
    const amphora = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.85, 8), sandstoneMat);
    amphora.position.set(ax, getTerrainHeight(ax, az) + 0.42, az);
    group.add(amphora);
  }

  mergeStaticMeshesByMaterial(group, new Set<THREE.Object3D>([sunOrb]));

  const update = (elapsed: number) => {
    sunOrb.rotation.y = elapsed * 1.1;
    sunOrb.position.y = templeY + 9.2 + Math.sin(elapsed * 2.1) * 0.35;
  };

  return {
    regionId: 'ashen_desert',
    group,
    update,
    applyShadowSetting: () => {},
    dispose: () => disposeLocalSubtree(group, sharedSet),
  };
}

// ============================================================================
// REGION 5: CATACUMBAS OLVIDADAS (Vaulted Crypts, Soul Braziers, Rune Traps, Throne)
// ============================================================================
export function buildForgottenCatacombsSector(shared: RegionSharedAssets): BuiltRegionSector {
  const group = new THREE.Group();
  group.name = 'Sector_forgotten_catacombs';
  const sharedSet = makeSharedMatSet(shared);

  const cryptWallMat = new THREE.MeshStandardMaterial({
    map: shared.textures.stoneWallMap,
    bumpMap: shared.textures.stoneWallBump,
    bumpScale: 0.22,
    color: 0x3b344d,
    roughness: 0.88,
    metalness: 0.14,
  });
  addClimbableRocksToRegion('forgotten_catacombs', group, cryptWallMat);
  const northBorderWall = new THREE.Mesh(new THREE.BoxGeometry(106, 6.4, 2.2), cryptWallMat);
  northBorderWall.position.set(-72, getTerrainHeight(-72, 109.5) + 3.0, 109.5);
  const eastBorderWall = new THREE.Mesh(new THREE.BoxGeometry(2.2, 6.4, 86), cryptWallMat);
  eastBorderWall.position.set(-16.5, getTerrainHeight(-16.5, 154) + 3.0, 154);
  group.add(northBorderWall, eastBorderWall);

  const soulMat = new THREE.MeshStandardMaterial({
    color: 0xd8b4fe,
    emissive: 0x9333ea,
    emissiveIntensity: 1.9,
  });
  const brazierStandMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.72,
    roughness: 0.36,
  });
  const pillarCoords: [number, number][] = [
    [-44, 118], [-56, 118], [-44, 127], [-56, 127],
    [-58, 134], [-86, 134], [-58, 154], [-86, 154],
  ];
  for (const [px, pz] of pillarCoords) {
    const py = getTerrainHeight(px, pz);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.75, 8.8, 8), cryptWallMat);
    p.position.set(px, py + 4.4, pz);
    p.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.65, 3.4), shared.trimMat);
    cap.position.set(px, py + 8.9, pz);
    const brazierBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.32, 0.65, 7), brazierStandMat);
    brazierBowl.position.set(px, py + 3.6, pz + (px < -60 ? 1.9 : -1.9));
    const brazier = new THREE.Mesh(new THREE.OctahedronGeometry(0.52, 0), soulMat);
    brazier.position.set(px, py + 4.35, pz + (px < -60 ? 1.9 : -1.9));
    group.add(p, cap, brazierBowl, brazier);
  }

  const entryArch = new THREE.Mesh(new THREE.BoxGeometry(14.0, 1.3, 1.8), cryptWallMat);
  entryArch.position.set(-50, getTerrainHeight(-50, 118) + 9.2, 118);
  const entryRune = new THREE.Mesh(
    new THREE.PlaneGeometry(8.2, 8.2),
    new THREE.MeshBasicMaterial({
      map: shared.textures.runeCircleTex,
      color: 0xa855f7,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  );
  entryRune.rotation.x = -Math.PI / 2;
  entryRune.position.set(-50, getTerrainHeight(-50, 122) + 0.08, 122);
  group.add(entryArch, entryRune);

  for (const [sx, sz] of [
    [-42.5, 122.5], [-57.5, 122.5], [-64, 144], [-80, 144],
  ]) {
    const sy = getTerrainHeight(sx, sz);
    const coffin = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.05, 3.2), cryptWallMat);
    coffin.position.set(sx, sy + 0.52, sz);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.24, 3.38), shared.trimMat);
    lid.position.set(sx, sy + 1.12, sz);
    group.add(coffin, lid);
  }

  for (const az of [134, 154]) {
    const arch = new THREE.Mesh(new THREE.BoxGeometry(28.5, 1.2, 1.8), cryptWallMat);
    arch.position.set(-72, getTerrainHeight(-72, az) + 9.4, az);
    group.add(arch);
  }

  const trapMeshes: THREE.Mesh[] = [];
  for (const [tx, tz] of [
    [-72, 138], [-72, 150],
  ]) {
    const trap = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 4.4),
      new THREE.MeshBasicMaterial({
        map: shared.textures.runeCircleTex,
        color: 0xa855f7,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );
    trap.rotation.x = -Math.PI / 2;
    trap.position.set(tx, getTerrainHeight(tx, tz) + 0.08, tz);
    group.add(trap);
    trapMeshes.push(trap);
  }

  // Bone Throne Chamber on stepped elevated dais (-72, 172..186)
  const throneY = getTerrainHeight(-72, 186);
  const throneBack = new THREE.Mesh(new THREE.BoxGeometry(10.5, 8.2, 3.6), shared.wallMat);
  throneBack.position.set(-72, throneY + 4.1, 186);
  const throneRune = new THREE.Mesh(
    new THREE.PlaneGeometry(14.0, 14.0),
    new THREE.MeshBasicMaterial({
      map: shared.textures.runeCircleTex,
      color: 0xc084fc,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    }),
  );
  throneRune.rotation.x = -Math.PI / 2;
  throneRune.position.set(-72, getTerrainHeight(-72, 172) + 0.08, 172);
  const throneCrown = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), soulMat);
  throneCrown.position.set(-72, throneY + 9.2, 186);
  group.add(throneBack, throneRune, throneCrown);

  const boneRelicMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.75 });
  group.add(
    createInstancedBatch(
      createCraggyRockGeometry(117, 0),
      boneRelicMat,
      Array.from({ length: 16 }, (_, i) => {
        const rx = i < 8 ? -42 - (i % 2) * 15 : -62 - (i % 2) * 20;
        const rz = 120 + Math.floor(i / 2) * 6.5;
        return {
          x: rx,
          y: getTerrainHeight(rx, rz) + 0.08,
          z: rz,
          scaleX: 0.32 + (i % 3) * 0.1,
          scaleY: 0.28,
          scaleZ: 0.32 + (i % 2) * 0.1,
          rotY: i * 1.1,
        };
      }),
    ),
  );

  mergeStaticMeshesByMaterial(
    group,
    new Set<THREE.Object3D>([throneRune, throneCrown, entryRune, ...trapMeshes]),
  );

  const update = (elapsed: number) => {
    throneRune.rotation.z = elapsed * 0.25;
    throneCrown.rotation.y = elapsed * 1.3;
    soulMat.emissiveIntensity = 1.65 + Math.sin(elapsed * 2.8) * 0.35;
    for (let i = 0; i < trapMeshes.length; i++) {
      trapMeshes[i].rotation.z = -elapsed * (0.45 + i * 0.15);
    }
  };

  return {
    regionId: 'forgotten_catacombs',
    group,
    update,
    applyShadowSetting: () => {},
    dispose: () => disposeLocalSubtree(group, sharedSet),
  };
}

// ============================================================================
// REGION 6: TIERRAS DEL ABISMO (Volcanic Caldera Ridges, Magma Fissures,
// Obsidian Bridge, Charred Trees, Malakor's Crater)
// ============================================================================
export function buildAbyssalLandsSector(shared: RegionSharedAssets): BuiltRegionSector {
  const group = new THREE.Group();
  group.name = 'Sector_abyssal_lands';
  const sharedSet = makeSharedMatSet(shared);

  const lavaMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xdc2626,
    emissiveIntensity: 1.75,
    roughness: 0.22,
  });
  const spireMat = new THREE.MeshStandardMaterial({
    map: shared.textures.rockMap,
    bumpMap: shared.textures.rockBump,
    bumpScale: 0.34,
    color: 0x2c1c28,
    roughness: 0.68,
    metalness: 0.38,
  });
  addClimbableRocksToRegion('abyssal_lands', group, spireMat);

  // Glowing Lava Fissure Rivers seated inside carved basalt channels
  const lavaL = new THREE.Mesh(new THREE.PlaneGeometry(42, 4.6), lavaMat);
  lavaL.rotation.x = -Math.PI / 2;
  lavaL.position.set(44, -0.22, 145);
  const lavaR = new THREE.Mesh(new THREE.PlaneGeometry(38, 4.6), lavaMat);
  lavaR.rotation.x = -Math.PI / 2;
  lavaR.position.set(108, -0.22, 145);
  const bridgeY = getTerrainHeight(76, 145);
  const lavaBridge = new THREE.Mesh(new THREE.BoxGeometry(15.0, 0.5, 6.8), spireMat);
  lavaBridge.position.set(76, bridgeY + 0.15, 145);
  group.add(lavaL, lavaR, lavaBridge);

  // Stratified Volcanic Basalt Spires (replaces basic cones!)
  const abyssPeakGeo = createMountainRidgeGeometry(131, 1, 1, 1);
  const spireSpecs: [number, number, number, number][] = [
    [54, 136, 7.5, 13.0],
    [96, 136, 7.8, 13.5],
    [64, 158, 6.4, 9.8],
    [92, 158, 6.4, 9.8],
    [78, 186, 14.0, 15.0],
  ];
  group.add(
    createInstancedBatch(
      abyssPeakGeo,
      spireMat,
      spireSpecs.map(([sx, sz, sw, sh], i) => ({
        x: sx,
        y: getTerrainHeight(sx, sz) - 0.6,
        z: sz,
        scaleX: sw,
        scaleY: sh,
        scaleZ: sw,
        rotY: i * 1.1,
      })),
      { castShadow: true },
    ),
  );

  // Dead Charred Abyssal Trees framing the magma fissures
  const charredTransforms: InstancedTransform[] = [
    [48, 128], [104, 130], [56, 166], [102, 162], [64, 124], [90, 126],
  ].map(([tx, tz], i) => ({
    x: tx,
    y: getTerrainHeight(tx, tz) - 0.1,
    z: tz,
    scaleX: 1.05,
    scaleY: 1.15,
    scaleZ: 1.05,
    rotY: i * 1.3,
  }));
  group.add(createInstancedBatch(createDeadGnarledTreeGeometry(), spireMat, charredTransforms));

  // Volcanic Magma Crystal Shards
  const magmaShardTransforms: InstancedTransform[] = [];
  for (let i = 0; i < 14; i++) {
    const mx = 42 + ((i * 19.3) % 72);
    const mz = 124 + ((i * 13.7) % 52);
    if (Math.abs(mx - 76) < 9 && Math.abs(mz - 145) < 8) continue;
    magmaShardTransforms.push({
      x: mx,
      y: getTerrainHeight(mx, mz) + 0.75,
      z: mz,
      scaleX: 0.55,
      scaleY: 1.8 + (i % 3) * 0.45,
      scaleZ: 0.55,
      rotX: 0.2 * ((i % 3) - 1),
      rotY: i * 0.8,
      rotZ: 0.15,
    });
  }
  group.add(createInstancedBatch(new THREE.OctahedronGeometry(0.7, 0), lavaMat, magmaShardTransforms));

  // Malakor's Abyssal Crater Altar (78, 170..186)
  const craterRune = new THREE.Mesh(
    new THREE.PlaneGeometry(15.5, 15.5),
    new THREE.MeshBasicMaterial({
      map: shared.textures.runeCircleTex,
      color: 0xef4444,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    }),
  );
  craterRune.rotation.x = -Math.PI / 2;
  craterRune.position.set(78, getTerrainHeight(78, 170) + 0.08, 170);
  const coreY = getTerrainHeight(78, 186) + 15.2;
  const coreFlame = new THREE.Mesh(new THREE.OctahedronGeometry(1.3, 0), lavaMat);
  coreFlame.position.set(78, coreY, 186);
  group.add(craterRune, coreFlame);

  // Floating Abyssal Embers hovering above Lava River & Crater
  const emberInst = createInstancedBatch(
    new THREE.OctahedronGeometry(0.14, 0),
    lavaMat,
    Array.from({ length: 20 }, (_, i) => {
      const ex = i < 10 ? 48 + (i % 10) * 6.2 : 70 + Math.cos(i * 0.7) * 8.5;
      const ez = i < 10 ? 143 + (i % 3) * 1.8 : 170 + Math.sin(i * 0.7) * 8.5;
      return {
        x: ex,
        y: getTerrainHeight(ex, ez) + 0.9 + (i % 5) * 0.55,
        z: ez,
        scaleX: 0.7 + (i % 3) * 0.3,
        scaleY: 0.7 + (i % 3) * 0.3,
        scaleZ: 0.7 + (i % 3) * 0.3,
        rotX: i,
        rotY: i * 0.5,
      };
    }),
  );
  group.add(emberInst);

  mergeStaticMeshesByMaterial(group, new Set<THREE.Object3D>([craterRune, coreFlame, emberInst]));

  const update = (elapsed: number) => {
    lavaMat.emissiveIntensity = 1.55 + Math.sin(elapsed * 3.1) * 0.32;
    craterRune.rotation.z = -elapsed * 0.28;
    coreFlame.rotation.y = elapsed * 1.4;
    coreFlame.position.y = coreY + Math.sin(elapsed * 2.5) * 0.4;
    emberInst.position.y = Math.sin(elapsed * 1.9) * 0.35;
  };

  return {
    regionId: 'abyssal_lands',
    group,
    update,
    applyShadowSetting: () => {},
    dispose: () => disposeLocalSubtree(group, sharedSet),
  };
}

export function buildRegionSector(regionId: RegionId, shared: RegionSharedAssets): BuiltRegionSector {
  switch (regionId) {
    case 'valdris_city':
      return buildValdrisCitySector(shared);
    case 'whispering_forest':
      return buildWhisperingForestSector(shared);
    case 'iron_mountains':
      return buildIronMountainsSector(shared);
    case 'ashen_desert':
      return buildAshenDesertSector(shared);
    case 'forgotten_catacombs':
      return buildForgottenCatacombsSector(shared);
    case 'abyssal_lands':
      return buildAbyssalLandsSector(shared);
  }
}
