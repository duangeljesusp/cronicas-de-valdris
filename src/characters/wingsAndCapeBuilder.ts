import * as THREE from 'three';
import { WingStyleId } from './characterAppearance';
import { getClothBumpMap, getHammeredMetalMaps } from './characterMaterials';

export interface SculptedWingsRig {
  root: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  setWingStyle: (style: WingStyleId) => void;
  update: (elapsed: number, speedRatio: number) => void;
}

export interface FlowingCapeRig {
  root: THREE.Group;
  setColors: (clothHex: number, trimHex: number) => void;
  update: (elapsed: number, speedRatio: number) => void;
}

function makeFeatherShape(length: number, width: number, jagged = false): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  if (jagged) {
    s.quadraticCurveTo(length * 0.35, width * 0.72, length * 0.65, width * 0.38);
    s.lineTo(length * 0.78, width * 0.52);
    s.lineTo(length, 0.02);
    s.lineTo(length * 0.72, -width * 0.42);
    s.lineTo(length * 0.45, -width * 0.28);
    s.quadraticCurveTo(length * 0.2, -width * 0.48, 0, 0);
  } else {
    s.bezierCurveTo(length * 0.25, width * 0.68, length * 0.74, width * 0.62, length, 0);
    s.bezierCurveTo(length * 0.74, -width * 0.48, length * 0.28, -width * 0.46, 0, 0);
  }
  return s;
}

function makeBatMembraneShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, 0.08);
  s.quadraticCurveTo(0.45, 0.62, 1.15, 0.85);
  s.quadraticCurveTo(1.52, 0.56, 1.62, 0.14);
  // Scalloped bat-wing trailing edge
  s.quadraticCurveTo(1.22, 0.18, 1.05, -0.26);
  s.quadraticCurveTo(0.75, -0.05, 0.58, -0.48);
  s.quadraticCurveTo(0.32, -0.22, 0.08, -0.52);
  s.lineTo(0, 0.08);
  return s;
}

function makeCrystalBladeShape(len: number, w: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(len * 0.26, w * 0.52);
  s.lineTo(len * 0.84, w * 0.32);
  s.lineTo(len, 0);
  s.lineTo(len * 0.84, -w * 0.32);
  s.lineTo(len * 0.26, -w * 0.52);
  s.closePath();
  return s;
}

