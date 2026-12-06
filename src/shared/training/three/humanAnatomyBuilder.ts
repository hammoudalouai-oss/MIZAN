import * as THREE from 'three';
import {
  ALL_MUSCLE_IDS,
  MUSCLE_META_MAP,
  type MuscleId,
} from '../trainingScience';
import {
  createAnatomyTextures,
  createContouredMuscleBell,
  createCurvedMuscleCap,
  createLoftedSegment,
} from './anatomySculptUtils';

export type AnatomyLayerMode = 'skin' | 'superficial' | 'deep';

export interface HumanRigJoints {
  root: THREE.Group;
  pelvis: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  shoulderL: THREE.Group;
  shoulderR: THREE.Group;
  upperArmL: THREE.Group;
  upperArmR: THREE.Group;
  forearmL: THREE.Group;
  forearmR: THREE.Group;
  handL: THREE.Group;
  handR: THREE.Group;
  hipL: THREE.Group;
  hipR: THREE.Group;
  thighL: THREE.Group;
  thighR: THREE.Group;
  shinL: THREE.Group;
  shinR: THREE.Group;
  footL: THREE.Group;
  footR: THREE.Group;
}

export interface AnatomySceneHandle {
  root: THREE.Group;
  joints: HumanRigJoints;
  muscleMeshes: Map<MuscleId, THREE.Mesh[]>;
  skinMeshes: THREE.Mesh[];
  superficialMeshes: THREE.Mesh[];
  deepMeshes: THREE.Mesh[];
  clipAnimations: THREE.AnimationClip[];
  mixer: THREE.AnimationMixer | null;
  isExternalGlb: boolean;
  setLayerMode: (mode: AnatomyLayerMode) => void;
  dispose: () => void;
}

const DEEP_MUSCLES = new Set<MuscleId>([
  'rhomboids',
  'erector_spinae',
  'rotator_cuff',
  'brachialis',
  'gluteus_medius',
  'soleus',
  'transverse_abdominis',
  'hip_flexors',
]);

function makeBaseMuscleMat(
  fiberBumpMap: THREE.Texture | null
): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#1E2532'),
    emissive: new THREE.Color('#000000'),
    emissiveIntensity: 0,
    roughness: 0.56,
    metalness: 0.05,
    clearcoat: 0.06,
    clearcoatRoughness: 0.65,
    bumpMap: fiberBumpMap,
    bumpScale: fiberBumpMap ? 0.0038 : 0,
    transparent: false,
    opacity: 1,
  });
}

function makeSkinMat(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#64748B'),
    roughness: 0.42,
    metalness: 0.04,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: THREE.FrontSide,
  });
}

function makeBoneFrameMat(
  roughnessMap: THREE.Texture | null
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color('#161B24'),
    roughness: 0.76,
    metalness: 0.08,
    roughnessMap,
  });
}

function createSculptedHeadGeometry(): THREE.BufferGeometry {
  return createLoftedSegment(
    [
      { y: -0.056, rx: 0.036, rz: 0.042, cz: 0.016, frontFlat: 0.25 },
      { y: -0.038, rx: 0.055, rz: 0.062, cz: 0.014, frontFlat: 0.3 },
      { y: -0.01, rx: 0.066, rz: 0.076, cz: 0.008, frontFlat: 0.2 },
      { y: 0.024, rx: 0.071, rz: 0.084, cz: 0.006, frontFlat: 0.14 },
      { y: 0.062, rx: 0.072, rz: 0.086, cz: 0.0, frontFlat: 0.1 },
      { y: 0.095, rx: 0.06, rz: 0.073, cz: -0.006 },
      { y: 0.118, rx: 0.034, rz: 0.042, cz: -0.008 },
    ],
    22,
    true
  );
}

function createSculptedHandGeometry(): THREE.BufferGeometry {
  return createLoftedSegment(
    [
      { y: -0.105, rx: 0.014, rz: 0.008, cz: 0.004, frontFlat: 0.35, backFlat: 0.35 },
      { y: -0.072, rx: 0.025, rz: 0.012, cz: 0.004, frontFlat: 0.3, backFlat: 0.3 },
      { y: -0.035, rx: 0.03, rz: 0.016, cz: 0.004, frontFlat: 0.25, backFlat: 0.25 },
      { y: 0.0, rx: 0.023, rz: 0.017, cz: 0.0 },
    ],
    14,
    true
  );
}

function createSculptedFootGeometry(): THREE.BufferGeometry {
  // Grounded athletic foot silhouette aligned along +Z
  const geo = createLoftedSegment(
    [
      { y: -0.026, rx: 0.034, rz: 0.082, cz: 0.036, frontFlat: 0.2, backFlat: 0.2 },
      { y: -0.014, rx: 0.038, rz: 0.092, cz: 0.038 },
      { y: 0.0, rx: 0.034, rz: 0.072, cz: 0.026 },
      { y: 0.016, rx: 0.03, rz: 0.044, cz: 0.008 },
    ],
    16,
    true
  );
  return geo;
}

