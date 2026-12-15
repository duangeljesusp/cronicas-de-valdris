import * as THREE from 'three';
import {
  BeardStyleId,
  CharacterAppearance,
  GenderBuild,
  HAIR_COLORS,
  HairStyleId,
  SKIN_TONES,
} from './characterAppearance';
import {
  getEyeballTexture,
  getHumanoidFaceTexture,
  getSkinBumpMap,
} from './characterMaterials';

/**
 * Shared sculpted anatomical humanoid builder (ValdrisHumanoidRig_v2).
 * Uses LatheGeometry, TubeGeometry, and beveled ExtrudeGeometry — zero raw box primitives —
 * to sculpt realistic stylized human proportions, articulated joints, fingers, and expressive 3D faces.
 */
export interface AnatomicalHumanoidSkeleton {
  root: THREE.Group;
  pelvis: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  leftShoulder: THREE.Group;
  leftUpperArm: THREE.Group;
  leftForearm: THREE.Group;
  leftHand: THREE.Group;
  rightShoulder: THREE.Group;
  rightUpperArm: THREE.Group;
  rightForearm: THREE.Group;
  rightHand: THREE.Group;
  leftHip: THREE.Group;
  leftShin: THREE.Group;
  leftFoot: THREE.Group;
  rightHip: THREE.Group;
  rightShin: THREE.Group;
  rightFoot: THREE.Group;
  // Cosmetic attachment slots
  headgearSlot: THREE.Group;
  chestArmorSlot: THREE.Group;
  waistSlot: THREE.Group;
  backSlot: THREE.Group;
  leftShoulderSlot: THREE.Group;
  rightShoulderSlot: THREE.Group;
  leftForearmSlot: THREE.Group;
  rightForearmSlot: THREE.Group;
  leftHandWeaponSlot: THREE.Group;
  rightHandWeaponSlot: THREE.Group;
  leftLegArmorSlot: THREE.Group;
  rightLegArmorSlot: THREE.Group;
  // Materials & live appearance updater
  skinMat: THREE.MeshStandardMaterial;
  faceMat: THREE.MeshStandardMaterial;
  hairMat: THREE.MeshStandardMaterial;
  undersuitMat: THREE.MeshStandardMaterial;
  applyAppearance: (appearance: CharacterAppearance) => void;
}

function makeLatheSegment(
  profile: [number, number][],
  radialSegments = 16,
  scaleX = 1,
  scaleZ = 1,
): THREE.BufferGeometry {
  // Always order bottom-to-top (+Y) so Three.js LatheGeometry triangle normals always face outward
  const ordered = [...profile].sort((a, b) => a[1] - b[1]);
  const pts = ordered.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r), y));
  const geo = new THREE.LatheGeometry(pts, radialSegments);
  if (scaleX !== 1 || scaleZ !== 1) {
    geo.scale(scaleX, 1, scaleZ);
  }
  geo.computeVertexNormals();
  return geo;
}

function createSculptedHand(
  side: -1 | 1,
  skinMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const hand = new THREE.Group();
  // Contoured palm
  const palmGeo = makeLatheSegment(
    [
      [0.032, 0.0],
      [0.046, -0.025],
      [0.048, -0.068],
      [0.04, -0.095],
      [0.015, -0.105],
    ],
    10,
    1.15,
    0.68,
  );
  const palm = new THREE.Mesh(palmGeo, skinMat);
  palm.castShadow = true;
  hand.add(palm);

  // 4 sculpted articulated fingers (natural slightly curled grip)
  const fingerOffsets = [-0.032, -0.011, 0.011, 0.03];
  const fingerLengths = [0.068, 0.078, 0.074, 0.058];
  for (let i = 0; i < 4; i++) {
    const fg = new THREE.Group();
    fg.position.set(fingerOffsets[i] * side, -0.092, 0.008);
    fg.rotation.x = 0.28 + i * 0.05;
    const len = fingerLengths[i];
    const seg1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, len * 0.45, 4, 6), skinMat);
    seg1.position.y = -len * 0.26;
    const seg2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, len * 0.36, 4, 6), skinMat);
    seg2.position.set(0, -len * 0.62, 0.012);
    seg2.rotation.x = 0.36;
    fg.add(seg1, seg2);
    hand.add(fg);
  }

  // Opposable thumb
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.044, 4, 6), skinMat);
  thumb.position.set(-side * 0.046, -0.052, 0.028);
  thumb.rotation.set(0.42, 0, side * 0.58);
  hand.add(thumb);

  return hand;
}

