import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { isoToLocalDateKey, localDateKey } from '../../utils/dateKey';
import {
  Activity,
  Award,
  BookMarked,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Compass,
  Download,
  Droplets,
  Eye,
  Flame,
  HandHeart,
  Heart,
  Keyboard,
  Moon,
  RotateCcw,
  Search,
  Shield,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Wallet,
  Wind,
} from 'lucide-react';
import {
  computeBodyNutritionTargets,
  computeMicroSpendImpact,
  computeSevenDomainBalance,
  computeZakatAndSavings,
  type NutritionGoal,
} from '../../engine/toolsEngine';
import { hapticsService } from '../../services/hapticsService';
import { toolsStorage, type ToolsSuiteState } from '../../services/toolsStorage';
import type { DashboardTab, LifeDomain, MizanState } from '../../types/mizan';
import { AmbientAudioPlayer } from './AmbientAudioPlayer';

export type ToolCategoryId = 'all' | 'spirit' | 'focus' | 'body_finance' | 'insights';

interface LifeToolsHubProps {
  state: MizanState;
  onLogToolEvent: (params: {
    domain: LifeDomain;
    eventType: string;
    pointsDelta: number;
    clarityDelta: number;
    causalTag: string;
  }) => void;
  onImportBackupState: (rawJson: string) => boolean;
  onNavigateTab: (tab: DashboardTab) => void;
}

const TASBIH_PHRASES = [
  { id: 'subhanallah', text: 'سبحان الله' },
  { id: 'alhamdulillah', text: 'الحمد لله' },
  { id: 'allahuakbar', text: 'الله أكبر' },
  { id: 'tahlil', text: 'لا إله إلا الله' },
  { id: 'istighfar', text: 'أستغفر الله العظيم' },
];

const ADHKAR_ITEMS: Record<'morning' | 'evening', Array<{ id: string; text: string }>> = {
  morning: [
    { id: 'm1', text: 'أصبحنا وأصبح الملك لله، والحمد لله، لا إله إلا الله وحده لا شريك له' },
    { id: 'm2', text: 'اللهم بك أصبحنا، وبك أمسينا، وبك نحيا، وبك نموت، وإليك النشور' },
    { id: 'm3', text: 'سيد الاستغفار: اللهم أنت ربي لا إله إلا أنت خلقتني وأنا عبدك' },
    { id: 'm4', text: 'بسم الله الذي لا يضر مع اسمه شيء في الأرض ولا في السماء (٣ مرات)' },
    { id: 'm5', text: 'يا حي يا قيوم برحمتك أستغيث أصلح لي شأني كله ولا تكلني إلى نفسي' },
  ],
  evening: [
    { id: 'e1', text: 'أمسينا وأمسى الملك لله، والحمد لله، لا إله إلا الله وحده لا شريك له' },
    { id: 'e2', text: 'اللهم بك أمسينا، وبك أصبحنا، وبك نحيا، وبك نموت، وإليك المصير' },
    { id: 'e3', text: 'أعوذ بكلمات الله التامات من شر ما خلق (٣ مرات)' },
    { id: 'e4', text: 'حسبي الله لا إله إلا هو عليه توكلت وهو رب العرش العظيم (٧ مرات)' },
    { id: 'e5', text: 'المعوذات وسورة الإخلاص (٣ مرات)' },
  ],
};

const WIND_DOWN_STEPS = [
  { id: 'wd_screens', label: 'إبعاد الهاتف وتخفيف الإضاءة قبل النوم' },
  { id: 'wd_wudu', label: 'الوضوء وصلاة الوتر بنية السكينة' },
  { id: 'wd_mulk', label: 'تلاوة آية الكرسي وسورة الملك أو ما تيسر' },
  { id: 'wd_breath', label: '٣ أنفاس عميقة وتفويض الأمور لله' },
];

const GROUNDING_STEPS = [
  { id: 'g5', count: '5', label: 'أشياء هادئة تراها أمامك الآن' },
  { id: 'g4', count: '4', label: 'أشياء ملموسة تشعر بها (ثوبك، مقعدك، الهواء)' },
  { id: 'g3', count: '3', label: 'أصوات خفيفة في محيطك' },
  { id: 'g2', count: '2', label: 'رائحتان لطيفان أو نفس عميق من الأنف' },
  { id: 'g1', count: '1', label: 'نعمة حاضرة تحمد الله عليها في هذه اللحظة' },
];

const DUAS_LIBRARY: Array<{
  id: string;
  category: 'sakina' | 'work' | 'health' | 'shukr';
  catLabel: string;
  text: string;
}> = [
  {
    id: 'd1',
    category: 'sakina',
    catLabel: 'السكينة',
    text: 'اللهم إني أسألك نفساً مطمئنة تؤمن بلقائك، وترضى بقضائك، وتقنع بعطائك.',
  },
  {
    id: 'd2',
    category: 'sakina',
    catLabel: 'السكينة',
    text: 'اللهم إني أعوذ بك من الهم والحزن، والعجز والكسل، والجبن والبخل، وضلع الدين وغلبة الرجال.',
  },
  {
    id: 'd3',
    category: 'work',
    catLabel: 'العمل والرزق',
    text: 'اللهم بارك لي في وقتي وجهدي، وافتح لي أبواب التوفيق، واغنني بحلالك عن حرامك.',
  },
  {
    id: 'd4',
    category: 'work',
    catLabel: 'العمل والرزق',
    text: 'رب اشرح لي صدري، ويسر لي أمري، واحلل عقدة من لساني يفقهوا قولي.',
  },
  {
    id: 'd5',
    category: 'health',
    catLabel: 'العافية',
    text: 'اللهم إني أسألك العفو والعافية في ديني ودنياي وأهلي ومالي.',
  },
  {
    id: 'd6',
    category: 'shukr',
    catLabel: 'الشكر',
    text: 'رب أوزعني أن أشكر نعمتك التي أنعمت علي وعلى والدي وأن أعمل صالحاً ترضاه.',
  },
];

const BREATH_PHASES = [
  { key: 'inhale', label: 'شهيق هادئ', scaleClass: 'scale-110' },
  { key: 'hold1', label: 'حبس النفس', scaleClass: 'scale-110' },
  { key: 'exhale', label: 'زفير مريح', scaleClass: 'scale-90' },
  { key: 'hold2', label: 'سكون', scaleClass: 'scale-90' },
] as const;

const CATEGORIES: Array<{ id: ToolCategoryId; label: string }> = [
  { id: 'all', label: 'الكل (20)' },
  { id: 'spirit', label: 'الروح والذكر' },
  { id: 'focus', label: 'التركيز والهدوء' },
  { id: 'body_finance', label: 'الجسد والمال' },
  { id: 'insights', label: 'التحليل والبيانات' },
];

