import { describe, expect, it } from 'vitest';
import { buildIntentScopedContext } from '../aiContextEngine';
import {
  buildSmartSaveOffer,
  evaluateGoalProximity,
} from '../goalProximityEngine';
import {
  computeTomorrowProb,
  observeWifiNetwork,
  selectBestRetentionPitch,
} from '../../core/churn';
import { applyClarityDelta, clampClarity } from '../clarityEngine';
import { evaluateGarageModGate } from '../garageEngine';
import {
  buildInitialStateFromOnboarding,
  classifyUserMode,
} from '../onboardingClassifier';
import { createLifeEvent, getPreferredCurrency } from '../pointsEngine';
import {
  CITY_PRESETS,
  calculatePrayerSchedule,
  getCheckInReward,
} from '../prayerEngine';
import { applySeasonCalibration } from '../seasonEngine';
import { generateLocalWeeklyDiagnosis } from '../weeklyDiagnosisEngine';
import { evaluateWishlistItemUnlock } from '../wishlistEngine';
import { parseLocalAiActions } from '../../services/aiCommandEngine';
import { normalizeApiBaseUrl } from '../../services/apiClient';
import { toolsStorage } from '../../services/toolsStorage';
import { localDateKey } from '../../utils/dateKey';
import {
  hashVaultPin,
  verifyVaultPin,
  verifyVaultPinWithStatus,
} from '../../utils/pinHash';
import {
  HANDOFF_CLIPBOARD_MAX_BYTES,
  HANDOFF_LINK_MAX_BYTES,
  appendIngestedEventId,
  buildMizanIngestUrl,
  computeHandoffRewards,
  decodeVerifiedHandoff,
  encodeEcosystemEvent,
  extractHandoffFromUrl,
  isDuplicateHandoffEvent,
  sortWorkoutsSafely,
  validateEcosystemEvent,
  type EcosystemEventV2,
} from '../../ecosystem/mizanBridge';
import { calculateMuscleRecovery } from '../bodyEngine';

describe('Mizan Onboarding & Classifier', () => {
  it('classifies hidden user modes accurately without exposing clinical labels', () => {
    expect(classifyUserMode(0, 0)).toBe('silentRebuild');
    expect(classifyUserMode(3, 2)).toBe('silentRebuild');
    expect(classifyUserMode(4, 0)).toBe('deepBuild');
    expect(classifyUserMode(2, 0)).toBe('balanced');
    expect(classifyUserMode(4, 1)).toBe('balanced');
  });

  it('builds initial state with Endowed Progress, chosen city, season, currency, and capped anchors', () => {
    const state = buildInitialStateFromOnboarding({
      name: 'لؤي',
      primaryDrives: ['study_focus', 'spirit_calm'],
      prayerBaseline: 3,
      struggleIntensity: 0,
      sleepQuality: 2,
      cityLocation: CITY_PRESETS.algiers,
      seasonId: 'exams',
      energyPeak: 'fajr_morning',
      dailyMinutesBudget: 30,
      preferredCurrency: 'د.ج',
      quranTrackMode: 'hifz_review',
      firstWishlistItem: {
        name: 'ساعة',
        price: 4500,
        currency: 'د.ج',
      },
    });

    expect(state.clarity).toBe(15);
    expect(state.points).toBe(50);
    expect(state.profile?.name).toBe('لؤي');
    expect(state.profile?.preferredCurrency).toBe('د.ج');
    expect(state.profile?.energyPeak).toBe('fajr_morning');
    expect(state.profile?.dailyMinutesBudget).toBe(30);
    expect(state.spirit.location.cityId).toBe('algiers');
    expect(state.season.activeSeason).toBe('exams');
    expect(state.quran.trackMode).toBe('hifz_review');
    expect(state.focus.activeSession.durationMinutes).toBe(25);
    expect(state.wishlist[0]?.currency).toBe('د.ج');
    expect(state.anchors).toHaveLength(3);
    expect(state.anchors.every((a) => a.estimatedMinutes <= 30)).toBe(true);
  });
});

