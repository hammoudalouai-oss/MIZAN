import { describe, expect, it } from 'vitest';
import {
  ALL_MUSCLE_IDS,
  ENGAGEMENT_WEIGHT,
  MUSCLES_28,
  RECOVERY_COLORS,
  collapse28To6Groups,
  computeRecoveryModifierFromMizan,
  detectDeload,
  estimate1RM,
  loadForReps,
  muscleRecovery,
  suggestNextTarget,
  weeklyVolume,
  type EngineWorkoutSession,
} from '../trainingScience';

describe('trainingScience core engine', () => {
  it('defines exactly 28 distinct muscles with expected half-lives by size', () => {
    expect(MUSCLES_28).toHaveLength(28);
    expect(new Set(ALL_MUSCLE_IDS).size).toBe(28);
    for (const m of MUSCLES_28) {
      const expected = m.size === 'large' ? 30 : m.size === 'medium' ? 24 : 18;
      expect(m.halfLifeHours).toBe(expected);
      expect(m.nameAr.length).toBeGreaterThan(2);
    }
    expect(ENGAGEMENT_WEIGHT).toEqual({ primary: 1.0, secondary: 0.5, stabilizer: 0.2 });
  });

  it('calculates RPE-aware e1RM, loadForReps, and excludes >12 effective reps from trends', () => {
    const exact1RM = estimate1RM(100, 1, 10);
    expect(exact1RM.e1rmKg).toBe(100);
    expect(exact1RM.confidence).toBe('high');
    expect(exact1RM.excludeFromTrends).toBe(false);

    const fiveAt8 = estimate1RM(100, 5, 8);
    // effectiveReps = 5 + 2 = 7 -> 100 * (1 + 7/30) = 123.3
    expect(fiveAt8.effectiveReps).toBe(7);
    expect(fiveAt8.e1rmKg).toBe(123.3);
    expect(fiveAt8.confidence).toBe('high');

    const missingRpe = estimate1RM(80, 8);
    expect(missingRpe.assumedRpe).toBe(true);
    expect(missingRpe.confidence).toBe('medium');
    expect(missingRpe.effectiveReps).toBe(10);

    const highRepLowConf = estimate1RM(40, 15, 7);
    expect(highRepLowConf.effectiveReps).toBe(18);
    expect(highRepLowConf.confidence).toBe('low');
    expect(highRepLowConf.excludeFromTrends).toBe(true);

    const targetLoad = loadForReps(123.3, 5, 8, 2.5);
    expect(targetLoad).toBe(100);
  });

  it('executes all double progression branches in suggestNextTarget', () => {
    const inc = suggestNextTarget(
      [
        { weightKg: 80, reps: 10, rpe: 8 },
        { weightKg: 80, reps: 10, rpe: 7.5 },
      ],
      [6, 10],
      8,
      2.5
    );
    expect(inc.reasonCode).toBe('increase_weight');
    expect(inc.weightKg).toBe(82.5);
    expect(inc.reps).toBe(6);
    expect(inc.reasonAr).toBe('زِد الوزن');

    const addRep = suggestNextTarget(
      [{ weightKg: 80, reps: 7, rpe: 8 }],
      [6, 10],
      8,
      2.5
    );
    expect(addRep.reasonCode).toBe('add_rep');
    expect(addRep.weightKg).toBe(80);
    expect(addRep.reps).toBe(8);
    expect(addRep.reasonAr).toBe('أضف تكراراً');

    const hold = suggestNextTarget(
      [{ weightKg: 80, reps: 8, rpe: 9 }],
      [6, 10],
      8,
      2.5
    );
    expect(hold.reasonCode).toBe('hold');
    expect(hold.weightKg).toBe(80);
    expect(hold.reasonAr).toBe('كرّر نفس الوزن');

    const reduce = suggestNextTarget(
      [{ weightKg: 100, reps: 6, rpe: 10 }],
      [6, 10],
      8,
      2.5
    );
    expect(reduce.reasonCode).toBe('reduce_load');
    expect(reduce.weightKg).toBe(95);
    expect(reduce.reasonAr).toBe('خفّف قليلاً');
  });

  it('models per-muscle recovery decay (30h/24h/18h), readiness modifier, and calm colors', () => {
    const now = Date.UTC(2026, 11, 6, 12, 0, 0);
    const twoHoursAgo = new Date(now - 2 * 3600_000).toISOString();
    const sessions: EngineWorkoutSession[] = [
      {
        id: 'w1',
        createdAt: twoHoursAgo,
        exercises: [
          {
            name: 'Barbell Bench Press',
            sets: [
              { weightKg: 80, reps: 8, rpe: 9, done: true },
              { weightKg: 80, reps: 8, rpe: 9, done: true },
              { weightKg: 80, reps: 8, rpe: 9, done: true },
              { weightKg: 80, reps: 8, rpe: 9.5, done: true },
            ],
          },
          {
            name: 'Barbell Bicep Curl',
            sets: [
              { weightKg: 35, reps: 10, rpe: 9, done: true },
              { weightKg: 35, reps: 10, rpe: 9, done: true },
              { weightKg: 35, reps: 10, rpe: 9, done: true },
              { weightKg: 35, reps: 10, rpe: 9, done: true },
            ],
          },
        ],
      },
    ];

    const rec2h = muscleRecovery(sessions, now, 1.0);
    expect(rec2h.pectoralis_major_sternal.readiness).toBeLessThan(45);
    expect(rec2h.pectoralis_major_sternal.hoursToReady85).toBeGreaterThan(24);
    expect(rec2h.quadriceps.readiness).toBe(100);
    expect(rec2h.quadriceps.color).toBe(RECOVERY_COLORS.ready);

    // After 36h, small muscle (biceps 18h half-life) recovers significantly more than large muscle (chest 30h half-life)
    const later36h = muscleRecovery(sessions, now + 34 * 3600_000, 1.0);
    expect(later36h.biceps_brachii.readiness).toBeGreaterThan(
      later36h.pectoralis_major_sternal.readiness
    );

    // Poor sleep modifier (0.8) lowers readiness compared to boosted modifier (1.3)
    const poorMod = computeRecoveryModifierFromMizan({ sleepHours: 5, clarityScore: 35 });
    const greatMod = computeRecoveryModifierFromMizan({ sleepHours: 8.5, clarityScore: 85, hydrated: true });
    expect(poorMod).toBe(0.8);
    expect(greatMod).toBe(1.35);

    const recPoor = muscleRecovery(sessions, now + 24 * 3600_000, poorMod);
    const recGreat = muscleRecovery(sessions, now + 24 * 3600_000, greatMod);
    expect(recGreat.pectoralis_major_sternal.readiness).toBeGreaterThan(
      recPoor.pectoralis_major_sternal.readiness
    );

    const legacy6 = collapse28To6Groups(rec2h);
    expect(legacy6.chest).toBeLessThan(50);
    expect(legacy6.legs).toBe(100);
  });

  it('computes engagement-weighted weekly volume and ignores warmup sets', () => {
    const now = Date.UTC(2026, 11, 6, 12, 0, 0);
    const vol = weeklyVolume(
      [
        {
          id: 'w1',
          createdAt: new Date(now - 24 * 3600_000).toISOString(),
          exercises: [
            {
              name: 'Barbell Bench Press',
              sets: [
                { weightKg: 40, reps: 10, type: 'warmup', done: true },
                { weightKg: 80, reps: 8, type: 'working', done: true },
                { weightKg: 80, reps: 8, type: 'working', done: true },
                { weightKg: 80, reps: 8, type: 'working', done: true },
                { weightKg: 80, reps: 8, type: 'working', done: false },
              ],
            },
          ],
        },
      ],
      now
    );

    // Only 3 valid working sets -> 3 * 1.0 primary, 3 * 0.5 secondary
    expect(vol.pectoralis_major_sternal.effectiveSets).toBe(3);
    expect(vol.deltoid_anterior.effectiveSets).toBe(1.5);
    expect(vol.serratus_anterior.effectiveSets).toBe(0.6);
  });

  it('triggers deload only when score >= 4 of 5 signals are active', () => {
    const now = Date.UTC(2026, 11, 6, 12, 0, 0);
    const day = 24 * 3600_000;

    // Construct workouts spanning 6 weeks with:
    // - stalled lifts (Bench & Squat stalled across last 3 sessions)
    // - RPE drift (7 -> 9.5)
    // - excess weekly volume (>20 sets/wk on chest for last 2 weeks)
    // - >= 5 weeks since start/deload
    // - low MIZAN readiness
    const workouts: EngineWorkoutSession[] = [];
    // Week -6 anchor (>= 5 weeks elapsed) + Weeks -3/-4 baseline (14-28 days ago, RPE 7)
    for (const d of [38, 25, 22, 19]) {
      workouts.push({
        id: `old_${d}`,
        createdAt: new Date(now - d * day).toISOString(),
        exercises: [
          {
            name: 'Barbell Bench Press',
            sets: [
              { weightKg: 80, reps: 8, rpe: 7, done: true },
              { weightKg: 80, reps: 8, rpe: 7, done: true },
              { weightKg: 80, reps: 8, rpe: 7, done: true },
            ],
          },
          {
            name: 'Barbell Back Squat',
            sets: [
              { weightKg: 100, reps: 8, rpe: 7, done: true },
              { weightKg: 100, reps: 8, rpe: 7, done: true },
            ],
          },
        ],
      });
    }

    // Last 14 days: high chest volume (>= 22 sets/week), high RPE (9.5), and stalled/declining weight
    for (const d of [13, 11, 9, 6, 4, 2]) {
      workouts.push({
        id: `rec_${d}`,
        createdAt: new Date(now - d * day).toISOString(),
        exercises: [
          {
            name: 'Barbell Bench Press',
            sets: Array.from({ length: 8 }, () => ({
              weightKg: d <= 6 ? 77.5 : 80,
              reps: 8,
              rpe: 9.5,
              done: true,
            })),
          },
          {
            name: 'Barbell Back Squat',
            sets: [
              { weightKg: d <= 6 ? 95 : 100, reps: 8, rpe: 9.5, done: true },
              { weightKg: d <= 6 ? 95 : 100, reps: 8, rpe: 9.5, done: true },
            ],
          },
        ],
      });
    }

    const res = detectDeload({
      workouts,
      nowMs: now,
      lowMizanReadinessLast5Days: true,
      lastDeloadAtMs: null,
    });

    expect(res.score).toBe(5);
    expect(res.recommend).toBe(true);
    expect(res.reasons.length).toBeGreaterThanOrEqual(4);
    expect(res.plan.volumeFactor).toBe(0.5);
    expect(res.plan.intensityFactor).toBe(0.9);
    expect(res.plan.rpeCap).toBe(7);

    // Without MIZAN signal & recent deload -> score drops to 3 -> recommend false
    const notYet = detectDeload({
      workouts,
      nowMs: now,
      lowMizanReadinessLast5Days: false,
      lastDeloadAtMs: now - 10 * day,
    });
    expect(notYet.score).toBe(3);
    expect(notYet.recommend).toBe(false);
  });
});
