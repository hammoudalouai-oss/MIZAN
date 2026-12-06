import { describe, expect, it } from 'vitest';
import {
  AZM_HANDOFF_LINK_MAX_BYTES,
  buildCompletedWorkout,
  calculateUnitPlatesPerSide,
  displayToKg,
  encodeVerifiedHandoffV2,
  kgToDisplay,
  localDateKey,
  type CoreExerciseBlock,
} from '../workoutSession';

function makeBlock(doneFlags: boolean[]): CoreExerciseBlock {
  return {
    exercise: {
      id: 'bench_press',
      nameAr: 'ضغط صدر',
      nameEn: 'Barbell Bench Press',
      muscle: 'chest',
    },
    sets: doneFlags.map((done, idx) => ({
      id: `s_${idx}`,
      weightKg: 60 + idx * 5,
      reps: 8 + idx,
      type: 'working',
      done,
    })),
  };
}

describe('AZM Strict Completed-Set Save & Core Math', () => {
  it('saves nothing (returns null) when 0 of 5 sets are checked', () => {
    const blocks = [makeBlock([false, false, false, false, false])];
    const saved = buildCompletedWorkout(blocks, new Date('2026-12-06T12:00:00Z'));
    expect(saved).toBeNull();
  });

  it('saves exactly 2 sets when 2 of 5 sets are checked', () => {
    // checked sets: idx 1 (65kg x 9 = 585) and idx 3 (75kg x 11 = 825) -> total 1410
    const blocks = [makeBlock([false, true, false, true, false])];
    const saved = buildCompletedWorkout(blocks, new Date('2026-12-06T12:00:00Z'));
    expect(saved).not.toBeNull();
    expect(saved?.exercises).toHaveLength(1);
    expect(saved?.exercises[0]?.sets).toBe(2);
    expect(saved?.exercises[0]?.weightKg).toBe(75);
    expect(saved?.exercises[0]?.reps).toBe(10);
    expect(saved?.totalVolumeKg).toBe(585 + 825);
  });

  it('uses local device date key without UTC midnight shift', () => {
    expect(localDateKey(new Date(2026, 11, 6, 0, 15, 0))).toBe('2026-12-06');
  });

  it('converts kg/lbs cleanly and calculates 20kg vs 45lb barbell plates', () => {
    const lbs = kgToDisplay(100, 'lbs');
    expect(lbs).toBeCloseTo(220.5, 1);
    expect(displayToKg(lbs, 'lbs')).toBeCloseTo(100, 0);

    expect(calculateUnitPlatesPerSide(100, 'kg')).toEqual({
      barWeight: 20,
      plates: [25, 15],
    });
    expect(calculateUnitPlatesPerSide(135, 'lbs')).toEqual({
      barWeight: 45,
      plates: [45],
    });
  });

  it('encodes v2 handoff with /ingest# fragment and detects >8KB link limit', () => {
    const small = buildCompletedWorkout([makeBlock([true, true])], new Date('2026-12-06T12:00:00Z'))!;
    const bundle = encodeVerifiedHandoffV2(small, 'https://mizan.run.app');
    expect(bundle.ingestUrl.startsWith('https://mizan.run.app/ingest#')).toBe(true);
    expect(bundle.ingestUrl).not.toContain('?');
    expect(bundle.fitsInLink).toBe(true);

    const hugeWorkout = {
      ...small,
      exercises: Array.from({ length: 30 }, (_, i) => ({
        name: `Very Long Exercise Name Number ${i} ` + 'X'.repeat(240),
        sets: 4,
        reps: 10,
        weightKg: 100,
      })),
    };
    const hugeBundle = encodeVerifiedHandoffV2(hugeWorkout);
    expect(hugeBundle.rawBytes).toBeGreaterThan(AZM_HANDOFF_LINK_MAX_BYTES);
    expect(hugeBundle.fitsInLink).toBe(false);
  });
});