describe('Mizan Wishlist & Currency Consistency', () => {
  it('formats deficit reason using the item currency instead of hardcoded SAR', () => {
    const state = buildInitialStateFromOnboarding({
      name: 'أمين',
      primaryDrives: ['finance_goals'],
      prayerBaseline: 2,
      struggleIntensity: 0,
      sleepQuality: 2,
      preferredCurrency: 'د.ج',
      firstWishlistItem: { name: 'حاسوب', price: 50000, currency: 'د.ج' },
    });

    expect(getPreferredCurrency(state)).toBe('د.ج');

    const evalResult = evaluateWishlistItemUnlock(
      state.wishlist[0],
      state.finance,
      state.points,
      state.clarity,
      state.wishlist
    );

    expect(evalResult.isUnlocked).toBe(false);
    expect(evalResult.reasonText).toContain('د.ج');
    expect(evalResult.reasonText).not.toContain('ر.س');
  });
});

describe('Mizan Clarity Bounds', () => {
  it('clamps clarity strictly between 0 and 100', () => {
    expect(clampClarity(-20)).toBe(0);
    expect(clampClarity(140)).toBe(100);
    expect(applyClarityDelta(95, 12)).toBe(100);
    expect(applyClarityDelta(3, -10)).toBe(0);
  });
});

