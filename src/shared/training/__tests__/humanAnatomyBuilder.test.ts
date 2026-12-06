import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ALL_MUSCLE_IDS } from '../trainingScience';
import { buildProceduralHumanAnatomy } from '../three/humanAnatomyBuilder';

describe('buildProceduralHumanAnatomy', () => {
  it('registers all 28 muscles and continuous core/joint bridges with finite geometry', () => {
    const handle = buildProceduralHumanAnatomy();

    for (const id of ALL_MUSCLE_IDS) {
      const meshes = handle.muscleMeshes.get(id);
      expect(meshes, `missing meshes for ${id}`).toBeDefined();
      expect(meshes!.length).toBeGreaterThan(0);
    }

    const coreJoints = [
      handle.joints.pelvis,
      handle.joints.spine,
      handle.joints.chest,
      handle.joints.neck,
      handle.joints.head,
      handle.joints.shoulderL,
      handle.joints.shoulderR,
      handle.joints.upperArmL,
      handle.joints.upperArmR,
      handle.joints.forearmL,
      handle.joints.forearmR,
      handle.joints.handL,
      handle.joints.handR,
      handle.joints.thighL,
      handle.joints.thighR,
      handle.joints.shinL,
      handle.joints.shinR,
      handle.joints.footL,
      handle.joints.footR,
    ];

    for (const group of coreJoints) {
      const coreMesh = group.children.find((c) => c.name.startsWith('core_'));
      expect(coreMesh, `missing core bridge on ${group.name}`).toBeDefined();
    }

    for (const mode of ['skin', 'superficial', 'deep'] as const) {
      handle.setLayerMode(mode);
      for (const group of coreJoints) {
        const coreMesh = group.children.find((c) => c.name.startsWith('core_'));
        expect(coreMesh?.visible).toBe(true);
      }
    }

    handle.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.computeBoundingSphere();
        expect(Number.isFinite(obj.geometry.boundingSphere?.radius)).toBe(true);
      }
    });

    handle.dispose();
  });
});
