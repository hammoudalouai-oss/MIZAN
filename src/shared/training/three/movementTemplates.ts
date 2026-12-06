import * as THREE from 'three';
import type {
  EquipmentKind,
  MovementParams,
  MovementTemplateId,
} from '../trainingScience';
import type { HumanRigJoints } from './humanAnatomyBuilder';

export interface EquipmentPropHandle {
  group: THREE.Group;
  kind: EquipmentKind;
  barbellGroup: THREE.Group;
  dumbbellL: THREE.Group;
  dumbbellR: THREE.Group;
  cableRig: THREE.Group;
  cableLineL: THREE.Line;
  cableLineR: THREE.Line;
  benchGroup: THREE.Group;
  pullupBar: THREE.Group;
  dispose: () => void;
}

export function buildEquipmentProps(): EquipmentPropHandle {
  const group = new THREE.Group();
  group.name = 'equipment_props';

  const steelMat = new THREE.MeshStandardMaterial({
    color: '#A1AAB8',
    metalness: 0.78,
    roughness: 0.26,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: '#1E242E',
    metalness: 0.35,
    roughness: 0.55,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: '#2DD4BF',
    metalness: 0.25,
    roughness: 0.4,
  });
  const padMat = new THREE.MeshStandardMaterial({
    color: '#171C24',
    roughness: 0.72,
    metalness: 0.08,
  });

  // 1. Olympic Barbell
  const barbellGroup = new THREE.Group();
  const barShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.38, 12), steelMat);
  barShaft.rotation.z = Math.PI / 2;
  barbellGroup.add(barShaft);
  for (const side of [-1, 1] as const) {
    const outerPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.042, 20), plateMat);
    outerPlate.rotation.z = Math.PI / 2;
    outerPlate.position.x = side * 0.56;
    const innerRing = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.012, 20), accentMat);
    innerRing.rotation.z = Math.PI / 2;
    innerRing.position.x = side * 0.52;
    barbellGroup.add(outerPlate, innerRing);
  }
  barbellGroup.visible = false;
  group.add(barbellGroup);

  // 2. Pair of Dumbbells
  const makeDb = () => {
    const db = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.18, 10), steelMat);
    handle.rotation.z = Math.PI / 2;
    db.add(handle);
    for (const s of [-1, 1] as const) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.045, 10), plateMat);
      w.rotation.z = Math.PI / 2;
      w.position.x = s * 0.085;
      const trim = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.008, 10), accentMat);
      trim.rotation.z = Math.PI / 2;
      trim.position.x = s * 0.065;
      db.add(w, trim);
    }
    db.visible = false;
    return db;
  };
  const dumbbellL = makeDb();
  const dumbbellR = makeDb();
  group.add(dumbbellL, dumbbellR);

  // 3. Bench / Machine Silhouette
  const benchGroup = new THREE.Group();
  const benchPad = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 1.05), padMat);
  benchPad.position.set(0, 0.44, -0.05);
  const legFront = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.06), steelMat);
  legFront.position.set(0, 0.21, 0.32);
  const legBack = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.06), steelMat);
  legBack.position.set(0, 0.21, -0.4);
  benchGroup.add(benchPad, legFront, legBack);
  benchGroup.visible = false;
  group.add(benchGroup);

  // 4. Pull-up / Cable Frame
  const pullupBar = new THREE.Group();
  const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.1, 12), steelMat);
  topBar.rotation.z = Math.PI / 2;
  topBar.position.set(0, 1.98, 0.08);
  for (const s of [-1, 1] as const) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.02, 0.05), plateMat);
    post.position.set(s * 0.56, 1.01, 0.08);
    pullupBar.add(post);
  }
  pullupBar.add(topBar);
  pullupBar.visible = false;
  group.add(pullupBar);

  // 5. Cable Lines
  const cableRig = new THREE.Group();
  const cableMat = new THREE.LineBasicMaterial({ color: '#C9CDD2' });
  const cableGeoL = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0.3, 1.8, -0.55),
    new THREE.Vector3(0.3, 1.0, 0.1),
  ]);
  const cableGeoR = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-0.3, 1.8, -0.55),
    new THREE.Vector3(-0.3, 1.0, 0.1),
  ]);
  const cableLineL = new THREE.Line(cableGeoL, cableMat);
  const cableLineR = new THREE.Line(cableGeoR, cableMat);
  cableRig.add(cableLineL, cableLineR);
  cableRig.visible = false;
  group.add(cableRig);

  return {
    group,
    kind: 'bodyweight',
    barbellGroup,
    dumbbellL,
    dumbbellR,
    cableRig,
    cableLineL,
    cableLineR,
    benchGroup,
    pullupBar,
    dispose: () => {
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.Line).isLine) {
          const item = obj as THREE.Mesh;
          item.geometry?.dispose();
          if (Array.isArray(item.material)) item.material.forEach((m) => m.dispose());
          else item.material?.dispose();
        }
      });
    },
  };
}

