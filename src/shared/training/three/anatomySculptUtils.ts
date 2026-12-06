import * as THREE from 'three';

export interface LoftRing {
  y: number;
  rx: number;
  rz: number;
  cx?: number;
  cz?: number;
  /** Flattens positive-Z face (0..1) for athletic chest/abs/quad front planes */
  frontFlat?: number;
  /** Flattens negative-Z face (0..1) for back/hamstring planes */
  backFlat?: number;
  /** Indents sternum/linea alba midline along Z (0..0.35) */
  midlineCrease?: number;
}

/**
 * Generates a closed, smoothly shaded anatomical BufferGeometry by lofting
 * elliptical/sculpted cross-sectional rings along the local Y axis.
 * Computes vertex normals and tangents so procedural bump/normal maps follow
 * natural longitudinal muscle fibers.
 */
export function createLoftedSegment(
  rings: LoftRing[],
  radialSegments = 20,
  capEnds = true
): THREE.BufferGeometry {
  const cols = radialSegments + 1;
  const ringCount = rings.length;
  const extraCenterVerts = capEnds ? 2 : 0;
  const totalVerts = ringCount * cols + extraCenterVerts;

  const positions = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices: number[] = [];

  for (let r = 0; r < ringCount; r += 1) {
    const ring = rings[r];
    const v = ringCount > 1 ? r / (ringCount - 1) : 0;
    const cx = ring.cx ?? 0;
    const cz = ring.cz ?? 0;
    const frontFlat = ring.frontFlat ?? 0;
    const backFlat = ring.backFlat ?? 0;
    const crease = ring.midlineCrease ?? 0;

    for (let c = 0; c <= radialSegments; c += 1) {
      const u = c / radialSegments;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      let x = cosT * ring.rx;
      let z = sinT * ring.rz;

      if (frontFlat > 0 && sinT > 0) {
        const flatten = 1 - frontFlat * Math.pow(sinT, 2) * 0.34;
        z *= flatten;
      }
      if (backFlat > 0 && sinT < 0) {
        const flatten = 1 - backFlat * Math.pow(-sinT, 2) * 0.3;
        z *= flatten;
      }
      if (crease > 0 && Math.abs(cosT) < 0.35 && sinT > 0.2) {
        const notch = Math.cos((Math.abs(cosT) / 0.35) * (Math.PI / 2));
        z -= ring.rz * crease * notch * sinT;
      }

      const idx = r * cols + c;
      positions[idx * 3] = cx + x;
      positions[idx * 3 + 1] = ring.y;
      positions[idx * 3 + 2] = cz + z;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;
    }
  }

  for (let r = 0; r < ringCount - 1; r += 1) {
    for (let c = 0; c < radialSegments; c += 1) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      indices.push(a, d, b);
      indices.push(b, d, e);
    }
  }

  if (capEnds && ringCount >= 2) {
    const bottomCenterIdx = ringCount * cols;
    const topCenterIdx = bottomCenterIdx + 1;
    const first = rings[0];
    const last = rings[ringCount - 1];

    positions[bottomCenterIdx * 3] = first.cx ?? 0;
    positions[bottomCenterIdx * 3 + 1] = first.y;
    positions[bottomCenterIdx * 3 + 2] = first.cz ?? 0;
    uvs[bottomCenterIdx * 2] = 0.5;
    uvs[bottomCenterIdx * 2 + 1] = 0;

    positions[topCenterIdx * 3] = last.cx ?? 0;
    positions[topCenterIdx * 3 + 1] = last.y;
    positions[topCenterIdx * 3 + 2] = last.cz ?? 0;
    uvs[topCenterIdx * 2] = 0.5;
    uvs[topCenterIdx * 2 + 1] = 1;

    for (let c = 0; c < radialSegments; c += 1) {
      indices.push(bottomCenterIdx, c, c + 1);
      const topRowStart = (ringCount - 1) * cols;
      indices.push(topCenterIdx, topRowStart + c + 1, topRowStart + c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  try {
    geo.computeTangents();
  } catch {
    // Non-critical if degenerate cap UV
  }
  return geo;
}

/**
 * Generates an anatomical tapered spindle/shell muscle belly along Y,
 * with configurable front/back flattening, asymmetry/pinch at tendons, and
 * slight arc curvature so muscle bellies hug the underlying body core cleanly.
 */
export function createContouredMuscleBell(opts: {
  length: number;
  width: number;
  depth: number;
  /** Curvature bow along +Z/-Z (positive curves forward around chest/limb) */
  arcZ?: number;
  /** Curvature along X */
  arcX?: number;
  /** Peak shift along -0.4..0.4 of length (e.g. +0.18 for teardrop quads/calves) */
  peakShift?: number;
  /** Taper thickness at ends (0.08..0.45) */
  endTaper?: number;
  frontFlat?: number;
  backFlat?: number;
  radialSegments?: number;
}): THREE.BufferGeometry {
  const {
    length,
    width,
    depth,
    arcZ = 0,
    arcX = 0,
    peakShift = 0,
    endTaper = 0.16,
    frontFlat = 0.12,
    backFlat = 0.18,
    radialSegments = 18,
  } = opts;

  const steps = 9;
  const rings: LoftRing[] = [];
  for (let i = 0; i < steps; i += 1) {
    const t = i / (steps - 1); // 0..1 bottom to top
    const centered = t * 2 - 1; // -1..1
    const shifted = Math.max(-1, Math.min(1, centered - peakShift * (1 - centered * centered)));
    const bell = Math.cos((shifted * Math.PI) / 2);
    const profile = endTaper + (1 - endTaper) * Math.pow(Math.max(0, bell), 0.72);
    const y = centered * (length * 0.5);
    const bow = 1 - centered * centered;

    rings.push({
      y,
      rx: Math.max(0.002, width * profile),
      rz: Math.max(0.002, depth * profile),
      cx: arcX * bow,
      cz: arcZ * bow,
      frontFlat,
      backFlat,
    });
  }

  return createLoftedSegment(rings, radialSegments, true);
}

/**
 * Generates a contoured spherical-sector cap (for deltoids, pectorals, glutes)
 * that hugs a joint or torso curvature rather than sticking out like an oval pill.
 */
export function createCurvedMuscleCap(opts: {
  radiusX: number;
  radiusY: number;
  radiusZ: number;
  thickness: number;
  phiStart: number;
  phiLength: number;
  thetaStart: number;
  thetaLength: number;
  segsU?: number;
  segsV?: number;
}): THREE.BufferGeometry {
  const segsU = opts.segsU ?? 14;
  const segsV = opts.segsV ?? 10;
  const cols = segsU + 1;
  const rows = segsV + 1;
  const halfCount = cols * rows;
  const positions = new Float32Array(halfCount * 2 * 3);
  const uvs = new Float32Array(halfCount * 2 * 2);
  const indices: number[] = [];

  for (let r = 0; r < rows; r += 1) {
    const v = r / segsV;
    const theta = opts.thetaStart + v * opts.thetaLength;
    const edgeV = Math.sin(v * Math.PI);

    for (let c = 0; c < cols; c += 1) {
      const u = c / segsU;
      const phi = opts.phiStart + u * opts.phiLength;
      const edgeU = Math.sin(u * Math.PI);
      const bevel = Math.pow(Math.max(0.04, edgeU * edgeV), 0.45);

      const nx = Math.sin(theta) * Math.sin(phi);
      const ny = Math.cos(theta);
      const nz = Math.sin(theta) * Math.cos(phi);

      const outerOffset = opts.thickness * bevel;
      const innerOffset = -opts.thickness * 0.25;

      const outerIdx = r * cols + c;
      positions[outerIdx * 3] = nx * (opts.radiusX + outerOffset);
      positions[outerIdx * 3 + 1] = ny * (opts.radiusY + outerOffset);
      positions[outerIdx * 3 + 2] = nz * (opts.radiusZ + outerOffset);
      uvs[outerIdx * 2] = u;
      uvs[outerIdx * 2 + 1] = v;

      const innerIdx = halfCount + outerIdx;
      positions[innerIdx * 3] = nx * (opts.radiusX + innerOffset);
      positions[innerIdx * 3 + 1] = ny * (opts.radiusY + innerOffset);
      positions[innerIdx * 3 + 2] = nz * (opts.radiusZ + innerOffset);
      uvs[innerIdx * 2] = u;
      uvs[innerIdx * 2 + 1] = v;
    }
  }

  // Outer surface
  for (let r = 0; r < segsV; r += 1) {
    for (let c = 0; c < segsU; c += 1) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      indices.push(a, d, b, b, d, e);

      const ia = halfCount + a;
      const ib = halfCount + b;
      const id = halfCount + d;
      const ie = halfCount + e;
      indices.push(ia, ib, id, ib, ie, id);
    }
  }

  // Stitch perimeter edges so shell is watertight
  for (let c = 0; c < segsU; c += 1) {
    const topO1 = c;
    const topO2 = c + 1;
    const topI1 = halfCount + topO1;
    const topI2 = halfCount + topO2;
    indices.push(topO1, topO2, topI1, topO2, topI2, topI1);

    const botRow = segsV * cols;
    const botO1 = botRow + c;
    const botO2 = botRow + c + 1;
    const botI1 = halfCount + botO1;
    const botI2 = halfCount + botO2;
    indices.push(botO1, botI1, botO2, botO2, botI1, botI2);
  }
  for (let r = 0; r < segsV; r += 1) {
    const leftO1 = r * cols;
    const leftO2 = (r + 1) * cols;
    const leftI1 = halfCount + leftO1;
    const leftI2 = halfCount + leftO2;
    indices.push(leftO1, leftI1, leftO2, leftO2, leftI1, leftI2);

    const rightO1 = r * cols + segsU;
    const rightO2 = (r + 1) * cols + segsU;
    const rightI1 = halfCount + rightO1;
    const rightI2 = halfCount + rightO2;
    indices.push(rightO1, rightO2, rightI1, rightO2, rightI2, rightI1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  try {
    geo.computeTangents();
  } catch {
    // Non-critical
  }
  return geo;
}

export interface AnatomyProceduralTextures {
  fiberBumpMap: THREE.CanvasTexture | null;
  obsidianRoughnessMap: THREE.CanvasTexture | null;
  contactShadowMap: THREE.CanvasTexture | null;
  dispose: () => void;
}

/**
 * Generates lightweight procedural CanvasTextures (no external images, 100% offline):
 * - Muscle fiber longitudinal striation bump map (NoColorSpace linear data)
 * - Micro-matte roughness variation for obsidian mannequin core (NoColorSpace)
 * - Soft radial podium contact shadow map (SRGBColorSpace)
 */
export function createAnatomyTextures(): AnatomyProceduralTextures {
  if (typeof document === 'undefined') {
    return {
      fiberBumpMap: null,
      obsidianRoughnessMap: null,
      contactShadowMap: null,
      dispose: () => undefined,
    };
  }

  // 1. Muscle fiber longitudinal striation bump map (256x256)
  const fiberCanvas = document.createElement('canvas');
  fiberCanvas.width = 256;
  fiberCanvas.height = 256;
  const fCtx = fiberCanvas.getContext('2d');
  let fiberBumpMap: THREE.CanvasTexture | null = null;
  if (fCtx) {
    fCtx.fillStyle = '#808080';
    fCtx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 4) {
      const wave = Math.sin((x / 256) * Math.PI * 32);
      const tone = Math.round(128 + wave * 34);
      fCtx.fillStyle = `rgb(${tone},${tone},${tone})`;
      fCtx.fillRect(x, 0, 2, 256);
    }
    // Subtle cross-grain to soften digital banding
    fCtx.fillStyle = 'rgba(255,255,255,0.04)';
    for (let y = 0; y < 256; y += 6) {
      fCtx.fillRect(0, y, 256, 1);
    }
    fiberBumpMap = new THREE.CanvasTexture(fiberCanvas);
    fiberBumpMap.wrapS = THREE.RepeatWrapping;
    fiberBumpMap.wrapT = THREE.RepeatWrapping;
    fiberBumpMap.repeat.set(2, 1);
  }

  // 2. Matte obsidian micro-roughness map (128x128)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 128;
  roughCanvas.height = 128;
  const rCtx = roughCanvas.getContext('2d');
  let obsidianRoughnessMap: THREE.CanvasTexture | null = null;
  if (rCtx) {
    rCtx.fillStyle = '#C4C4C4';
    rCtx.fillRect(0, 0, 128, 128);
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 650; i += 1) {
      const x = Math.floor(rand() * 128);
      const y = Math.floor(rand() * 128);
      const v = Math.round(170 + rand() * 55);
      rCtx.fillStyle = `rgb(${v},${v},${v})`;
      rCtx.fillRect(x, y, 2, 2);
    }
    obsidianRoughnessMap = new THREE.CanvasTexture(roughCanvas);
    obsidianRoughnessMap.wrapS = THREE.RepeatWrapping;
    obsidianRoughnessMap.wrapT = THREE.RepeatWrapping;
    obsidianRoughnessMap.repeat.set(3, 3);
  }

  // 3. Radial grounded contact shadow (256x256)
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256;
  shadowCanvas.height = 256;
  const sCtx = shadowCanvas.getContext('2d');
  let contactShadowMap: THREE.CanvasTexture | null = null;
  if (sCtx) {
    const grad = sCtx.createRadialGradient(128, 128, 16, 128, 128, 124);
    grad.addColorStop(0, 'rgba(3, 5, 8, 0.85)');
    grad.addColorStop(0.45, 'rgba(5, 7, 12, 0.45)');
    grad.addColorStop(1, 'rgba(5, 7, 12, 0)');
    sCtx.fillStyle = grad;
    sCtx.fillRect(0, 0, 256, 256);
    contactShadowMap = new THREE.CanvasTexture(shadowCanvas);
    contactShadowMap.colorSpace = THREE.SRGBColorSpace;
  }

  return {
    fiberBumpMap,
    obsidianRoughnessMap,
    contactShadowMap,
    dispose: () => {
      fiberBumpMap?.dispose();
      obsidianRoughnessMap?.dispose();
      contactShadowMap?.dispose();
    },
  };
}
