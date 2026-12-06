import type {
  CalculationMethodId,
  CityId,
  PrayerCheckInQuality,
  PrayerKey,
  PrayerLocation,
  TimeBlockKey,
  UserMode,
} from '../types/mizan';

export interface CityPreset extends PrayerLocation {
  timeZone: string;
}

export const CITY_PRESETS: Record<Exclude<CityId, 'gps'>, CityPreset> = {
  annaba: {
    cityId: 'annaba',
    label: 'عنابة، الجزائر',
    latitude: 36.9,
    longitude: 7.7667,
    method: 'algeria',
    timeZone: 'Africa/Algiers',
  },
  algiers: {
    cityId: 'algiers',
    label: 'الجزائر العاصمة',
    latitude: 36.7538,
    longitude: 3.0588,
    method: 'algeria',
    timeZone: 'Africa/Algiers',
  },
  makkah: {
    cityId: 'makkah',
    label: 'مكة المكرمة',
    latitude: 21.4225,
    longitude: 39.8262,
    method: 'makkah',
    timeZone: 'Asia/Riyadh',
  },
  cairo: {
    cityId: 'cairo',
    label: 'القاهرة',
    latitude: 30.0444,
    longitude: 31.2357,
    method: 'egypt',
    timeZone: 'Africa/Cairo',
  },
  riyadh: {
    cityId: 'riyadh',
    label: 'الرياض',
    latitude: 24.7136,
    longitude: 46.6753,
    method: 'makkah',
    timeZone: 'Asia/Riyadh',
  },
  casablanca: {
    cityId: 'casablanca',
    label: 'الدار البيضاء',
    latitude: 33.5731,
    longitude: -7.5898,
    method: 'mwl',
    timeZone: 'Africa/Casablanca',
  },
};

export const PRAYER_ORDER: PrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

export const PRAYER_LABELS: Record<PrayerKey, string> = {
  fajr: 'الفجر',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
};

export interface PrayerSchedule {
  fajr: Date;
  sunrise: Date;
  dhuhr: Date;
  asr: Date;
  maghrib: Date;
  isha: Date;
  nextFajr: Date;
}

export interface TimeBlockInfo {
  key: TimeBlockKey;
  title: string;
  rangeLabel: string;
  nextPrayerKey: PrayerKey;
  nextPrayerLabel: string;
  nextPrayerTime: Date;
  countdownMs: number;
  countdownFormatted: string;
  progressPercent: number;
}

export interface PrayerCheckInReward {
  quality: PrayerCheckInQuality;
  label: string;
  sublabel: string;
  pointsDelta: number;
  clarityDelta: number;
  gentleMessage?: string;
}

export const PRAYER_CHECKIN_OPTIONS: PrayerCheckInReward[] = [
  {
    quality: 'congregation',
    label: 'جماعة / أول الوقت',
    sublabel: '+15 نقطة · +7% صفاء',
    pointsDelta: 15,
    clarityDelta: 7,
  },
  {
    quality: 'on_time',
    label: 'في الوقت',
    sublabel: '+10 نقاط · +5% صفاء',
    pointsDelta: 10,
    clarityDelta: 5,
  },
  {
    quality: 'late',
    label: 'متأخر / قضاء',
    sublabel: '+4 نقاط · +2% صفاء',
    pointsDelta: 4,
    clarityDelta: 2,
  },
  {
    quality: 'missed',
    label: 'فاتتني اليوم',
    sublabel: '0 نقاط · -4% صفاء',
    pointsDelta: 0,
    clarityDelta: -4,
    gentleMessage: 'لا بأس، الصلوات القادمة فرصتك لصفاء المرآة',
  },
];

// ==========================================
// Offline Astronomical Solar Calculator
// ==========================================
const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

