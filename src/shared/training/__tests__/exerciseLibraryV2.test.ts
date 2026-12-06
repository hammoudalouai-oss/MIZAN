import { describe, expect, it } from 'vitest';
import {
  ALL_MUSCLE_IDS,
  ENGAGEMENT_WEIGHT,
  type EngagementLevel,
  type MuscleId,
} from '../trainingScience';
import {
  AZM_EXERCISE_LIBRARY_V2,
  EXERCISE_V2_BY_ID,
  buildLibraryMuscleResolver,
  getPrimaryGroup6ForExercise,
} from '../exerciseLibraryV2';

describe('ExerciseV2 Library (60 reviewed exercises)', () => {
  it('contains all 60 unique exercises with valid schema fields', () => {
    expect(AZM_EXERCISE_LIBRARY_V2).toHaveLength(60);
    const ids = new Set(AZM_EXERCISE_LIBRARY_V2.map((e) => e.id));
    expect(ids.size).toBe(60);

    const muscleSet = new Set<MuscleId>(ALL_MUSCLE_IDS);
    for (const ex of AZM_EXERCISE_LIBRARY_V2) {
      expect(ex.nameAr.trim().length).toBeGreaterThan(2);
      expect(ex.nameEn.trim().length).toBeGreaterThan(2);
      expect(ex.repRange[0]).toBeGreaterThan(0);
      expect(ex.repRange[1]).toBeGreaterThanOrEqual(ex.repRange[0]);
      expect(ex.incrementKg).toBeGreaterThan(0);
      expect(ex.targetRpe).toBeGreaterThanOrEqual(6);
      expect(ex.targetRpe).toBeLessThanOrEqual(10);

      const entries = Object.entries(ex.muscles) as Array<[MuscleId, EngagementLevel]>;
      expect(entries.length).toBeGreaterThanOrEqual(1);
      const hasPrimary = entries.some(([, lvl]) => lvl === 'primary');
      expect(hasPrimary).toBe(true);

      for (const [mId, lvl] of entries) {
        expect(muscleSet.has(mId)).toBe(true);
        expect(ENGAGEMENT_WEIGHT[lvl]).toBeGreaterThan(0);
      }
      expect(getPrimaryGroup6ForExercise(ex)).toBeTruthy();
    }
  });

  it('covers every muscle in the 28-muscle taxonomy across the 60 exercises', () => {
    const seen = new Set<MuscleId>();
    for (const ex of AZM_EXERCISE_LIBRARY_V2) {
      for (const mId of Object.keys(ex.muscles) as MuscleId[]) {
        seen.add(mId);
      }
    }
    expect(seen.size).toBe(28);
  });

  it('resolves exercises accurately by id or English/Arabic name', () => {
    const resolve = buildLibraryMuscleResolver();
    expect(resolve('bench_press', '')).toEqual(EXERCISE_V2_BY_ID.bench_press.muscles);
    expect(resolve(undefined, 'Romanian Deadlift')).toEqual(EXERCISE_V2_BY_ID.rdl.muscles);
    expect(resolve(undefined, 'ضغط صدر عالي بالدمبل')).toEqual(
      EXERCISE_V2_BY_ID.incline_db.muscles
    );
  });
});