function createSculptedEar(side: -1 | 1, pointed: boolean, mat: THREE.Material): THREE.Mesh {
  const shape = new THREE.Shape();
  if (pointed) {
    shape.moveTo(0, -0.042);
    shape.quadraticCurveTo(0.035, -0.02, 0.052, 0.015);
    shape.lineTo(0.115, 0.068);
    shape.quadraticCurveTo(0.05, 0.058, 0.008, 0.044);
    shape.lineTo(0, -0.042);
  } else {
    shape.moveTo(0, -0.042);
    shape.quadraticCurveTo(0.034, -0.038, 0.042, 0.0);
    shape.quadraticCurveTo(0.044, 0.044, 0.008, 0.046);
    shape.lineTo(0, -0.042);
  }
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 2,
  });
  geo.center();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(side * (pointed ? 0.168 : 0.148), 0.018, -0.012);
  mesh.rotation.y = side === 1 ? -0.35 : Math.PI + 0.35;
  mesh.rotation.z = side * (pointed ? 0.12 : 0.04);
  return mesh;
}

function buildHairMeshGroup(style: HairStyleId, hairMat: THREE.MeshStandardMaterial): THREE.Group {
  const group = new THREE.Group();

  // Base sculpted cranial hair cap tilted cleanly behind the forehead hairline (never clips eyes!)
  const capGeo = new THREE.SphereGeometry(0.155, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56);
  capGeo.scale(0.98, 1.03, 1.04);
  const cap = new THREE.Mesh(capGeo, hairMat);
  cap.position.set(0, 0.06, -0.028);
  cap.rotation.x = -0.34;
  cap.castShadow = true;
  group.add(cap);

  const addStrand = (pts: [number, number, number][], radius: number) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, radius, 7, false), hairMat);
    mesh.castShadow = true;
    group.add(mesh);
  };

  if (style === 'short_swept') {
    // Swept heroic bangs & layered sideburns
    addStrand([[0.04, 0.17, 0.08], [-0.03, 0.145, 0.155], [-0.11, 0.095, 0.13]], 0.032);
    addStrand([[-0.03, 0.18, 0.05], [0.05, 0.155, 0.148], [0.12, 0.105, 0.125]], 0.028);
    addStrand([[0.0, 0.19, 0.02], [0.0, 0.17, -0.11], [0.0, 0.02, -0.17]], 0.048);
    for (const s of [-1, 1]) {
      addStrand([[s * 0.12, 0.12, 0.04], [s * 0.148, 0.04, 0.02], [s * 0.135, -0.05, -0.02]], 0.026);
      addStrand([[s * 0.09, 0.14, -0.08], [s * 0.12, 0.02, -0.14], [s * 0.08, -0.08, -0.155]], 0.032);
    }
  } else if (style === 'spiky_warrior') {
    const spikes: [number, number, number, number, number, number][] = [
      [0, 0.18, 0.06, 0, 0.24, 0.17],
      [-0.08, 0.16, 0.06, -0.15, 0.2, 0.14],
      [0.08, 0.16, 0.06, 0.15, 0.2, 0.14],
      [-0.12, 0.12, -0.04, -0.2, 0.1, -0.14],
      [0.12, 0.12, -0.04, 0.2, 0.1, -0.14],
      [0, 0.18, -0.08, 0, 0.14, -0.24],
    ];
    for (const [x1, y1, z1, x2, y2, z2] of spikes) {
      addStrand([[x1, y1, z1], [(x1 + x2) * 0.5, (y1 + y2) * 0.54, (z1 + z2) * 0.5], [x2, y2, z2]], 0.028);
    }
  } else if (style === 'ponytail') {
    // Front parted bangs
    for (const s of [-1, 1]) {
      addStrand([[0, 0.175, 0.08], [s * 0.09, 0.12, 0.145], [s * 0.14, 0.02, 0.1]], 0.026);
    }
    // High flowing ponytail
    addStrand([[0, 0.12, -0.15], [0, 0.1, -0.25], [0.02, -0.08, -0.3], [0, -0.34, -0.24]], 0.048);
    addStrand([[0, 0.11, -0.16], [-0.04, -0.02, -0.27], [-0.06, -0.26, -0.23]], 0.032);
    addStrand([[0, 0.11, -0.16], [0.04, -0.02, -0.27], [0.06, -0.26, -0.23]], 0.032);
  } else if (style === 'braid') {
    for (const s of [-1, 1]) {
      addStrand([[0, 0.175, 0.07], [s * 0.1, 0.115, 0.14], [s * 0.145, -0.02, 0.08]], 0.026);
    }
    // Sculpted woven braid down the back
    for (let i = 0; i < 8; i++) {
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.042 - i * 0.003, 10, 8), hairMat);
      bead.scale.set(1.15, 0.9, 0.85);
      bead.position.set(Math.sin(i * 1.4) * 0.012, 0.04 - i * 0.062, -0.175 - Math.sin(i * 0.35) * 0.025);
      bead.castShadow = true;
      group.add(bead);
    }
  } else if (style === 'long_flowing' || style === 'wizard_long') {
    const extraLen = style === 'wizard_long' ? -0.44 : -0.38;
    // Soft framing front tresses
    for (const s of [-1, 1]) {
      addStrand(
        [
          [s * 0.03, 0.178, 0.08],
          [s * 0.125, 0.1, 0.125],
          [s * 0.165, -0.06, 0.06],
          [s * 0.16, -0.24, 0.03],
        ],
        0.031,
      );
      addStrand(
        [
          [s * 0.09, 0.14, -0.04],
          [s * 0.155, -0.04, -0.11],
          [s * 0.14, extraLen * 0.72, -0.14],
          [s * 0.11, extraLen, -0.15],
        ],
        0.042,
      );
    }
    // Full flowing back mane
    for (const xOff of [-0.07, 0, 0.07]) {
      addStrand(
        [
          [xOff, 0.15, -0.1],
          [xOff * 1.2, -0.02, -0.18],
          [xOff * 1.25, extraLen * 0.65, -0.19],
          [xOff * 1.1, extraLen, -0.17],
        ],
        0.046,
      );
    }
  }

  return group;
}