function buildOneWingHalf(style: WingStyleId, side: -1 | 1): THREE.Group {
  const half = new THREE.Group();
  half.position.set(side * 0.1, 0, 0);
  if (style === 'none') return half;

  const { bumpMap } = getHammeredMetalMaps();

  if (style === 'angelic' || style === 'dark') {
    const isAngelic = style === 'angelic';
    const boneMat = new THREE.MeshStandardMaterial({
      color: isAngelic ? 0xeab308 : 0x4c1d95,
      metalness: 0.86,
      roughness: 0.24,
      bumpMap,
      bumpScale: 0.015,
    });
    const featherPrimary = new THREE.MeshStandardMaterial({
      color: isAngelic ? 0xf8fafc : 0x1b1729,
      emissive: isAngelic ? 0xfde68a : 0x581c87,
      emissiveIntensity: isAngelic ? 0.26 : 0.42,
      roughness: 0.42,
      metalness: 0.12,
    });
    const featherSecondary = new THREE.MeshStandardMaterial({
      color: isAngelic ? 0xfef3c7 : 0x312e4b,
      emissive: isAngelic ? 0xf59e0b : 0x7c3aed,
      emissiveIntensity: isAngelic ? 0.22 : 0.5,
      roughness: 0.48,
      metalness: 0.15,
    });

    // Curved anatomical wing arch strut
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.04, 0),
      new THREE.Vector3(side * 0.45, 0.56, -0.06),
      new THREE.Vector3(side * 0.98, 0.72, -0.14),
      new THREE.Vector3(side * 1.38, 0.44, -0.2),
    ]);
    const arch = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 16, 0.036, 8, false), boneMat);
    arch.castShadow = true;
    half.add(arch);

    // 9 layered overlapping beveled sculpted feathers (2 tiers: upper primaries + inner coverts)
    const primaryConfigs = [
      { len: 1.32, w: 0.22, x: 0.58, y: 0.62, rz: 0.56, z: -0.08 },
      { len: 1.48, w: 0.23, x: 0.68, y: 0.45, rz: 0.34, z: -0.09 },
      { len: 1.38, w: 0.22, x: 0.64, y: 0.25, rz: 0.12, z: -0.1 },
      { len: 1.24, w: 0.2, x: 0.52, y: 0.05, rz: -0.12, z: -0.11 },
      { len: 1.06, w: 0.19, x: 0.42, y: -0.16, rz: -0.34, z: -0.11 },
      { len: 0.88, w: 0.17, x: 0.3, y: -0.35, rz: -0.56, z: -0.1 },
      { len: 0.68, w: 0.15, x: 0.2, y: -0.5, rz: -0.78, z: -0.09 },
    ];
    for (let i = 0; i < primaryConfigs.length; i++) {
      const cfg = primaryConfigs[i];
      const geo = new THREE.ExtrudeGeometry(makeFeatherShape(cfg.len, cfg.w, !isAngelic), {
        depth: 0.024,
        bevelEnabled: true,
        bevelThickness: 0.01,
        bevelSize: 0.008,
        bevelSegments: 2,
      });
      if (side === -1) geo.scale(-1, 1, 1);
      const mesh = new THREE.Mesh(geo, i % 2 === 0 ? featherPrimary : featherSecondary);
      mesh.position.set(side * (cfg.x * 0.48), cfg.y * 0.72, cfg.z);
      mesh.rotation.z = side * cfg.rz;
      mesh.rotation.y = -side * 0.14;
      mesh.castShadow = true;
      half.add(mesh);
    }
  } else if (style === 'demonic') {
    const boneMat = new THREE.MeshStandardMaterial({
      color: 0x1c1722,
      roughness: 0.45,
      metalness: 0.52,
      bumpMap,
      bumpScale: 0.02,
    });
    const membraneMat = new THREE.MeshStandardMaterial({
      color: 0x6f111d,
      emissive: 0x991b1b,
      emissiveIntensity: 0.55,
      roughness: 0.52,
      metalness: 0.12,
      side: THREE.DoubleSide,
    });

    // Sculpted membrane web
    const memGeo = new THREE.ExtrudeGeometry(makeBatMembraneShape(), {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.004,
      bevelSegments: 1,
    });
    if (side === -1) memGeo.scale(-1, 1, 1);
    const membrane = new THREE.Mesh(memGeo, membraneMat);
    membrane.position.set(0, 0.04, -0.08);
    membrane.castShadow = true;
    half.add(membrane);

    // Main horned arm bone + 3 radial finger struts + apex claw
    const mainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.1, -0.04),
      new THREE.Vector3(side * 0.52, 0.62, -0.07),
      new THREE.Vector3(side * 1.16, 0.88, -0.1),
      new THREE.Vector3(side * 1.62, 0.22, -0.1),
    ]);
    half.add(new THREE.Mesh(new THREE.TubeGeometry(mainCurve, 14, 0.042, 7, false), boneMat));

    const fingers: [number, number][] = [
      [1.06, -0.22],
      [0.6, -0.44],
      [0.18, -0.46],
    ];
    for (const [fx, fy] of fingers) {
      const fCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 1.12, 0.84, -0.08),
        new THREE.Vector3(side * ((1.12 + fx) * 0.5), (0.84 + fy) * 0.5, -0.09),
        new THREE.Vector3(side * fx, fy, -0.08),
      ]);
      half.add(new THREE.Mesh(new THREE.TubeGeometry(fCurve, 8, 0.022, 6, false), boneMat));
    }

    // Claw horn at wing elbow apex
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.28, 6), boneMat);
    claw.position.set(side * 1.18, 0.98, -0.06);
    claw.rotation.z = -side * 0.35;
    half.add(claw);
  } else if (style === 'crystalline') {
    const silverMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.92,
      roughness: 0.18,
    });
    const crystalMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      emissive: 0x0284c7,
      emissiveIntensity: 0.72,
      roughness: 0.1,
      metalness: 0.15,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.86,
    });

    const frameCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.04, -0.04),
      new THREE.Vector3(side * 0.44, 0.54, -0.08),
      new THREE.Vector3(side * 1.02, 0.7, -0.14),
    ]);
    half.add(new THREE.Mesh(new THREE.TubeGeometry(frameCurve, 12, 0.032, 6, false), silverMat));

    const shards = [
      { len: 1.38, w: 0.22, x: 0.28, y: 0.42, rz: 0.52 },
      { len: 1.54, w: 0.25, x: 0.34, y: 0.26, rz: 0.24 },
      { len: 1.32, w: 0.22, x: 0.3, y: 0.04, rz: -0.04 },
      { len: 1.04, w: 0.19, x: 0.24, y: -0.18, rz: -0.34 },
      { len: 0.78, w: 0.16, x: 0.16, y: -0.38, rz: -0.62 },
    ];
    for (const sh of shards) {
      const geo = new THREE.ExtrudeGeometry(makeCrystalBladeShape(sh.len, sh.w), {
        depth: 0.036,
        bevelEnabled: true,
        bevelThickness: 0.014,
        bevelSize: 0.01,
        bevelSegments: 1,
      });
      if (side === -1) geo.scale(-1, 1, 1);
      const m = new THREE.Mesh(geo, crystalMat);
      m.position.set(side * sh.x, sh.y, -0.08);
      m.rotation.z = side * sh.rz;
      half.add(m);
    }
  } else if (style === 'elemental') {
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0x78350f,
      metalness: 0.86,
      roughness: 0.28,
    });
    const flameOuter = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.35,
      roughness: 0.2,
    });
    const flameCore = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.65,
      roughness: 0.15,
    });

    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.05, -0.04),
      new THREE.Vector3(side * 0.5, 0.56, -0.08),
      new THREE.Vector3(side * 1.12, 0.74, -0.12),
    ]);
    half.add(new THREE.Mesh(new THREE.TubeGeometry(armCurve, 12, 0.04, 7, false), bronzeMat));

    for (let i = 0; i < 6; i++) {
      const len = 1.48 - i * 0.16;
      const geo = new THREE.ExtrudeGeometry(makeFeatherShape(len, 0.23, true), {
        depth: 0.025,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.006,
        bevelSegments: 2,
      });
      if (side === -1) geo.scale(-1, 1, 1);
      const m = new THREE.Mesh(geo, i % 2 === 0 ? flameOuter : flameCore);
      m.position.set(side * (0.28 + (5 - i) * 0.04), 0.44 - i * 0.16, -0.08);
      m.rotation.z = side * (0.58 - i * 0.24);
      half.add(m);
    }
  } else if (style === 'arcane') {
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xe6b960,
      metalness: 0.92,
      roughness: 0.2,
    });
    const manaMat = new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      emissive: 0x6366f1,
      emissiveIntensity: 1.25,
      roughness: 0.15,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
    });

    // Ornate golden astrolabe ring segments + floating mana feathers
    const arc1 = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.026, 8, 22, Math.PI * 0.85), goldMat);
    arc1.position.set(side * 0.42, 0.22, -0.08);
    arc1.rotation.z = side === 1 ? -0.35 : Math.PI - 0.85;
    half.add(arc1);

    for (let i = 0; i < 6; i++) {
      const geo = new THREE.ExtrudeGeometry(makeCrystalBladeShape(1.36 - i * 0.13, 0.18), {
        depth: 0.02,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.006,
        bevelSegments: 1,
      });
      if (side === -1) geo.scale(-1, 1, 1);
      const blade = new THREE.Mesh(geo, manaMat);
      blade.position.set(side * 0.34, 0.42 - i * 0.15, -0.1);
      blade.rotation.z = side * (0.52 - i * 0.22);
      half.add(blade);
    }
  }

  return half;
}