function dsin(d: number): number {
  return Math.sin(d * D2R);
}
function dcos(d: number): number {
  return Math.cos(d * D2R);
}
function dtan(d: number): number {
  return Math.tan(d * D2R);
}
function darcsin(x: number): number {
  return Math.asin(Math.max(-1, Math.min(1, x))) * R2D;
}
function darccos(x: number): number {
  return Math.acos(Math.max(-1, Math.min(1, x))) * R2D;
}
function darctan(x: number): number {
  return Math.atan(x) * R2D;
}
function darctan2(y: number, x: number): number {
  return Math.atan2(y, x) * R2D;
}
function fixAngle(a: number): number {
  return a - 360 * Math.floor(a / 360);
}
function fixHour(a: number): number {
  return a - 24 * Math.floor(a / 24);
}

function julianDate(year: number, month: number, day: number): number {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5;
}

function sunPosition(jd: number): { declination: number; equationOfTime: number } {
  const d = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * d);
  const q = fixAngle(280.459 + 0.98564736 * d);
  const l = fixAngle(q + 1.915 * dsin(g) + 0.02 * dsin(2 * g));
  const e = 23.439 - 0.00000036 * d;
  const ra = darctan2(dcos(e) * dsin(l), dcos(l)) / 15;
  const declination = darcsin(dsin(e) * dsin(l));
  const equationOfTime = q / 15 - fixHour(ra);
  return { declination, equationOfTime };
}

function methodAngles(method: CalculationMethodId): {
  fajrAngle: number;
  ishaAngle: number | null;
  ishaMinutesAfterMaghrib?: number;
} {
  switch (method) {
    case 'algeria':
      return { fajrAngle: 18, ishaAngle: 17 };
    case 'makkah':
      return { fajrAngle: 18.5, ishaAngle: null, ishaMinutesAfterMaghrib: 90 };
    case 'egypt':
      return { fajrAngle: 19.5, ishaAngle: 17.5 };
    case 'mwl':
    default:
      return { fajrAngle: 18, ishaAngle: 17 };
  }
}

function computeSingleDayTimesUTC(
  year: number,
  month: number,
  day: number,
  latitude: number,
  longitude: number,
  method: CalculationMethodId,
  asrMadhhab: 'standard' | 'hanafi' = 'standard'
): {
  fajr: Date;
  sunrise: Date;
  dhuhr: Date;
  asr: Date;
  maghrib: Date;
  isha: Date;
} {
  const jdBase = julianDate(year, month, day) - longitude / 360;
  const sunAtNoon = sunPosition(jdBase + 0.5);

  const solarNoonUTC = 12 - longitude / 15 - sunAtNoon.equationOfTime;

  const hourAngleForDepression = (depressionAngle: number, decl: number): number => {
    const num = -dsin(depressionAngle) - dsin(latitude) * dsin(decl);
    const den = dcos(latitude) * dcos(decl);
    if (Math.abs(den) < 1e-6) return 6;
    return darccos(num / den) / 15;
  };

  const params = methodAngles(method);

  const sunFajr = sunPosition(jdBase + 0.2);
  const fajrHours = solarNoonUTC - hourAngleForDepression(params.fajrAngle, sunFajr.declination);

  const sunRise = sunPosition(jdBase + 0.25);
  const sunriseHours = solarNoonUTC - hourAngleForDepression(0.833, sunRise.declination);

  const dhuhrHours = solarNoonUTC + 1 / 60;

  // Asr shadow factor: 1 for Shafi'i/Maliki/Hanbali (Jumhur), 2 for Hanafi
  const asrShadowFactor = asrMadhhab === 'hanafi' ? 2 : 1;
  const sunAsr = sunPosition(jdBase + 0.62);
  const asrAlt = darctan(1 / (asrShadowFactor + dtan(Math.abs(latitude - sunAsr.declination))));
  const asrCos =
    (dsin(asrAlt) - dsin(latitude) * dsin(sunAsr.declination)) /
    (dcos(latitude) * dcos(sunAsr.declination));
  const asrHours = solarNoonUTC + darccos(asrCos) / 15;

  const sunMaghrib = sunPosition(jdBase + 0.75);
  const maghribHours = solarNoonUTC + hourAngleForDepression(0.833, sunMaghrib.declination);

  let ishaHours: number;
  if (params.ishaMinutesAfterMaghrib !== undefined) {
    ishaHours = maghribHours + params.ishaMinutesAfterMaghrib / 60;
  } else {
    const sunIsha = sunPosition(jdBase + 0.8);
    ishaHours =
      solarNoonUTC + hourAngleForDepression(params.ishaAngle ?? 17, sunIsha.declination);
  }

  const dayMidnightUTC = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
  const toDate = (utcHours: number) => new Date(dayMidnightUTC + Math.round(utcHours * 3600_000));

  return {
    fajr: toDate(fajrHours),
    sunrise: toDate(sunriseHours),
    dhuhr: toDate(dhuhrHours),
    asr: toDate(asrHours),
    maghrib: toDate(maghribHours),
    isha: toDate(ishaHours),
  };
}

