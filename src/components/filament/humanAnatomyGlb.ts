export type MuscleGroupId = 'chest' | 'back' | 'shoulders' | 'arms' | 'legs' | 'core';

export type ExerciseMotionType =
  | 'push_horizontal'
  | 'push_incline'
  | 'pull_vertical'
  | 'row_horizontal'
  | 'squat'
  | 'hinge'
  | 'press_overhead'
  | 'curl'
  | 'tricep'
  | 'core_plank';

export interface AnatomyGlbOptions {
  mode: 'exercise' | 'recovery';
  motionType?: ExerciseMotionType;
  primaryMuscles?: MuscleGroupId[];
  secondaryMuscles?: MuscleGroupId[];
  recoveryPercents?: Partial<Record<MuscleGroupId, number>>;
  selectedMuscle?: MuscleGroupId | null;
  showBarbell?: boolean;
}

interface MeshGeometry {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint16Array;
}

function createEllipsoid(
  rx: number,
  ry: number,
  rz: number,
  latSeg = 14,
  lonSeg = 18,
  taperTop = 1.0,
  taperBottom = 1.0
): MeshGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  for (let lat = 0; lat <= latSeg; lat += 1) {
    const theta = (lat * Math.PI) / latSeg;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const tNorm = (cosT + 1) * 0.5;
    const taper = taperBottom + (taperTop - taperBottom) * tNorm;

    for (let lon = 0; lon <= lonSeg; lon += 1) {
      const phi = (lon * 2 * Math.PI) / lonSeg;
      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);

      const x = rx * taper * sinT * cosP;
      const y = ry * cosT;
      const z = rz * taper * sinT * sinP;
      positions.push(x, y, z);

      const nx = (sinT * cosP) / Math.max(0.01, rx * taper);
      const ny = cosT / Math.max(0.01, ry);
      const nz = (sinT * sinP) / Math.max(0.01, rz * taper);
      const len = Math.hypot(nx, ny, nz) || 1;
      normals.push(nx / len, ny / len, nz / len);
    }
  }

  for (let lat = 0; lat < latSeg; lat += 1) {
    for (let lon = 0; lon < lonSeg; lon += 1) {
      const first = lat * (lonSeg + 1) + lon;
      const second = first + lonSeg + 1;
      indices.push(first, second, first + 1);
      indices.push(second, second + 1, first + 1);
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint16Array(indices),
  };
}

function createCylinderX(radius: number, length: number, seg = 14): MeshGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const half = length * 0.5;

  for (let i = 0; i <= 1; i += 1) {
    const x = i === 0 ? -half : half;
    for (let s = 0; s <= seg; s += 1) {
      const a = (s * 2 * Math.PI) / seg;
      positions.push(x, radius * Math.cos(a), radius * Math.sin(a));
      normals.push(0, Math.cos(a), Math.sin(a));
    }
  }

  for (let s = 0; s < seg; s += 1) {
    const a = s;
    const b = s + seg + 1;
    indices.push(a, b, a + 1);
    indices.push(b, b + 1, a + 1);
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint16Array(indices),
  };
}

function createDiscY(radius: number, height: number, seg = 28): MeshGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  // Top & bottom center
  positions.push(0, height * 0.5, 0);
  normals.push(0, 1, 0);
  for (let s = 0; s <= seg; s += 1) {
    const a = (s * 2 * Math.PI) / seg;
    positions.push(radius * Math.cos(a), height * 0.5, radius * Math.sin(a));
    normals.push(0, 1, 0);
  }
  for (let s = 1; s <= seg; s += 1) {
    indices.push(0, s + 1, s);
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint16Array(indices),
  };
}