export function buildSculptedWingsRig(initialStyle: WingStyleId): SculptedWingsRig {
  const root = new THREE.Group();
  root.name = 'SculptedWingsRoot';
  let leftWing = new THREE.Group();
  let rightWing = new THREE.Group();
  root.add(leftWing, rightWing);

  let activeStyle: WingStyleId = 'none';

  const setWingStyle = (style: WingStyleId) => {
    if (style === activeStyle && root.children.length === 2) {
      root.visible = style !== 'none';
      return;
    }
    activeStyle = style;
    root.remove(leftWing, rightWing);
    leftWing = buildOneWingHalf(style, -1);
    rightWing = buildOneWingHalf(style, 1);
    root.add(leftWing, rightWing);
    root.visible = style !== 'none';
  };

  setWingStyle(initialStyle);

  const update = (elapsed: number, speedRatio: number) => {
    if (!root.visible) return;
    const freq = 2.6 + speedRatio * 2.4;
    const amp = 0.18 + speedRatio * 0.16;
    const beat = Math.sin(elapsed * freq) * amp;
    leftWing.rotation.y = 0.34 + beat;
    rightWing.rotation.y = -0.34 - beat;
    leftWing.rotation.z = Math.cos(elapsed * freq) * 0.05;
    rightWing.rotation.z = -Math.cos(elapsed * freq) * 0.05;
  };

  return {
    root,
    get leftWing() {
      return leftWing;
    },
    get rightWing() {
      return rightWing;
    },
    setWingStyle,
    update,
  };
}