export function getHijriFastingNote(date: Date = new Date()): string | null {
  try {
    const weekday = date.getDay(); // 1 = Monday, 4 = Thursday
    const hijriDayStr = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      day: 'numeric',
    }).format(date);
    const hijriDay = Number.parseInt(hijriDayStr.replace(/\D/g, ''), 10);
    const notes: string[] = [];
    if (weekday === 1) notes.push('الإثنين');
    if (weekday === 4) notes.push('الخميس');
    if (hijriDay >= 13 && hijriDay <= 15) notes.push(`الأيام البيض (${hijriDay} هـ)`);
    return notes.length > 0 ? `سنة صيام: ${notes.join(' · ')}` : null;
  } catch {
    return null;
  }
}

export function getLocationTimeZone(location: PrayerLocation): string | undefined {
  if (location.cityId !== 'gps' && CITY_PRESETS[location.cityId]) {
    return CITY_PRESETS[location.cityId].timeZone;
  }
  return undefined;
}

export function getLocalDateKeyForLocation(location: PrayerLocation, date: Date = new Date()): string {
  const tz = getLocationTimeZone(location);
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);

    const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
    const month = parts.find((p) => p.type === 'month')?.value ?? '01';
    const day = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${year}-${month}-${day}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function calculatePrayerSchedule(
  location: PrayerLocation,
  now: Date = new Date()
): PrayerSchedule {
  const dateKey = getLocalDateKeyForLocation(location, now);
  const [y, m, d] = dateKey.split('-').map(Number);

  const todayTimes = computeSingleDayTimesUTC(
    y,
    m,
    d,
    location.latitude,
    location.longitude,
    location.method,
    location.asrMadhhab ?? 'standard'
  );

  const tomorrowDate = new Date(Date.UTC(y, m - 1, d + 1, 12, 0, 0));
  const tomorrowTimes = computeSingleDayTimesUTC(
    tomorrowDate.getUTCFullYear(),
    tomorrowDate.getUTCMonth() + 1,
    tomorrowDate.getUTCDate(),
    location.latitude,
    location.longitude,
    location.method,
    location.asrMadhhab ?? 'standard'
  );

  return {
    ...todayTimes,
    nextFajr: tomorrowTimes.fajr,
  };
}

export function formatPrayerClock(date: Date, location: PrayerLocation): string {
  const tz = getLocationTimeZone(location);
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }
}