function buildBeardMeshGroup(style: BeardStyleId, hairMat: THREE.MeshStandardMaterial): THREE.Group {
  const group = new THREE.Group();
  if (style === 'none' || style === 'stubble') return group;

  // Sculpted natural mustache fitted neatly above the upper lip
  for (const s of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.044, 0.148),
      new THREE.Vector3(s * 0.032, -0.047, 0.142),
      new THREE.Vector3(s * 0.058, -0.062, 0.118),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.01, 6, false), hairMat));
  }

  if (style === 'trimmed') {
    const jawGeo = makeLatheSegment(
      [
        [0.014, -0.162],
        [0.072, -0.142],
        [0.108, -0.095],
        [0.092, -0.068],
      ],
      16,
      0.97,
      0.95,
    );
    const jaw = new THREE.Mesh(jawGeo, hairMat);
    jaw.position.set(0, -0.004, 0.016);
    group.add(jaw);
  } else if (style === 'full_warrior') {
    const beardGeo = makeLatheSegment(
      [
        [0.012, -0.215],
        [0.058, -0.188],
        [0.096, -0.135],
        [0.116, -0.082],
        [0.098, -0.056],
      ],
      16,
      0.98,
      0.94,
    );
    const beard = new THREE.Mesh(beardGeo, hairMat);
    beard.position.set(0, -0.004, 0.026);
    beard.castShadow = true;
    group.add(beard);
  } else if (style === 'wizard_long') {
    const beardGeo = makeLatheSegment(
      [
        [0.01, -0.36],
        [0.046, -0.3],
        [0.08, -0.21],
        [0.104, -0.12],
        [0.112, -0.06],
      ],
      16,
      0.95,
      0.86,
    );
    const beard = new THREE.Mesh(beardGeo, hairMat);
    beard.position.set(0, -0.002, 0.034);
    beard.castShadow = true;
    group.add(beard);
  }

  return group;
}