describe('Stealth Vault PIN Hashing', () => {
  it('hashes PIN with PBKDF2-SHA-256 and verifies matching vs non-matching PINs', async () => {
    const hashed = await hashVaultPin('4829');
    expect(hashed).not.toBe('4829');
    expect(hashed.startsWith('pbkdf2$210000$')).toBe(true);
    expect(await verifyVaultPin('4829', hashed)).toBe(true);
    expect(await verifyVaultPin('0000', hashed)).toBe(false);

    const status = await verifyVaultPinWithStatus('4829', hashed);
    expect(status.valid).toBe(true);
    expect(status.needsRehash).toBe(false);
  });

  it('verifies legacy sha256$ hashes and flags them for transparent PBKDF2 rehash', async () => {
    const salt = 'a1b2c3d4e5f6';
    const data = new TextEncoder().encode(`${salt}:4829:mizan_vault_v1`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    const hex = Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const legacyStored = `sha256$${salt}$${hex}`;

    const ok = await verifyVaultPinWithStatus('4829', legacyStored);
    expect(ok.valid).toBe(true);
    expect(ok.needsRehash).toBe(true);

    const bad = await verifyVaultPinWithStatus('0000', legacyStored);
    expect(bad.valid).toBe(false);
    expect(bad.needsRehash).toBe(false);
  });

  it('rejects legacy unhashed plaintext PINs', async () => {
    expect(await verifyVaultPin('1234', '1234')).toBe(false);
  });
});

describe('Garage Mod Gate & API Client Normalization', () => {
  it('uses custom currency in garage modification gate details', () => {
    const state = buildInitialStateFromOnboarding({
      name: 'لؤي',
      primaryDrives: ['finance_goals'],
      prayerBaseline: 2,
      struggleIntensity: 0,
      sleepQuality: 2,
      preferredCurrency: 'د.ج',
      firstWishlistItem: { name: 'عطر', price: 3000, currency: 'د.ج' },
    });

    const gate = evaluateGarageModGate(
      state.garage.vehicle,
      'إكسسوار',
      5000,
      2000,
      1000,
      'د.ج'
    );

    expect(gate.allowed).toBe(false);
    expect(gate.detail).toContain('د.ج');
    expect(gate.detail).not.toContain('ر.س');
  });

  it('normalizes valid http/https API base URLs and rejects invalid protocols', () => {
    expect(normalizeApiBaseUrl('https://mizan.run.app/')).toBe('https://mizan.run.app');
    expect(normalizeApiBaseUrl('http://localhost:3000///')).toBe('http://localhost:3000');
    expect(normalizeApiBaseUrl('ftp://invalid.host')).toBe('');
    expect(normalizeApiBaseUrl('not-a-url')).toBe('');
  });
});

describe('Prayer, Season, and Weekly Diagnosis Engines', () => {
  it('computes strictly ordered daily prayer times for a preset city', () => {
    const sched = calculatePrayerSchedule(CITY_PRESETS.algiers, new Date('2026-06-15T12:00:00Z'));
    expect(sched.fajr.getTime()).toBeLessThan(sched.sunrise.getTime());
    expect(sched.sunrise.getTime()).toBeLessThan(sched.dhuhr.getTime());
    expect(sched.dhuhr.getTime()).toBeLessThan(sched.asr.getTime());
    expect(sched.asr.getTime()).toBeLessThan(sched.maghrib.getTime());
    expect(sched.maghrib.getTime()).toBeLessThan(sched.isha.getTime());
    expect(sched.isha.getTime()).toBeLessThan(sched.nextFajr.getTime());

    expect(getCheckInReward('congregation').pointsDelta).toBeGreaterThan(
      getCheckInReward('late').pointsDelta
    );
  });

  it('calibrates season targets for Ramadan and Exams', () => {
    const state = buildInitialStateFromOnboarding({
      name: 'لؤي',
      primaryDrives: ['spirit_calm'],
      prayerBaseline: 3,
      struggleIntensity: 0,
      sleepQuality: 2,
      seasonId: 'ramadan',
      firstWishlistItem: { name: 'مصحف', price: 100 },
    });

    const ramadanCal = applySeasonCalibration(state);
    expect(ramadanCal.seasonId).toBe('ramadan');
    expect(ramadanCal.recommendedQuranPages).toBe(10);

    const examsCal = applySeasonCalibration({
      ...state,
      season: { ...state.season, activeSeason: 'exams' },
    });
    expect(examsCal.recommendedFocusBlocksPerDay).toBeGreaterThanOrEqual(2);
    expect(examsCal.recommendedSleepMinHours).toBe(7.5);
  });

  it('aggregates local 7-day diagnosis metrics and top friction tag', () => {
    const now = new Date('2026-12-05T12:00:00Z');
    const events = [
      createLifeEvent({
        domain: 'focus',
        eventType: 'focus_block_completed',
        clarityDelta: 6,
        pointsDelta: 30,
        causalTag: 'كتلة تركيز عميق',
        createdAt: '2026-12-04T10:00:00Z',
      }),
      createLifeEvent({
        domain: 'health',
        eventType: 'symptom_fatigue',
        clarityDelta: -4,
        pointsDelta: 0,
        causalTag: 'late_night تصفح السرير',
        createdAt: '2026-12-04T23:30:00Z',
      }),
    ];

    const report = generateLocalWeeklyDiagnosis(events, now);
    expect(report.totalEvents).toBe(2);
    expect(report.totalPointsEarned).toBe(30);
    expect(report.netClarityDelta).toBe(2);
    expect(report.strongestDomain?.domain).toBe('focus');
    expect(report.topFrictionTag?.tag).toBe('السهر وتصفح السرير');
    expect(report.narrativeSource).toBe('local_deterministic');
  });

  it('parses multi-domain natural Arabic AI commands into executable actions', () => {
    const state = buildInitialStateFromOnboarding({
      name: 'لؤي',
      primaryDrives: ['spirit_calm'],
      prayerBaseline: 3,
      struggleIntensity: 0,
      sleepQuality: 2,
      firstWishlistItem: { name: 'كتاب', price: 100 },
    });

    const actions = parseLocalAiActions(
      'صليت الظهر في المسجد ونمت 7 ساعات وشربت 2 لتر ماء وصرفت 1200 دج طعام وقصصت شعري',
      state
    );
    expect(actions.some((a) => a.type === 'log_prayer' && a.prayer === 'dhuhr')).toBe(true);
    expect(actions.some((a) => a.type === 'log_sleep' && a.hours === 7)).toBe(true);
    expect(actions.some((a) => a.type === 'log_nutrition' && a.waterLiters === 2)).toBe(true);
    expect(actions.some((a) => a.type === 'log_finance' && a.amount === 1200)).toBe(true);
    expect(actions.some((a) => a.type === 'log_grooming' && a.kind === 'haircut')).toBe(true);
  });

  it('lazy-loads intent-scoped AI context and supports Hanafi Asr + localDateKey', () => {
    const state = buildInitialStateFromOnboarding({
      name: 'لؤي',
      primaryDrives: ['study_focus'],
      prayerBaseline: 3,
      struggleIntensity: 0,
      sleepQuality: 2,
      firstWishlistItem: { name: 'هدف', price: 100 },
    });
    const tools = toolsStorage.load('2026-12-06');

    const general = buildIntentScopedContext('مرحبا', state, tools);
    expect(general.includedDomains).toEqual([]);
    expect(general.contextText).not.toContain('[الكراج]');

    const garageQuery = buildIntentScopedContext('كم عداد السيارة؟', state, tools);
    expect(garageQuery.includedDomains).toContain('garage');
    expect(garageQuery.contextText).toContain('[الكراج]');

    const date = new Date('2026-12-05T12:00:00Z');
    const stdSched = calculatePrayerSchedule({ ...CITY_PRESETS.annaba, asrMadhhab: 'standard' }, date);
    const hanafiSched = calculatePrayerSchedule({ ...CITY_PRESETS.annaba, asrMadhhab: 'hanafi' }, date);
    expect(hanafiSched.asr.getTime()).toBeGreaterThan(stdSched.asr.getTime());

    expect(localDateKey(new Date(2026, 11, 6, 0, 15, 0))).toBe('2026-12-06');
  });

  it('computes tomorrow_prob, home Wi-Fi tagging, and highest-CTR pitch rotation', () => {
    const highEngagement = computeTomorrowProb({
      previousRecordDate: localDateKey(),
      streak: 7,
      numSessionsCompletedToday: 3,
      numChallengesIncorrect: 0,
      crashedSinceLastOpen: false,
      lastActiveTimestamp: Date.now(),
    });
    const highRisk = computeTomorrowProb({
      previousRecordDate: '2026-12-01',
      streak: 0,
      numSessionsCompletedToday: 0,
      numChallengesIncorrect: 3,
      crashedSinceLastOpen: true,
      lastActiveTimestamp: Date.now() - 48 * 3600_000,
    });
    expect(highEngagement).toBeGreaterThan(0.8);
    expect(highRisk).toBeLessThan(0.25);

    const best = selectBestRetentionPitch({
      friend_streak: { shown: 10, opened: 1 },
      streak_freeze: { shown: 10, opened: 8 },
      streak_extended: { shown: 10, opened: 2 },
      leaderboard: { shown: 10, opened: 1 },
      progress_loss: { shown: 10, opened: 2 },
    });
    expect(best).toBe('streak_freeze');

    // Home Wi-Fi tagging requires daysSeen > 3 and seen at night
    const baseEpoch = 20_420;
    observeWifiNetwork('hash_abc', baseEpoch, 22);
    observeWifiNetwork('hash_abc', baseEpoch + 1, 12);
    observeWifiNetwork('hash_abc', baseEpoch + 2, 13);
    const fourthDay = observeWifiNetwork('hash_abc', baseEpoch + 3, 14);
    expect(fourthDay.daysSeen).toBe(4);
    expect(fourthDay.seenAtNight).toBe(true);
    expect(fourthDay.isHome).toBe(true);
  });

  it('evaluates goalProximity and Smart Save offers cleanly', () => {
    const state = buildInitialStateFromOnboarding({
      name: 'لؤي',
      primaryDrives: ['study_focus'],
      prayerBaseline: 3,
      struggleIntensity: 0,
      sleepQuality: 2,
      firstWishlistItem: { name: 'هدف', price: 100 },
    });

    const behindSnap = evaluateGoalProximity(state, {
      expectedProgressPerAction: 0.6,
      makeEasierThreshold: -0.1,
      makeHarderThreshold: 0.15,
    });
    expect(behindSnap.proximity).toBe(0);
    expect(behindSnap.dynamicHelp.kind).toBe('MakeEasierAction');

    const boostOffer = buildSmartSaveOffer({
      proximity: 0.88,
      losingStreak: 4,
      timeInvestedMinutes: 44,
    });
    expect(boostOffer.offerType).toBe('extra_time_boost');
    expect(boostOffer.bonusMinutes).toBe(5);

    const retryOffer = buildSmartSaveOffer({
      proximity: 0.35,
      losingStreak: 1,
      timeInvestedMinutes: 15,
    });
    expect(retryOffer.offerType).toBe('free_retry_shield');
  });
});

describe('Verified Handoff v2 Protocol & Receiver', () => {
  const encodeRawJson = (obj: unknown): string => {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let bin = '';
    for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };

  it('builds /ingest#<token> link without query params and parses valid v2 handoff', () => {
    const now = new Date('2026-12-06T12:00:00Z');
    const ev: EcosystemEventV2 = {
      v: 2,
      id: 'azm_evt_001',
      sourceApp: 'azm',
      domain: 'body',
      eventType: 'workout_logged',
      title: 'حصة دفع (Push)',
      createdAt: now.toISOString(),
      workouts: [
        {
          id: 'wrk_azm_1',
          split: 'push',
          muscles: ['chest', 'shoulders'],
          rating: 'full',
          exercises: [{ name: 'Bench Press', sets: 3, reps: 8, weightKg: 80 }],
          source: 'csv',
          pointsAwarded: 9999, // ignored by receiver
          createdAt: now.toISOString(),
        },
      ],
    };

    const url = buildMizanIngestUrl(ev, 'https://mizan.run.app');
    expect(url.startsWith('https://mizan.run.app/ingest#')).toBe(true);
    expect(url).not.toContain('?');

    const parsed = extractHandoffFromUrl(url, now.getTime());
    expect(parsed?.ok).toBe(true);
    if (parsed?.ok) {
      expect(parsed.event.v).toBe(2);
      expect(parsed.event.workouts?.[0]?.pointsAwarded).toBe(30);
    }
  });

  it('computes MIZAN-side daily-capped rewards (30 pts/session max 100/day, +3 clarity max +8/day)', () => {
    const now = new Date('2026-12-06T14:00:00Z');
    const first = computeHandoffRewards(1, [], now);
    expect(first.pointsDelta).toBe(30);
    expect(first.clarityDelta).toBe(3);

    const existingEvents = [
      createLifeEvent({
        domain: 'body',
        eventType: 'ecosystem_handoff_import',
        pointsDelta: 90,
        clarityDelta: 6,
        causalTag: 'previous imports',
        createdAt: now.toISOString(),
      }),
    ];
    const capped = computeHandoffRewards(2, existingEvents, now);
    expect(capped.pointsDelta).toBe(10); // 100 - 90
    expect(capped.clarityDelta).toBe(2); // 8 - 6
  });

  it('enforces replay protection using ingestedEventIds', () => {
    let ids: string[] = [];
    expect(isDuplicateHandoffEvent('azm_evt_001', ids)).toBe(false);
    ids = appendIngestedEventId(ids, 'azm_evt_001');
    expect(isDuplicateHandoffEvent('azm_evt_001', ids)).toBe(true);
  });

  it('enforces transport size limits (>8 KB link and >64 KB clipboard)', () => {
    const oversizedLinkToken = 'a'.repeat(HANDOFF_LINK_MAX_BYTES + 1);
    const linkRes = extractHandoffFromUrl(`https://mizan.run.app/ingest#${oversizedLinkToken}`);
    expect(linkRes?.ok).toBe(false);
    if (linkRes && !linkRes.ok) expect(linkRes.reason).toBe('size_exceeded');

    const oversizedClipToken = 'b'.repeat(HANDOFF_CLIPBOARD_MAX_BYTES + 1);
    const clipRes = decodeVerifiedHandoff(oversizedClipToken, 'clipboard');
    expect(clipRes.ok).toBe(false);
    if (!clipRes.ok) expect(clipRes.reason).toBe('size_exceeded');
  });

  it('rejects prototype pollution, invalid domain/sourceApp, bad bounds, oversized session counts, and out-of-window dates', () => {
    const nowMs = Date.parse('2026-12-06T12:00:00Z');

    // __proto__ via JSON.parse
    const protoParsed = JSON.parse(
      '{"v":2,"id":"azm_proto_1","sourceApp":"azm","domain":"body","eventType":"workout_logged","title":"x","createdAt":"2026-12-06T12:00:00Z","__proto__":{"polluted":true}}'
    );
    const protoRes = validateEcosystemEvent(protoParsed, nowMs);
    expect(protoRes.ok).toBe(false);
    if (!protoRes.ok) expect(protoRes.reason).toBe('prototype_pollution');

    // Invalid sourceApp / domain
    expect(
      validateEcosystemEvent(
        {
          v: 2,
          id: 'azm_bad_src_1',
          sourceApp: 'evil_app',
          domain: 'body',
          eventType: 'workout_logged',
          title: 'x',
          createdAt: '2026-12-06T12:00:00Z',
        },
        nowMs
      ).ok
    ).toBe(false);

    expect(
      validateEcosystemEvent(
        {
          v: 2,
          id: 'azm_bad_dom_1',
          sourceApp: 'azm',
          domain: 'unknown_domain',
          eventType: 'workout_logged',
          title: 'x',
          createdAt: '2026-12-06T12:00:00Z',
        },
        nowMs
      ).ok
    ).toBe(false);

    // weightKg: 5000 or NaN/Infinity (JSON.stringify turns Infinity into null)
    const heavyRes = validateEcosystemEvent(
      {
        v: 2,
        id: 'azm_heavy_1',
        sourceApp: 'azm',
        domain: 'body',
        eventType: 'workout_logged',
        title: 'x',
        createdAt: '2026-12-06T12:00:00Z',
        workouts: [
          {
            id: 'w1',
            split: 'push',
            muscles: ['chest'],
            rating: 'full',
            createdAt: '2026-12-06T12:00:00Z',
            exercises: [{ name: 'Squat', sets: 3, reps: 5, weightKg: 5000 }],
          },
        ],
      },
      nowMs
    );
    expect(heavyRes.ok).toBe(false);

    const nanRes = validateEcosystemEvent(
      {
        v: 2,
        id: 'azm_nan_001',
        sourceApp: 'azm',
        domain: 'body',
        eventType: 'workout_logged',
        title: 'x',
        createdAt: '2026-12-06T12:00:00Z',
        workouts: [
          {
            id: 'w1',
            split: 'push',
            muscles: ['chest'],
            rating: 'full',
            createdAt: '2026-12-06T12:00:00Z',
            exercises: [{ name: 'Squat', sets: 3, reps: Number.NaN, weightKg: 100 }],
          },
        ],
      },
      nowMs
    );
    expect(nanRes.ok).toBe(false);

    // 21 sessions (> 20 limit)
    const twentyOneSessions = Array.from({ length: 21 }, (_, idx) => ({
      id: `w_${idx}`,
      split: 'push',
      muscles: ['chest'],
      rating: 'full',
      createdAt: '2026-12-06T12:00:00Z',
    }));
    expect(
      validateEcosystemEvent(
        {
          v: 2,
          id: 'azm_21_sess',
          sourceApp: 'azm',
          domain: 'body',
          eventType: 'workout_logged',
          title: 'x',
          createdAt: '2026-12-06T12:00:00Z',
          workouts: twentyOneSessions,
        },
        nowMs
      ).ok
    ).toBe(false);

    // Non-string createdAt
    expect(
      validateEcosystemEvent(
        {
          v: 2,
          id: 'azm_bad_ts1',
          sourceApp: 'azm',
          domain: 'body',
          eventType: 'workout_logged',
          title: 'x',
          createdAt: 1765000000000,
        },
        nowMs
      ).ok
    ).toBe(false);

    // 1 year old & +10 min future
    expect(
      validateEcosystemEvent(
        {
          v: 2,
          id: 'azm_old_001',
          sourceApp: 'azm',
          domain: 'body',
          eventType: 'workout_logged',
          title: 'x',
          createdAt: '2025-11-01T12:00:00Z',
        },
        nowMs
      ).ok
    ).toBe(false);

    expect(
      validateEcosystemEvent(
        {
          v: 2,
          id: 'azm_fut_001',
          sourceApp: 'azm',
          domain: 'body',
          eventType: 'workout_logged',
          title: 'x',
          createdAt: new Date(nowMs + 10 * 60 * 1000).toISOString(),
        },
        nowMs
      ).ok
    ).toBe(false);

    // Also test encoded link rejection with malformed token
    const badToken = encodeRawJson({ id: 'short', sourceApp: 'azm' });
    expect(extractHandoffFromUrl(`https://mizan.run.app/ingest#${badToken}`, nowMs)?.ok).toBe(
      false
    );
  });

  it('safely handles malformed stored workout timestamps in sorting and muscle recovery', () => {
    const malformed = [
      {
        id: 'bad_1',
        split: 'push' as const,
        muscles: ['chest' as const],
        rating: 'full' as const,
        source: 'manual' as const,
        pointsAwarded: 70,
        createdAt: null as unknown as string,
      },
      {
        id: 'good_1',
        split: 'push' as const,
        muscles: ['chest' as const],
        rating: 'full' as const,
        source: 'manual' as const,
        pointsAwarded: 70,
        createdAt: '2026-12-06T10:00:00Z',
      },
    ];
    expect(() => sortWorkoutsSafely(malformed)).not.toThrow();
    const sorted = sortWorkoutsSafely(malformed);
    expect(sorted[0].id).toBe('good_1');
    expect(() =>
      calculateMuscleRecovery(malformed, [], [], new Date('2026-12-06T12:00:00Z'))
    ).not.toThrow();
  });
});

