import React, { useState } from 'react';
import { localDateKey } from '../../utils/dateKey';
import {
  Activity,
  CalendarClock,
  Car,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudDownload,
  CloudUpload,
  Compass,
  Download,
  Dumbbell,
  FastForward,
  FlaskConical,
  KeyRound,
  Layers,
  LogIn,
  LogOut,
  MapPin,
  Radar,
  RotateCcw,
  Shirt,
  Sliders,
  Smartphone,
  Sparkles,
  SunMoon,
  Upload,
  Wrench,
} from 'lucide-react';
import { ClarityMirror } from '../../components/ClarityMirror';
import { SyncStatusIndicator } from '../../components/SyncStatusIndicator';
import { getClarityVisualProfile } from '../../engine/clarityEngine';
import { CITY_PRESETS } from '../../engine/prayerEngine';
import { SEASON_PROFILES, applySeasonCalibration } from '../../engine/seasonEngine';
import {
  getApiBaseUrl,
  getGeminiApiKey,
  isLocalApkRuntime,
  resolveApiUrl,
  setApiBaseUrl,
  setGeminiApiKey,
} from '../../services/apiClient';
import {
  subscribePwaInstall,
  triggerPwaInstallPrompt,
  type PwaInstallSnapshot,
} from '../../services/pwaInstallService';
import { hapticsService } from '../../services/hapticsService';
import {
  getRetentionPreferences,
  loadLocalChurnPrediction,
  setRetentionOptIn,
} from '../../core/churn';
import type {
  BodySeasonFocus,
  CityId,
  EnabledModules,
  MizanState,
  PrayerLocation,
  SeasonId,
  UserMode,
} from '../../types/mizan';

interface SettingsViewProps {
  state: MizanState;
  onUpdateClarity: (clarity: number) => void;
  onSwitchMode: (mode: UserMode) => void;
  onSelectCity: (location: PrayerLocation) => void;
  onToggleModule: (moduleKey: keyof EnabledModules) => void;
  onSelectSeason: (season: SeasonId) => void;
  onSelectBodySeasonFocus: (focus: BodySeasonFocus) => void;
  onRefreshWeeklyDiagnosis: () => Promise<void> | void;
  onSimulateSevenDayStreak: () => void;
  onAccelerateTimers: () => void;
  onResetVaultPin: () => void;
  onSimulateThreeWeekFitness: () => void;
  onSimulateLateNightRisk: () => void;
  onSeedFourteenDayData: () => void;
  onSeedDemoWardrobe: () => void;
  onSeedDemoGarage: () => void;
  onSeedSevenDayMixedEvents: () => void;
  onCyclePreviewSeason: () => void;
  onResetOnboarding: () => void;
  authUid: string | null;
  authUserEmail: string | null;
  authUserName: string | null;
  authLoading: boolean;
  cloudSyncBusy: boolean;
  cloudSyncFeedback: string | null;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onCloudPush: () => void;
  onCloudPull: () => void;
  onOpenTools?: () => void;
  onImportBackupState?: (rawJson: string) => boolean;
}

const MODE_PREVIEW_OPTIONS: Array<{
  id: UserMode;
  arabicLabel: string;
  description: string;
}> = [
  {
    id: 'silentRebuild',
    arabicLabel: 'البناء الهادئ',
    description: 'مرتكز صلاة واحد + خطوة جسدية لطيفة + تهدئة النوم',
  },
  {
    id: 'balanced',
    arabicLabel: 'المتوازن',
    description: 'الصلوات الخمس + التركيز أو الجسد + انضباط الأمنية',
  },
  {
    id: 'deepBuild',
    arabicLabel: 'البناء العميق',
    description: 'الصلوات الخمس + ورد القرآن والسنن + عمل عميق صارم',
  },
];

const CITY_LIST = Object.values(CITY_PRESETS);

const SEASON_KEYS: SeasonId[] = ['default', 'ramadan', 'exams', 'bulk_cut'];

