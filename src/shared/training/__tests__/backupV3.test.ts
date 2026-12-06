import { describe, expect, it } from 'vitest';
import {
  buildBackupV3,
  mergeBackupV3,
  parseAndValidateBackupV3,
  type BackupWorkoutV3,
} from '../backupV3';

describe('Backup v3 Full Sync Engine', () => {
  it('exports and idempotently merges a 2,000-set workout history with zero duplicates on repeated import', () => {
    // 100 sessions * 4 exercises * 5 sets = 2,000 sets
    const now = Date.UTC(2026, 11, 6, 12, 0, 0);
    const workouts: BackupWorkoutV3[] = Array.from({ length: 100 }, (_, wIdx) => ({
      id: `azm_sess_${wIdx}`,
      createdAt: new Date(now - wIdx * 24 * 3600_000).toISOString(),
      muscles: ['chest', 'back'],
      totalVolumeKg: 4200,
      exercises: Array.from({ length: 4 }, (__, eIdx) => ({
        exerciseId: ['bench_press', 'barbell_row', 'squat', 'ohp'][eIdx],
        name: ['Barbell Bench Press', 'Barbell Bent-Over Row', 'Barbell Back Squat', 'Overhead Press'][eIdx],
        sets: 5,
        reps: 8,
        weightKg: 80,
        setDetails: Array.from({ length: 5 }, (___, sIdx) => ({
          weightKg: 80,
          reps: 8,
          rpe: 7.5 + (sIdx % 3) * 0.5,
          type: 'working' as const,
          done: true,
        })),
      })),
    }));

    const exported = buildBackupV3({
      sourceApp: 'azm',
      unit: 'kg',
      workouts,
      deloadHistory: [
        {
          id: 'deload_1',
          appliedAt: new Date(now - 30 * 24 * 3600_000).toISOString(),
          endsAt: new Date(now - 23 * 24 * 3600_000).toISOString(),
          reasons: ['ارتفاع الجهد المدرك'],
        },
      ],
    });

    // Ensure recovery is never synced inside Backup v3
    expect((exported as unknown as Record<string, unknown>).recovery).toBeUndefined();

    const json = JSON.stringify(exported);
    const parsed = parseAndValidateBackupV3(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    expect(parsed.preview.workoutCount).toBe(100);
    expect(parsed.preview.totalSetCount).toBe(2000);
    expect(parsed.preview.deloadCount).toBe(1);

    // Import 1 into empty store
    const first = mergeBackupV3(
      {
        workouts: [],
        customExercises: [],
        routines: [],
        measurements: [],
        prHistory: [],
        deloadHistory: [],
      },
      parsed.backup
    );
    expect(first.addedCounts.workouts).toBe(100);
    expect(first.addedCounts.sets).toBe(2000);
    expect(first.merged.workouts).toHaveLength(100);

    // Import 2 (exact same 2,000-set backup repeated) -> 0 duplicates added!
    const second = mergeBackupV3(first.merged, parsed.backup);
    expect(second.addedCounts.workouts).toBe(0);
    expect(second.addedCounts.sets).toBe(0);
    expect(second.addedCounts.deloadHistory).toBe(0);
    expect(second.merged.workouts).toHaveLength(100);
  });

  it('rejects prototype pollution payloads and wrong schema versions', () => {
    const poisoned =
      '{"schemaVersion":3,"sourceApp":"azm","unit":"kg","workouts":[],"__proto__":{"polluted":true}}';
    const res = parseAndValidateBackupV3(poisoned);
    expect(res.ok).toBe(false);

    const wrongVer = JSON.stringify({ schemaVersion: 1, workouts: [] });
    const res2 = parseAndValidateBackupV3(wrongVer);
    expect(res2.ok).toBe(false);
  });
});