const TOOL_CATALOG: Array<{ id: number; category: Exclude<ToolCategoryId, 'all'>; searchText: string }> = [
  { id: 1, category: 'spirit', searchText: 'مسبحة الأذكار الرقمية تسبيح استغفار' },
  { id: 2, category: 'focus', searchText: 'صندوق التنفس 4-4-4-4 استرخاء نفس' },
  { id: 3, category: 'spirit', searchText: 'نية اليوم والصدقة الخفية' },
  { id: 4, category: 'insights', searchText: 'لوحة سلاسل الثبات الموحدة milestones' },
  { id: 5, category: 'focus', searchText: 'تفريغ القلق الذهني تشتت' },
  { id: 6, category: 'spirit', searchText: 'مفكرة الامتنان اليومية شكر' },
  { id: 7, category: 'spirit', searchText: 'أذكار الصباح والمساء' },
  { id: 8, category: 'focus', searchText: 'مؤقت الصوم الرقمي تركيز هاتف' },
  { id: 9, category: 'spirit', searchText: 'مكتبة الأدعية حسب الحال دعاء' },
  { id: 10, category: 'focus', searchText: 'طقس ما قبل النوم استشفاء راحة' },
  { id: 11, category: 'body_finance', searchText: 'مؤقت راحة العين 20-20-20 إطالة' },
  { id: 12, category: 'body_finance', searchText: 'حاسبة البروتين والترطيب ماء سعرات' },
  { id: 13, category: 'body_finance', searchText: 'حاسبة الزكاة وتوزيع 50 30 20 ادخار' },
  { id: 14, category: 'body_finance', searchText: 'مقارن المصروف اليومي بالسنوي ساعة جهد' },
  { id: 15, category: 'focus', searchText: 'بروتوكول التهدئة الحسية 5-4-3-2-1' },
  { id: 16, category: 'insights', searchText: 'مؤشر توازن الأركان السبعة' },
  { id: 17, category: 'insights', searchText: 'سجل أحداث الحياة القابل للتصفية' },
  { id: 18, category: 'insights', searchText: 'دليل الاختصارات والانتقال السريع' },
  { id: 19, category: 'focus', searchText: 'مولد الأصوات المحيطة دون إنترنت مطر نسيم' },
  { id: 20, category: 'insights', searchText: 'النسخ الاحتياطي والاستعادة JSON تصدير' },
];