export const SettingsView: React.FC<SettingsViewProps> = ({
  state,
  onUpdateClarity,
  onSwitchMode,
  onSelectCity,
  onToggleModule,
  onSelectSeason,
  onSelectBodySeasonFocus,
  onRefreshWeeklyDiagnosis: _onRefreshWeeklyDiagnosis,
  onSimulateSevenDayStreak,
  onAccelerateTimers,
  onResetVaultPin,
  onSimulateThreeWeekFitness,
  onSimulateLateNightRisk,
  onSeedFourteenDayData,
  onSeedDemoWardrobe,
  onSeedDemoGarage,
  onSeedSevenDayMixedEvents,
  onCyclePreviewSeason,
  onResetOnboarding,
  authUid,
  authUserEmail,
  authUserName,
  authLoading,
  cloudSyncBusy,
  cloudSyncFeedback,
  onSignInGoogle,
  onSignOutGoogle,
  onCloudPush,
  onCloudPull,
  onOpenTools,
  onImportBackupState,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'prefs' | 'cloud' | 'system'>('prefs');
  const [testLabOpen, setTestLabOpen] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [labFeedback, setLabFeedback] = useState<string | null>(null);
  const [apiUrlDraft, setApiUrlDraft] = useState(() => getApiBaseUrl());
  const [geminiKeyDraft, setGeminiKeyDraft] = useState(() => getGeminiApiKey());
  const [apiCheckStatus, setApiCheckStatus] = useState<string | null>(null);
  const [apiCheckBusy, setApiCheckBusy] = useState(false);
  const [retentionOptIn, setRetentionOptInState] = useState(
    () => getRetentionPreferences().optIn
  );
  const [pwaSnap, setPwaSnap] = useState<PwaInstallSnapshot>({
    canPrompt: false,
    isStandalone: false,
    platform: 'desktop',
  });
  const [installNotice, setInstallNotice] = useState<string | null>(null);
  const localApkMode = isLocalApkRuntime();

  React.useEffect(() => {
    return subscribePwaInstall(setPwaSnap);
  }, []);
  const churnPrediction = loadLocalChurnPrediction();

  const currentMode: UserMode = state.profile?.mode ?? 'balanced';
  const clarityVisual = getClarityVisualProfile(state.clarity);
  const seasonCalibration = applySeasonCalibration(state);

  const handleUseGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('تعذر الوصول إلى GPS — يمكنك اختيار مدينة مباشرة');
      return;
    }

    hapticsService.selection();
    setGpsStatus('جارٍ تحديد الموقع...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onSelectCity({
          cityId: 'gps',
          label: 'موقعي الحالي (GPS)',
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          method: 'mwl',
        });
        setGpsStatus('تم تحديث أوقات الصلاة حسب موقعك');
      },
      () => {
        setGpsStatus('لم يتم منح إذن الموقع — يتم استخدام المدينة المختارة');
      },
      { timeout: 6000 }
    );
  };

  const showTempFeedback = (msg: string) => {
    setLabFeedback(msg);
    setTimeout(() => {
      setLabFeedback((prev) => (prev === msg ? null : prev));
    }, 3800);
  };

  return (
    <div className="space-y-4 pb-4">
      {/* Segmented Settings Categories (Chunking + Progressive Disclosure) */}
      <div
        role="tablist"
        aria-label="أقسام الإعدادات"
        className="liquid-glass-pill p-1 rounded-2xl grid grid-cols-3 gap-1"
      >
        {(
          [
            { id: 'prefs', label: 'التفضيلات' },
            { id: 'cloud', label: 'السحابة والخادم' },
            { id: 'system', label: 'البيانات والنظام' },
          ] as const
        ).map((t) => {
          const active = settingsTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                hapticsService.selection();
                setSettingsTab(t.id);
              }}
              className={`min-h-[40px] rounded-xl text-xs font-semibold transition-all ${
                active
                  ? 'liquid-glass-active text-[#E5B869]'
                  : 'text-[#94A3B8] hover:text-[#CBD5E1]'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {settingsTab === 'cloud' && (
      <div className="space-y-4">
      {/* Detailed Local Sync Status Indicator */}
      <SyncStatusIndicator variant="detailed" />

      {/* Firebase Auth & Cloud Firestore Sync */}
      <section className="mizan-card rounded-3xl p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2DD4BF]/12 border border-[#2DD4BF]/25 text-[#2DD4BF]">
              <Cloud className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#F8FAFC]">
                المزامنة السحابية وحساب Google
              </h2>
              <p className="text-[11px] text-[#94A3B8]">
                {authUid
                  ? `${authUserName || 'مستخدم مِيزَان'} (${authUserEmail || ''})`
                  : 'احفظ ملفك الشخصي، سجلك الموحد، وملاحظاتك سحابياً بأمان'}
              </p>
            </div>
          </div>
        </div>

        {localApkMode ? (
          <div className="rounded-2xl bg-[#0B0F14]/80 border border-white/[0.08] p-3.5 space-y-1.5">
            <p className="text-xs font-semibold text-[#E5B869]">
              وضع APK المحلي (تخزين على الجهاز فقط)
            </p>
            <p className="text-[11px] leading-relaxed text-[#94A3B8]">
              نسخة APK المحلية تعمل بدون إنترنت، ولا تدعم تسجيل الدخول عبر Google أو المزامنة السحابية. يمكنك حفظ واستعادة بياناتك في أي وقت عبر تصدير/استعادة JSON في تبويب «البيانات والنظام»، أو استخدام نسخة الويب (PWA) للمزامنة السحابية.
            </p>
          </div>
        ) : !authUid ? (
          <button
            type="button"
            disabled={authLoading}
            onClick={() => {
              hapticsService.medium();
              onSignInGoogle();
            }}
            className="w-full min-h-[46px] rounded-2xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.985] transition-all"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>{authLoading ? 'جارٍ تسجيل الدخول...' : 'تسجيل الدخول بحساب Google'}</span>
          </button>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={cloudSyncBusy}
                onClick={() => {
                  hapticsService.light();
                  onCloudPush();
                }}
                className="min-h-[42px] rounded-xl bg-[#2DD4BF]/12 border border-[#2DD4BF]/35 text-xs font-medium text-[#2DD4BF] flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>حفظ إلى السحابة</span>
              </button>

              <button
                type="button"
                disabled={cloudSyncBusy}
                onClick={() => {
                  hapticsService.light();
                  onCloudPull();
                }}
                className="min-h-[42px] rounded-xl bg-[#E5B869]/12 border border-[#E5B869]/35 text-xs font-medium text-[#E5B869] flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <CloudDownload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>استعادة السحابة</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                hapticsService.selection();
                onSignOutGoogle();
              }}
              className="w-full min-h-[38px] rounded-xl bg-white/[0.04] border border-white/[0.08] text-[11px] font-medium text-[#94A3B8] hover:text-[#CBD5E1] flex items-center justify-center gap-1.5"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>تسجيل الخروج من Google</span>
            </button>
          </div>
        )}

        {cloudSyncFeedback && (
          <p className="text-[11px] text-[#2DD4BF] bg-[#2DD4BF]/10 border border-[#2DD4BF]/25 rounded-xl px-3 py-2">
            {cloudSyncFeedback}
          </p>
        )}
      </section>

      {/* AI Backend Endpoint (Useful for APK / Local Dev) */}
      <section className="mizan-card rounded-3xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#F8FAFC]">
              خادم الذكاء الاصطناعي (AI Server URL)
            </h3>
            <p className="text-[11px] text-[#94A3B8] mt-0.5">
              اختياري لنسخة أندرويد APK — اتركه فارغاً لاستخدام الخادم الافتراضي على الويب
            </p>
          </div>
          <Sparkles className="h-4 w-4 text-[#2DD4BF] shrink-0" aria-hidden="true" />
        </div>

        <input
          type="url"
          dir="ltr"
          placeholder="http://localhost:3000"
          value={apiUrlDraft}
          onChange={(e) => {
            setApiUrlDraft(e.target.value);
            setApiCheckStatus(null);
          }}
          className="w-full h-11 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs font-mono text-[#E2E8F0] placeholder:text-[#8191A6] outline-none focus:border-[#2DD4BF]/60"
        />

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => {
              hapticsService.selection();
              const saved = setApiBaseUrl(apiUrlDraft);
              setApiUrlDraft(saved);
              setApiCheckStatus(
                saved
                  ? `تم حفظ رابط الخادم: ${saved}`
                  : apiUrlDraft.trim()
                    ? 'صيغة الرابط غير صالحة (يجب أن تبدأ بـ http:// أو https://).'
                    : 'تمت استعادة الرابط الافتراضي.'
              );
            }}
            className="min-h-[40px] rounded-xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-semibold active:scale-95 transition-all"
          >
            حفظ
          </button>

          <button
            type="button"
            disabled={apiCheckBusy}
            onClick={async () => {
              hapticsService.selection();
              setApiBaseUrl(apiUrlDraft);
              setApiCheckBusy(true);
              setApiCheckStatus(null);
              try {
                const res = await fetch(resolveApiUrl('/api/health'));
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const health = (await res.json()) as {
                  ok?: boolean;
                  geminiConfigured?: boolean;
                };
                setApiCheckStatus(
                  health.geminiConfigured
                    ? 'تم الاتصال بالخادم بنجاح — مفتاح Gemini مفعّل وجاهز.'
                    : 'تم الاتصال بالخادم، لكن مفتاح GEMINI_API_KEY غير مضبوط على الخادم.'
                );
                hapticsService.success();
              } catch (err) {
                setApiCheckStatus(
                  `تعذر الاتصال بالخادم (${err instanceof Error ? err.message : 'خطأ شبكة'}).`
                );
              } finally {
                setApiCheckBusy(false);
              }
            }}
            className="min-h-[40px] rounded-xl bg-white/[0.05] border border-white/[0.08] text-xs font-medium text-[#CBD5E1] disabled:opacity-50 active:scale-95 transition-all"
          >
            {apiCheckBusy ? 'يفحص...' : 'اختبار الاتصال'}
          </button>

          <button
            type="button"
            onClick={() => {
              hapticsService.selection();
              setApiBaseUrl('');
              setApiUrlDraft('');
              setApiCheckStatus('تم مسح الرابط المخصص.');
            }}
            className="min-h-[40px] rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs font-medium text-[#94A3B8] active:scale-95 transition-all"
          >
            مسح
          </button>
        </div>

        {apiCheckStatus && (
          <p className="text-[11px] text-[#2DD4BF] bg-[#2DD4BF]/10 border border-[#2DD4BF]/25 rounded-xl px-3 py-2">
            {apiCheckStatus}
          </p>
        )}

        <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
          <div>
            <h4 className="text-xs font-semibold text-[#F8FAFC]">
              مفتاح Gemini الشخصي (BYOK — اختياري)
            </h4>
            <p className="text-[11px] text-[#94A3B8] mt-0.5 leading-relaxed">
              يُحفظ المفتاح في <span className="font-mono text-[#CBD5E1]">localStorage</span> على جهازك فقط، ويُرسل في ترويسة <span className="font-mono text-[#CBD5E1]">x-goog-api-key</span> إلى Google Gemini عند استخدام المساعد. لا نشاركه مع أي خادم آخر.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="password"
              dir="ltr"
              placeholder="AIza..."
              value={geminiKeyDraft}
              onChange={(e) => setGeminiKeyDraft(e.target.value)}
              className="flex-1 min-w-[160px] h-11 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs font-mono text-[#E2E8F0] placeholder:text-[#8191A6] outline-none focus:border-[#2DD4BF]/60"
            />
            <button
              type="button"
              onClick={() => {
                hapticsService.selection();
                const saved = setGeminiApiKey(geminiKeyDraft);
                setGeminiKeyDraft(saved);
                setApiCheckStatus(
                  saved ? 'تم حفظ مفتاح Gemini الشخصي محلياً بنجاح.' : 'تمت إزالة مفتاح Gemini الشخصي.'
                );
              }}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#E5B869] text-[#0B0F14] text-xs font-semibold active:scale-95 transition-all shrink-0"
            >
              حفظ المفتاح
            </button>
            {geminiKeyDraft.trim() && (
              <button
                type="button"
                onClick={() => {
                  hapticsService.selection();
                  setGeminiApiKey('');
                  setGeminiKeyDraft('');
                  setApiCheckStatus('تمت إزالة مفتاح Gemini الشخصي من جهازك.');
                }}
                className="min-h-[44px] px-3 rounded-xl bg-white/[0.05] border border-white/[0.08] text-xs font-medium text-[#CBD5E1] active:scale-95 transition-all shrink-0"
              >
                إزالة المفتاح
              </button>
            )}
          </div>
        </div>
      </section>
      </div>
      )}

      {settingsTab === 'prefs' && (
      <div className="space-y-4">
      {/* V4 Dynamic Seasons Engine Selector */}
      <section className="mizan-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2DD4BF]/12 border border-[#2DD4BF]/25 text-[#2DD4BF]">
            <SunMoon className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#F8FAFC]">المواسم الديناميكية</h2>
            <p className="text-[11px] text-[#94A3B8]">
              تُعاير أهداف الورد والتركيز والنوم حسب مرحلتك دون خسارة سجلك
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {SEASON_KEYS.map((sKey) => {
            const meta = SEASON_PROFILES[sKey];
            const active = state.season.activeSeason === sKey;
            return (
              <button
                key={sKey}
                type="button"
                onClick={() => {
                  hapticsService.selection();
                  onSelectSeason(sKey);
                }}
                aria-pressed={active}
                className={`rounded-2xl p-3 text-right transition-all active:scale-[0.985] ${
                  active
                    ? 'bg-[#2DD4BF]/[0.12] border border-[#2DD4BF]/50'
                    : 'bg-white/[0.025] border border-white/[0.06] hover:border-white/15'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-semibold text-[#F8FAFC] truncate">
                    {meta.shortLabel}
                  </span>
                  {active && (
                    <span className="h-2 w-2 rounded-full bg-[#2DD4BF] shrink-0" />
                  )}
                </div>
                <p className="text-[11px] text-[#94A3B8] mt-1 line-clamp-2 leading-snug">
                  {meta.subtitle}
                </p>
              </button>
            );
          })}
        </div>

        {state.season.activeSeason === 'bulk_cut' && (
          <div className="grid grid-cols-2 gap-2 pt-1">
            {[
              { id: 'bulk' as BodySeasonFocus, label: 'تضخيم (بناء قوة)' },
              { id: 'cut' as BodySeasonFocus, label: 'تنشيف (حماية العضل)' },
            ].map((opt) => {
              const active = state.season.bodySeasonFocus === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    hapticsService.selection();
                    onSelectBodySeasonFocus(opt.id);
                  }}
                  className={`min-h-[38px] rounded-xl text-xs font-medium transition-all ${
                    active
                      ? 'bg-[#E5B869]/18 border border-[#E5B869]/50 text-[#E5B869]'
                      : 'bg-white/[0.04] border border-white/[0.06] text-[#94A3B8]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}

        <div className="rounded-2xl bg-[#0B0F14]/70 border border-white/[0.06] p-3 space-y-1.5 text-[11px] text-[#CBD5E1] tabular-nums">
          <p className="font-semibold text-[#F8FAFC]">معايرة الموسم الحالي:</p>
          <p>
            الورد المقترح: {seasonCalibration.recommendedQuranPages} ص · كتل تركيز:{' '}
            {seasonCalibration.recommendedFocusBlocksPerDay} · النوم: ≥{' '}
            {seasonCalibration.recommendedSleepMinHours} س
          </p>
          <p className="text-[#94A3B8]">{seasonCalibration.workoutEmphasisLabel}</p>
        </div>
      </section>

      {/* V3 Modular Plug-ins Section */}
      <section className="mizan-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E5B869]/12 border border-[#E5B869]/25 text-[#E5B869]">
            <Layers className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#F8FAFC]">الوحدات الإضافية (Plug-ins)</h2>
            <p className="text-[11px] text-[#94A3B8]">
              إظهار أو إخفاء الوحدات الاختيارية دون حذف أي بيانات محفوظة
            </p>
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#0B0F14]/70 border border-white/[0.06] p-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2DD4BF]/12 text-[#2DD4BF]">
                <Shirt className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#F8FAFC]">خزانة الملابس والعطور</p>
                <p className="text-[11px] text-[#94A3B8] truncate">
                  تنسيق الطقس والعطر وتكلفة اللبس
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={state.enabledModules.wardrobe}
              onClick={() => {
                hapticsService.selection();
                onToggleModule('wardrobe');
              }}
              className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                state.enabledModules.wardrobe ? 'bg-[#2DD4BF]' : 'bg-white/15'
              }`}
            >
              <span
                className={`block h-5 w-5 rounded-full bg-[#0B0F14] transition-transform ${
                  state.enabledModules.wardrobe ? '-translate-x-6' : '-translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#0B0F14]/70 border border-white/[0.06] p-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E5B869]/12 text-[#E5B869]">
                <Car className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#F8FAFC]">الكراج الذكي</p>
                <p className="text-[11px] text-[#94A3B8] truncate">
                  حلقات الصيانة وبوابة التعديلات الذكية
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={state.enabledModules.garage}
              onClick={() => {
                hapticsService.selection();
                onToggleModule('garage');
              }}
              className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                state.enabledModules.garage ? 'bg-[#2DD4BF]' : 'bg-white/15'
              }`}
            >
              <span
                className={`block h-5 w-5 rounded-full bg-[#0B0F14] transition-transform ${
                  state.enabledModules.garage ? '-translate-x-6' : '-translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>
      </section>

      {/* Prayer Location & City Fallback Selector */}
      <section className="mizan-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2DD4BF]/12 border border-[#2DD4BF]/25 text-[#2DD4BF]">
              <MapPin className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#F8FAFC]">موقع حساب الصلوات</h2>
              <p className="text-[11px] text-[#94A3B8]">{state.spirit.location.label}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleUseGps}
            className="h-9 px-3 rounded-xl bg-white/[0.05] border border-white/[0.08] text-[11px] font-medium text-[#2DD4BF] flex items-center gap-1.5 active:scale-95 transition-all"
          >
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            <span>GPS</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {CITY_LIST.map((city) => {
            const active = state.spirit.location.cityId === (city.cityId as CityId);
            return (
              <button
                key={city.cityId}
                type="button"
                onClick={() => {
                  hapticsService.selection();
                  onSelectCity({
                    cityId: city.cityId,
                    label: city.label,
                    latitude: city.latitude,
                    longitude: city.longitude,
                    method: city.method,
                  });
                  setGpsStatus(null);
                }}
                className={`min-h-[42px] rounded-xl px-3 text-xs font-medium text-right transition-all ${
                  active
                    ? 'bg-[#2DD4BF]/15 border border-[#2DD4BF]/50 text-[#F8FAFC]'
                    : 'bg-white/[0.03] border border-white/[0.06] text-[#94A3B8] hover:text-[#CBD5E1]'
                }`}
              >
                {city.label}
              </button>
            );
          })}
        </div>

        {gpsStatus && <p className="text-[11px] text-[#94A3B8]">{gpsStatus}</p>}

        {/* Fiqh Calculation Method & Asr Madhhab */}
        <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
          <p className="text-xs font-medium text-[#CBD5E1]">طريقة الحساب والمذهب الفقهي</p>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'algeria', label: 'الجزائر (18°/17°)' },
                { id: 'mwl', label: 'رابطة العالم الإسلامي' },
                { id: 'makkah', label: 'أم القرى (مكة)' },
                { id: 'egypt', label: 'الهيئة المصرية' },
              ] as const
            ).map((m) => {
              const active = state.spirit.location.method === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    hapticsService.selection();
                    onSelectCity({ ...state.spirit.location, method: m.id });
                  }}
                  className={`min-h-[38px] rounded-xl px-2.5 text-[11px] font-medium transition-all ${
                    active
                      ? 'bg-[#2DD4BF]/15 border border-[#2DD4BF]/50 text-[#F8FAFC]'
                      : 'bg-white/[0.03] border border-white/[0.06] text-[#94A3B8]'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'standard', label: 'العصر: جمهور الفقهاء' },
                { id: 'hanafi', label: 'العصر: المذهب الحنفي' },
              ] as const
            ).map((madhhab) => {
              const active = (state.spirit.location.asrMadhhab ?? 'standard') === madhhab.id;
              return (
                <button
                  key={madhhab.id}
                  type="button"
                  onClick={() => {
                    hapticsService.selection();
                    onSelectCity({ ...state.spirit.location, asrMadhhab: madhhab.id });
                  }}
                  className={`min-h-[38px] rounded-xl px-2.5 text-[11px] font-medium transition-all ${
                    active
                      ? 'bg-[#E5B869]/15 border border-[#E5B869]/50 text-[#F8FAFC]'
                      : 'bg-white/[0.03] border border-white/[0.06] text-[#94A3B8]'
                  }`}
                >
                  {madhhab.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>
      </div>
      )}

      {settingsTab === 'system' && (
      <div className="space-y-4">
      {!localApkMode && (
      <section className="mizan-card rounded-3xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2DD4BF]/12 border border-[#2DD4BF]/25 text-[#2DD4BF]">
              <Smartphone className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#F8FAFC]">تثبيت التطبيق على جهازك</h2>
              <p className="text-[11px] text-[#94A3B8]">
                {pwaSnap.isStandalone
                  ? 'التطبيق مثبت ويعمل بوضع الشاشة الكاملة دون متصفح'
                  : 'ثبّت مِيزَان كتطبيق مستقل سريع مع عمل كامل دون إنترنت'}
              </p>
            </div>
          </div>
        </div>

        {!pwaSnap.isStandalone && (
          pwaSnap.canPrompt ? (
            <button
              type="button"
              onClick={async () => {
                hapticsService.medium();
                const outcome = await triggerPwaInstallPrompt();
                setInstallNotice(
                  outcome === 'accepted'
                    ? 'تم بدء تثبيت مِيزَان على جهازك.'
                    : 'يمكنك تثبيت التطبيق لاحقاً من هنا أو من قائمة المتصفح.'
                );
              }}
              className="w-full min-h-[46px] rounded-2xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-semibold flex items-center justify-center gap-2 active:scale-[0.985] transition-all"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>تثبيت تطبيق مِيزَان</span>
            </button>
          ) : (
            <div className="rounded-2xl bg-[#0B0F14]/75 border border-white/[0.06] p-3 text-[11px] leading-relaxed text-[#CBD5E1]">
              {pwaSnap.platform === 'ios'
                ? 'على iPhone / iPad: اضغط زر المشاركة (Share) في Safari ثم اختر «إضافة إلى الشاشة الرئيسية».'
                : 'من قائمة المتصفح (⋮): اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية» للعمل كتطبيق مستقل.'}
            </div>
          )
        )}

        {installNotice && (
          <p className="text-[11px] text-[#2DD4BF] bg-[#2DD4BF]/10 border border-[#2DD4BF]/25 rounded-xl px-3 py-2">
            {installNotice}
          </p>
        )}
      </section>
      )}
      <section className="mizan-card rounded-3xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-[#F8FAFC]">
              التذكيرات الذكية والخصوصية (Opt-In)
            </h3>
            <p className="text-[11px] text-[#94A3B8] mt-0.5 leading-relaxed">
              تُحسب احتمالية الغد وتعرّف شبكة المنزل (SHA-256) محلياً فقط عند تفعيل هذا الخيار، وتُرسل إحصاءات مجهولة الهوية بدون بيانات شخصية.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={retentionOptIn}
            onClick={() => {
              hapticsService.selection();
              const next = setRetentionOptIn(!retentionOptIn);
              setRetentionOptInState(next.optIn);
            }}
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
              retentionOptIn ? 'bg-[#2DD4BF]' : 'bg-white/10'
            }`}
          >
            <span
              className={`block h-5 w-5 rounded-full bg-[#0B0F14] shadow transition-transform mt-1 ${
                retentionOptIn ? '-translate-x-6' : '-translate-x-1'
              }`}
            />
          </button>
        </div>
        {churnPrediction && (
          <div className="rounded-xl bg-[#0B0F14]/70 border border-white/[0.06] px-3 py-2 flex items-center justify-between text-[11px] text-[#CBD5E1] tabular-nums">
            <span>احتمالية الاستمرار غداً: {Math.round(churnPrediction.latestTomorrowProb * 100)}%</span>
            <span>المصدر: {churnPrediction.openSource}</span>
          </div>
        )}
      </section>
      {/* Collapsible Developer Design & Test Lab (DEV only) */}
      {import.meta.env.DEV && (
      <section className="mizan-card rounded-3xl p-5 space-y-4">
        <button
          type="button"
          data-testid="settings-test-lab-toggle"
          aria-expanded={testLabOpen}
          onClick={() => {
            hapticsService.selection();
            setTestLabOpen((v) => !v);
          }}
          className="w-full min-h-[44px] flex items-center justify-between gap-2 text-right"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E5B869]/12 border border-[#E5B869]/25 text-[#E5B869]">
              <FlaskConical className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#F8FAFC] truncate">
                مختبر الاختبار والتشخيص للمطورين
              </h2>
              <p className="text-[11px] text-[#94A3B8] truncate">
                أدوات المحاكاة التجريبية واختبار مرآة الصفاء
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-semibold text-[#E5B869] tabular-nums">
              {state.clarity}%
            </span>
            {testLabOpen ? (
              <ChevronUp className="h-4 w-4 text-[#8191A6]" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4 text-[#8191A6]" aria-hidden="true" />
            )}
          </div>
        </button>

        {testLabOpen && (
        <div className="space-y-5 pt-2 border-t border-white/[0.06]">
        {/* Live Interactive ClarityMirror + 0-100 Slider */}
        <div className="flex flex-col items-center pt-1">
          <ClarityMirror clarity={state.clarity} size={172} interactive />
          <p className="mt-1 text-xs font-medium text-[#CBD5E1]">{clarityVisual.label}</p>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <label htmlFor="clarity-lab-slider" className="flex items-center gap-1.5">
              <Sliders className="h-3.5 w-3.5 text-[#2DD4BF]" aria-hidden="true" />
              <span>اختبار مستوى الصفاء</span>
            </label>
            <span className="tabular-nums text-[#F8FAFC] font-medium">{state.clarity}%</span>
          </div>

          <input
            id="clarity-lab-slider"
            type="range"
            min={0}
            max={100}
            step={1}
            value={state.clarity}
            onChange={(e) => onUpdateClarity(Number(e.target.value))}
            className="mizan-slider w-full"
          />

          <div className="grid grid-cols-3 gap-2">
            {[
              { value: 12, label: '12% ضباب' },
              { value: 52, label: '52% توازن' },
              { value: 92, label: '92% صفاء' },
            ].map((preset) => (
              <button
                key={preset.value}
                type="button"
                onClick={() => {
                  hapticsService.selection();
                  onUpdateClarity(preset.value);
                }}
                className="min-h-[40px] rounded-xl bg-white/[0.04] border border-white/[0.06] text-xs font-medium text-[#CBD5E1] hover:border-white/15 active:scale-95 transition-all tabular-nums"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* V2 Test Lab Simulation Triggers */}
        <div className="pt-4 border-t border-white/[0.06] space-y-2.5">
          <p className="text-xs font-medium text-[#F1F5F9]">محاكاة محركات V2 الفورية</p>

          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={() => {
                hapticsService.success();
                onSimulateThreeWeekFitness();
                showTempFeedback(
                  'تمت محاكاة 3 أسابيع التزام رياضي (9 جلسات) — فُتحت معدات المستوى 2 في الأمنيات ومختبر الجسم.'
                );
              }}
              className="min-h-[44px] rounded-xl px-3.5 bg-[#2DD4BF]/12 border border-[#2DD4BF]/35 text-xs font-medium text-[#2DD4BF] flex items-center justify-between active:scale-[0.985] transition-all"
            >
              <span>محاكاة 3 أسابيع التزام رياضي</span>
              <Dumbbell className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                hapticsService.medium();
                onSimulateLateNightRisk();
                showTempFeedback(
                  'تمت محاكاة خطر السهر والانتكاس — افتح تبويب «اليوم» لرؤية تنبيه الرادار الاستباقي.'
                );
              }}
              className="min-h-[44px] rounded-xl px-3.5 bg-[#D97706]/12 border border-[#D97706]/35 text-xs font-medium text-[#F59E0B] flex items-center justify-between active:scale-[0.985] transition-all"
            >
              <span>محاكاة خطر سهر وانتكاس</span>
              <Radar className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                hapticsService.success();
                onSeedFourteenDayData();
                showTempFeedback(
                  'تم ضخ بيانات 14 يوماً تجريبية في السجل الموحد، العضلات، التركيز، ومختبر الصحة.'
                );
              }}
              className="min-h-[44px] rounded-xl px-3.5 bg-[#E5B869]/12 border border-[#E5B869]/35 text-xs font-medium text-[#E5B869] flex items-center justify-between active:scale-[0.985] transition-all"
            >
              <span>إضافة بيانات 14 يوماً تجريبية</span>
              <CalendarClock className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* V3 Plug-ins Test Lab */}
        <div className="pt-4 border-t border-white/[0.06] space-y-2.5">
          <p className="text-xs font-medium text-[#F1F5F9]">مختبر إضافات V3 الفوري</p>
          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={() => {
                hapticsService.success();
                onSeedDemoWardrobe();
                showTempFeedback(
                  'تم تفعيل وإضافة خزانة وعطور تجريبية — افتح تبويب «الخزانة» أو «اليوم».'
                );
              }}
              className="min-h-[44px] rounded-xl px-3.5 bg-[#2DD4BF]/12 border border-[#2DD4BF]/35 text-xs font-medium text-[#2DD4BF] flex items-center justify-between active:scale-[0.985] transition-all"
            >
              <span>إضافة خزانة وعطور تجريبية</span>
              <Shirt className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                hapticsService.medium();
                onSeedDemoGarage();
                showTempFeedback(
                  'تمت إضافة مركبة تجريبية مع صيانة زيت مستحقة لاختبار بوابة التعديلات في «الكراج».'
                );
              }}
              className="min-h-[44px] rounded-xl px-3.5 bg-[#E5B869]/12 border border-[#E5B869]/35 text-xs font-medium text-[#E5B869] flex items-center justify-between active:scale-[0.985] transition-all"
            >
              <span>إضافة مركبة تجريبية واختبار بوابة الصيانة</span>
              <Car className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* V4 Test Lab */}
        <div className="pt-4 border-t border-white/[0.06] space-y-2.5">
          <p className="text-xs font-medium text-[#F1F5F9]">مختبر V4 (التشخيص والمواسم)</p>
          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={() => {
                hapticsService.success();
                onSeedSevenDayMixedEvents();
                showTempFeedback(
                  'تم توليد سجل 7 أيام متنوعة وتحديث التشخيص الأسبوعي الذكي فوراً.'
                );
              }}
              className="min-h-[44px] rounded-xl px-3.5 bg-[#2DD4BF]/12 border border-[#2DD4BF]/35 text-xs font-medium text-[#2DD4BF] flex items-center justify-between active:scale-[0.985] transition-all"
            >
              <span>توليد سجل 7 أيام متنوعة</span>
              <Activity className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                hapticsService.selection();
                onCyclePreviewSeason();
                showTempFeedback(
                  'تم تبديل الموسم التجريبي (رمضان / الامتحانات / العادي) ومعايرة الأهداف.'
                );
              }}
              className="min-h-[44px] rounded-xl px-3.5 bg-[#E5B869]/12 border border-[#E5B869]/35 text-xs font-medium text-[#E5B869] flex items-center justify-between active:scale-[0.985] transition-all"
            >
              <span>تبديل الموسم التجريبي</span>
              <SunMoon className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* V1 Quick Test Lab Triggers */}
        <div className="pt-4 border-t border-white/[0.06] space-y-2.5">
          <p className="text-xs font-medium text-[#F1F5F9]">أدوات اختبار V1 السريعة</p>

          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={() => {
                hapticsService.success();
                onSimulateSevenDayStreak();
                showTempFeedback(
                  'تم تفعيل ثبات 7 أيام في وضع البناء الهادئ — افتح تبويب «اليوم» لرؤية بطاقة الترقية.'
                );
              }}
              className="min-h-[44px] rounded-xl px-3.5 bg-[#E5B869]/12 border border-[#E5B869]/35 text-xs font-medium text-[#E5B869] flex items-center justify-between active:scale-[0.985] transition-all"
            >
              <span>محاكاة ثبات 7 أيام</span>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                hapticsService.medium();
                onAccelerateTimers();
                showTempFeedback(
                  'تم تسريع المؤقتات النشطة (الـ 15 د / الـ 50 د / الـ 48 س) إلى الثواني الأخيرة.'
                );
              }}
              className="min-h-[44px] rounded-xl px-3.5 bg-[#2DD4BF]/12 border border-[#2DD4BF]/35 text-xs font-medium text-[#2DD4BF] flex items-center justify-between active:scale-[0.985] transition-all"
            >
              <span>تسريع المؤقتات (15 د / 50 د / 48 س)</span>
              <FastForward className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                hapticsService.light();
                onResetVaultPin();
                showTempFeedback('تم تصفير رمز PIN للخزنة المحلية بنجاح.');
              }}
              className="min-h-[44px] rounded-xl px-3.5 bg-white/[0.04] border border-white/[0.08] text-xs font-medium text-[#CBD5E1] flex items-center justify-between active:scale-[0.985] transition-all"
            >
              <span>تصفير رمز PIN للخزنة المحلية</span>
              <KeyRound className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
            </button>
          </div>

          {labFeedback && (
            <p className="text-xs leading-relaxed text-[#2DD4BF] bg-[#2DD4BF]/10 border border-[#2DD4BF]/25 rounded-xl px-3 py-2">
              {labFeedback}
            </p>
          )}
        </div>

        {/* Hidden Calibration Mode Switcher Preview */}
        <div className="pt-4 border-t border-white/[0.06] space-y-3">
          <div>
            <p className="text-xs font-medium text-[#F1F5F9]">معاينة أوضاع التكيّف الذكي</p>
            <p className="text-[11px] text-[#8191A6] mt-0.5">
              بدّل الوضع لترى كيف تتكيّف خطوات «اليوم» وشريط الصلوات تلقائياً
            </p>
          </div>

          <div className="space-y-2">
            {MODE_PREVIEW_OPTIONS.map((option) => {
              const active = currentMode === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => {
                    hapticsService.light();
                    onSwitchMode(option.id);
                  }}
                  aria-pressed={active}
                  className={`w-full rounded-2xl p-3.5 text-right transition-all active:scale-[0.985] ${
                    active
                      ? 'bg-[#2DD4BF]/[0.11] border border-[#2DD4BF]/50'
                      : 'bg-white/[0.025] border border-white/[0.06] hover:border-white/12'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#F8FAFC]">
                      {option.arabicLabel}
                    </span>
                    <span className="text-[11px] font-mono text-[#8191A6]">{option.id}</span>
                  </div>
                  <p className="text-[11px] text-[#94A3B8] mt-1">{option.description}</p>
                </button>
              );
            })}
          </div>
        </div>
        </div>
        )}
      </section>
      )}

      {/* 20-Tool Suite & Local JSON Backup */}
      <section className="mizan-card rounded-3xl p-5 space-y-3 border border-[#E5B869]/20">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#F8FAFC]">
              الأدوات المتقدمة والنسخ الاحتياطي (JSON)
            </h3>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              تصفّح 20 أداة يومية دون إنترنت أو احفظ نسخة كاملة من بياناتك
            </p>
          </div>
          <Wrench className="h-4 w-4 text-[#E5B869] shrink-0" aria-hidden="true" />
        </div>

        <div className="grid grid-cols-1 gap-2">
          {onOpenTools && (
            <button
              type="button"
              onClick={() => {
                hapticsService.selection();
                onOpenTools();
              }}
              className="min-h-[46px] rounded-2xl bg-[#E5B869]/15 border border-[#E5B869]/35 px-4 text-xs font-semibold text-[#E5B869] flex items-center justify-between active:scale-[0.985] transition-all"
            >
              <span>فتح مركز الأدوات الكامل (20 أداة)</span>
              <Wrench className="h-4 w-4" aria-hidden="true" />
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                hapticsService.medium();
                const dateTag = localDateKey();
                const blob = new Blob([JSON.stringify(state, null, 2)], {
                  type: 'application/json',
                });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `mizan-backup-${dateTag}.json`;
                a.click();
                URL.revokeObjectURL(url);
                showTempFeedback('تم تنزيل النسخة الاحتياطية JSON على جهازك.');
              }}
              className="min-h-[44px] rounded-xl bg-[#2DD4BF]/12 border border-[#2DD4BF]/35 text-xs font-medium text-[#2DD4BF] flex items-center justify-center gap-1.5"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>تصدير JSON</span>
            </button>

            {onImportBackupState && (
              <label className="min-h-[44px] rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs font-medium text-[#CBD5E1] flex items-center justify-center gap-1.5 cursor-pointer">
                <Upload className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
                <span>استعادة JSON</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    void file.text().then((txt) => {
                      const ok = onImportBackupState(txt);
                      if (ok) {
                        hapticsService.success();
                        showTempFeedback('تمت استعادة البيانات من ملف JSON بنجاح.');
                      } else {
                        showTempFeedback('تعذر استيراد الملف؛ تأكد من أنه نسخة ميزان صالحة.');
                      }
                    });
                  }}
                />
              </label>
            )}
          </div>
        </div>
      </section>

      {/* Reset Onboarding Action */}
      <section className="mizan-card rounded-3xl p-5 space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-[#F8FAFC]">إعادة ضبط البداية</h3>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            تعيدك إلى خطوات الاستجواب الأولى وتبدأ سجلاً جديداً على جهازك
          </p>
        </div>

        {!confirmReset ? (
          <button
            type="button"
            onClick={() => {
              hapticsService.selection();
              setConfirmReset(true);
            }}
            className="w-full min-h-[48px] rounded-2xl bg-white/[0.05] border border-white/[0.08] text-sm font-medium text-[#E2E8F0] hover:bg-white/[0.08] flex items-center justify-center gap-2 transition-all active:scale-[0.985]"
          >
            <RotateCcw className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
            <span>إعادة الاستجواب</span>
          </button>
        ) : (
          <div className="space-y-2.5 pt-1">
            <p className="text-xs text-[#CBD5E1]">
              هل تريد مسح البيانات المحلية وإعادة الاستجواب من البداية؟
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  hapticsService.medium();
                  onResetOnboarding();
                }}
                className="min-h-[46px] rounded-xl bg-[#E5B869] text-[#0B0F14] text-xs font-semibold transition-all active:scale-95"
              >
                نعم، أعد الاستجواب
              </button>
              <button
                type="button"
                onClick={() => {
                  hapticsService.selection();
                  setConfirmReset(false);
                }}
                className="min-h-[46px] rounded-xl bg-white/[0.06] text-[#CBD5E1] text-xs font-medium transition-all active:scale-95"
              >
                إلغاء
              </button>
            </div>
          </div>
        )}
      </section>
      </div>
      )}
    </div>
  );
};