export function buildProceduralHumanAnatomy(): AnatomySceneHandle {
  const root = new THREE.Group();
  root.name = 'human_anatomy_root';

  const textures = createAnatomyTextures();

  const muscleMeshes = new Map<MuscleId, THREE.Mesh[]>();
  for (const m of ALL_MUSCLE_IDS) {
    muscleMeshes.set(m, []);
  }
  const skinMeshes: THREE.Mesh[] = [];
  const superficialMeshes: THREE.Mesh[] = [];
  const deepMeshes: THREE.Mesh[] = [];
  const boneFrameMat = makeBoneFrameMat(textures.obsidianRoughnessMap);

  const registerCore = (
    parent: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    pos: [number, number, number],
    rot: [number, number, number] = [0, 0, 0],
    name = 'mannequin_core'
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, boneFrameMat);
    mesh.name = name;
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const registerMuscle = (
    parent: THREE.Object3D,
    muscleId: MuscleId,
    geometry: THREE.BufferGeometry,
    pos: [number, number, number],
    rot: [number, number, number] = [0, 0, 0],
    suffix = ''
  ): THREE.Mesh => {
    const mat = makeBaseMuscleMat(textures.fiberBumpMap);
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.name = suffix ? `muscle__${muscleId}__${suffix}` : `muscle__${muscleId}`;
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = {
      muscleId,
      layer: DEEP_MUSCLES.has(muscleId) ? 'deep' : 'superficial',
      meta: MUSCLE_META_MAP[muscleId],
    };
    parent.add(mesh);
    muscleMeshes.get(muscleId)?.push(mesh);
    if (DEEP_MUSCLES.has(muscleId)) {
      deepMeshes.push(mesh);
    } else {
      superficialMeshes.push(mesh);
    }
    return mesh;
  };

  const registerSkin = (
    parent: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    pos: [number, number, number],
    rot: [number, number, number] = [0, 0, 0],
    name = 'skin_shell'
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, makeSkinMat());
    mesh.name = name;
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    mesh.userData = { layer: 'skin' };
    parent.add(mesh);
    skinMeshes.push(mesh);
    return mesh;
  };

  // ======================== Joint Hierarchy ========================
  // Preserves exact joint pivots used by movementTemplates.ts
  const pelvis = new THREE.Group();
  pelvis.name = 'Hips';
  pelvis.position.set(0, 0.9, 0);
  root.add(pelvis);

  const spine = new THREE.Group();
  spine.name = 'Spine';
  spine.position.set(0, 0.08, 0);
  pelvis.add(spine);

  const chest = new THREE.Group();
  chest.name = 'Chest';
  chest.position.set(0, 0.24, 0);
  spine.add(chest);

  const neck = new THREE.Group();
  neck.name = 'Neck';
  neck.position.set(0, 0.23, 0);
  chest.add(neck);

  const head = new THREE.Group();
  head.name = 'Head';
  head.position.set(0, 0.14, 0);
  neck.add(head);

  const shoulderL = new THREE.Group();
  shoulderL.name = 'LeftShoulder';
  shoulderL.position.set(0.19, 0.16, 0);
  chest.add(shoulderL);

  const shoulderR = new THREE.Group();
  shoulderR.name = 'RightShoulder';
  shoulderR.position.set(-0.19, 0.16, 0);
  chest.add(shoulderR);

  const upperArmL = new THREE.Group();
  upperArmL.name = 'LeftUpperArm';
  upperArmL.position.set(0.03, -0.02, 0);
  shoulderL.add(upperArmL);

  const upperArmR = new THREE.Group();
  upperArmR.name = 'RightUpperArm';
  upperArmR.position.set(-0.03, -0.02, 0);
  shoulderR.add(upperArmR);

  const forearmL = new THREE.Group();
  forearmL.name = 'LeftForearm';
  forearmL.position.set(0, -0.28, 0);
  upperArmL.add(forearmL);

  const forearmR = new THREE.Group();
  forearmR.name = 'RightForearm';
  forearmR.position.set(0, -0.28, 0);
  upperArmR.add(forearmR);

  const handL = new THREE.Group();
  handL.name = 'LeftHand';
  handL.position.set(0, -0.25, 0);
  forearmL.add(handL);

  const handR = new THREE.Group();
  handR.name = 'RightHand';
  handR.position.set(0, -0.25, 0);
  forearmR.add(handR);

  const hipL = new THREE.Group();
  hipL.name = 'LeftUpLeg';
  hipL.position.set(0.105, -0.04, 0);
  pelvis.add(hipL);

  const hipR = new THREE.Group();
  hipR.name = 'RightUpLeg';
  hipR.position.set(-0.105, -0.04, 0);
  pelvis.add(hipR);

  const thighL = new THREE.Group();
  thighL.name = 'LeftThigh';
  thighL.position.set(0, 0, 0);
  hipL.add(thighL);

  const thighR = new THREE.Group();
  thighR.name = 'RightThigh';
  thighR.position.set(0, 0, 0);
  hipR.add(thighR);

  const shinL = new THREE.Group();
  shinL.name = 'LeftLeg';
  shinL.position.set(0, -0.42, 0);
  thighL.add(shinL);

  const shinR = new THREE.Group();
  shinR.name = 'RightLeg';
  shinR.position.set(0, -0.42, 0);
  thighR.add(shinR);

  const footL = new THREE.Group();
  footL.name = 'LeftFoot';
  footL.position.set(0, -0.41, 0);
  shinL.add(footL);

  const footR = new THREE.Group();
  footR.name = 'RightFoot';
  footR.position.set(0, -0.41, 0);
  shinR.add(footR);

  // ======================== Continuous Matte Obsidian Athlete Core ========================
  // Every segment and joint has an anatomical obsidian chassis so limbs NEVER float.

  // 1. Pelvis Saddle Core
  registerCore(
    pelvis,
    createLoftedSegment(
      [
        { y: -0.095, rx: 0.092, rz: 0.068, cz: -0.005 },
        { y: -0.04, rx: 0.146, rz: 0.092, cz: -0.004, frontFlat: 0.2 },
        { y: 0.03, rx: 0.15, rz: 0.094, cz: 0.0, frontFlat: 0.25 },
        { y: 0.095, rx: 0.132, rz: 0.086, cz: 0.004, frontFlat: 0.2 },
      ],
      22,
      true
    ),
    [0, 0, 0],
    [0, 0, 0],
    'core_pelvis'
  );

  // 2. Lumbar / Waist Bridge Core
  registerCore(
    spine,
    createLoftedSegment(
      [
        { y: -0.05, rx: 0.132, rz: 0.086, cz: 0.004, frontFlat: 0.22 },
        { y: 0.04, rx: 0.128, rz: 0.084, cz: 0.008, frontFlat: 0.28, backFlat: 0.18 },
        { y: 0.15, rx: 0.136, rz: 0.089, cz: 0.008, frontFlat: 0.3, backFlat: 0.2 },
        { y: 0.255, rx: 0.15, rz: 0.096, cz: 0.005, frontFlat: 0.24 },
      ],
      22,
      true
    ),
    [0, 0, 0],
    [0, 0, 0],
    'core_spine'
  );

  // 3. Athletic Ribcage & Clavicle Yoke Core
  registerCore(
    chest,
    createLoftedSegment(
      [
        { y: -0.05, rx: 0.146, rz: 0.094, cz: 0.004, frontFlat: 0.24 },
        { y: 0.04, rx: 0.168, rz: 0.104, cz: 0.006, frontFlat: 0.28, midlineCrease: 0.08 },
        { y: 0.13, rx: 0.186, rz: 0.108, cz: 0.005, frontFlat: 0.3, midlineCrease: 0.1 },
        { y: 0.19, rx: 0.174, rz: 0.09, cz: -0.002, frontFlat: 0.25 },
        { y: 0.235, rx: 0.086, rz: 0.066, cz: -0.008 },
      ],
      24,
      true
    ),
    [0, 0, 0],
    [0, 0, 0],
    'core_chest'
  );

  // 4. Neck & Sculpted Jaw/Cranium Head
  registerCore(
    neck,
    createLoftedSegment(
      [
        { y: -0.025, rx: 0.07, rz: 0.062, cz: -0.006 },
        { y: 0.045, rx: 0.053, rz: 0.052, cz: -0.002 },
        { y: 0.125, rx: 0.048, rz: 0.048, cz: 0.004 },
        { y: 0.165, rx: 0.044, rz: 0.045, cz: 0.006 },
      ],
      18,
      true
    ),
    [0, 0, 0],
    [0, 0, 0],
    'core_neck'
  );
  registerCore(head, createSculptedHeadGeometry(), [0, 0, 0], [0, 0, 0], 'core_head');

  // Subtle facial brow/nose & ear planes so head reads unmistakably human
  const noseBridge = createContouredMuscleBell({
    length: 0.036,
    width: 0.009,
    depth: 0.011,
    peakShift: -0.25,
    endTaper: 0.35,
    radialSegments: 10,
  });
  registerCore(head, noseBridge, [0, 0.012, 0.076], [0.16, 0, 0], 'core_nose_bridge');

  // 5. Continuous Arm & Leg Limb Cores + Spherical Joint Bridges
  const jointGeoShoulder = new THREE.SphereGeometry(0.052, 16, 12);
  const jointGeoElbow = new THREE.SphereGeometry(0.037, 14, 12);
  const jointGeoWrist = new THREE.SphereGeometry(0.022, 12, 10);
  const jointGeoHip = new THREE.SphereGeometry(0.066, 16, 12);
  const jointGeoKnee = new THREE.SphereGeometry(0.049, 16, 12);
  const jointGeoAnkle = new THREE.SphereGeometry(0.033, 14, 10);

  const upperArmCoreGeo = createLoftedSegment(
    [
      { y: -0.285, rx: 0.035, rz: 0.034 },
      { y: -0.21, rx: 0.039, rz: 0.038 },
      { y: -0.13, rx: 0.044, rz: 0.043 },
      { y: -0.05, rx: 0.048, rz: 0.047 },
      { y: 0.01, rx: 0.046, rz: 0.045 },
    ],
    18,
    true
  );

  const forearmCoreGeo = createLoftedSegment(
    [
      { y: -0.255, rx: 0.022, rz: 0.019 },
      { y: -0.19, rx: 0.025, rz: 0.022 },
      { y: -0.11, rx: 0.033, rz: 0.03 },
      { y: -0.045, rx: 0.038, rz: 0.035 },
      { y: 0.008, rx: 0.036, rz: 0.034 },
    ],
    16,
    true
  );

  const thighCoreGeo = createLoftedSegment(
    [
      { y: -0.425, rx: 0.048, rz: 0.048 },
      { y: -0.34, rx: 0.056, rz: 0.055 },
      { y: -0.22, rx: 0.069, rz: 0.067 },
      { y: -0.1, rx: 0.076, rz: 0.074 },
      { y: 0.01, rx: 0.072, rz: 0.068 },
    ],
    20,
    true
  );

  const shinCoreGeo = createLoftedSegment(
    [
      { y: -0.415, rx: 0.03, rz: 0.032 },
      { y: -0.31, rx: 0.033, rz: 0.035 },
      { y: -0.17, rx: 0.044, rz: 0.047 },
      { y: -0.07, rx: 0.046, rz: 0.048 },
      { y: 0.01, rx: 0.048, rz: 0.048 },
    ],
    18,
    true
  );

  const handCoreGeo = createSculptedHandGeometry();
  const footCoreGeo = createSculptedFootGeometry();

  for (const [sign, sfx] of [
    [1, 'L'],
    [-1, 'R'],
  ] as const) {
    const shBridge = sign > 0 ? shoulderL : shoulderR;
    const uArm = sign > 0 ? upperArmL : upperArmR;
    const fArm = sign > 0 ? forearmL : forearmR;
    const hnd = sign > 0 ? handL : handR;
    const th = sign > 0 ? thighL : thighR;
    const sh = sign > 0 ? shinL : shinR;
    const ft = sign > 0 ? footL : footR;

    // Clavicle/acromion socket bridge inside chest -> shoulder
    registerCore(
      chest,
      createLoftedSegment(
        [
          { y: -0.03, rx: 0.038, rz: 0.038 },
          { y: 0.03, rx: 0.038, rz: 0.038 },
        ],
        12,
        true
      ),
      [sign * 0.168, 0.145, -0.004],
      [0, 0, sign * 0.35],
      `core_clavicle_socket_${sfx}`
    );
    registerCore(shBridge, jointGeoShoulder.clone(), [sign * 0.012, -0.015, 0], [0, 0, 0], `core_shoulder_${sfx}`);
    registerCore(uArm, upperArmCoreGeo.clone(), [0, 0, 0], [0, 0, 0], `core_upper_arm_${sfx}`);
    registerCore(fArm, jointGeoElbow.clone(), [0, 0, 0], [0, 0, 0], `core_elbow_${sfx}`);
    registerCore(fArm, forearmCoreGeo.clone(), [0, 0, 0], [0, 0, 0], `core_forearm_${sfx}`);
    registerCore(hnd, jointGeoWrist.clone(), [0, 0, 0], [0, 0, 0], `core_wrist_${sfx}`);
    registerCore(hnd, handCoreGeo.clone(), [0, 0, 0], [0, 0, 0], `core_hand_${sfx}`);

    registerCore(th, jointGeoHip.clone(), [0, 0, 0], [0, 0, 0], `core_hip_${sfx}`);
    registerCore(th, thighCoreGeo.clone(), [0, 0, 0], [0, 0, 0], `core_thigh_${sfx}`);
    registerCore(sh, jointGeoKnee.clone(), [0, 0, 0], [0, 0, 0], `core_knee_${sfx}`);
    registerCore(sh, shinCoreGeo.clone(), [0, 0, 0], [0, 0, 0], `core_shin_${sfx}`);
    registerCore(ft, jointGeoAnkle.clone(), [0, 0, 0], [0, 0, 0], `core_ankle_${sfx}`);
    registerCore(ft, footCoreGeo.clone(), [0, 0, 0], [0, 0, 0], `core_foot_${sfx}`);

    // ======================== Sculpted 28 Anatomical Muscles ========================

    // --- CHEST (2): Flat, beveled pectoral plates wrapping ribcage into deltoid ---
    registerMuscle(
      chest,
      'pectoralis_major_clavicular',
      createContouredMuscleBell({
        length: 0.145,
        width: 0.032,
        depth: 0.022,
        arcZ: 0.016,
        peakShift: -0.1,
        endTaper: 0.25,
        frontFlat: 0.55,
      }),
      [sign * 0.095, 0.148, 0.088],
      [0.14, -sign * 0.28, -sign * 1.24],
      sfx
    );
    registerMuscle(
      chest,
      'pectoralis_major_sternal',
      createContouredMuscleBell({
        length: 0.155,
        width: 0.05,
        depth: 0.026,
        arcZ: 0.02,
        peakShift: -0.15,
        endTaper: 0.24,
        frontFlat: 0.65,
      }),
      [sign * 0.088, 0.078, 0.098],
      [0.08, -sign * 0.24, -sign * 1.48],
      sfx
    );

    // --- BACK (5): Swept V-taper lats, contoured trap collar, rhomboids, erectors ---
    registerMuscle(
      chest,
      'latissimus_dorsi',
      createContouredMuscleBell({
        length: 0.23,
        width: 0.068,
        depth: 0.028,
        arcZ: -0.018,
        peakShift: 0.28,
        endTaper: 0.22,
        backFlat: 0.45,
      }),
      [sign * 0.122, 0.015, -0.068],
      [0.08, sign * 0.48, sign * 0.22],
      sfx
    );
    registerMuscle(
      chest,
      'trapezius_upper',
      createContouredMuscleBell({
        length: 0.135,
        width: 0.034,
        depth: 0.026,
        arcZ: -0.01,
        peakShift: -0.15,
        endTaper: 0.3,
        backFlat: 0.35,
      }),
      [sign * 0.095, 0.212, -0.038],
      [-0.22, sign * 0.22, -sign * 1.02],
      sfx
    );
    registerMuscle(
      chest,
      'trapezius_mid_lower',
      createContouredMuscleBell({
        length: 0.185,
        width: 0.048,
        depth: 0.02,
        peakShift: 0.24,
        endTaper: 0.18,
        backFlat: 0.5,
      }),
      [sign * 0.046, 0.09, -0.095],
      [0.06, sign * 0.14, sign * 0.16],
      sfx
    );
    registerMuscle(
      chest,
      'rhomboids',
      createContouredMuscleBell({
        length: 0.105,
        width: 0.038,
        depth: 0.018,
        endTaper: 0.28,
        backFlat: 0.45,
      }),
      [sign * 0.056, 0.112, -0.086],
      [0, sign * 0.14, -sign * 0.35],
      sfx
    );
    registerMuscle(
      spine,
      'erector_spinae',
      createContouredMuscleBell({
        length: 0.24,
        width: 0.03,
        depth: 0.024,
        endTaper: 0.24,
        backFlat: 0.3,
      }),
      [sign * 0.036, 0.11, -0.078],
      [0, 0, 0],
      sfx
    );

    // --- SHOULDERS (4): Curved 3-head anatomical deltoid cap shells + deep rotator cuff ---
    registerMuscle(
      uArm,
      'deltoid_anterior',
      createCurvedMuscleCap({
        radiusX: 0.044,
        radiusY: 0.066,
        radiusZ: 0.046,
        thickness: 0.014,
        phiStart: sign > 0 ? -0.15 : -0.85,
        phiLength: 1.0,
        thetaStart: 0.35,
        thetaLength: 1.85,
      }),
      [sign * 0.002, -0.018, 0.01],
      [0, 0, 0],
      sfx
    );
    registerMuscle(
      uArm,
      'deltoid_lateral',
      createCurvedMuscleCap({
        radiusX: 0.048,
        radiusY: 0.072,
        radiusZ: 0.044,
        thickness: 0.016,
        phiStart: sign > 0 ? 0.85 : -1.95,
        phiLength: 1.15,
        thetaStart: 0.28,
        thetaLength: 1.95,
      }),
      [sign * 0.005, -0.018, 0],
      [0, 0, 0],
      sfx
    );
    registerMuscle(
      uArm,
      'deltoid_posterior',
      createCurvedMuscleCap({
        radiusX: 0.044,
        radiusY: 0.064,
        radiusZ: 0.044,
        thickness: 0.014,
        phiStart: sign > 0 ? 2.1 : -3.1,
        phiLength: 1.05,
        thetaStart: 0.35,
        thetaLength: 1.85,
      }),
      [sign * 0.002, -0.018, -0.01],
      [0, 0, 0],
      sfx
    );
    registerMuscle(
      chest,
      'rotator_cuff',
      createContouredMuscleBell({
        length: 0.082,
        width: 0.032,
        depth: 0.018,
        endTaper: 0.26,
      }),
      [sign * 0.128, 0.118, -0.078],
      [0, sign * 0.24, -sign * 0.65],
      sfx
    );

    // --- ARMS (5): Hugging biceps/brachialis/triceps/forearm bellies along arm cores ---
    registerMuscle(
      uArm,
      'biceps_brachii',
      createContouredMuscleBell({
        length: 0.175,
        width: 0.032,
        depth: 0.025,
        arcZ: 0.008,
        peakShift: 0.08,
        endTaper: 0.2,
      }),
      [0, -0.145, 0.029],
      [0, 0, 0],
      sfx
    );
    registerMuscle(
      uArm,
      'brachialis',
      createContouredMuscleBell({
        length: 0.115,
        width: 0.025,
        depth: 0.02,
        endTaper: 0.22,
      }),
      [sign * 0.026, -0.175, 0.01],
      [0, 0, 0],
      sfx
    );
    registerMuscle(
      uArm,
      'triceps_long_head',
      createContouredMuscleBell({
        length: 0.175,
        width: 0.025,
        depth: 0.024,
        arcZ: -0.007,
        peakShift: 0.16,
        endTaper: 0.2,
      }),
      [-sign * 0.014, -0.142, -0.03],
      [0, 0, 0],
      sfx
    );
    registerMuscle(
      uArm,
      'triceps_lateral_medial',
      createContouredMuscleBell({
        length: 0.155,
        width: 0.027,
        depth: 0.023,
        arcZ: -0.006,
        peakShift: 0.18,
        endTaper: 0.22,
      }),
      [sign * 0.018, -0.146, -0.026],
      [0, 0, -sign * 0.06],
      sfx
    );
    registerMuscle(
      fArm,
      'forearms',
      createContouredMuscleBell({
        length: 0.205,
        width: 0.037,
        depth: 0.033,
        peakShift: 0.34,
        endTaper: 0.44,
        frontFlat: 0.15,
      }),
      [0, -0.115, 0.003],
      [0, 0, 0],
      sfx
    );

    // --- LEGS & GLUTES (7): Contoured glute wraps, swept quad/hamstring/calf shapes ---
    registerMuscle(
      pelvis,
      'gluteus_maximus',
      createContouredMuscleBell({
        length: 0.16,
        width: 0.076,
        depth: 0.052,
        arcZ: -0.014,
        peakShift: 0.12,
        endTaper: 0.3,
        backFlat: 0.15,
      }),
      [sign * 0.082, -0.024, -0.064],
      [-0.1, sign * 0.18, 0],
      sfx
    );
    registerMuscle(
      pelvis,
      'gluteus_medius',
      createContouredMuscleBell({
        length: 0.11,
        width: 0.044,
        depth: 0.038,
        peakShift: 0.1,
        endTaper: 0.28,
      }),
      [sign * 0.124, 0.034, -0.024],
      [0, 0, -sign * 0.14],
      sfx
    );
    registerMuscle(
      th,
      'quadriceps',
      createContouredMuscleBell({
        length: 0.345,
        width: 0.066,
        depth: 0.05,
        arcZ: 0.014,
        peakShift: 0.16,
        endTaper: 0.34,
        frontFlat: 0.26,
      }),
      [sign * 0.008, -0.195, 0.032],
      [0, 0, 0],
      sfx
    );
    registerMuscle(
      th,
      'hamstrings',
      createContouredMuscleBell({
        length: 0.325,
        width: 0.056,
        depth: 0.044,
        arcZ: -0.012,
        peakShift: 0.14,
        endTaper: 0.32,
        backFlat: 0.2,
      }),
      [sign * 0.004, -0.195, -0.034],
      [0, 0, 0],
      sfx
    );
    registerMuscle(
      th,
      'adductors',
      createContouredMuscleBell({
        length: 0.255,
        width: 0.038,
        depth: 0.04,
        peakShift: 0.28,
        endTaper: 0.24,
      }),
      [-sign * 0.044, -0.152, 0.004],
      [0, 0, sign * 0.11],
      sfx
    );
    registerMuscle(
      sh,
      'gastrocnemius',
      createContouredMuscleBell({
        length: 0.205,
        width: 0.044,
        depth: 0.038,
        arcZ: -0.01,
        peakShift: 0.26,
        endTaper: 0.24,
        backFlat: 0.15,
      }),
      [0, -0.145, -0.028],
      [0, 0, 0],
      sfx
    );
    registerMuscle(
      sh,
      'soleus',
      createContouredMuscleBell({
        length: 0.23,
        width: 0.034,
        depth: 0.03,
        peakShift: 0.1,
        endTaper: 0.34,
      }),
      [0, -0.228, -0.015],
      [0, 0, 0],
      sfx
    );

    // --- CORE & STABILIZERS ---
    registerMuscle(
      spine,
      'obliques',
      createContouredMuscleBell({
        length: 0.22,
        width: 0.034,
        depth: 0.052,
        arcX: sign * 0.008,
        endTaper: 0.28,
        frontFlat: 0.32,
      }),
      [sign * 0.118, 0.095, 0.02],
      [0, sign * 0.24, -sign * 0.08],
      sfx
    );
    registerMuscle(
      chest,
      'serratus_anterior',
      createContouredMuscleBell({
        length: 0.12,
        width: 0.026,
        depth: 0.04,
        endTaper: 0.28,
      }),
      [sign * 0.142, -0.008, 0.028],
      [0.08, sign * 0.34, -sign * 0.18],
      sfx
    );
    registerMuscle(
      pelvis,
      'hip_flexors',
      createContouredMuscleBell({
        length: 0.115,
        width: 0.028,
        depth: 0.024,
        endTaper: 0.26,
      }),
      [sign * 0.084, -0.035, 0.066],
      [0.24, 0, -sign * 0.12],
      sfx
    );
  }

  // --- Central Core: Flush sculpted fascia abdominal blocks (never protruding ovals) ---
  for (let row = 0; row < 3; row += 1) {
    for (const sign of [1, -1] as const) {
      registerMuscle(
        spine,
        'rectus_abdominis',
        createContouredMuscleBell({
          length: 0.056,
          width: 0.034,
          depth: 0.015,
          endTaper: 0.56,
          frontFlat: 0.78,
          radialSegments: 14,
        }),
        [sign * 0.036, 0.155 - row * 0.066, 0.089],
        [0.03 * row, -sign * 0.08, 0],
        `${row}_${sign > 0 ? 'L' : 'R'}`
      );
    }
  }
  registerMuscle(
    spine,
    'transverse_abdominis',
    createLoftedSegment(
      [
        { y: -0.085, rx: 0.112, rz: 0.072, frontFlat: 0.3 },
        { y: 0.0, rx: 0.106, rz: 0.07, frontFlat: 0.35 },
        { y: 0.095, rx: 0.116, rz: 0.074, frontFlat: 0.3 },
      ],
      18,
      true
    ),
    [0, 0.09, 0.014],
    [0, 0, 0]
  );

  // ======================== Skin / Silhouette Layer (Continuous Athletic Outer Shell) ========================
  registerSkin(
    chest,
    createLoftedSegment(
      [
        { y: -0.06, rx: 0.158, rz: 0.102, frontFlat: 0.25 },
        { y: 0.06, rx: 0.188, rz: 0.116, frontFlat: 0.28 },
        { y: 0.16, rx: 0.204, rz: 0.118, frontFlat: 0.26 },
        { y: 0.22, rx: 0.15, rz: 0.092 },
      ],
      22,
      true
    ),
    [0, 0, 0.004]
  );
  registerSkin(
    spine,
    createLoftedSegment(
      [
        { y: -0.05, rx: 0.142, rz: 0.095, frontFlat: 0.26 },
        { y: 0.1, rx: 0.146, rz: 0.096, frontFlat: 0.28 },
        { y: 0.24, rx: 0.158, rz: 0.102, frontFlat: 0.25 },
      ],
      20,
      true
    ),
    [0, 0, 0.004]
  );
  registerSkin(
    pelvis,
    createLoftedSegment(
      [
        { y: -0.09, rx: 0.11, rz: 0.082 },
        { y: 0.01, rx: 0.162, rz: 0.108, frontFlat: 0.22 },
        { y: 0.09, rx: 0.144, rz: 0.096, frontFlat: 0.24 },
      ],
      20,
      true
    ),
    [0, 0, -0.002]
  );
  for (const sign of [1, -1] as const) {
    const uArm = sign > 0 ? upperArmL : upperArmR;
    const fArm = sign > 0 ? forearmL : forearmR;
    const th = sign > 0 ? thighL : thighR;
    const sh = sign > 0 ? shinL : shinR;
    registerSkin(
      uArm,
      createLoftedSegment(
        [
          { y: -0.28, rx: 0.042, rz: 0.04 },
          { y: -0.14, rx: 0.054, rz: 0.052 },
          { y: 0.01, rx: 0.058, rz: 0.055 },
        ],
        16,
        true
      ),
      [0, 0, 0]
    );
    registerSkin(
      fArm,
      createLoftedSegment(
        [
          { y: -0.25, rx: 0.026, rz: 0.022 },
          { y: -0.09, rx: 0.043, rz: 0.039 },
          { y: 0.01, rx: 0.041, rz: 0.039 },
        ],
        16,
        true
      ),
      [0, 0, 0]
    );
    registerSkin(
      th,
      createLoftedSegment(
        [
          { y: -0.42, rx: 0.056, rz: 0.056 },
          { y: -0.2, rx: 0.082, rz: 0.079 },
          { y: 0.01, rx: 0.088, rz: 0.084 },
        ],
        18,
        true
      ),
      [0, 0, 0]
    );
    registerSkin(
      sh,
      createLoftedSegment(
        [
          { y: -0.41, rx: 0.035, rz: 0.037 },
          { y: -0.16, rx: 0.054, rz: 0.057 },
          { y: 0.01, rx: 0.055, rz: 0.055 },
        ],
        16,
        true
      ),
      [0, 0, 0]
    );
  }

  const applyLayer = (mode: AnatomyLayerMode) => {
    for (const sm of skinMeshes) {
      const mat = sm.material as THREE.MeshPhysicalMaterial;
      if (mode === 'skin') {
        sm.visible = true;
        mat.opacity = 0.22;
      } else {
        sm.visible = false;
      }
    }
    for (const sup of superficialMeshes) {
      const mat = sup.material as THREE.MeshPhysicalMaterial;
      if (mode === 'deep') {
        mat.transparent = true;
        mat.opacity = 0.12;
        mat.depthWrite = false;
      } else {
        mat.transparent = false;
        mat.opacity = 1;
        mat.depthWrite = true;
      }
    }
    for (const dp of deepMeshes) {
      const mat = dp.material as THREE.MeshPhysicalMaterial;
      if (mode === 'deep') {
        mat.transparent = false;
        mat.opacity = 1;
        mat.depthWrite = true;
      } else if (mode === 'superficial') {
        mat.transparent = false;
        mat.opacity = 0.94;
        mat.depthWrite = true;
      } else {
        mat.transparent = true;
        mat.opacity = 0.78;
        mat.depthWrite = true;
      }
    }
    boneFrameMat.color.set(mode === 'deep' ? '#12161E' : '#161B24');
  };

  applyLayer('superficial');

  return {
    root,
    joints: {
      root,
      pelvis,
      spine,
      chest,
      neck,
      head,
      shoulderL,
      shoulderR,
      upperArmL,
      upperArmR,
      forearmL,
      forearmR,
      handL,
      handR,
      hipL,
      hipR,
      thighL,
      thighR,
      shinL,
      shinR,
      footL,
      footR,
    },
    muscleMeshes,
    skinMeshes,
    superficialMeshes,
    deepMeshes,
    clipAnimations: [],
    mixer: null,
    isExternalGlb: false,
    setLayerMode: applyLayer,
    dispose: () => {
      textures.dispose();
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
          else m.material?.dispose();
        }
      });
    },
  };
}