function mergeGeometries(
  items: Array<{ geom: MeshGeometry; offset?: [number, number, number] }>
): MeshGeometry {
  let totalVerts = 0;
  let totalIdx = 0;
  for (const it of items) {
    totalVerts += it.geom.positions.length / 3;
    totalIdx += it.geom.indices.length;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const indices = new Uint16Array(totalIdx);

  let vOffset = 0;
  let iOffset = 0;
  for (const it of items) {
    const [ox, oy, oz] = it.offset ?? [0, 0, 0];
    const vCount = it.geom.positions.length / 3;
    for (let v = 0; v < vCount; v += 1) {
      positions[(vOffset + v) * 3] = it.geom.positions[v * 3] + ox;
      positions[(vOffset + v) * 3 + 1] = it.geom.positions[v * 3 + 1] + oy;
      positions[(vOffset + v) * 3 + 2] = it.geom.positions[v * 3 + 2] + oz;
      normals[(vOffset + v) * 3] = it.geom.normals[v * 3];
      normals[(vOffset + v) * 3 + 1] = it.geom.normals[v * 3 + 1];
      normals[(vOffset + v) * 3 + 2] = it.geom.normals[v * 3 + 2];
    }
    for (let idx = 0; idx < it.geom.indices.length; idx += 1) {
      indices[iOffset + idx] = it.geom.indices[idx] + vOffset;
    }
    vOffset += vCount;
    iOffset += it.geom.indices.length;
  }

  return { positions, normals, indices };
}

function computeMinMaxVec3(arr: Float32Array): {
  min: [number, number, number];
  max: [number, number, number];
} {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < arr.length; i += 3) {
    if (arr[i] < min[0]) min[0] = arr[i];
    if (arr[i + 1] < min[1]) min[1] = arr[i + 1];
    if (arr[i + 2] < min[2]) min[2] = arr[i + 2];
    if (arr[i] > max[0]) max[0] = arr[i];
    if (arr[i + 1] > max[1]) max[1] = arr[i + 1];
    if (arr[i + 2] > max[2]) max[2] = arr[i + 2];
  }
  return { min, max };
}

function eulerXToQuat(rad: number): [number, number, number, number] {
  return [Math.sin(rad * 0.5), 0, 0, Math.cos(rad * 0.5)];
}
function eulerZToQuat(rad: number): [number, number, number, number] {
  return [0, 0, Math.sin(rad * 0.5), Math.cos(rad * 0.5)];
}

/**
 * Builds an articulated glTF 2.0 binary (.glb) human anatomy model with:
 * - Upper-arm / Elbow / Forearm and Thigh / Knee / Shin joint hierarchy
 * - Lyfta-style Essential (Teal) vs Secondary (Gold) vs Recovery PBR materials
 * - Studio floor disc & biomechanical keyframe animations
 */