export const LifeToolsHub: React.FC<LifeToolsHubProps> = ({
  state,
  onLogToolEvent,
  onImportBackupState,
  onNavigateTab,
}) => {
  const todayKey = localDateKey();
  const [toolsState, setToolsState] = useState<ToolsSuiteState>(() =>
    toolsStorage.load(todayKey)
  );
  const [categoryFilter, setCategoryFilter] = useState<ToolCategoryId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Feature #2: Box Breathing state
  const [breathingActive, setBreathingActive] = useState(false);
  const [breathTick, setBreathTick] = useState(0); // 0..15

  // Feature #3: Intention input
  const [intentionDraft, setIntentionDraft] = useState(toolsState.dailyIntention);

  // Feature #5: Worry shredder
  const [worryDraft, setWorryDraft] = useState('');
  const [worryReleasedMsg, setWorryReleasedMsg] = useState<string | null>(null);

  // Feature #6: Gratitude input
  const [gratitudeDraft, setGratitudeDraft] = useState('');

  // Feature #7: Adhkar period
  const [adhkarPeriod, setAdhkarPeriod] = useState<'morning' | 'evening'>(() =>
    new Date().getHours() < 14 ? 'morning' : 'evening'
  );

  // Feature #9: Dua library filter + copied indicator
  const [duaCategory, setDuaCategory] = useState<'all' | 'sakina' | 'work' | 'health' | 'shukr'>('all');
  const [copiedDuaId, setCopiedDuaId] = useState<string | null>(null);

  // Feature #11: Eye rest 20-20-20 timer
  const [eyeRestSeconds, setEyeRestSeconds] = useState<number | null>(null);
  const [eyeRestCompletedCount, setEyeRestCompletedCount] = useState(0);

  // Feature #15: Sensory grounding steps
  const [groundingChecked, setGroundingChecked] = useState<string[]>([]);

  // Feature #17: Life events filter
  const [eventsDomainFilter, setEventsDomainFilter] = useState<LifeDomain | 'all'>('all');
  const [eventsSearch, setEventsSearch] = useState('');

  // Feature #20: Backup import/copy feedback
  const [backupFeedback, setBackupFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const updateTools = (updater: (prev: ToolsSuiteState) => ToolsSuiteState) => {
    setToolsState((prev) => {
      const next = updater(prev);
      toolsStorage.save(next);
      return next;
    });
  };

  // Timer tick when digital detox is running
  useEffect(() => {
    if (!toolsState.detoxEndsAt) return;
    const timer = setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      const endMs = new Date(toolsState.detoxEndsAt as string).getTime();
      if (current >= endMs) {
        updateTools((prev) => ({
          ...prev,
          detoxEndsAt: null,
          detoxTotalMinutes: prev.detoxTotalMinutes + prev.detoxDurationMin,
        }));
        hapticsService.success();
        onLogToolEvent({
          domain: 'shield',
          eventType: 'digital_detox_completed',
          pointsDelta: 25,
          clarityDelta: 4,
          causalTag: `إتمام صوم رقمي (${toolsState.detoxDurationMin} دقيقة)`,
        });
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [toolsState.detoxEndsAt, toolsState.detoxDurationMin, onLogToolEvent]);

  // Box breathing 1-second loop
  useEffect(() => {
    if (!breathingActive) return;
    const timer = setInterval(() => {
      setBreathTick((prev) => {
        const next = (prev + 1) % 16;
        if (next === 0) {
          updateTools((t) => ({
            ...t,
            breathingCyclesTotal: t.breathingCyclesTotal + 1,
          }));
          hapticsService.light();
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [breathingActive]);

  // Eye rest 20-20-20 loop
  useEffect(() => {
    if (eyeRestSeconds === null) return;
    if (eyeRestSeconds <= 0) {
      setEyeRestSeconds(null);
      setEyeRestCompletedCount((c) => c + 1);
      hapticsService.success();
      return;
    }
    const timer = setTimeout(() => {
      setEyeRestSeconds((s) => (s !== null ? s - 1 : null));
    }, 1000);
    return () => clearTimeout(timer);
  }, [eyeRestSeconds]);

  const visibleToolIds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return new Set(
      TOOL_CATALOG.filter((tool) => {
        if (categoryFilter !== 'all' && tool.category !== categoryFilter) {
          return false;
        }
        if (q && !tool.searchText.toLowerCase().includes(q) && String(tool.id) !== q) {
          return false;
        }
        return true;
      }).map((t) => t.id)
    );
  }, [categoryFilter, searchQuery]);

  const nutritionTargets = useMemo(
    () =>
      computeBodyNutritionTargets(
        toolsState.nutritionWeightKg,
        toolsState.nutritionGoal
      ),
    [toolsState.nutritionWeightKg, toolsState.nutritionGoal]
  );

  const zakatResult = useMemo(
    () =>
      computeZakatAndSavings(
        toolsState.zakatSavings,
        toolsState.zakatNisab,
        toolsState.monthlyIncome
      ),
    [toolsState.zakatSavings, toolsState.zakatNisab, toolsState.monthlyIncome]
  );

  const microSpendImpact = useMemo(
    () =>
      computeMicroSpendImpact(
        toolsState.microSpendDaily,
        state.finance.hourlyEffortValue
      ),
    [toolsState.microSpendDaily, state.finance.hourlyEffortValue]
  );

  const sevenDomainBalance = useMemo(
    () => computeSevenDomainBalance(state),
    [state]
  );

  const activeDaysLast56Count = useMemo(() => {
    const cutoff = Date.now() - 56 * 24 * 3600_000;
    const days = new Set<string>();
    for (const ev of state.lifeEvents) {
      if (new Date(ev.createdAt).getTime() >= cutoff) {
        days.add(isoToLocalDateKey(ev.createdAt));
      }
    }
    return days.size;
  }, [state.lifeEvents]);

  const shieldCleanDays = useMemo(() => {
    return (state.shield.vault.habits ?? []).reduce((maxDays, h) => {
      const days = Math.max(
        0,
        Math.floor((nowMs - new Date(h.cleanSince).getTime()) / (24 * 3600_000))
      );
      return Math.max(maxDays, days);
    }, 0);
  }, [state.shield.vault.habits, nowMs]);

  const filteredLifeEvents = useMemo(() => {
    const q = eventsSearch.trim().toLowerCase();
    return [...state.lifeEvents]
      .reverse()
      .filter((ev) => {
        if (eventsDomainFilter !== 'all' && ev.domain !== eventsDomainFilter) {
          return false;
        }
        if (
          q &&
          !ev.causalTag.toLowerCase().includes(q) &&
          !ev.eventType.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .slice(0, 25);
  }, [state.lifeEvents, eventsDomainFilter, eventsSearch]);

  const activeTasbihPhrase =
    TASBIH_PHRASES.find((p) => p.id === toolsState.tasbihPhraseId) ??
    TASBIH_PHRASES[0];

  const adhkarKey = `${todayKey}:${adhkarPeriod}`;
  const checkedAdhkarIds = toolsState.adhkarChecked[adhkarKey] ?? [];
  const activeAdhkarList = ADHKAR_ITEMS[adhkarPeriod];

  const windDownCheckedIds = toolsState.windDownChecked[todayKey] ?? [];

  const detoxSecondsLeft = toolsState.detoxEndsAt
    ? Math.max(0, Math.floor((new Date(toolsState.detoxEndsAt).getTime() - nowMs) / 1000))
    : 0;
  const detoxMinLeft = String(Math.floor(detoxSecondsLeft / 60)).padStart(2, '0');
  const detoxSecLeft = String(detoxSecondsLeft % 60).padStart(2, '0');

  const breathPhaseIndex = Math.floor(breathTick / 4);
  const breathSecondsLeft = 4 - (breathTick % 4);
  const currentBreathPhase = BREATH_PHASES[breathPhaseIndex] ?? BREATH_PHASES[0];

  const showTool = (id: number) => visibleToolIds.has(id);

  const handleDownloadJsonBackup = () => {
    hapticsService.medium();
    const payload = JSON.stringify(state, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mizan-backup-${todayKey}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupFeedback('تم تنزيل ملف النسخة الاحتياطية بنجاح.');
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const ok = onImportBackupState(text);
      if (ok) {
        hapticsService.success();
        setBackupFeedback('تمت استعادة بياناتك من النسخة الاحتياطية بنجاح.');
      } else {
        setBackupFeedback('الملف لا يطابق صيغة نسخة ميزان الصالحة.');
      }
    } catch {
      setBackupFeedback('تعذر قراءة الملف المحدد.');
    }
  };

  const handleCopyWeeklyReport = async () => {
    hapticsService.selection();
    const lines = [
      `تقرير ميزان — ${todayKey}`,
      `الصفاء: ${state.clarity}% | النقاط: ${state.points}`,
      `مرتكز الصلاة: ${state.spirit.consecutiveAnchorDays} يوم | مراجعات القرآن: ${state.quran.completedReviewsCount}`,
      `كتل التركيز المكتملة: ${state.focus.completedBlocks.length}`,
      `إجمالي أحداث الحياة المسجلة: ${state.lifeEvents.length}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setBackupFeedback('تم نسخ ملخصك الأسبوعي إلى الحافظة.');
    } catch {
      setBackupFeedback('تعذر الوصول إلى الحافظة في هذا المتصفح.');
    }
  };

  return (
    <div className="space-y-4 pb-4" data-testid="life-tools-hub">
      {/* Header + Filter Bar + Search */}
      <section className="mizan-card rounded-3xl p-4 space-y-3 border border-white/[0.08]">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#F8FAFC]">
              مركز الأدوات المتكامل (20 أداة)
            </h2>
            <p className="text-[11px] text-[#94A3B8] mt-0.5">
              تعمل كلها محلياً دون إنترنت وتتصل بسجل حياتك وتوازنك
            </p>
          </div>
          <span
            dir="ltr"
            className="text-xs font-semibold tabular-nums px-2.5 py-1 rounded-xl bg-[#2DD4BF]/12 border border-[#2DD4BF]/30 text-[#2DD4BF] shrink-0"
          >
            {visibleToolIds.size}/20
          </span>
        </div>

        <div className="relative">
          <Search
            className="h-4 w-4 text-[#8191A6] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث عن أداة (مسبحة، زكاة، تنفس، نوم، نسخ...)"
            aria-label="ابحث في الأدوات"
            className="w-full h-11 rounded-2xl bg-[#0B0F14] border border-white/[0.08] ps-10 pe-3 text-xs text-[#F8FAFC] placeholder:text-[#8191A6] outline-none focus:border-[#2DD4BF]/50"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => {
            const active = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  hapticsService.selection();
                  setCategoryFilter(cat.id);
                }}
                className={`relative min-h-[38px] px-3 rounded-xl text-[11px] font-medium whitespace-nowrap transition-colors border ${
                  active
                    ? 'border-[#E5B869]/40 text-[#E5B869]'
                    : 'bg-white/[0.03] border-white/[0.06] text-[#94A3B8] hover:text-[#CBD5E1]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="tools-category-pill"
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute inset-0 rounded-xl bg-[#E5B869]/15 -z-0"
                  />
                )}
                <span className="relative z-10">{cat.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {visibleToolIds.size === 0 && (
        <div className="mizan-card rounded-3xl p-6 text-center space-y-2">
          <p className="text-sm font-medium text-[#CBD5E1]">لا توجد أداة تطابق البحث</p>
          <button
            type="button"
            onClick={() => {
              setCategoryFilter('all');
              setSearchQuery('');
            }}
            className="min-h-[44px] px-4 rounded-xl bg-white/[0.06] text-xs text-[#2DD4BF]"
          >
            عرض جميع الأدوات الـ 20
          </button>
        </div>
      )}

      {/* 1. Digital Tasbih */}
      {showTool(1) && (
        <section
          data-testid="tool-card-1"
          className="mizan-card rounded-3xl p-4 space-y-3 border border-[#E5B869]/20"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="h-4 w-4 text-[#E5B869] shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[#F8FAFC] truncate">
                1. مسبحة الأذكار الرقمية
              </h3>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {[33, 100].map((target) => (
                <button
                  key={target}
                  type="button"
                  onClick={() => {
                    hapticsService.selection();
                    updateTools((p) => ({ ...p, tasbihTarget: target }));
                  }}
                  className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold tabular-nums border ${
                    toolsState.tasbihTarget === target
                      ? 'bg-[#E5B869]/20 border-[#E5B869]/45 text-[#E5B869]'
                      : 'bg-white/[0.03] border-white/[0.06] text-[#94A3B8]'
                  }`}
                >
                  {target}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {TASBIH_PHRASES.map((phrase) => {
              const active = toolsState.tasbihPhraseId === phrase.id;
              return (
                <button
                  key={phrase.id}
                  type="button"
                  onClick={() => {
                    hapticsService.selection();
                    updateTools((p) => ({ ...p, tasbihPhraseId: phrase.id }));
                  }}
                  className={`min-h-[36px] px-2.5 rounded-xl text-[11px] whitespace-nowrap border ${
                    active
                      ? 'bg-[#0B0F14] border-[#E5B869]/45 text-[#E5B869] font-semibold'
                      : 'bg-white/[0.03] border-white/[0.06] text-[#94A3B8]'
                  }`}
                >
                  {phrase.text}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                hapticsService.light();
                const hitTarget = toolsState.tasbihCount + 1 === toolsState.tasbihTarget;
                if (hitTarget) {
                  hapticsService.success();
                }
                updateTools((p) => ({
                  ...p,
                  tasbihCount: p.tasbihCount + 1,
                  tasbihLifetimeTotal: p.tasbihLifetimeTotal + 1,
                }));
              }}
              className="flex-1 min-h-[54px] rounded-2xl bg-gradient-to-l from-[#E5B869]/20 to-[#2DD4BF]/10 border border-[#E5B869]/35 px-4 flex items-center justify-between active:scale-[0.985] transition-transform"
            >
              <span className="text-sm font-semibold text-[#F8FAFC]">
                {activeTasbihPhrase.text}
              </span>
              <span dir="ltr" className="text-lg font-bold text-[#E5B869] tabular-nums">
                {toolsState.tasbihCount}/{toolsState.tasbihTarget}
              </span>
            </button>

            <button
              type="button"
              aria-label="تصفير العداد"
              onClick={() => {
                hapticsService.selection();
                updateTools((p) => ({ ...p, tasbihCount: 0 }));
              }}
              className="min-h-[54px] min-w-[48px] rounded-2xl bg-white/[0.04] border border-white/[0.08] text-[#94A3B8] flex items-center justify-center"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
            <span className="tabular-nums">
              المجموع الكلي: {toolsState.tasbihLifetimeTotal} تسبيحة
            </span>
            <button
              type="button"
              onClick={() => {
                if (toolsState.tasbihCount <= 0) return;
                hapticsService.success();
                onLogToolEvent({
                  domain: 'spirit',
                  eventType: 'tasbih_session',
                  pointsDelta: 15,
                  clarityDelta: 3,
                  causalTag: `${activeTasbihPhrase.text} (${toolsState.tasbihCount} مرة)`,
                });
                updateTools((p) => ({ ...p, tasbihCount: 0 }));
              }}
              disabled={toolsState.tasbihCount === 0}
              className="text-[#2DD4BF] font-medium disabled:opacity-40"
            >
              توثيق في السجل +
            </button>
          </div>
        </section>
      )}

      {/* 2. Box Breathing 4-4-4-4 */}
      {showTool(2) && (
        <section
          data-testid="tool-card-2"
          className="mizan-card rounded-3xl p-4 space-y-3 border border-white/[0.07]"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wind className="h-4 w-4 text-[#2DD4BF]" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[#F8FAFC]">
                2. صندوق التنفس 4-4-4-4
              </h3>
            </div>
            <span dir="ltr" className="text-[11px] text-[#94A3B8] tabular-nums">
              {toolsState.breathingCyclesTotal} دورة
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#0B0F14]/75 border border-white/[0.06] p-3">
            <div className="flex items-center gap-3">
              <div
                className={`h-12 w-12 rounded-full border-2 border-[#2DD4BF]/60 bg-[#2DD4BF]/12 flex items-center justify-center transition-transform duration-700 ${
                  breathingActive ? currentBreathPhase.scaleClass : 'scale-100'
                }`}
              >
                <span dir="ltr" className="text-sm font-bold text-[#2DD4BF] tabular-nums">
                  {breathingActive ? breathSecondsLeft : 4}
                </span>
              </div>
              <div>
                <p className="text-xs font-semibold text-[#F8FAFC]">
                  {breathingActive ? currentBreathPhase.label : 'جاهز لتهدئة الأعصاب'}
                </p>
                <p className="text-[11px] text-[#94A3B8]">
                  شهيق 4ث · حبس 4ث · زفير 4ث · سكون 4ث
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                hapticsService.selection();
                setBreathTick(0);
                setBreathingActive((v) => !v);
              }}
              className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold shrink-0 ${
                breathingActive
                  ? 'bg-[#E5B869] text-[#0B0F14]'
                  : 'bg-[#2DD4BF] text-[#0B0F14]'
              }`}
            >
              {breathingActive ? 'إيقاف' : 'ابدأ'}
            </button>
          </div>
        </section>
      )}

      {/* 3. Daily Intention & Hidden Charity */}
      {showTool(3) && (
        <section
          data-testid="tool-card-3"
          className="mizan-card rounded-3xl p-4 space-y-3 border border-white/[0.07]"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <HandHeart className="h-4 w-4 text-[#E5B869]" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[#F8FAFC]">
                3. نية اليوم والصدقة الخفية
              </h3>
            </div>
            <span dir="ltr" className="text-[11px] text-[#E5B869] tabular-nums">
              اليوم: {toolsState.charityCountToday} · الكل: {toolsState.charityLifetimeCount}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={intentionDraft}
              onChange={(e) => setIntentionDraft(e.target.value)}
              placeholder="اكتب نيتك الخالصة لليوم..."
              aria-label="نية اليوم"
              className="flex-1 min-w-0 h-11 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] placeholder:text-[#8191A6]"
            />
            <button
              type="button"
              onClick={() => {
                hapticsService.success();
                updateTools((p) => ({
                  ...p,
                  dailyIntention: intentionDraft.trim(),
                  dailyIntentionDate: todayKey,
                }));
              }}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#E5B869]/18 border border-[#E5B869]/40 text-xs font-semibold text-[#E5B869] shrink-0"
            >
              حفظ
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              hapticsService.success();
              updateTools((p) => ({
                ...p,
                charityCountToday: p.charityCountToday + 1,
                charityLifetimeCount: p.charityLifetimeCount + 1,
                charityDate: todayKey,
              }));
              onLogToolEvent({
                domain: 'spirit',
                eventType: 'hidden_charity',
                pointsDelta: 30,
                clarityDelta: 5,
                causalTag: 'صدقة خفية وإحسان',
              });
            }}
            className="w-full min-h-[46px] rounded-2xl bg-[#E5B869]/12 border border-[#E5B869]/30 text-xs font-semibold text-[#E5B869] flex items-center justify-center gap-2 active:scale-[0.985] transition-transform"
          >
            <Heart className="h-4 w-4" aria-hidden="true" />
            <span>تسجيل صدقة خفية (+1)</span>
          </button>
        </section>
      )}

      {/* 4. Unified Streak Milestones */}
      {showTool(4) && (
        <section
          data-testid="tool-card-4"
          className="mizan-card rounded-3xl p-4 space-y-3 border border-white/[0.07]"
        >
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-[#E5B869]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[#F8FAFC]">
              4. لوحة سلاسل الثبات الموحدة
            </h3>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {[
              { label: 'مرتكز الصلاة', days: state.spirit.consecutiveAnchorDays, next: 30, unit: 'ي' },
              { label: 'مراجعات القرآن', days: state.quran.completedReviewsCount, next: 20, unit: 'م' },
              { label: 'أيام النظافة (الدرع)', days: shieldCleanDays, next: 30, unit: 'ي' },
              { label: 'أيام النشاط (56ي)', days: activeDaysLast56Count, next: 56, unit: 'ي' },
            ].map((streak) => {
              const pct = Math.min(100, Math.round((streak.days / streak.next) * 100));
              return (
                <div
                  key={streak.label}
                  className="rounded-2xl bg-[#0B0F14]/70 border border-white/[0.06] p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#94A3B8] truncate">{streak.label}</span>
                    <span dir="ltr" className="font-bold text-[#E5B869] tabular-nums">
                      {streak.days}{streak.unit}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                    <div
                      style={{ width: `${pct}%` }}
                      className="h-full rounded-full bg-gradient-to-l from-[#E5B869] to-[#2DD4BF]"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 5. Worry Shredder */}
      {showTool(5) && (
        <section
          data-testid="tool-card-5"
          className="mizan-card rounded-3xl p-4 space-y-3 border border-white/[0.07]"
        >
          <div className="flex items-center gap-2">
            <Trash2 className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[#F8FAFC]">
              5. تفريغ القلق الذهني (دون حفظ)
            </h3>
          </div>
          <textarea
            rows={2}
            value={worryDraft}
            onChange={(e) => setWorryDraft(e.target.value)}
            placeholder="أفرغ ما يثقل ذهنك هنا ثم اطوهِ واتركه يمضي..."
            aria-label="تفريغ القلق الذهني"
            className="w-full rounded-2xl bg-[#0B0F14] border border-white/[0.08] p-3 text-xs text-[#F8FAFC] placeholder:text-[#8191A6]"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#2DD4BF]">
              {worryReleasedMsg ?? 'لا يُحفظ هذا النص أبداً بعد التفريغ.'}
            </span>
            <button
              type="button"
              disabled={!worryDraft.trim()}
              onClick={() => {
                hapticsService.medium();
                setWorryDraft('');
                setWorryReleasedMsg('تم طيّ الفكرة وإطلاقها بسلام.');
                onLogToolEvent({
                  domain: 'spirit',
                  eventType: 'mental_declutter',
                  pointsDelta: 10,
                  clarityDelta: 2,
                  causalTag: 'تفريغ ذهني واستعادة صفاء',
                });
              }}
              className="min-h-[44px] px-4 rounded-xl bg-white/[0.07] text-xs font-semibold text-[#F8FAFC] disabled:opacity-40 shrink-0"
            >
              طيّ وتفريغ
            </button>
          </div>
        </section>
      )}

      {/* 6. Gratitude Journal */}
      {showTool(6) && (
        <section
          data-testid="tool-card-6"
          className="mizan-card rounded-3xl p-4 space-y-3 border border-white/[0.07]"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-[#E5B869]" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[#F8FAFC]">
                6. مفكرة الامتنان اليومية
              </h3>
            </div>
            <span dir="ltr" className="text-[11px] text-[#94A3B8] tabular-nums">
              {toolsState.gratitudeEntries.length} تدوينة
            </span>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={gratitudeDraft}
              onChange={(e) => setGratitudeDraft(e.target.value)}
              placeholder="نعمة تشكر الله عليها اليوم..."
              aria-label="إضافة امتنان"
              className="flex-1 min-w-0 h-11 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] placeholder:text-[#8191A6]"
            />
            <button
              type="button"
              disabled={!gratitudeDraft.trim()}
              onClick={() => {
                const text = gratitudeDraft.trim();
                if (!text) return;
                hapticsService.success();
                updateTools((p) => ({
                  ...p,
                  gratitudeEntries: [
                    { id: `gr_${Date.now()}`, text, createdAt: new Date().toISOString() },
                    ...p.gratitudeEntries,
                  ].slice(0, 20),
                }));
                setGratitudeDraft('');
                onLogToolEvent({
                  domain: 'spirit',
                  eventType: 'gratitude_entry',
                  pointsDelta: 12,
                  clarityDelta: 2,
                  causalTag: `امتنان: ${text}`,
                });
              }}
              className="min-h-[44px] px-4 rounded-xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-semibold disabled:opacity-40 shrink-0"
            >
              إضافة
            </button>
          </div>

          {toolsState.gratitudeEntries.length > 0 && (
            <ul className="space-y-1.5">
              {toolsState.gratitudeEntries.slice(0, 4).map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[#0B0F14]/70 border border-white/[0.05] px-3 py-2 text-xs text-[#CBD5E1]"
                >
                  <span className="truncate">{item.text}</span>
                  <button
                    type="button"
                    aria-label="حذف التدوينة"
                    onClick={() => {
                      updateTools((p) => ({
                        ...p,
                        gratitudeEntries: p.gratitudeEntries.filter((g) => g.id !== item.id),
                      }));
                    }}
                    className="text-[#8191A6] hover:text-[#CBD5E1] shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* 7. Morning & Evening Adhkar Checklist */}
      {showTool(7) && (
        <section
          data-testid="tool-card-7"
          className="mizan-card rounded-3xl p-4 space-y-3 border border-white/[0.07]"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {adhkarPeriod === 'morning' ? (
                <Sun className="h-4 w-4 text-[#E5B869]" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4 text-[#2DD4BF]" aria-hidden="true" />
              )}
              <h3 className="text-sm font-semibold text-[#F8FAFC]">
                7. أذكار الصباح والمساء
              </h3>
            </div>
            <div className="flex items-center gap-1">
              {(['morning', 'evening'] as const).map((period) => (
                <button
                  key={period}
                  type="button"
                  onClick={() => {
                    hapticsService.selection();
                    setAdhkarPeriod(period);
                  }}
                  className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-medium border ${
                    adhkarPeriod === period
                      ? 'bg-[#2DD4BF]/15 border-[#2DD4BF]/40 text-[#2DD4BF]'
                      : 'bg-white/[0.03] border-white/[0.06] text-[#94A3B8]'
                  }`}
                >
                  {period === 'morning' ? 'الصباح' : 'المساء'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            {activeAdhkarList.map((dhikr) => {
              const checked = checkedAdhkarIds.includes(dhikr.id);
              return (
                <button
                  key={dhikr.id}
                  type="button"
                  onClick={() => {
                    hapticsService.light();
                    const nextChecked = checked
                      ? checkedAdhkarIds.filter((id) => id !== dhikr.id)
                      : [...checkedAdhkarIds, dhikr.id];
                    updateTools((p) => ({
                      ...p,
                      adhkarChecked: {
                        ...p.adhkarChecked,
                        [adhkarKey]: nextChecked,
                      },
                    }));
                    if (!checked && nextChecked.length === activeAdhkarList.length) {
                      hapticsService.success();
                      onLogToolEvent({
                        domain: 'spirit',
                        eventType: `adhkar_${adhkarPeriod}_complete`,
                        pointsDelta: 25,
                        clarityDelta: 4,
                        causalTag:
                          adhkarPeriod === 'morning'
                            ? 'إتمام أذكار الصباح'
                            : 'إتمام أذكار المساء',
                      });
                    }
                  }}
                  className={`w-full min-h-[44px] rounded-xl px-3 py-2 text-right flex items-center gap-2.5 border transition-colors ${
                    checked
                      ? 'bg-[#2DD4BF]/10 border-[#2DD4BF]/35 text-[#F8FAFC]'
                      : 'bg-[#0B0F14]/65 border-white/[0.06] text-[#CBD5E1]'
                  }`}
                >
                  <span
                    className={`h-5 w-5 rounded-md flex items-center justify-center shrink-0 border ${
                      checked
                        ? 'bg-[#2DD4BF] border-[#2DD4BF] text-[#0B0F14]'
                        : 'border-white/20'
                    }`}
                  >
                    {checked && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  </span>
                  <span className="text-[11.5px] leading-snug">{dhikr.text}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 8. Digital Detox Timer */}
      {showTool(8) && (
        <section
          data-testid="tool-card-8"
          className="mizan-card rounded-3xl p-4 space-y-3 border border-white/[0.07]"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-[#2DD4BF]" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[#F8FAFC]">
                8. مؤقت الصوم الرقمي
              </h3>
            </div>
            <span dir="ltr" className="text-[11px] text-[#94A3B8] tabular-nums">
              {toolsState.detoxTotalMinutes} د إجمالاً
            </span>
          </div>

          {toolsState.detoxEndsAt ? (
            <div className="flex items-center justify-between rounded-2xl bg-[#0B0F14]/75 border border-[#2DD4BF]/30 px-4 py-3">
              <div>
                <p className="text-[11px] text-[#94A3B8]">ابتعاد واعٍ عن المشتتات</p>
                <p dir="ltr" className="text-xl font-bold text-[#2DD4BF] tabular-nums">
                  {detoxMinLeft}:{detoxSecLeft}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  hapticsService.selection();
                  updateTools((p) => ({ ...p, detoxEndsAt: null }));
                }}
                className="min-h-[44px] px-4 rounded-xl bg-white/[0.06] text-xs font-semibold text-[#CBD5E1]"
              >
                إنهاء
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {[30, 60, 120].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => {
                    hapticsService.medium();
                    const endsAt = new Date(Date.now() + mins * 60_000).toISOString();
                    updateTools((p) => ({
                      ...p,
                      detoxDurationMin: mins,
                      detoxEndsAt: endsAt,
                    }));
                  }}
                  className="min-h-[46px] rounded-xl bg-[#2DD4BF]/12 border border-[#2DD4BF]/30 text-xs font-semibold text-[#2DD4BF] tabular-nums"
                >
                  {mins} دقيقة
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 9. Contextual Dua Companion */}
      {showTool(9) && (
        <section
          data-testid="tool-card-9"
          className="mizan-card rounded-3xl p-4 space-y-3 border border-white/[0.07]"
        >
          <div className="flex items-center gap-2">
            <BookMarked className="h-4 w-4 text-[#E5B869]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[#F8FAFC]">
              9. مكتبة الأدعية حسب الحال
            </h3>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {[
              { id: 'all', label: 'الكل' },
              { id: 'sakina', label: 'السكينة' },
              { id: 'work', label: 'العمل' },
              { id: 'health', label: 'العافية' },
              { id: 'shukr', label: 'الشكر' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  hapticsService.selection();
                  setDuaCategory(item.id as typeof duaCategory);
                }}
                className={`min-h-[34px] px-2.5 rounded-lg text-[11px] whitespace-nowrap border ${
                  duaCategory === item.id
                    ? 'bg-[#E5B869]/18 border-[#E5B869]/40 text-[#E5B869]'
                    : 'bg-white/[0.03] border-white/[0.06] text-[#94A3B8]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            {DUAS_LIBRARY.filter(
              (d) => duaCategory === 'all' || d.category === duaCategory
            ).map((dua) => (
              <div
                key={dua.id}
                className="rounded-2xl bg-[#0B0F14]/70 border border-white/[0.06] p-3 flex items-start justify-between gap-2"
              >
                <div className="space-y-1">
                  <span className="text-[11px] font-medium text-[#E5B869]">
                    {dua.catLabel}
                  </span>
                  <p className="text-xs leading-relaxed text-[#E2E8F0]">{dua.text}</p>
                </div>
                <button
                  type="button"
                  aria-label="نسخ الدعاء"
                  onClick={async () => {
                    hapticsService.light();
                    try {
                      await navigator.clipboard.writeText(dua.text);
                      setCopiedDuaId(dua.id);
                      setTimeout(() => setCopiedDuaId(null), 1500);
                    } catch {
                      // ignore
                    }
                  }}
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white/[0.04] flex items-center justify-center text-[#94A3B8] shrink-0"
                >
                  {copiedDuaId === dua.id ? (
                    <CheckCircle2 className="h-4 w-4 text-[#2DD4BF]" aria-hidden="true" />
                  ) : (
                    <ClipboardCopy className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 10. Wind-Down Checklist */}
      {showTool(10) && (
        <section
          data-testid="tool-card-10"
          className="mizan-card rounded-3xl p-4 space-y-3 border border-white/[0.07]"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Moon className="h-4 w-4 text-[#E5B869]" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[#F8FAFC]">
                10. طقس ما قبل النوم
              </h3>
            </div>
            <span dir="ltr" className="text-[11px] text-[#94A3B8] tabular-nums">
              {windDownCheckedIds.length}/{WIND_DOWN_STEPS.length}
            </span>
          </div>

          <div className="space-y-1.5">
            {WIND_DOWN_STEPS.map((step) => {
              const checked = windDownCheckedIds.includes(step.id);
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => {
                    hapticsService.light();
                    const next = checked
                      ? windDownCheckedIds.filter((id) => id !== step.id)
                      : [...windDownCheckedIds, step.id];
                    updateTools((p) => ({
                      ...p,
                      windDownChecked: { ...p.windDownChecked, [todayKey]: next },
                    }));
                  }}
                  className={`w-full min-h-[44px] rounded-xl px-3 py-2 text-right flex items-center gap-2.5 border ${
                    checked
                      ? 'bg-[#E5B869]/10 border-[#E5B869]/35 text-[#F8FAFC]'
                      : 'bg-[#0B0F14]/65 border-white/[0.06] text-[#CBD5E1]'
                  }`}
                >
                  <span
                    className={`h-5 w-5 rounded-md flex items-center justify-center shrink-0 border ${
                      checked
                        ? 'bg-[#E5B869] border-[#E5B869] text-[#0B0F14]'
                        : 'border-white/20'
                    }`}
                  >
                    {checked && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  </span>
                  <span className="text-xs">{step.label}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 11. Eye Rest 20-20-20 Timer */}
      {showTool(11) && (
        <section
          data-testid="tool-card-11"
          className="mizan-card rounded-3xl p-4 space-y-2.5 border border-white/[0.07]"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Eye className="h-4 w-4 text-[#2DD4BF]" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[#F8FAFC]">
                11. مؤقت راحة العين 20-20-20
              </h3>
            </div>
            <span dir="ltr" className="text-[11px] text-[#94A3B8] tabular-nums">
              مكتمل: {eyeRestCompletedCount}
            </span>
          </div>
          <p className="text-[11px] text-[#94A3B8]">
            كل 20 دقيقة انظر إلى نقطة تبعد 6 أمتار لمدة 20 ثانية مع إرخاء الكتفين.
          </p>
          <button
            type="button"
            onClick={() => {
              hapticsService.selection();
              setEyeRestSeconds((s) => (s === null ? 20 : null));
            }}
            className="w-full min-h-[46px] rounded-2xl bg-[#2DD4BF]/14 border border-[#2DD4BF]/35 text-xs font-semibold text-[#2DD4BF]"
          >
            {eyeRestSeconds !== null
              ? `أرح عينيك الآن... (${eyeRestSeconds} ثانية متبقية — اضغط للإلغاء)`
              : 'ابدأ استراحة 20 ثانية'}
          </button>
        </section>
      )}

      {/* 12. Body Nutrition & Hydration Calculator */}
      {showTool(12) && (
        <section
          data-testid="tool-card-12"
          className="mizan-card rounded-3xl p-4 space-y-3 border border-white/[0.07]"
        >
          <div className="flex items-center gap-2">
            <Droplets className="h-4 w-4 text-[#2DD4BF]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[#F8FAFC]">
              12. حاسبة البروتين والترطيب اليومي
            </h3>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[11px] text-[#94A3B8]">الوزن (كغ)</span>
              <input
                type="number"
                min={35}
                max={220}
                value={toolsState.nutritionWeightKg}
                onChange={(e) =>
                  updateTools((p) => ({
                    ...p,
                    nutritionWeightKg: Number(e.target.value) || 70,
                  }))
                }
                className="w-full h-11 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[#94A3B8]">الهدف</span>
              <select
                value={toolsState.nutritionGoal}
                onChange={(e) =>
                  updateTools((p) => ({
                    ...p,
                    nutritionGoal: e.target.value as NutritionGoal,
                  }))
                }
                className="w-full h-11 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC]"
              >
                <option value="cut">تنشيف وخفة</option>
                <option value="maintain">توازن وثبات</option>
                <option value="bulk">بناء وقوة</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-[#0B0F14]/70 border border-white/[0.05] p-2.5 text-center">
              <p className="text-[11px] text-[#94A3B8]">البروتين</p>
              <p dir="ltr" className="text-xs font-bold text-[#2DD4BF] tabular-nums mt-0.5">
                {nutritionTargets.proteinGrams}g
              </p>
            </div>
            <div className="rounded-xl bg-[#0B0F14]/70 border border-white/[0.05] p-2.5 text-center">
              <p className="text-[11px] text-[#94A3B8]">الماء</p>
              <p dir="ltr" className="text-xs font-bold text-[#2DD4BF] tabular-nums mt-0.5">
                {nutritionTargets.waterLiters}L
              </p>
            </div>
            <div className="rounded-xl bg-[#0B0F14]/70 border border-white/[0.05] p-2.5 text-center">
              <p className="text-[11px] text-[#94A3B8]">السعرات</p>
              <p dir="ltr" className="text-xs font-bold text-[#E5B869] tabular-nums mt-0.5">
                {nutritionTargets.calories}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* 13. Zakat & 50/30/20 Savings Allocator */}
      {showTool(13) && (
        <section
          data-testid="tool-card-13"
          className="mizan-card rounded-3xl p-4 space-y-3 border border-white/[0.07]"
        >
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-[#E5B869]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[#F8FAFC]">
              13. حاسبة الزكاة وتوزيع 50/30/20
            </h3>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1">
              <span className="text-[11px] text-[#94A3B8]">المدخرات</span>
              <input
                type="number"
                min={0}
                value={toolsState.zakatSavings}
                onChange={(e) =>
                  updateTools((p) => ({ ...p, zakatSavings: Number(e.target.value) || 0 }))
                }
                className="w-full h-10 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-2.5 text-xs text-[#F8FAFC] tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[#94A3B8]">النصاب</span>
              <input
                type="number"
                min={0}
                value={toolsState.zakatNisab}
                onChange={(e) =>
                  updateTools((p) => ({ ...p, zakatNisab: Number(e.target.value) || 0 }))
                }
                className="w-full h-10 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-2.5 text-xs text-[#F8FAFC] tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[#94A3B8]">الدخل الشهري</span>
              <input
                type="number"
                min={0}
                value={toolsState.monthlyIncome}
                onChange={(e) =>
                  updateTools((p) => ({ ...p, monthlyIncome: Number(e.target.value) || 0 }))
                }
                className="w-full h-10 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-2.5 text-xs text-[#F8FAFC] tabular-nums"
              />
            </label>
          </div>

          <div className="rounded-2xl bg-[#0B0F14]/70 border border-white/[0.06] p-3 flex items-center justify-between text-xs">
            <span className="text-[#CBD5E1]">
              {zakatResult.isZakatDue
                ? 'بلغت النصاب (زكاة 2.5% بعد الحول):'
                : 'لم تبلغ النصاب المحدد حالياً'}
            </span>
            <span dir="ltr" className="font-bold text-[#E5B869] tabular-nums">
              {zakatResult.zakatAmount}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-[#0B0F14]/65 p-2">
              <p className="text-[11px] text-[#94A3B8]">أساسيات 50%</p>
              <p dir="ltr" className="text-xs font-semibold text-[#F8FAFC] tabular-nums">
                {zakatResult.needsAmount}
              </p>
            </div>
            <div className="rounded-xl bg-[#0B0F14]/65 p-2">
              <p className="text-[11px] text-[#94A3B8]">مرونة 30%</p>
              <p dir="ltr" className="text-xs font-semibold text-[#94A3B8] tabular-nums">
                {zakatResult.wantsAmount}
              </p>
            </div>
            <div className="rounded-xl bg-[#0B0F14]/65 p-2">
              <p className="text-[11px] text-[#94A3B8]">ادخار 20%</p>
              <p dir="ltr" className="text-xs font-semibold text-[#2DD4BF] tabular-nums">
                {zakatResult.savingsAmount}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* 14. Micro-Spend Annualizer */}
      {showTool(14) && (
        <section
          data-testid="tool-card-14"
          className="mizan-card rounded-3xl p-4 space-y-3 border border-white/[0.07]"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4 text-[#E5B869]" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[#F8FAFC]">
                14. مقارن المصروف اليومي بالسنوي
              </h3>
            </div>
            <span dir="ltr" className="text-[11px] text-[#94A3B8] tabular-nums">
              ساعة جهد: {state.finance.hourlyEffortValue}
            </span>
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] text-[#94A3B8]">
              مصروف متكرر يومياً (قهوة، توصيل، اشتراك صغير)
            </span>
            <input
              type="number"
              min={0}
              value={toolsState.microSpendDaily}
              onChange={(e) =>
                updateTools((p) => ({ ...p, microSpendDaily: Number(e.target.value) || 0 }))
              }
              className="w-full h-11 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] tabular-nums"
            />
          </label>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-[#0B0F14]/65 p-2">
              <p className="text-[11px] text-[#94A3B8]">شهرياً</p>
              <p dir="ltr" className="text-xs font-semibold text-[#F8FAFC] tabular-nums">
                {microSpendImpact.monthly}
              </p>
            </div>
            <div className="rounded-xl bg-[#0B0F14]/65 p-2">
              <p className="text-[11px] text-[#94A3B8]">سنوياً</p>
              <p dir="ltr" className="text-xs font-bold text-[#E5B869] tabular-nums">
                {microSpendImpact.yearly}
              </p>
            </div>
            <div className="rounded-xl bg-[#0B0F14]/65 p-2">
              <p className="text-[11px] text-[#94A3B8]">ساعات عمل سنوية</p>
              <p dir="ltr" className="text-xs font-semibold text-[#2DD4BF] tabular-nums">
                {microSpendImpact.yearlyEffortHours}h
              </p>
            </div>
          </div>
        </section>
      )}

      {/* 15. Sensory Grounding 5-4-3-2-1 */}
      {showTool(15) && (
        <section
          data-testid="tool-card-15"
          className="mizan-card rounded-3xl p-4 space-y-3 border border-white/[0.07]"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-[#2DD4BF]" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[#F8FAFC]">
                15. بروتوكول التهدئة الحسية 5-4-3-2-1
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setGroundingChecked([])}
              className="text-[11px] text-[#94A3B8] hover:text-[#CBD5E1]"
            >
              إعادة
            </button>
          </div>
          <div className="space-y-1.5">
            {GROUNDING_STEPS.map((step) => {
              const checked = groundingChecked.includes(step.id);
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => {
                    hapticsService.light();
                    setGroundingChecked((prev) =>
                      checked ? prev.filter((id) => id !== step.id) : [...prev, step.id]
                    );
                  }}
                  className={`w-full min-h-[44px] rounded-xl px-3 py-2 text-right flex items-center gap-2.5 border ${
                    checked
                      ? 'bg-[#2DD4BF]/12 border-[#2DD4BF]/35 text-[#F8FAFC]'
                      : 'bg-[#0B0F14]/65 border-white/[0.06] text-[#CBD5E1]'
                  }`}
                >
                  <span
                    dir="ltr"
                    className={`h-6 w-6 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 tabular-nums ${
                      checked
                        ? 'bg-[#2DD4BF] text-[#0B0F14]'
                        : 'bg-white/[0.06] text-[#94A3B8]'
                    }`}
                  >
                    {step.count}
                  </span>
                  <span className="text-xs">{step.label}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 16. 7-Domain Balance Indicator */}
      {showTool(16) && (
        <section
          data-testid="tool-card-16"
          className="mizan-card rounded-3xl p-4 space-y-3 border border-white/[0.07]"
        >
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#2DD4BF]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[#F8FAFC]">
              16. مؤشر توازن الأركان السبعة (آخر 7 أيام)
            </h3>
          </div>
          <div className="space-y-2">
            {sevenDomainBalance.map((item) => (
              <div key={item.domain} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#CBD5E1]">{item.label}</span>
                  <span dir="ltr" className="tabular-nums text-[#94A3B8]">
                    {item.scorePercent}% ({item.count})
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                  <div
                    style={{
                      width: `${item.scorePercent}%`,
                      backgroundColor: item.accentHex,
                    }}
                    className="h-full rounded-full transition-all duration-500"
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 17. Filterable Life Events Log */}
      {showTool(17) && (
        <section
          data-testid="tool-card-17"
          className="mizan-card rounded-3xl p-4 space-y-3 border border-white/[0.07]"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#F8FAFC]">
              17. سجل أحداث الحياة القابل للتصفية
            </h3>
            <span dir="ltr" className="text-[11px] text-[#94A3B8] tabular-nums">
              {filteredLifeEvents.length} / {state.lifeEvents.length}
            </span>
          </div>

          <input
            type="search"
            value={eventsSearch}
            onChange={(e) => setEventsSearch(e.target.value)}
            placeholder="تصفية نصية في السجل..."
            aria-label="تصفية سجل الأحداث"
            className="w-full h-10 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] placeholder:text-[#8191A6]"
          />

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {(
              [
                ['all', 'الكل'],
                ['spirit', 'الروح'],
                ['focus', 'التركيز'],
                ['body', 'الجسد'],
                ['health', 'الصحة'],
                ['finance', 'المال'],
                ['shield', 'الدرع'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setEventsDomainFilter(key)}
                className={`min-h-[34px] px-2.5 rounded-lg text-[11px] whitespace-nowrap border ${
                  eventsDomainFilter === key
                    ? 'bg-[#2DD4BF]/15 border-[#2DD4BF]/40 text-[#2DD4BF]'
                    : 'bg-white/[0.03] border-white/[0.06] text-[#94A3B8]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="max-h-56 overflow-y-auto space-y-1.5 pe-0.5">
            {filteredLifeEvents.length === 0 ? (
              <p className="text-xs text-[#8191A6] py-3 text-center">
                لا توجد أحداث مطابقة لهذا الفلتر.
              </p>
            ) : (
              filteredLifeEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl bg-[#0B0F14]/70 border border-white/[0.05] px-3 py-2 flex items-center justify-between gap-2 text-[11px]"
                >
                  <div className="min-w-0">
                    <p className="text-[#E2E8F0] truncate">{ev.causalTag}</p>
                    <p dir="ltr" className="text-[11px] text-[#8191A6] tabular-nums inline-block">
                      {isoToLocalDateKey(ev.createdAt)} · {ev.domain}
                    </p>
                  </div>
                  <span dir="ltr" className="text-[#2DD4BF] font-semibold tabular-nums shrink-0">
                    {ev.clarityDelta >= 0 ? `+${ev.clarityDelta}%` : `${ev.clarityDelta}%`}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* 18. Quick Actions & Keyboard Shortcuts */}
      {showTool(18) && (
        <section
          data-testid="tool-card-18"
          className="mizan-card rounded-3xl p-4 space-y-3 border border-white/[0.07]"
        >
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-[#E5B869]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[#F8FAFC]">
              18. دليل الاختصارات والانتقال السريع
            </h3>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['today', 'اليوم', 'Alt+1'],
                ['performance', 'الأداء والتركيز', 'Alt+2'],
                ['shield', 'الدرع', 'Alt+3'],
                ['wishlist', 'المال والأمنيات', 'Alt+4'],
              ] as Array<[DashboardTab, string, string]>
            ).map(([tab, label, shortcut]) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  hapticsService.selection();
                  onNavigateTab(tab);
                }}
                className="min-h-[44px] rounded-xl bg-[#0B0F14]/75 border border-white/[0.07] px-3 flex items-center justify-between text-xs text-[#CBD5E1] hover:border-[#E5B869]/35"
              >
                <span>{label}</span>
                <kbd
                  dir="ltr"
                  className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-white/[0.06] text-[#E5B869]"
                >
                  {shortcut}
                </kbd>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 19. Offline Ambient Soundscape */}
      {showTool(19) && (
        <section
          data-testid="tool-card-19"
          className="mizan-card rounded-3xl p-4 space-y-3 border border-white/[0.07]"
        >
          <div>
            <h3 className="text-sm font-semibold text-[#F8FAFC]">
              19. مولّد الأصوات المحيطة دون إنترنت
            </h3>
            <p className="text-[11px] text-[#94A3B8] mt-0.5">
              توليد صوتي نقي عبر المتصفح دون تحميل أي ملفات خارجية
            </p>
          </div>
          <AmbientAudioPlayer />
        </section>
      )}

      {/* 20. Backup Export / Import JSON + Weekly Text Copy */}
      {showTool(20) && (
        <section
          data-testid="tool-card-20"
          className="mizan-card rounded-3xl p-4 space-y-3 border border-[#2DD4BF]/25"
        >
          <div>
            <h3 className="text-sm font-semibold text-[#F8FAFC]">
              20. النسخ الاحتياطي والاستعادة JSON
            </h3>
            <p className="text-[11px] text-[#94A3B8] mt-0.5">
              صدّر كامل ملفك كملف JSON أو استعده على أي جهاز في ثوانٍ
            </p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleFileImport(e)}
            className="hidden"
          />

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={handleDownloadJsonBackup}
              className="min-h-[46px] rounded-xl bg-[#2DD4BF]/15 border border-[#2DD4BF]/35 text-[11px] font-semibold text-[#2DD4BF] flex flex-col items-center justify-center gap-1 px-2"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>تصدير JSON</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[46px] rounded-xl bg-[#E5B869]/15 border border-[#E5B869]/35 text-[11px] font-semibold text-[#E5B869] flex flex-col items-center justify-center gap-1 px-2"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>استعادة ملف</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyWeeklyReport()}
              className="min-h-[46px] rounded-xl bg-white/[0.05] border border-white/[0.08] text-[11px] font-semibold text-[#CBD5E1] flex flex-col items-center justify-center gap-1 px-2"
            >
              <ClipboardCopy className="h-4 w-4" aria-hidden="true" />
              <span>نسخ التقرير</span>
            </button>
          </div>

          {backupFeedback && (
            <p className="text-[11px] text-[#2DD4BF] bg-[#2DD4BF]/10 border border-[#2DD4BF]/25 rounded-xl px-3 py-2">
              {backupFeedback}
            </p>
          )}
        </section>
      )}
    </div>
  );
};