/**
 * Indexes an artist-authored external GLB following the asset contract:
 * - Mesh names: `muscle__<muscleId>` (optional `__L` / `__R` suffix)
 * - Optional skin/silhouette mesh named `skin` or containing `silhouette`
 * - Standard humanoid bone names (`Hips`, `Spine`, `Chest`, `LeftUpperArm`, ...)
 */
export function indexExternalGlbAnatomy(
  sceneRoot: THREE.Object3D,
  animations: THREE.AnimationClip[]
): AnatomySceneHandle {
  const muscleMeshes = new Map<MuscleId, THREE.Mesh[]>();
  for (const m of ALL_MUSCLE_IDS) {
    muscleMeshes.set(m, []);
  }
  const skinMeshes: THREE.Mesh[] = [];
  const superficialMeshes: THREE.Mesh[] = [];
  const deepMeshes: THREE.Mesh[] = [];

  const muscleIdSet = new Set<string>(ALL_MUSCLE_IDS);
  const byName = new Map<string, THREE.Object3D>();

  sceneRoot.traverse((obj) => {
    if (obj.name) byName.set(obj.name.toLowerCase(), obj);
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      const lower = (mesh.name || '').toLowerCase();
      if (lower.startsWith('muscle__')) {
        const raw = lower.replace(/^muscle__/, '').replace(/__(l|r|left|right)$/i, '');
        if (muscleIdSet.has(raw)) {
          const mId = raw as MuscleId;
          mesh.material = makeBaseMuscleMat(null);
          mesh.userData = {
            muscleId: mId,
            layer: DEEP_MUSCLES.has(mId) ? 'deep' : 'superficial',
            meta: MUSCLE_META_MAP[mId],
          };
          muscleMeshes.get(mId)?.push(mesh);
          if (DEEP_MUSCLES.has(mId)) deepMeshes.push(mesh);
          else superficialMeshes.push(mesh);
          return;
        }
      }
      if (lower.includes('skin') || lower.includes('silhouette')) {
        mesh.material = makeSkinMat();
        mesh.userData = { layer: 'skin' };
        skinMeshes.push(mesh);
      }
    }
  });

  const dummyGroup = () => new THREE.Group();
  const findJoint = (...names: string[]): THREE.Group => {
    for (const n of names) {
      const found = byName.get(n.toLowerCase());
      if (found) return found as THREE.Group;
    }
    return dummyGroup();
  };

  const root = new THREE.Group();
  root.add(sceneRoot);

  const box = new THREE.Box3().setFromObject(sceneRoot);
  if (Number.isFinite(box.min.y)) {
    sceneRoot.position.y -= box.min.y;
    const size = new THREE.Vector3();
    box.getSize(size);
    if (size.y > 0.2) {
      const targetScale = 1.74 / size.y;
      sceneRoot.scale.multiplyScalar(targetScale);
    }
  }

  const mixer = animations.length > 0 ? new THREE.AnimationMixer(sceneRoot) : null;

  const setLayerMode = (mode: AnatomyLayerMode) => {
    for (const sm of skinMeshes) {
      sm.visible = mode === 'skin';
    }
    for (const sup of superficialMeshes) {
      const mat = sup.material as THREE.MeshPhysicalMaterial;
      mat.transparent = mode === 'deep';
      mat.opacity = mode === 'deep' ? 0.14 : 1;
      mat.depthWrite = mode !== 'deep';
    }
    for (const dp of deepMeshes) {
      const mat = dp.material as THREE.MeshPhysicalMaterial;
      mat.transparent = false;
      mat.opacity = 1;
    }
  };
  setLayerMode('superficial');

  return {
    root,
    joints: {
      root,
      pelvis: findJoint('hips', 'pelvis'),
      spine: findJoint('spine'),
      chest: findJoint('chest', 'spine2', 'upperchest'),
      neck: findJoint('neck'),
      head: findJoint('head'),
      shoulderL: findJoint('leftshoulder'),
      shoulderR: findJoint('rightshoulder'),
      upperArmL: findJoint('leftupperarm', 'leftarm'),
      upperArmR: findJoint('rightupperarm', 'rightarm'),
      forearmL: findJoint('leftforearm'),
      forearmR: findJoint('rightforearm'),
      handL: findJoint('lefthand'),
      handR: findJoint('righthand'),
      hipL: findJoint('leftupleg', 'lefthip'),
      hipR: findJoint('rightupleg', 'righthip'),
      thighL: findJoint('leftthigh', 'leftupleg'),
      thighR: findJoint('rightthigh', 'rightupleg'),
      shinL: findJoint('leftleg', 'leftshin'),
      shinR: findJoint('rightleg', 'rightshin'),
      footL: findJoint('leftfoot'),
      footR: findJoint('rightfoot'),
    },
    muscleMeshes,
    skinMeshes,
    superficialMeshes,
    deepMeshes,
    clipAnimations: animations,
    mixer,
    isExternalGlb: true,
    setLayerMode,
    dispose: () => {
      mixer?.stopAllAction();
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
          else m.material?.dispose();
        }
      });
    },
  };
}
