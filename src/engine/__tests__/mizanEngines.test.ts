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
} from '../../utils/pinHash';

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
  it('hashes PIN with a salt and verifies matching vs non-matching PINs', async () => {
    const hashed = await hashVaultPin('4829');
    expect(hashed).not.toBe('4829');
    expect(hashed.startsWith('sha256$')).toBe(true);
    expect(await verifyVaultPin('4829', hashed)).toBe(true);
    expect(await verifyVaultPin('0000', hashed)).toBe(false);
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