function resetJoints(j: HumanRigJoints) {
  const all = [
    j.pelvis,
    j.spine,
    j.chest,
    j.neck,
    j.head,
    j.shoulderL,
    j.shoulderR,
    j.upperArmL,
    j.upperArmR,
    j.forearmL,
    j.forearmR,
    j.handL,
    j.handR,
    j.hipL,
    j.hipR,
    j.thighL,
    j.thighR,
    j.shinL,
    j.shinR,
    j.footL,
    j.footR,
  ];
  for (const bone of all) {
    bone.rotation.set(0, 0, 0);
  }
  j.pelvis.position.set(0, 0.9, 0);
  j.hipL.position.set(0.105, -0.04, 0);
  j.hipR.position.set(-0.105, -0.04, 0);
  j.shoulderL.position.set(0.19, 0.16, 0);
  j.shoulderR.position.set(-0.19, 0.16, 0);
}

/**
 * Evaluates tempo e.g. '3-1-2' -> smooth phase 0..1 (0 = stretched/start, 1 = contracted/peak)
 * and returns concentric intensity 0..1 for primary-muscle emissive pulsing.
 */
export function evaluateTempoPhase(
  elapsedSec: number,
  tempo: string | undefined,
  speedMultiplier = 1
): { phase: number; concentricPulse: number } {
  if (tempo === 'isometric') {
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 2.4 * speedMultiplier);
    return { phase: 1, concentricPulse: pulse };
  }
  const parts = (tempo || '2-1-2')
    .split('-')
    .map((n) => Math.max(0.2, Number(n) || 1));
  const ecc = parts[0] ?? 2;
  const pause = parts[1] ?? 0.6;
  const con = parts[2] ?? 1.5;
  const cycle = ecc + pause + con;
  const t = (elapsedSec * speedMultiplier) % cycle;

  if (t < ecc) {
    // Eccentric lengthening 1 -> 0
    const p = t / ecc;
    const smooth = 0.5 + 0.5 * Math.cos(Math.PI * p);
    return { phase: smooth, concentricPulse: 0.15 };
  }
  if (t < ecc + pause) {
    return { phase: 0, concentricPulse: 0.25 };
  }
  // Concentric contraction 0 -> 1
  const p = (t - ecc - pause) / con;
  const smooth = 0.5 - 0.5 * Math.cos(Math.PI * p);
  return { phase: smooth, concentricPulse: Math.sin(Math.PI * p) * 0.95 + 0.15 };
}

const tmpL = new THREE.Vector3();
const tmpR = new THREE.Vector3();
const tmpMid = new THREE.Vector3();
const tmpDir = new THREE.Vector3();
const xAxis = new THREE.Vector3(1, 0, 0);