export function formatCountdownDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function getCurrentTimeBlockInfo(
  location: PrayerLocation,
  now: Date = new Date()
): TimeBlockInfo {
  const schedule = calculatePrayerSchedule(location, now);
  const nowMs = now.getTime();

  const fajrMs = schedule.fajr.getTime();
  const sunriseMs = schedule.sunrise.getTime();
  const dhuhrMs = schedule.dhuhr.getTime();
  const asrMs = schedule.asr.getTime();
  const maghribMs = schedule.maghrib.getTime();
  const ishaMs = schedule.isha.getTime();
  const nextFajrMs = schedule.nextFajr.getTime();

  const makeInfo = (
    key: TimeBlockKey,
    title: string,
    rangeLabel: string,
    startMs: number,
    endMs: number,
    nextPrayerKey: PrayerKey,
    nextPrayerTime: Date
  ): TimeBlockInfo => {
    const total = Math.max(1, endMs - startMs);
    const elapsed = Math.max(0, Math.min(total, nowMs - startMs));
    const countdownMs = Math.max(0, endMs - nowMs);
    return {
      key,
      title,
      rangeLabel,
      nextPrayerKey,
      nextPrayerLabel: PRAYER_LABELS[nextPrayerKey],
      nextPrayerTime,
      countdownMs,
      countdownFormatted: formatCountdownDuration(countdownMs),
      progressPercent: Math.round((elapsed / total) * 100),
    };
  };

  if (nowMs < fajrMs) {
    const prevIshaApprox = ishaMs - 24 * 3600_000;
    return makeInfo(
      'isha_fajr',
      'كتلة العشاء ← الفجر',
      'سكون الليل الأخير والتهجّد',
      prevIshaApprox,
      fajrMs,
      'fajr',
      schedule.fajr
    );
  }

  if (nowMs < sunriseMs) {
    return makeInfo(
      'fajr_sunrise',
      'كتلة الفجر ← الشروق',
      'بداية النور والذكر الهادئ',
      fajrMs,
      sunriseMs,
      'dhuhr',
      schedule.dhuhr
    );
  }

  if (nowMs < dhuhrMs) {
    return makeInfo(
      'sunrise_dhuhr',
      'كتلة الشروق ← الظهر',
      'ذروة الإنجاز والتركيز الصافي',
      sunriseMs,
      dhuhrMs,
      'dhuhr',
      schedule.dhuhr
    );
  }

  if (nowMs < asrMs) {
    return makeInfo(
      'dhuhr_asr',
      'كتلة الظهر ← العصر',
      'منتصف اليوم وتجديد العزم',
      dhuhrMs,
      asrMs,
      'asr',
      schedule.asr
    );
  }

  if (nowMs < maghribMs) {
    return makeInfo(
      'asr_maghrib',
      'كتلة العصر ← المغرب',
      'تهدئة الإيقاع قبل الغروب',
      asrMs,
      maghribMs,
      'maghrib',
      schedule.maghrib
    );
  }

  if (nowMs < ishaMs) {
    return makeInfo(
      'maghrib_isha',
      'كتلة المغرب ← العشاء',
      'سكينة المساء ولمّ الشتات',
      maghribMs,
      ishaMs,
      'isha',
      schedule.isha
    );
  }

  return makeInfo(
    'isha_fajr',
    'كتلة العشاء ← الفجر',
    'إغلاق اليوم ونوم هادئ',
    ishaMs,
    nextFajrMs,
    'fajr',
    schedule.nextFajr
  );
}

/**
 * Determines which prayers are visible on the Home strip based on UserMode
 * and the Silent Escalation Ladder's activePrayerCount.
 */
export function getVisiblePrayersForMode(
  mode: UserMode,
  activePrayerCount: number,
  anchorPrayer: PrayerKey
): PrayerKey[] {
  if (mode !== 'silentRebuild') {
    return PRAYER_ORDER;
  }

  const count = Math.max(1, Math.min(5, Math.round(activePrayerCount)));
  if (count === 1) {
    return [anchorPrayer];
  }

  // Escalation order starting from the user's anchor prayer, then expanding naturally
  const escalationSequence: PrayerKey[] = [
    anchorPrayer,
    ...PRAYER_ORDER.filter((p) => p !== anchorPrayer),
  ];
  const selected = new Set(escalationSequence.slice(0, count));
  return PRAYER_ORDER.filter((p) => selected.has(p));
}

export function getPreviousDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d - 1, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

export function getCheckInReward(quality: PrayerCheckInQuality): PrayerCheckInReward {
  return (
    PRAYER_CHECKIN_OPTIONS.find((opt) => opt.quality === quality) ??
    PRAYER_CHECKIN_OPTIONS[1]
  );
}