/**
 * Multi-segment articulated cape with secondary cloth-wave physics.
 */
export function buildFlowingCapeRig(clothHex: number, trimHex: number): FlowingCapeRig {
  const root = new THREE.Group();
  root.name = 'FlowingCapeRoot';

  const clothMat = new THREE.MeshStandardMaterial({
    color: clothHex,
    roughness: 0.82,
    metalness: 0.06,
    bumpMap: getClothBumpMap(),
    bumpScale: 0.02,
    side: THREE.DoubleSide,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimHex,
    roughness: 0.24,
    metalness: 0.88,
  });

  const makeSegment = (topW: number, botW: number, h: number, withGoldHem: boolean) => {
    const grp = new THREE.Group();
    const shape = new THREE.Shape();
    shape.moveTo(-topW / 2, 0);
    shape.lineTo(topW / 2, 0);
    shape.lineTo(botW / 2, -h);
    shape.lineTo(-botW / 2, -h);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.005,
      bevelSegments: 1,
    });
    const mesh = new THREE.Mesh(geo, clothMat);
    mesh.position.z = -0.011;
    mesh.castShadow = true;
    grp.add(mesh);

    if (withGoldHem) {
      const hem = new THREE.Mesh(new THREE.BoxGeometry(botW + 0.02, 0.065, 0.032), trimMat);
      hem.position.set(0, -h + 0.03, 0);
      grp.add(hem);
    }
    return grp;
  };

  const seg1 = makeSegment(0.56, 0.68, 0.44, false);
  const seg2 = makeSegment(0.68, 0.8, 0.44, false);
  seg2.position.set(0, -0.43, 0);
  const seg3 = makeSegment(0.8, 0.92, 0.44, true);
  seg3.position.set(0, -0.43, 0);

  seg1.add(seg2);
  seg2.add(seg3);
  root.add(seg1);

  return {
    root,
    setColors: (cHex: number, tHex: number) => {
      clothMat.color.setHex(cHex);
      trimMat.color.setHex(tHex);
    },
    update: (elapsed: number, speedRatio: number) => {
      const wind = 0.14 + speedRatio * 0.46;
      seg1.rotation.x = wind + Math.sin(elapsed * 3.4) * 0.04;
      seg2.rotation.x = 0.06 + speedRatio * 0.18 + Math.sin(elapsed * 3.4 - 0.7) * 0.065;
      seg3.rotation.x = 0.05 + speedRatio * 0.16 + Math.sin(elapsed * 3.4 - 1.4) * 0.085;
    },
  };
}