function alignBarbellBetweenHands(
  joints: HumanRigJoints,
  barbell: THREE.Group,
  offsetForward = 0.03
) {
  joints.root.updateMatrixWorld(true);
  joints.handL.getWorldPosition(tmpL);
  joints.handR.getWorldPosition(tmpR);
  tmpMid.addVectors(tmpL, tmpR).multiplyScalar(0.5);
  tmpMid.y -= 0.04;
  tmpMid.z += offsetForward;
  barbell.position.copy(tmpMid);
  tmpDir.subVectors(tmpL, tmpR);
  if (tmpDir.lengthSq() > 0.0001) {
    tmpDir.normalize();
    barbell.quaternion.setFromUnitVectors(xAxis, tmpDir);
  }
}

function alignDumbbellsToHands(joints: HumanRigJoints, dbL: THREE.Group, dbR: THREE.Group) {
  joints.root.updateMatrixWorld(true);
  joints.handL.getWorldPosition(tmpL);
  joints.handR.getWorldPosition(tmpR);
  dbL.position.set(tmpL.x, tmpL.y - 0.045, tmpL.z + 0.015);
  dbR.position.set(tmpR.x, tmpR.y - 0.045, tmpR.z + 0.015);
  joints.handL.getWorldQuaternion(dbL.quaternion);
  joints.handR.getWorldQuaternion(dbR.quaternion);
}

/**
 * Applies any of the 20 MovementTemplateIds with params + equipment props + hand/bar alignment.
 */