export function buildAnatomicalHumanoid(
  initialAppearance: CharacterAppearance,
): AnatomicalHumanoidSkeleton {
  const root = new THREE.Group();
  root.name = 'ValdrisHumanoidRoot';

  const skinTone = SKIN_TONES[initialAppearance.skinTone] ?? SKIN_TONES.fair;
  const hairColorDef = HAIR_COLORS[initialAppearance.hairColor] ?? HAIR_COLORS.chestnut;
  const skinBump = getSkinBumpMap();

  const skinMat = new THREE.MeshStandardMaterial({
    color: skinTone.baseNum,
    roughness: 0.74,
    metalness: 0.01,
    bumpMap: skinBump,
    bumpScale: 0.008,
  });

  const faceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: getHumanoidFaceTexture({
      skinTone: initialAppearance.skinTone,
      eyeColorHex: initialAppearance.eyeColorHex,
      scarStyle: initialAppearance.scarStyle,
      beardStyle: initialAppearance.beardStyle,
      ageLook: initialAppearance.ageLook,
      isFemale:
        initialAppearance.genderBuild === 'athletic_female' ||
        initialAppearance.genderBuild === 'slender_female',
    }),
    roughness: 0.72,
    metalness: 0.01,
    bumpMap: skinBump,
    bumpScale: 0.006,
  });

  const hairMat = new THREE.MeshStandardMaterial({
    color: hairColorDef.hex,
    roughness: 0.56,
    metalness: 0.08,
  });

  const undersuitMat = new THREE.MeshStandardMaterial({
    color: 0x202634,
    roughness: 0.78,
    metalness: 0.1,
  });

  // === HIERARCHICAL SKELETON ===
  const pelvis = new THREE.Group();
  pelvis.name = 'Pelvis';
  pelvis.position.set(0, 0.96, 0);
  root.add(pelvis);

  // Sculpted anatomical hips / pelvis
  const pelvisMesh = new THREE.Mesh(
    makeLatheSegment(
      [
        [0.145, -0.1],
        [0.195, -0.02],
        [0.185, 0.07],
        [0.16, 0.12],
      ],
      16,
      1.18,
      0.78,
    ),
    undersuitMat,
  );
  pelvisMesh.castShadow = true;
  pelvis.add(pelvisMesh);

  const waistSlot = new THREE.Group();
  waistSlot.name = 'WaistSlot';
  pelvis.add(waistSlot);

  const spine = new THREE.Group();
  spine.name = 'Spine';
  spine.position.set(0, 0.1, 0);
  pelvis.add(spine);

  // Sculpted abdomen / waist taper
  const abdomenMesh = new THREE.Mesh(
    makeLatheSegment(
      [
        [0.155, 0.0],
        [0.15, 0.1],
        [0.17, 0.22],
      ],
      16,
      1.14,
      0.74,
    ),
    undersuitMat,
  );
  abdomenMesh.castShadow = true;
  spine.add(abdomenMesh);

  const chest = new THREE.Group();
  chest.name = 'Chest';
  chest.position.set(0, 0.2, 0);
  spine.add(chest);

  // Sculpted anatomical ribcage / pectoral torso
  const torsoMesh = new THREE.Mesh(
    makeLatheSegment(
      [
        [0.168, 0.0],
        [0.215, 0.14],
        [0.238, 0.29],
        [0.22, 0.39],
        [0.12, 0.44],
      ],
      18,
      1.16,
      0.78,
    ),
    undersuitMat,
  );
  torsoMesh.castShadow = true;
  chest.add(torsoMesh);

  const chestArmorSlot = new THREE.Group();
  chestArmorSlot.name = 'ChestArmorSlot';
  chest.add(chestArmorSlot);

  const backSlot = new THREE.Group();
  backSlot.name = 'BackSlot';
  backSlot.position.set(0, 0.34, -0.17);
  chest.add(backSlot);

  // === NECK & SCULPTED 3D HEAD ===
  const neck = new THREE.Group();
  neck.name = 'Neck';
  neck.position.set(0, 0.43, 0.01);
  chest.add(neck);

  const neckMesh = new THREE.Mesh(
    makeLatheSegment(
      [
        [0.102, -0.03],
        [0.082, 0.03],
        [0.076, 0.095],
        [0.082, 0.135],
      ],
      14,
      0.98,
      1.04,
    ),
    skinMat,
  );
  neckMesh.castShadow = true;
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.name = 'Head';
  head.position.set(0, 0.222, 0.015);
  neck.add(head);

  // Sculpted anatomical cranium + tapered jawline + chin (UV rotated so face center faces +Z)
  const headGeo = makeLatheSegment(
    [
      [0.012, -0.158], // chin tip
      [0.075, -0.138], // jawline lower
      [0.118, -0.088], // cheeks / jaw angle
      [0.142, -0.02],  // cheekbones
      [0.148, 0.052],  // temples / brow
      [0.146, 0.118],  // forehead
      [0.115, 0.168],  // upper cranium
      [0.055, 0.194],  // crown
      [0.004, 0.202],
    ],
    28,
    0.96,
    1.07,
  );
  // Rotate LatheGeometry around Y so UV u=0.5 aligns directly with +Z (front of face!)
  headGeo.rotateY(-Math.PI / 2);
  const headMesh = new THREE.Mesh(headGeo, faceMat);
  headMesh.castShadow = true;
  head.add(headMesh);

  // Sculpted 3D Nose (bridge + tip + alae)
  const noseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.036, 0.146),
    new THREE.Vector3(0, 0.008, 0.164),
    new THREE.Vector3(0, -0.018, 0.172),
    new THREE.Vector3(0, -0.028, 0.156),
  ]);
  const noseMesh = new THREE.Mesh(new THREE.TubeGeometry(noseCurve, 8, 0.0155, 7, false), skinMat);
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), skinMat);
  noseTip.position.set(0, -0.02, 0.166);
  noseTip.scale.set(1.15, 0.85, 0.9);
  head.add(noseMesh, noseTip);

  // Sculpted 3D Lips (upper bow + lower fuller lip)
  const lipMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(skinTone.lipHex),
    roughness: 0.45,
    metalness: 0.04,
  });
  const upperLipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.036, -0.068, 0.136),
    new THREE.Vector3(-0.012, -0.061, 0.15),
    new THREE.Vector3(0, -0.064, 0.151),
    new THREE.Vector3(0.012, -0.061, 0.15),
    new THREE.Vector3(0.036, -0.068, 0.136),
  ]);
  const lowerLipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.032, -0.072, 0.136),
    new THREE.Vector3(0, -0.079, 0.151),
    new THREE.Vector3(0.032, -0.072, 0.136),
  ]);
  const upperLip = new THREE.Mesh(new THREE.TubeGeometry(upperLipCurve, 10, 0.008, 6, false), lipMat);
  const lowerLip = new THREE.Mesh(new THREE.TubeGeometry(lowerLipCurve, 10, 0.0095, 6, false), lipMat);
  head.add(upperLip, lowerLip);

  // Realistic 3D Recessed Eyeballs with layered Iris Texture + Eyelids + 3D Eyebrows
  const eyeballMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: getEyeballTexture(initialAppearance.eyeColorHex),
    roughness: 0.08,
    metalness: 0.02,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });
  const leftEyeGroup = new THREE.Group();
  const rightEyeGroup = new THREE.Group();
  for (const [side, eyeGrp] of [
    [-1, leftEyeGroup],
    [1, rightEyeGroup],
  ] as const) {
    eyeGrp.position.set(side * 0.05, 0.026, 0.128);
    // Plane/hemisphere iris facing directly forward (+Z) over spherical cornea
    const eyeSphere = new THREE.Mesh(new THREE.SphereGeometry(0.024, 14, 12), eyeballMat);
    // Rotate sphere UV so center of eye texture (u=0.5, v=0.5) faces +Z
    eyeSphere.rotation.y = -Math.PI / 2;
    eyeSphere.scale.set(1.04, 0.92, 0.92);

    // Sculpted upper eyelid arch
    const lidCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.026, -0.002, 0.015),
      new THREE.Vector3(0, 0.016, 0.022),
      new THREE.Vector3(0.026, -0.002, 0.015),
    ]);
    const upperLid = new THREE.Mesh(new THREE.TubeGeometry(lidCurve, 8, 0.0055, 6, false), skinMat);

    // Sculpted 3D eyebrow
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-side * 0.028, 0.032, 0.02),
      new THREE.Vector3(0, 0.04, 0.024),
      new THREE.Vector3(side * 0.032, 0.031, 0.014),
    ]);
    const browMesh = new THREE.Mesh(new THREE.TubeGeometry(browCurve, 8, 0.007, 6, false), hairMat);

    eyeGrp.add(eyeSphere, upperLid, browMesh);
    head.add(eyeGrp);
  }

  // Dynamic facial containers (ears, hair, beard, headgear)
  const earsContainer = new THREE.Group();
  const hairContainer = new THREE.Group();
  const beardContainer = new THREE.Group();
  const headgearSlot = new THREE.Group();
  headgearSlot.name = 'HeadgearSlot';
  head.add(earsContainer, hairContainer, beardContainer, headgearSlot);

  // === ARTICULATED ARMS (Clavicle -> UpperArm -> Forearm -> Sculpted Hand with Fingers) ===
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.name = side === -1 ? 'LeftShoulder' : 'RightShoulder';
    shoulder.position.set(side * 0.25, 0.36, 0);
    chest.add(shoulder);

    const shoulderSlot = new THREE.Group();
    shoulder.add(shoulderSlot);

    const upperArm = new THREE.Group();
    upperArm.name = side === -1 ? 'LeftUpperArm' : 'RightUpperArm';
    shoulder.add(upperArm);

    // Sculpted deltoid + bicep/tricep
    const upperMesh = new THREE.Mesh(
      makeLatheSegment(
        [
          [0.068, 0.04],
          [0.076, -0.04],
          [0.068, -0.16],
          [0.056, -0.29],
        ],
        12,
        1.0,
        1.04,
      ),
      undersuitMat,
    );
    upperMesh.castShadow = true;
    upperArm.add(upperMesh);

    const forearm = new THREE.Group();
    forearm.name = side === -1 ? 'LeftForearm' : 'RightForearm';
    forearm.position.set(0, -0.29, 0);
    upperArm.add(forearm);

    const forearmMesh = new THREE.Mesh(
      makeLatheSegment(
        [
          [0.058, 0.01],
          [0.062, -0.07],
          [0.046, -0.22],
          [0.036, -0.28],
        ],
        12,
        0.96,
        1.02,
      ),
      skinMat,
    );
    forearmMesh.castShadow = true;
    forearm.add(forearmMesh);

    const forearmSlot = new THREE.Group();
    forearm.add(forearmSlot);

    const hand = createSculptedHand(side, skinMat);
    hand.name = side === -1 ? 'LeftHand' : 'RightHand';
    hand.position.set(0, -0.28, 0);
    forearm.add(hand);

    const weaponSlot = new THREE.Group();
    weaponSlot.name = side === -1 ? 'LeftWeaponSlot' : 'RightWeaponSlot';
    weaponSlot.position.set(0, -0.055, 0.04);
    hand.add(weaponSlot);

    return { shoulder, shoulderSlot, upperArm, forearm, forearmSlot, hand, weaponSlot };
  };

  const leftArmSet = buildArm(-1);
  const rightArmSet = buildArm(1);

  // === ARTICULATED LEGS (Hip -> Sculpted Thigh -> Knee -> Sculpted Calf -> Boot/Foot) ===
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.name = side === -1 ? 'LeftHip' : 'RightHip';
    hip.position.set(side * 0.125, -0.04, 0);
    pelvis.add(hip);

    const thighMesh = new THREE.Mesh(
      makeLatheSegment(
        [
          [0.102, 0.02],
          [0.098, -0.14],
          [0.082, -0.32],
          [0.068, -0.44],
        ],
        14,
        1.0,
        1.06,
      ),
      undersuitMat,
    );
    thighMesh.castShadow = true;
    hip.add(thighMesh);

    const shin = new THREE.Group();
    shin.name = side === -1 ? 'LeftShin' : 'RightShin';
    shin.position.set(0, -0.44, 0);
    hip.add(shin);

    const calfMesh = new THREE.Mesh(
      makeLatheSegment(
        [
          [0.068, 0.02],
          [0.078, -0.12],
          [0.058, -0.3],
          [0.048, -0.41],
        ],
        12,
        0.96,
        1.05,
      ),
      undersuitMat,
    );
    calfMesh.castShadow = true;
    shin.add(calfMesh);

    const legArmorSlot = new THREE.Group();
    shin.add(legArmorSlot);

    const foot = new THREE.Group();
    foot.name = side === -1 ? 'LeftFoot' : 'RightFoot';
    foot.position.set(0, -0.42, 0);
    shin.add(foot);

    // Sculpted anatomical boot/foot profile
    const footShape = new THREE.Shape();
    footShape.moveTo(-0.056, -0.08);
    footShape.lineTo(0.056, -0.08);
    footShape.quadraticCurveTo(0.068, 0.04, 0.052, 0.165);
    footShape.quadraticCurveTo(0, 0.195, -0.052, 0.165);
    footShape.quadraticCurveTo(-0.068, 0.04, -0.056, -0.08);
    const footGeo = new THREE.ExtrudeGeometry(footShape, {
      depth: 0.072,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    footGeo.rotateX(Math.PI / 2);
    const footMesh = new THREE.Mesh(footGeo, undersuitMat);
    footMesh.position.set(0, 0.022, 0.025);
    footMesh.castShadow = true;
    foot.add(footMesh);

    return { hip, shin, legArmorSlot, foot };
  };

  const leftLegSet = buildLeg(-1);
  const rightLegSet = buildLeg(1);

  const applyBuildProportions = (build: GenderBuild) => {
    if (build === 'robust_male') {
      chest.scale.set(1.16, 1.04, 1.14);
      pelvis.scale.set(1.06, 1.0, 1.06);
      head.scale.set(0.94, 0.98, 0.96);
      leftArmSet.shoulder.position.x = -0.275;
      rightArmSet.shoulder.position.x = 0.275;
      leftArmSet.upperArm.scale.set(1.14, 1.0, 1.14);
      rightArmSet.upperArm.scale.set(1.14, 1.0, 1.14);
      leftLegSet.hip.scale.set(1.08, 1.0, 1.08);
      rightLegSet.hip.scale.set(1.08, 1.0, 1.08);
    } else if (build === 'athletic_female') {
      chest.scale.set(0.9, 0.98, 0.92);
      pelvis.scale.set(1.02, 1.0, 0.96);
      head.scale.set(0.96, 0.98, 0.96);
      leftArmSet.shoulder.position.x = -0.22;
      rightArmSet.shoulder.position.x = 0.22;
      leftArmSet.upperArm.scale.set(0.88, 0.98, 0.88);
      rightArmSet.upperArm.scale.set(0.88, 0.98, 0.88);
      leftLegSet.hip.scale.set(0.94, 1.0, 0.94);
      rightLegSet.hip.scale.set(0.94, 1.0, 0.94);
    } else if (build === 'slender_female') {
      chest.scale.set(0.84, 1.02, 0.86);
      pelvis.scale.set(0.96, 1.0, 0.92);
      head.scale.set(0.95, 0.99, 0.95);
      leftArmSet.shoulder.position.x = -0.205;
      rightArmSet.shoulder.position.x = 0.205;
      leftArmSet.upperArm.scale.set(0.82, 1.0, 0.82);
      rightArmSet.upperArm.scale.set(0.82, 1.0, 0.82);
      leftLegSet.hip.scale.set(0.88, 1.02, 0.88);
      rightLegSet.hip.scale.set(0.88, 1.02, 0.88);
    } else {
      // athletic_male
      chest.scale.set(1.04, 1.0, 1.02);
      pelvis.scale.set(1.0, 1.0, 1.0);
      head.scale.set(0.98, 1.0, 0.98);
      leftArmSet.shoulder.position.x = -0.252;
      rightArmSet.shoulder.position.x = 0.252;
      leftArmSet.upperArm.scale.set(1.02, 1.0, 1.02);
      rightArmSet.upperArm.scale.set(1.02, 1.0, 1.02);
      leftLegSet.hip.scale.set(1.0, 1.0, 1.0);
      rightLegSet.hip.scale.set(1.0, 1.0, 1.0);
    }
  };

  const clearGroup = (g: THREE.Group) => {
    while (g.children.length > 0) {
      g.remove(g.children[0]);
    }
  };

  const applyAppearance = (appearance: CharacterAppearance) => {
    const tone = SKIN_TONES[appearance.skinTone] ?? SKIN_TONES.fair;
    const hColor = HAIR_COLORS[appearance.hairColor] ?? HAIR_COLORS.chestnut;
    const isFemale =
      appearance.genderBuild === 'athletic_female' ||
      appearance.genderBuild === 'slender_female';

    skinMat.color.setHex(tone.baseNum);
    lipMat.color.set(tone.lipHex);
    hairMat.color.setHex(hColor.hex);

    faceMat.map = getHumanoidFaceTexture({
      skinTone: appearance.skinTone,
      eyeColorHex: appearance.eyeColorHex,
      scarStyle: appearance.scarStyle,
      beardStyle: isFemale ? 'none' : appearance.beardStyle,
      ageLook: appearance.ageLook,
      isFemale,
    });
    faceMat.needsUpdate = true;

    eyeballMat.map = getEyeballTexture(appearance.eyeColorHex);
    eyeballMat.needsUpdate = true;

    applyBuildProportions(appearance.genderBuild);

    // Rebuild ears (human or elven pointed)
    clearGroup(earsContainer);
    earsContainer.add(
      createSculptedEar(-1, appearance.pointedEars, skinMat),
      createSculptedEar(1, appearance.pointedEars, skinMat),
    );

    // Rebuild hair geometry
    clearGroup(hairContainer);
    hairContainer.add(buildHairMeshGroup(appearance.hairStyle, hairMat));

    // Rebuild beard geometry (suppressed on female builds unless explicitly chosen? Keep clean for female builds)
    clearGroup(beardContainer);
    if (!isFemale && appearance.beardStyle !== 'none') {
      beardContainer.add(buildBeardMeshGroup(appearance.beardStyle, hairMat));
    }
  };

  applyAppearance(initialAppearance);

  return {
    root,
    pelvis,
    spine,
    chest,
    neck,
    head,
    leftShoulder: leftArmSet.shoulder,
    leftUpperArm: leftArmSet.upperArm,
    leftForearm: leftArmSet.forearm,
    leftHand: leftArmSet.hand,
    rightShoulder: rightArmSet.shoulder,
    rightUpperArm: rightArmSet.upperArm,
    rightForearm: rightArmSet.forearm,
    rightHand: rightArmSet.hand,
    leftHip: leftLegSet.hip,
    leftShin: leftLegSet.shin,
    leftFoot: leftLegSet.foot,
    rightHip: rightLegSet.hip,
    rightShin: rightLegSet.shin,
    rightFoot: rightLegSet.foot,
    headgearSlot,
    chestArmorSlot,
    waistSlot,
    backSlot,
    leftShoulderSlot: leftArmSet.shoulderSlot,
    rightShoulderSlot: rightArmSet.shoulderSlot,
    leftForearmSlot: leftArmSet.forearmSlot,
    rightForearmSlot: rightArmSet.forearmSlot,
    leftHandWeaponSlot: leftArmSet.weaponSlot,
    rightHandWeaponSlot: rightArmSet.weaponSlot,
    leftLegArmorSlot: leftLegSet.legArmorSlot,
    rightLegArmorSlot: rightLegSet.legArmorSlot,
    skinMat,
    faceMat,
    hairMat,
    undersuitMat,
    applyAppearance,
  };
}