export function buildAnatomicalHumanGlb(opts: AnatomyGlbOptions): Uint8Array {
  const primarySet = new Set(opts.primaryMuscles ?? []);
  const secondarySet = new Set(opts.secondaryMuscles ?? []);

  const materialForMuscle = (m: MuscleGroupId) => {
    if (opts.mode === 'recovery') {
      const pct = opts.recoveryPercents?.[m] ?? 100;
      const isSel = opts.selectedMuscle === m;
      const boost = isSel ? 0.72 : 0.28;
      if (pct >= 85) {
        return {
          pbrMetallicRoughness: {
            baseColorFactor: [0.18, 0.85, 0.76, 1],
            metallicFactor: 0.14,
            roughnessFactor: 0.34,
          },
          emissiveFactor: [0.06 * boost, 0.78 * boost, 0.7 * boost],
        };
      }
      if (pct >= 45) {
        return {
          pbrMetallicRoughness: {
            baseColorFactor: [0.92, 0.74, 0.42, 1],
            metallicFactor: 0.14,
            roughnessFactor: 0.36,
          },
          emissiveFactor: [0.78 * boost, 0.56 * boost, 0.18 * boost],
        };
      }
      return {
        pbrMetallicRoughness: {
          baseColorFactor: [0.95, 0.48, 0.14, 1],
          metallicFactor: 0.12,
          roughnessFactor: 0.38,
        },
        emissiveFactor: [0.88 * boost, 0.35 * boost, 0.06 * boost],
      };
    }

    if (primarySet.has(m)) {
      return {
        pbrMetallicRoughness: {
          baseColorFactor: [0.18, 0.88, 0.78, 1],
          metallicFactor: 0.16,
          roughnessFactor: 0.28,
        },
        emissiveFactor: [0.08, 0.68, 0.58],
      };
    }
    if (secondarySet.has(m)) {
      return {
        pbrMetallicRoughness: {
          baseColorFactor: [0.92, 0.73, 0.41, 1],
          metallicFactor: 0.15,
          roughnessFactor: 0.34,
        },
        emissiveFactor: [0.48, 0.34, 0.09],
      };
    }
    return {
      pbrMetallicRoughness: {
        baseColorFactor: [0.28, 0.34, 0.44, 1],
        metallicFactor: 0.08,
        roughnessFactor: 0.48,
      },
    };
  };

  const materials = [
    {
      name: 'neutral_body',
      pbrMetallicRoughness: {
        baseColorFactor: [0.24, 0.29, 0.38, 1],
        metallicFactor: 0.08,
        roughnessFactor: 0.48,
      },
    },
    { name: 'chest_mat', ...materialForMuscle('chest') },
    { name: 'back_mat', ...materialForMuscle('back') },
    { name: 'shoulders_mat', ...materialForMuscle('shoulders') },
    { name: 'arms_mat', ...materialForMuscle('arms') },
    { name: 'legs_mat', ...materialForMuscle('legs') },
    { name: 'core_mat', ...materialForMuscle('core') },
    {
      name: 'gold_equipment',
      pbrMetallicRoughness: {
        baseColorFactor: [0.92, 0.74, 0.42, 1],
        metallicFactor: 0.85,
        roughnessFactor: 0.22,
      },
    },
    {
      name: 'studio_floor',
      pbrMetallicRoughness: {
        baseColorFactor: [0.08, 0.12, 0.17, 1],
        metallicFactor: 0.2,
        roughnessFactor: 0.65,
      },
    },
  ];

  const headNeckGeom = mergeGeometries([
    { geom: createEllipsoid(0.105, 0.125, 0.115), offset: [0, 0.74, 0] },
    { geom: createEllipsoid(0.052, 0.07, 0.052), offset: [0, 0.59, 0] },
  ]);
  const chestGeom = mergeGeometries([
    { geom: createEllipsoid(0.118, 0.098, 0.085, 12, 16, 0.9, 1.06), offset: [-0.098, 0.40, 0.055] },
    { geom: createEllipsoid(0.118, 0.098, 0.085, 12, 16, 0.9, 1.06), offset: [0.098, 0.40, 0.055] },
  ]);
  const backGeom = mergeGeometries([
    { geom: createEllipsoid(0.122, 0.155, 0.075, 12, 16, 1.15, 0.75), offset: [-0.09, 0.37, -0.055] },
    { geom: createEllipsoid(0.122, 0.155, 0.075, 12, 16, 1.15, 0.75), offset: [0.09, 0.37, -0.055] },
    { geom: createEllipsoid(0.105, 0.085, 0.06), offset: [0, 0.49, -0.05] },
  ]);
  const coreGeom = mergeGeometries([
    { geom: createEllipsoid(0.055, 0.048, 0.045), offset: [-0.054, 0.24, 0.065] },
    { geom: createEllipsoid(0.055, 0.048, 0.045), offset: [0.054, 0.24, 0.065] },
    { geom: createEllipsoid(0.052, 0.048, 0.045), offset: [-0.05, 0.14, 0.06] },
    { geom: createEllipsoid(0.052, 0.048, 0.045), offset: [0.05, 0.14, 0.06] },
    { geom: createEllipsoid(0.148, 0.09, 0.10), offset: [0, 0.02, 0] },
  ]);
  const shoulderGeom = createEllipsoid(0.084, 0.086, 0.084);
  const upperArmGeom = createEllipsoid(0.062, 0.145, 0.062, 12, 14, 1.06, 0.84),
    forearmGeom = createEllipsoid(0.046, 0.135, 0.046, 12, 14, 1.02, 0.68);
  const thighGeom = createEllipsoid(0.088, 0.21, 0.09, 12, 16, 1.1, 0.78);
  const shinGeom = createEllipsoid(0.058, 0.185, 0.062, 12, 14, 1.05, 0.65);
  const barbellGeom = mergeGeometries([
    { geom: createCylinderX(0.016, 1.28), offset: [0, 0, 0] },
    { geom: createCylinderX(0.098, 0.048), offset: [-0.54, 0, 0] },
    { geom: createCylinderX(0.098, 0.048), offset: [0.54, 0, 0] },
    { geom: createCylinderX(0.072, 0.036), offset: [-0.59, 0, 0] },
    { geom: createCylinderX(0.072, 0.036), offset: [0.59, 0, 0] },
  ]);
  const floorGeom = createDiscY(0.75, 0.02);

  const rawMeshes: Array<{ geom: MeshGeometry; matIdx: number }> = [
    { geom: headNeckGeom, matIdx: 0 }, // 0
    { geom: chestGeom, matIdx: 1 },    // 1
    { geom: backGeom, matIdx: 2 },     // 2
    { geom: coreGeom, matIdx: 6 },     // 3
    { geom: shoulderGeom, matIdx: 3 }, // 4
    { geom: upperArmGeom, matIdx: 4 }, // 5
    { geom: forearmGeom, matIdx: 4 },  // 6
    { geom: thighGeom, matIdx: 5 },    // 7
    { geom: shinGeom, matIdx: 5 },     // 8
    { geom: barbellGeom, matIdx: 7 },  // 9
    { geom: floorGeom, matIdx: 8 },    // 10
  ];

  const chunks: Uint8Array[] = [];
  let byteOffset = 0;
  const bufferViews: Array<Record<string, unknown>> = [];
  const accessors: Array<Record<string, unknown>> = [];

  const appendData = (typed: ArrayBufferView, target?: number) => {
    const u8 = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength);
    const viewIndex = bufferViews.length;
    bufferViews.push({
      buffer: 0,
      byteOffset,
      byteLength: u8.byteLength,
      ...(target ? { target } : {}),
    });
    chunks.push(u8);
    byteOffset += u8.byteLength;
    const pad = (4 - (byteOffset % 4)) % 4;
    if (pad > 0) {
      chunks.push(new Uint8Array(pad));
      byteOffset += pad;
    }
    return viewIndex;
  };

  const meshesJson = rawMeshes.map(({ geom, matIdx }) => {
    const posView = appendData(geom.positions, 34962);
    const normView = appendData(geom.normals, 34962);
    const idxView = appendData(geom.indices, 34963);
    const { min, max } = computeMinMaxVec3(geom.positions);

    const posAcc = accessors.length;
    accessors.push({
      bufferView: posView,
      componentType: 5126,
      count: geom.positions.length / 3,
      type: 'VEC3',
      min,
      max,
    });
    const normAcc = accessors.length;
    accessors.push({
      bufferView: normView,
      componentType: 5126,
      count: geom.normals.length / 3,
      type: 'VEC3',
    });
    const idxAcc = accessors.length;
    accessors.push({
      bufferView: idxView,
      componentType: 5123,
      count: geom.indices.length,
      type: 'SCALAR',
    });

    return {
      primitives: [
        {
          attributes: { POSITION: posAcc, NORMAL: normAcc },
          indices: idxAcc,
          material: matIdx,
        },
      ],
    };
  });

  const motion = opts.motionType ?? 'push_horizontal';
  const isBench =
    opts.mode === 'exercise' && (motion === 'push_horizontal' || motion === 'push_incline');
  const isPlank = opts.mode === 'exercise' && motion === 'core_plank';

  const rootRot: [number, number, number, number] = isBench
    ? eulerXToQuat(-Math.PI * 0.44)
    : isPlank
      ? eulerZToQuat(Math.PI * 0.42)
      : [0, 0, 0, 1];

  // Articulated hierarchy with Elbow (10,11) & Knee (14,15) joints!
  const nodes: Array<Record<string, unknown>> = [
    {
      name: 'Root',
      translation: [0, 0.08, 0],
      rotation: rootRot,
      children: [1, 12, 13, ...(opts.showBarbell ? [16] : [])],
    }, // 0
    { name: 'Torso', translation: [0, 0, 0], children: [2, 3, 4, 5, 6, 7] }, // 1
    { name: 'HeadNeck', mesh: 0 }, // 2
    { name: 'Chest', mesh: 1 }, // 3
    { name: 'Back', mesh: 2 }, // 4
    { name: 'Core', mesh: 3 }, // 5
    { name: 'LShoulder', mesh: 4, translation: [-0.26, 0.43, 0], children: [8] }, // 6
    { name: 'RShoulder', mesh: 4, translation: [0.26, 0.43, 0], children: [9] }, // 7
    { name: 'LUpperArm', mesh: 5, translation: [0, -0.14, 0], children: [10] }, // 8
    { name: 'RUpperArm', mesh: 5, translation: [0, -0.14, 0], children: [11] }, // 9
    { name: 'LForearm', mesh: 6, translation: [0, -0.26, 0] }, // 10
    { name: 'RForearm', mesh: 6, translation: [0, -0.26, 0] }, // 11
    { name: 'LThigh', mesh: 7, translation: [-0.11, -0.22, 0], children: [14] }, // 12
    { name: 'RThigh', mesh: 7, translation: [0.11, -0.22, 0], children: [15] }, // 13
    { name: 'LShin', mesh: 8, translation: [0, -0.38, 0] }, // 14
    { name: 'RShin', mesh: 8, translation: [0, -0.38, 0] }, // 15
    { name: 'Barbell', mesh: 9, translation: [0, 0.55, 0.25] }, // 16
    { name: 'StudioFloor', mesh: 10, translation: [0, -0.78, 0] }, // 17
  ];

  const times = new Float32Array([0, 1.0, 2.0]);
  const timeAcc = accessors.length;
  accessors.push({
    bufferView: appendData(times),
    componentType: 5126,
    count: 3,
    type: 'SCALAR',
    min: [0],
    max: [2.0],
  });

  const samplers: Array<Record<string, unknown>> = [];
  const channels: Array<Record<string, unknown>> = [];

  const addAnimChannel = (
    node: number,
    path: 'translation' | 'rotation',
    values: Float32Array
  ) => {
    const outAcc = accessors.length;
    accessors.push({
      bufferView: appendData(values),
      componentType: 5126,
      count: 3,
      type: path === 'translation' ? 'VEC3' : 'VEC4',
    });
    const samplerIdx = samplers.length;
    samplers.push({ input: timeAcc, output: outAcc, interpolation: 'LINEAR' });
    channels.push({ sampler: samplerIdx, target: { node, path } });
  };

  if (opts.mode === 'recovery') {
    addAnimChannel(1, 'translation', new Float32Array([0, 0, 0, 0, 0.014, 0, 0, 0, 0]));
  } else {
    switch (motion) {
      case 'squat':
        addAnimChannel(1, 'translation', new Float32Array([0, 0, 0, 0, -0.22, -0.06, 0, 0, 0]));
        addAnimChannel(12, 'rotation', new Float32Array([...eulerXToQuat(0), ...eulerXToQuat(-0.85), ...eulerXToQuat(0)]));
        addAnimChannel(13, 'rotation', new Float32Array([...eulerXToQuat(0), ...eulerXToQuat(-0.85), ...eulerXToQuat(0)]));
        addAnimChannel(14, 'rotation', new Float32Array([...eulerXToQuat(0), ...eulerXToQuat(0.85), ...eulerXToQuat(0)]));
        addAnimChannel(15, 'rotation', new Float32Array([...eulerXToQuat(0), ...eulerXToQuat(0.85), ...eulerXToQuat(0)]));
        if (opts.showBarbell) {
          addAnimChannel(16, 'translation', new Float32Array([0, 0.48, -0.06, 0, 0.26, -0.12, 0, 0.48, -0.06]));
        }
        break;
      case 'hinge':
        addAnimChannel(1, 'rotation', new Float32Array([...eulerXToQuat(0.05), ...eulerXToQuat(0.8), ...eulerXToQuat(0.05)]));
        if (opts.showBarbell) {
          addAnimChannel(16, 'translation', new Float32Array([0, -0.02, 0.18, 0, 0.22, 0.24, 0, -0.02, 0.18]));
        }
        break;
      case 'curl':
        // True elbow flexion!
        addAnimChannel(10, 'rotation', new Float32Array([...eulerXToQuat(0), ...eulerXToQuat(-1.85), ...eulerXToQuat(0)]));
        addAnimChannel(11, 'rotation', new Float32Array([...eulerXToQuat(0), ...eulerXToQuat(-1.85), ...eulerXToQuat(0)]));
        break;
      case 'tricep':
        addAnimChannel(6, 'rotation', new Float32Array([...eulerXToQuat(-2.8), ...eulerXToQuat(-2.8), ...eulerXToQuat(-2.8)]));
        addAnimChannel(7, 'rotation', new Float32Array([...eulerXToQuat(-2.8), ...eulerXToQuat(-2.8), ...eulerXToQuat(-2.8)]));
        addAnimChannel(10, 'rotation', new Float32Array([...eulerXToQuat(1.4), ...eulerXToQuat(0.1), ...eulerXToQuat(1.4)]));
        addAnimChannel(11, 'rotation', new Float32Array([...eulerXToQuat(1.4), ...eulerXToQuat(0.1), ...eulerXToQuat(1.4)]));
        break;
      case 'press_overhead':
        addAnimChannel(6, 'rotation', new Float32Array([...eulerXToQuat(-1.5), ...eulerXToQuat(-2.85), ...eulerXToQuat(-1.5)]));
        addAnimChannel(7, 'rotation', new Float32Array([...eulerXToQuat(-1.5), ...eulerXToQuat(-2.85), ...eulerXToQuat(-1.5)]));
        if (opts.showBarbell) {
          addAnimChannel(16, 'translation', new Float32Array([0, 0.55, 0.12, 0, 0.94, 0.06, 0, 0.55, 0.12]));
        }
        break;
      case 'push_horizontal':
      case 'push_incline':
        addAnimChannel(6, 'rotation', new Float32Array([...eulerXToQuat(-0.85), ...eulerXToQuat(-1.65), ...eulerXToQuat(-0.85)]));
        addAnimChannel(7, 'rotation', new Float32Array([...eulerXToQuat(-0.85), ...eulerXToQuat(-1.65), ...eulerXToQuat(-0.85)]));
        if (opts.showBarbell) {
          addAnimChannel(16, 'translation', new Float32Array([0, 0.42, 0.22, 0, 0.68, 0.22, 0, 0.42, 0.22]));
        }
        break;
      case 'pull_vertical':
        addAnimChannel(0, 'translation', new Float32Array([0, 0.04, 0, 0, 0.28, 0, 0, 0.04, 0]));
        addAnimChannel(6, 'rotation', new Float32Array([...eulerZToQuat(2.6), ...eulerZToQuat(1.2), ...eulerZToQuat(2.6)]));
        addAnimChannel(7, 'rotation', new Float32Array([...eulerZToQuat(-2.6), ...eulerZToQuat(-1.2), ...eulerZToQuat(-2.6)]));
        break;
      case 'row_horizontal':
        addAnimChannel(1, 'rotation', new Float32Array([...eulerXToQuat(0.55), ...eulerXToQuat(0.5), ...eulerXToQuat(0.55)]));
        addAnimChannel(6, 'rotation', new Float32Array([...eulerXToQuat(-0.2), ...eulerXToQuat(0.65), ...eulerXToQuat(-0.2)]));
        addAnimChannel(7, 'rotation', new Float32Array([...eulerXToQuat(-0.2), ...eulerXToQuat(0.65), ...eulerXToQuat(-0.2)]));
        break;
      case 'core_plank':
      default:
        addAnimChannel(1, 'translation', new Float32Array([0, 0, 0, 0, 0.02, 0, 0, 0, 0]));
        break;
    }
  }

  const gltf = {
    asset: { version: '2.0', generator: 'MIZAN-AZM-Filament-Builder' },
    scene: 0,
    scenes: [{ nodes: [0, 17] }],
    nodes,
    meshes: meshesJson,
    materials,
    animations: [{ name: 'exercise_loop', channels, samplers }],
    buffers: [{ byteLength: byteOffset }],
    bufferViews,
    accessors,
  };

  const jsonBytes = new TextEncoder().encode(JSON.stringify(gltf));
  const jsonPad = (4 - (jsonBytes.byteLength % 4)) % 4;
  const jsonChunkLen = jsonBytes.byteLength + jsonPad;
  const binChunkLen = byteOffset;
  const totalLen = 12 + 8 + jsonChunkLen + 8 + binChunkLen;

  const out = new Uint8Array(totalLen);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, totalLen, true);

  view.setUint32(12, jsonChunkLen, true);
  view.setUint32(16, 0x4e4f534a, true);
  out.set(jsonBytes, 20);
  for (let i = 0; i < jsonPad; i += 1) {
    out[20 + jsonBytes.byteLength + i] = 0x20;
  }

  const binHeaderOffset = 20 + jsonChunkLen;
  view.setUint32(binHeaderOffset, binChunkLen, true);
  view.setUint32(binHeaderOffset + 4, 0x004e4942, true);
  let cursor = binHeaderOffset + 8;
  for (const c of chunks) {
    out.set(c, cursor);
    cursor += c.byteLength;
  }

  return out;
}