export function applyMovementTemplateFrame(
  joints: HumanRigJoints,
  props: EquipmentPropHandle,
  template: MovementTemplateId,
  equipment: EquipmentKind,
  params: MovementParams,
  phase01: number // 0 = start/eccentric bottom, 1 = contracted peak
) {
  resetJoints(joints);

  const romScale = params.romCm ? Math.min(1.28, Math.max(0.65, params.romCm / 42)) : 1.0;
  const p = Math.min(1, Math.max(0, phase01));
  const stanceOffset =
    params.stance === 'wide' ? 0.065 : params.stance === 'narrow' ? -0.03 : 0;
  const gripAdduct =
    params.grip === 'wide' ? 0.14 : params.grip === 'close' ? -0.14 : 0;

  if (stanceOffset !== 0) {
    joints.hipL.position.x = 0.105 + stanceOffset;
    joints.hipR.position.x = -0.105 - stanceOffset;
  }

  // Show matching equipment cleanly
  props.barbellGroup.visible = equipment === 'barbell';
  props.dumbbellL.visible = equipment === 'dumbbell';
  props.dumbbellR.visible = equipment === 'dumbbell';
  props.cableRig.visible = equipment === 'cable' || equipment === 'machine';
  props.benchGroup.visible =
    template === 'horizontal_press' ||
    template === 'incline_press' ||
    template === 'hip_thrust';
  props.pullupBar.visible =
    template === 'vertical_pull' || template === 'dip' || (template === 'crunch' && equipment === 'bodyweight');

  let benchAngle = 0;

  switch (template) {
    case 'squat': {
      // p=0 bottom of squat, p=1 standing lockout
      const bend = (1 - p) * romScale;
      const hipFlex = bend * 1.18;
      const kneeFlex = bend * 1.48;
      joints.pelvis.position.y = 0.9 - bend * 0.34;
      joints.spine.rotation.x = bend * 0.28;
      joints.thighL.rotation.x = -hipFlex;
      joints.thighR.rotation.x = -hipFlex;
      joints.thighL.rotation.z = stanceOffset * 1.4;
      joints.thighR.rotation.z = -stanceOffset * 1.4;
      joints.shinL.rotation.x = kneeFlex;
      joints.shinR.rotation.x = kneeFlex;
      joints.footL.rotation.x = -kneeFlex + hipFlex;
      joints.footR.rotation.x = -kneeFlex + hipFlex;

      if (equipment === 'barbell') {
        joints.upperArmL.rotation.set(-0.35, 0, 0.72);
        joints.upperArmR.rotation.set(-0.35, 0, -0.72);
        joints.forearmL.rotation.set(-1.65, 0, -0.35);
        joints.forearmR.rotation.set(-1.65, 0, 0.35);
      } else {
        // Goblet / arms forward counterbalance
        joints.upperArmL.rotation.set(-0.85, 0, -0.15);
        joints.upperArmR.rotation.set(-0.85, 0, 0.15);
        joints.forearmL.rotation.set(-1.1, 0, -0.25);
        joints.forearmR.rotation.set(-1.1, 0, 0.25);
      }
      break;
    }

    case 'hinge': {
      // p=0 bottom RDL/Deadlift, p=1 hip lockout
      const hinge = (1 - p) * romScale;
      joints.pelvis.position.y = 0.9 - hinge * 0.16;
      joints.pelvis.rotation.x = hinge * 0.72;
      joints.spine.rotation.x = hinge * 0.22;
      joints.thighL.rotation.x = -hinge * 0.72;
      joints.thighR.rotation.x = -hinge * 0.72;
      joints.shinL.rotation.x = hinge * 0.28;
      joints.shinR.rotation.x = hinge * 0.28;
      joints.footL.rotation.x = -hinge * 0.28;
      joints.footR.rotation.x = -hinge * 0.28;
      joints.upperArmL.rotation.x = -hinge * 0.92;
      joints.upperArmR.rotation.x = -hinge * 0.92;
      break;
    }

    case 'horizontal_press':
    case 'incline_press': {
      benchAngle = template === 'incline_press' ? -0.52 : 0;
      if (equipment === 'bodyweight') {
        // Push-ups prone near floor
        const drop = (1 - p) * 0.22 * romScale;
        joints.pelvis.position.set(0, 0.42 - drop * 0.5, -0.18);
        joints.pelvis.rotation.x = 1.42;
        joints.upperArmL.rotation.set(-1.35 + drop, 0, 0.42);
        joints.upperArmR.rotation.set(-1.35 + drop, 0, -0.42);
        joints.forearmL.rotation.x = -0.35 - (1 - p) * 1.1;
        joints.forearmR.rotation.x = -0.35 - (1 - p) * 1.1;
      } else {
        // Supine on bench
        joints.pelvis.position.set(0, 0.52, -0.12);
        joints.pelvis.rotation.x = -Math.PI / 2 + benchAngle;
        joints.thighL.rotation.x = -1.2;
        joints.thighR.rotation.x = -1.2;
        joints.shinL.rotation.x = 1.2;
        joints.shinR.rotation.x = 1.2;

        const press = p * romScale;
        const flare = 0.52 + gripAdduct;
        joints.upperArmL.rotation.set(-0.2 - press * 1.1, 0, flare * (1 - press * 0.45));
        joints.upperArmR.rotation.set(-0.2 - press * 1.1, 0, -flare * (1 - press * 0.45));
        joints.forearmL.rotation.x = -(1 - press) * 1.45 - 0.15;
        joints.forearmR.rotation.x = -(1 - press) * 1.45 - 0.15;
      }
      break;
    }

    case 'vertical_press': {
      // p=0 rack height, p=1 overhead lockout
      const up = p * romScale;
      joints.upperArmL.rotation.set(-1.55 - up * 1.25, 0, 0.45 - up * 0.25);
      joints.upperArmR.rotation.set(-1.55 - up * 1.25, 0, -0.45 + up * 0.25);
      joints.forearmL.rotation.x = -(1 - up) * 1.55 - 0.12;
      joints.forearmR.rotation.x = -(1 - up) * 1.55 - 0.12;
      break;
    }

    case 'horizontal_row': {
      // Bent-over or seated cable row: p=0 extended, p=1 elbows back
      const lean = equipment === 'cable' ? 0.12 : 0.68;
      joints.pelvis.rotation.x = lean;
      joints.thighL.rotation.x = -lean;
      joints.thighR.rotation.x = -lean;
      joints.shinL.rotation.x = lean * 0.5;
      joints.shinR.rotation.x = lean * 0.5;

      const pull = p * romScale;
      joints.upperArmL.rotation.set(-1.1 + pull * 1.55, 0, 0.22 + gripAdduct * 0.4);
      joints.upperArmR.rotation.set(-1.1 + pull * 1.55, 0, -0.22 - gripAdduct * 0.4);
      joints.forearmL.rotation.x = -0.35 - pull * 1.35;
      joints.forearmR.rotation.x = -0.35 - pull * 1.35;
      break;
    }

    case 'vertical_pull': {
      const pull = p * romScale;
      if (equipment === 'bodyweight') {
        joints.pelvis.position.y = 0.62 + pull * 0.34;
      }
      joints.upperArmL.rotation.set(-2.75 + pull * 1.9, 0, 0.35 + gripAdduct * 0.4);
      joints.upperArmR.rotation.set(-2.75 + pull * 1.9, 0, -0.35 - gripAdduct * 0.4);
      joints.forearmL.rotation.x = -0.25 - pull * 1.45;
      joints.forearmR.rotation.x = -0.25 - pull * 1.45;
      break;
    }

    case 'curl': {
      const flex = p * romScale;
      joints.upperArmL.rotation.set(-0.12 - flex * 0.18, 0, 0.08);
      joints.upperArmR.rotation.set(-0.12 - flex * 0.18, 0, -0.08);
      joints.forearmL.rotation.x = -0.2 - flex * 1.95;
      joints.forearmR.rotation.x = -0.2 - flex * 1.95;
      break;
    }

    case 'triceps_extension': {
      const ext = p * romScale;
      joints.upperArmL.rotation.set(-0.25, 0, 0.1);
      joints.upperArmR.rotation.set(-0.25, 0, -0.1);
      joints.forearmL.rotation.x = -(1 - ext) * 1.75 - 0.15;
      joints.forearmR.rotation.x = -(1 - ext) * 1.75 - 0.15;
      break;
    }

    case 'lateral_raise': {
      const abduct = p * 1.38 * romScale;
      joints.upperArmL.rotation.set(-0.14, 0, 0.14 + abduct);
      joints.upperArmR.rotation.set(-0.14, 0, -0.14 - abduct);
      joints.forearmL.rotation.set(-0.25, 0, 0.18);
      joints.forearmR.rotation.set(-0.25, 0, -0.18);
      break;
    }

    case 'fly': {
      const adduct = p * romScale;
      joints.upperArmL.rotation.set(-1.35, 0, 1.15 - adduct * 0.95);
      joints.upperArmR.rotation.set(-1.35, 0, -1.15 + adduct * 0.95);
      joints.forearmL.rotation.set(-0.35, 0, -0.25 - adduct * 0.25);
      joints.forearmR.rotation.set(-0.35, 0, 0.25 + adduct * 0.25);
      break;
    }

    case 'lunge': {
      const drop = (1 - p) * romScale;
      joints.pelvis.position.y = 0.9 - drop * 0.28;
      joints.thighL.rotation.x = -0.38 - drop * 0.95;
      joints.shinL.rotation.x = 0.35 + drop * 1.05;
      joints.thighR.rotation.x = 0.42 + drop * 0.4;
      joints.shinR.rotation.x = 0.2 + drop * 1.25;
      break;
    }

    case 'hip_thrust': {
      const lift = p * romScale;
      joints.pelvis.position.set(0, 0.28 + lift * 0.26, -0.05);
      joints.pelvis.rotation.x = -1.25 + lift * 0.55;
      joints.spine.rotation.x = -0.15;
      joints.thighL.rotation.x = -1.35 + lift * 0.95;
      joints.thighR.rotation.x = -1.35 + lift * 0.95;
      joints.shinL.rotation.x = 1.45 - lift * 0.45;
      joints.shinR.rotation.x = 1.45 - lift * 0.45;
      break;
    }

    case 'calf_raise': {
      const rise = p * 0.08 * romScale;
      joints.pelvis.position.y = 0.9 + rise;
      joints.footL.rotation.x = -p * 0.48 * romScale;
      joints.footR.rotation.x = -p * 0.48 * romScale;
      break;
    }

    case 'crunch': {
      const curlUp = p * 0.72 * romScale;
      joints.spine.rotation.x = curlUp * 0.65;
      joints.chest.rotation.x = curlUp * 0.45;
      joints.thighL.rotation.x = -p * 1.15;
      joints.thighR.rotation.x = -p * 1.15;
      joints.upperArmL.rotation.set(-0.5, 0, 0.25);
      joints.upperArmR.rotation.set(-0.5, 0, -0.25);
      break;
    }

    case 'plank': {
      const reach = (1 - p) * 0.35;
      joints.pelvis.position.set(0, 0.34, -0.22);
      joints.pelvis.rotation.x = 1.46;
      joints.upperArmL.rotation.set(-1.35 - reach, 0, 0.1);
      joints.upperArmR.rotation.set(-1.35 - reach, 0, -0.1);
      joints.forearmL.rotation.x = -1.35;
      joints.forearmR.rotation.x = -1.35;
      break;
    }

    case 'carry': {
      const wristCurl = p * 0.55 * romScale;
      joints.upperArmL.rotation.x = -0.2;
      joints.upperArmR.rotation.x = -0.2;
      joints.forearmL.rotation.x = -1.2;
      joints.forearmR.rotation.x = -1.2;
      joints.handL.rotation.x = wristCurl;
      joints.handR.rotation.x = wristCurl;
      break;
    }

    case 'dip': {
      const pushUp = p * romScale;
      joints.pelvis.position.y = 0.78 + pushUp * 0.22;
      joints.spine.rotation.x = 0.16;
      joints.upperArmL.rotation.set(0.35 - pushUp * 0.25, 0, 0.28);
      joints.upperArmR.rotation.set(0.35 - pushUp * 0.25, 0, -0.28);
      joints.forearmL.rotation.x = -(1 - pushUp) * 1.35 - 0.12;
      joints.forearmR.rotation.x = -(1 - pushUp) * 1.35 - 0.12;
      break;
    }

    case 'shrug': {
      const elevate = p * 0.055 * romScale;
      joints.shoulderL.position.y = 0.16 + elevate;
      joints.shoulderR.position.y = 0.16 + elevate;
      joints.upperArmL.rotation.z = 0.14;
      joints.upperArmR.rotation.z = -0.14;
      break;
    }

    case 'rotation': {
      const twist = (p * 2 - 1) * 0.65 * romScale;
      joints.spine.rotation.y = twist;
      joints.chest.rotation.y = twist * 0.55;
      joints.upperArmL.rotation.set(-1.2, 0, -0.2);
      joints.upperArmR.rotation.set(-1.2, 0, 0.2);
      joints.forearmL.rotation.x = -0.45;
      joints.forearmR.rotation.x = -0.45;
      break;
    }
  }

  // Update bench incline & equipment alignment
  props.benchGroup.rotation.x = benchAngle * 0.25;

  if (equipment === 'barbell') {
    alignBarbellBetweenHands(joints, props.barbellGroup, template === 'squat' ? -0.08 : 0.03);
  } else if (equipment === 'dumbbell') {
    alignDumbbellsToHands(joints, props.dumbbellL, props.dumbbellR);
  } else if (equipment === 'cable' || equipment === 'machine') {
    joints.root.updateMatrixWorld(true);
    joints.handL.getWorldPosition(tmpL);
    joints.handR.getWorldPosition(tmpR);
    props.cableLineL.geometry.setFromPoints([
      new THREE.Vector3(0.28, 1.85, -0.58),
      tmpL,
    ]);
    props.cableLineR.geometry.setFromPoints([
      new THREE.Vector3(-0.28, 1.85, -0.58),
      tmpR,
    ]);
  }
}
