import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  CheckCircle2,
  Clock,
  Lock,
  Plus,
  Scale,
  Settings2,
  ShieldAlert,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Unlock,
  Wallet,
  X,
} from 'lucide-react';
import { formatCountdownDuration } from '../../engine/prayerEngine';
import { formatCurrencySAR } from '../../engine/pointsEngine';
import {
  WISHLIST_TIER_META,
  evaluatePurchaseGate,
  evaluateWishlistItemUnlock,
} from '../../engine/wishlistEngine';
import { hapticsService } from '../../services/hapticsService';
import type {
  FinanceState,
  WishlistItem,
  WishlistTier,
} from '../../types/mizan';

interface FinanceWishlistViewProps {
  finance: FinanceState;
  wishlist: WishlistItem[];
  points: number;
  clarity: number;
  onLogTransaction: (type: 'income' | 'expense', amount: number, category: string) => void;
  onUpdateFinanceSettings: (emergencyReserve: number, hourlyEffortValue: number) => void;
  onAddWishlistItem: (name: string, price: number, tier: WishlistTier) => void;
  onAcquireWishlistItem: (itemId: string) => void;
  onLockInCoolingVault: (name: string, price: number) => void;
  onResolveCoolingItem: (coolingId: string, decision: 'kept_blessing' | 'bought') => void;
}

const INCOME_CATEGORIES = ['راتب', 'عمل إضافي', 'مكافأة', 'أخرى'];
const EXPENSE_CATEGORIES = ['ضروريات', 'صحة', 'مواصلات', 'طعام', 'ترفيه'];

export const FinanceWishlistView: React.FC<FinanceWishlistViewProps> = ({
  finance,
  wishlist,
  points,
  clarity,
  onLogTransaction,
  onUpdateFinanceSettings,
  onAddWishlistItem,
  onAcquireWishlistItem,
  onLockInCoolingVault,
  onResolveCoolingItem,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Finance Quick Transaction Sheet
  const [txMode, setTxMode] = useState<'income' | 'expense' | null>(null);
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState('');

  // Inline Finance Settings
  const [editingFinanceCfg, setEditingFinanceCfg] = useState(false);
  const [reserveDraft, setReserveDraft] = useState(String(finance.emergencyReserve));
  const [hourlyDraft, setHourlyDraft] = useState(String(finance.hourlyEffortValue));

  // 10-Second Purchase Gate ("هل أشتريها الآن؟")
  const [gateOpen, setGateOpen] = useState(false);
  const [gateName, setGateName] = useState('');
  const [gatePrice, setGatePrice] = useState('');
  const [gateSubmitted, setGateSubmitted] = useState(false);

  // Add New Wishlist Item Sheet
  const [addWishOpen, setAddWishOpen] = useState(false);
  const [wishName, setWishName] = useState('');
  const [wishPrice, setWishPrice] = useState('');
  const [wishTier, setWishTier] = useState<WishlistTier>(2);

  useEffect(() => {
    const hasCooling = finance.coolingVault.some((c) => c.status === 'cooling');
    if (!hasCooling) return;

    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [finance.coolingVault]);

  const gateVerdict =
    gateSubmitted && gateName.trim() && Number(gatePrice) > 0
      ? evaluatePurchaseGate({
          itemName: gateName.trim(),
          price: Number(gatePrice),
          finance,
          wishlist,
          clarity,
          points,
        })
      : null;

  const activeCoolingItems = finance.coolingVault.filter((c) => c.status === 'cooling');
  const surplusAboveReserve = Math.max(
    0,
    finance.availableBalance - finance.emergencyReserve
  );
  const activeCurrency = wishlist[0]?.currency || 'ر.س';

  return (
    <div className="space-y-8 pb-8">
      <header className="pt-2 flex items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-[#F8FAFC]">
            المال والأمنيات
          </h1>
          <p className="text-xs text-[#94A3B8]">
            ميزانية واعية وأولويات ثلاثية تحميك من الشراء الاندفاعي
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            hapticsService.selection();
            setGateOpen((prev) => !prev);
            setGateSubmitted(false);
          }}
          className="min-h-[40px] px-3.5 rounded-xl bg-[#E5B869] text-[#0B0F14] text-xs font-semibold flex items-center gap-1.5 shrink-0 active:scale-95 transition-all"
        >
          <Scale className="h-3.5 w-3.5" aria-hidden="true" />
          <span>هل أشتريها الآن؟</span>
        </button>
      </header>

      {/* 10-Second Purchase Gate Interactive Panel */}
      <AnimatePresence>
        {gateOpen && (
          <motion.section
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="mizan-card rounded-3xl p-5 space-y-4 border border-[#E5B869]/30"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[#F8FAFC]">
                  بوابة الشراء في 10 ثوانٍ
                </h2>
                <p className="text-[11px] text-[#94A3B8]">
                  أدخل الغرض غير المخطط له لنفحص أثره على خطك الأحمر وأولوياتك
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGateOpen(false)}
                aria-label="إغلاق بوابة الشراء"
                className="h-8 w-8 flex items-center justify-center rounded-lg text-[#8191A6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!gateName.trim() || !(Number(gatePrice) > 0)) return;
                hapticsService.light();
                setGateSubmitted(true);
              }}
              className="grid grid-cols-5 gap-2"
            >
              <input
                type="text"
                placeholder="اسم الغرض..."
                value={gateName}
                onChange={(e) => {
                  setGateName(e.target.value);
                  setGateSubmitted(false);
                }}
                className="col-span-3 h-11 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] outline-none focus:border-[#E5B869]/55"
              />
              <div className="col-span-2 relative">
                <input
                  type="number"
                  inputMode="decimal"
                  placeholder="السعر"
                  value={gatePrice}
                  onChange={(e) => {
                    setGatePrice(e.target.value);
                    setGateSubmitted(false);
                  }}
                  className="w-full h-11 rounded-xl bg-[#0B0F14] border border-white/[0.08] pr-3 pl-10 text-xs text-[#F8FAFC] tabular-nums outline-none focus:border-[#E5B869]/55"
                />
                <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] text-[#94A3B8]">
                  {activeCurrency}
                </span>
              </div>
              <button
                type="submit"
                className="col-span-5 h-11 rounded-xl bg-white/[0.08] hover:bg-white/[0.12] text-xs font-semibold text-[#F8FAFC] transition-all"
              >
                فحص القرار الآن
              </button>
            </form>

            {gateVerdict && (
              <div
                className={`rounded-2xl p-4 space-y-3 border ${
                  gateVerdict.kind === 'green_clear'
                    ? 'bg-[#2DD4BF]/10 border-[#2DD4BF]/40'
                    : gateVerdict.kind === 'amber_cooling'
                      ? 'bg-[#D97706]/12 border-[#D97706]/40'
                      : 'bg-[#64748B]/14 border-[#64748B]/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p
                    className={`text-sm font-semibold ${
                      gateVerdict.kind === 'green_clear'
                        ? 'text-[#2DD4BF]'
                        : gateVerdict.kind === 'amber_cooling'
                          ? 'text-[#F59E0B]'
                          : 'text-[#CBD5E1]'
                    }`}
                  >
                    {gateVerdict.title}
                  </p>
                  <span className="text-[11px] text-[#94A3B8] tabular-nums shrink-0">
                    {gateVerdict.effortHours} ساعة جهد
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-[#CBD5E1]">
                  {gateVerdict.explanation}
                </p>

                {/* #4 Price Anchoring & Positive Loss-Aversion Reframe */}
                <div className="rounded-xl bg-[#0B0F14]/65 border border-white/[0.07] px-3 py-2 text-[11px] text-[#94A3B8] flex flex-wrap items-center justify-between gap-2 tabular-nums">
                  <span>
                    نسبة من احتياطي الطوارئ:{' '}
                    <strong className="text-[#E5B869]">
                      {Math.round(
                        (Number(gatePrice) / Math.max(1, finance.emergencyReserve)) * 100
                      )}
                      %
                    </strong>
                  </span>
                  <span>
                    المحفوظ في التبريد:{' '}
                    <strong className="text-[#2DD4BF]">
                      {formatCurrencySAR(
                        finance.coolingVault
                          .filter((c) => c.status === 'kept_blessing')
                          .reduce((s, c) => s + c.price, 0),
                        activeCurrency
                      )}
                    </strong>
                  </span>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  {gateVerdict.allowDirectBuy && (
                    <button
                      type="button"
                      onClick={() => {
                        hapticsService.success();
                        onLogTransaction('expense', Number(gatePrice), gateName.trim());
                        setGateOpen(false);
                        setGateName('');
                        setGatePrice('');
                        setGateSubmitted(false);
                      }}
                      className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-semibold"
                    >
                      شراء وتسجيل كمصروف
                    </button>
                  )}

                  {gateVerdict.allowCoolingVault && (
                    <button
                      type="button"
                      onClick={() => {
                        hapticsService.medium();
                        onLockInCoolingVault(gateName.trim(), Number(gatePrice));
                        setGateOpen(false);
                        setGateName('');
                        setGatePrice('');
                        setGateSubmitted(false);
                      }}
                      className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#D97706] text-[#0B0F14] text-xs font-semibold"
                    >
                      قفل في صندوق التبريد 48 ساعة
                    </button>
                  )}
                </div>
              </div>
            )}
          </motion.section>
        )}
      </AnimatePresence>

      {/* Minimalist Financial Context Card */}
      <section className="mizan-card rounded-3xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 text-xs text-[#94A3B8]">
              <Wallet className="h-3.5 w-3.5 text-[#2DD4BF]" aria-hidden="true" />
              <span>الرصيد المتاح</span>
            </div>
            <p className="text-2xl font-semibold text-[#F8FAFC] tabular-nums">
              {formatCurrencySAR(finance.availableBalance)}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setReserveDraft(String(finance.emergencyReserve));
              setHourlyDraft(String(finance.hourlyEffortValue));
              setEditingFinanceCfg((prev) => !prev);
            }}
            aria-label="ضبط الإعدادات المالية"
            className="h-9 px-3 rounded-xl bg-white/[0.04] border border-white/[0.07] text-[11px] text-[#CBD5E1] flex items-center gap-1.5"
          >
            <Settings2 className="h-3.5 w-3.5 text-[#94A3B8]" aria-hidden="true" />
            <span>ضبط</span>
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-1 border-t border-white/[0.06] text-right">
          <div>
            <p className="text-[11px] text-[#8191A6]">خط الطوارئ</p>
            <p className="text-xs font-semibold text-[#E5B869] tabular-nums mt-0.5">
              {formatCurrencySAR(finance.emergencyReserve)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-[#8191A6]">الفائض الحر</p>
            <p className="text-xs font-semibold text-[#2DD4BF] tabular-nums mt-0.5">
              {formatCurrencySAR(surplusAboveReserve)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-[#8191A6]">ساعة الجهد</p>
            <p className="text-xs font-semibold text-[#CBD5E1] tabular-nums mt-0.5">
              {formatCurrencySAR(finance.hourlyEffortValue)}
            </p>
          </div>
        </div>

        {editingFinanceCfg && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              hapticsService.light();
              onUpdateFinanceSettings(
                Math.max(0, Number(reserveDraft) || 0),
                Math.max(1, Number(hourlyDraft) || 25)
              );
              setEditingFinanceCfg(false);
            }}
            className="pt-3 border-t border-white/[0.06] grid grid-cols-2 gap-2.5"
          >
            <div className="space-y-1">
              <label className="text-[11px] text-[#94A3B8]">احتياطي الطوارئ</label>
              <input
                type="number"
                inputMode="decimal"
                value={reserveDraft}
                onChange={(e) => setReserveDraft(e.target.value)}
                className="w-full h-10 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-[#94A3B8]">قيمة ساعة الجهد</label>
              <input
                type="number"
                inputMode="decimal"
                value={hourlyDraft}
                onChange={(e) => setHourlyDraft(e.target.value)}
                className="w-full h-10 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] tabular-nums"
              />
            </div>
            <button
              type="submit"
              className="col-span-2 h-10 rounded-xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-semibold"
            >
              حفظ المعايير المالية
            </button>
          </form>
        )}

        {/* Fast 2-Tap Income / Expense Buttons */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              hapticsService.selection();
              setTxMode(txMode === 'income' ? null : 'income');
              setTxCategory(INCOME_CATEGORIES[0]);
            }}
            className={`min-h-[44px] rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-95 ${
              txMode === 'income'
                ? 'bg-[#2DD4BF] text-[#0B0F14]'
                : 'bg-[#2DD4BF]/12 border border-[#2DD4BF]/30 text-[#2DD4BF]'
            }`}
          >
            <TrendingUp className="h-4 w-4" aria-hidden="true" />
            <span>تسجيل دخل</span>
          </button>

          <button
            type="button"
            onClick={() => {
              hapticsService.selection();
              setTxMode(txMode === 'expense' ? null : 'expense');
              setTxCategory(EXPENSE_CATEGORIES[0]);
            }}
            className={`min-h-[44px] rounded-2xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-95 ${
              txMode === 'expense'
                ? 'bg-[#E5B869] text-[#0B0F14]'
                : 'bg-white/[0.05] border border-white/[0.08] text-[#CBD5E1]'
            }`}
          >
            <TrendingDown className="h-4 w-4" aria-hidden="true" />
            <span>تسجيل مصروف</span>
          </button>
        </div>

        {/* Fast 2-Tap Transaction Sheet */}
        <AnimatePresence>
          {txMode && (
            <motion.form
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              onSubmit={(e) => {
                e.preventDefault();
                const amt = Number(txAmount);
                if (!(amt > 0)) return;
                hapticsService.light();
                onLogTransaction(
                  txMode,
                  amt,
                  txCategory || (txMode === 'income' ? 'دخل' : 'مصروف')
                );
                setTxAmount('');
                setTxMode(null);
              }}
              className="overflow-hidden pt-2 border-t border-white/[0.06] space-y-3"
            >
              <div className="flex flex-wrap gap-1.5">
                {(txMode === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map(
                  (cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setTxCategory(cat)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-medium transition-all ${
                        txCategory === cat
                          ? 'bg-[#E5B869]/20 border border-[#E5B869]/50 text-[#F8FAFC]'
                          : 'bg-white/[0.04] border border-white/[0.06] text-[#94A3B8]'
                      }`}
                    >
                      {cat}
                    </button>
                  )
                )}
              </div>

              <div className="flex gap-2">
                <input
                  type="number"
                  inputMode="decimal"
                  placeholder="المبلغ بالريال..."
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                  className="flex-1 h-11 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] tabular-nums outline-none"
                />
                <button
                  type="submit"
                  className="h-11 px-5 rounded-xl bg-[#E5B869] text-[#0B0F14] text-xs font-semibold"
                >
                  حفظ
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </section>

      {/* 48-Hour Cooling Vault Active Timers */}
      {activeCoolingItems.length > 0 && (
        <section className="mizan-card rounded-3xl p-5 space-y-3 border border-[#D97706]/30">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#F59E0B]">
            <Clock className="h-4 w-4" aria-hidden="true" />
            <span>صندوق التبريد (48 ساعة)</span>
          </div>

          <div className="space-y-2.5">
            {activeCoolingItems.map((item) => {
              const msLeft = Math.max(0, new Date(item.expiresAt).getTime() - nowMs);
              const finished = msLeft === 0;
              return (
                <div
                  key={item.id}
                  className="rounded-2xl bg-[#0B0F14]/75 border border-white/[0.07] p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[#F8FAFC]">{item.name}</p>
                      <p className="text-[11px] text-[#94A3B8] tabular-nums">
                        {formatCurrencySAR(item.price)}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#F59E0B] tabular-nums dir-ltr">
                      {finished ? 'انتهت المهلة' : formatCountdownDuration(msLeft)}
                    </span>
                  </div>

                  {finished && (
                    <div className="space-y-2 pt-1 border-t border-white/[0.06]">
                      <p className="text-xs text-[#CBD5E1]">
                        هل ما زلت تريده أم تحتفظ بالبركة؟
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            hapticsService.success();
                            onResolveCoolingItem(item.id, 'kept_blessing');
                          }}
                          className="min-h-[38px] rounded-xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-semibold"
                        >
                          أحتفظ بالبركة (+15)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            hapticsService.light();
                            onResolveCoolingItem(item.id, 'bought');
                          }}
                          className="min-h-[38px] rounded-xl bg-white/[0.08] text-[#F8FAFC] text-xs font-medium"
                        >
                          شراء الآن
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 3-Tier Priority Wishlist Hierarchy */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#F8FAFC]">قائمة الأولويات الثلاثية</h2>
            <p className="text-[11px] text-[#8191A6]">
              يُربط كل هدف بساعات جهدك ونقاط التزامك
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              hapticsService.selection();
              setAddWishOpen((prev) => !prev);
            }}
            className="h-9 px-3 rounded-xl bg-white/[0.06] border border-white/[0.08] text-xs font-medium text-[#F8FAFC] flex items-center gap-1"
          >
            <Plus className="h-3.5 w-3.5 text-[#E5B869]" aria-hidden="true" />
            <span>إضافة أمنية</span>
          </button>
        </div>

        <AnimatePresence>
          {addWishOpen && (
            <motion.form
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              onSubmit={(e) => {
                e.preventDefault();
                if (!wishName.trim() || !(Number(wishPrice) > 0)) return;
                hapticsService.light();
                onAddWishlistItem(wishName.trim(), Number(wishPrice), wishTier);
                setWishName('');
                setWishPrice('');
                setAddWishOpen(false);
              }}
              className="overflow-hidden mizan-card rounded-3xl p-4 space-y-3"
            >
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#CBD5E1]">اختر المستوى</p>
                <div className="space-y-1.5">
                  {([1, 2, 3] as WishlistTier[]).map((t) => {
                    const meta = WISHLIST_TIER_META[t];
                    const active = wishTier === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setWishTier(t)}
                        className={`w-full rounded-xl px-3 py-2 text-right transition-all ${
                          active
                            ? 'bg-[#E5B869]/15 border border-[#E5B869]/50'
                            : 'bg-white/[0.03] border border-white/[0.06]'
                        }`}
                      >
                        <p className="text-xs font-semibold text-[#F8FAFC]">{meta.title}</p>
                        <p className="text-[11px] text-[#94A3B8] mt-0.5">{meta.ruleSummary}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-5 gap-2">
                <input
                  type="text"
                  placeholder="اسم الغرض..."
                  value={wishName}
                  onChange={(e) => setWishName(e.target.value)}
                  className="col-span-3 h-11 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] outline-none"
                />
                <input
                  type="number"
                  inputMode="decimal"
                  placeholder="السعر"
                  value={wishPrice}
                  onChange={(e) => setWishPrice(e.target.value)}
                  className="col-span-2 h-11 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] tabular-nums outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full h-11 rounded-xl bg-[#E5B869] text-[#0B0F14] text-xs font-semibold"
              >
                إضافة إلى القائمة
              </button>
            </motion.form>
          )}
        </AnimatePresence>

        {/* Render Tiers 1, 2, 3 in Priority Order */}
        {([1, 2, 3] as WishlistTier[]).map((tier) => {
          const items = wishlist.filter((w) => w.tier === tier);
          if (items.length === 0) return null;
          const meta = WISHLIST_TIER_META[tier];

          return (
            <div key={tier} className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-semibold text-[#CBD5E1]">{meta.title}</span>
              </div>

              {items.map((item) => {
                const evalResult = evaluateWishlistItemUnlock(
                  item,
                  finance,
                  points,
                  clarity,
                  wishlist
                );

                return (
                  <div
                    key={item.id}
                    className={`mizan-card rounded-3xl p-5 space-y-3.5 transition-all ${
                      evalResult.isUnlocked
                        ? 'border-[#E5B869]/55 shadow-[0_0_28px_rgba(229,184,105,0.12)]'
                        : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 text-[11px] text-[#94A3B8]">
                          <span>{meta.shortLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#E5B869] font-medium tabular-nums">
                            {formatCurrencySAR(item.price, item.currency)}
                          </span>
                        </div>
                        <h3 className="text-base font-semibold text-[#F8FAFC] truncate">
                          {item.name}
                        </h3>
                      </div>

                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border transition-all ${
                          evalResult.isUnlocked
                            ? 'bg-[#E5B869]/20 border-[#E5B869]/60 text-[#E5B869] shadow-[0_0_16px_rgba(229,184,105,0.3)]'
                            : 'bg-white/[0.04] border-white/[0.08] text-[#8191A6]'
                        }`}
                      >
                        {evalResult.isUnlocked ? (
                          <Unlock className="h-5 w-5" aria-hidden="true" />
                        ) : (
                          <Lock className="h-5 w-5" aria-hidden="true" />
                        )}
                      </div>
                    </div>

                    {/* "سعر العمر والانضباط" Life & Discipline Cost Line */}
                    <div className="flex items-center gap-2 text-xs text-[#CBD5E1] bg-white/[0.03] rounded-xl px-3 py-2">
                      <Sparkles className="h-3.5 w-3.5 text-[#E5B869] shrink-0" aria-hidden="true" />
                      <span className="tabular-nums">
                        يكلفك {evalResult.effortHours} ساعة جهد
                        {item.tier > 1
                          ? ` · متبقٍ ${evalResult.remainingPoints} نقطة للفتح`
                          : ' · بدون بوابة نقاط'}
                      </span>
                    </div>

                    {/* Live Progress Bar */}
                    <div className="space-y-1.5">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
                        <div
                          style={{ width: `${evalResult.progressPercent}%` }}
                          className={`h-full rounded-full transition-all duration-500 ${
                            evalResult.isUnlocked
                              ? 'bg-[#E5B869]'
                              : 'bg-gradient-to-l from-[#E5B869] to-[#2DD4BF]'
                          }`}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                        <span>{evalResult.reasonText}</span>
                        <span className="tabular-nums text-[#E5B869]">
                          {evalResult.progressPercent}%
                        </span>
                      </div>
                    </div>

                    {evalResult.isUnlocked && (
                      <button
                        type="button"
                        onClick={() => {
                          hapticsService.success();
                          onAcquireWishlistItem(item.id);
                        }}
                        className="w-full min-h-[46px] rounded-2xl bg-[#E5B869] text-[#0B0F14] font-semibold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>فتح وشراء بضمير مرتاح</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}

        {wishlist.length === 0 && (
          <div className="mizan-card rounded-2xl p-5 text-center space-y-1.5">
            <ShieldAlert className="h-5 w-5 text-[#2DD4BF] mx-auto" aria-hidden="true" />
            <p className="text-xs text-[#CBD5E1]">قائمة الأمنيات فارغة حالياً — أضف هدفك القادم بهدوء.</p>
          </div>
        )}
      </section>

      {/* Acquired Rewards Archive ("مكافآت مكتسبة") */}
      {finance.acquiredItems.length > 0 && (
        <section className="mizan-card rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Award className="h-4.5 w-4.5 text-[#E5B869]" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-[#F8FAFC]">مكافآت مكتسبة</h3>
            </div>
            <span className="text-xs text-[#8191A6] tabular-nums">
              {finance.acquiredItems.length}
            </span>
          </div>

          <div className="divide-y divide-white/[0.06]">
            {finance.acquiredItems.map((acq) => (
              <div
                key={acq.id}
                className="py-2.5 first:pt-1 last:pb-0 flex items-center justify-between text-xs"
              >
                <span className="text-[#E2E8F0] font-medium">{acq.name}</span>
                <span className="text-[#2DD4BF] tabular-nums">
                  {formatCurrencySAR(acq.price, acq.currency)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
