import React, { useMemo, useState } from 'react';
import {
  Bike,
  Car,
  Check,
  Edit3,
  Fuel,
  Gauge,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import {
  VEHICLE_TYPE_LABELS,
  calculateVehicleHealth,
  evaluateGarageModGate,
} from '../../engine/garageEngine';
import { hapticsService } from '../../services/hapticsService';
import type {
  FinanceState,
  GarageState,
  ServiceTaskKey,
  VehicleType,
  WishlistItem,
  WishlistTier,
} from '../../types/mizan';

interface SmartGarageViewProps {
  garage: GarageState;
  finance: FinanceState;
  wishlist: WishlistItem[];
  onUpdateVehicleProfile: (type: VehicleType, name: string) => void;
  onUpdateOdometer: (odometerKm: number) => void;
  onLogGarageExpense: (kind: 'fuel' | 'maintenance', amount: number, note: string) => void;
  onCompleteVehicleService: (taskKey: ServiceTaskKey) => void;
  onAddMaintenanceToTier1: (label: string, estimatedCost: number) => void;
  onAddWishlistItem: (name: string, price: number, tier: WishlistTier) => void;
}

export const SmartGarageView: React.FC<SmartGarageViewProps> = ({
  garage,
  finance,
  wishlist,
  onUpdateVehicleProfile,
  onUpdateOdometer,
  onLogGarageExpense,
  onCompleteVehicleService,
  onAddMaintenanceToTier1,
  onAddWishlistItem,
}) => {
  const { vehicle } = garage;
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(vehicle.name);

  const [odometerInput, setOdometerInput] = useState(String(vehicle.odometerKm));
  const [expenseKind, setExpenseKind] = useState<'fuel' | 'maintenance'>('fuel');
  const [expenseAmount, setExpenseAmount] = useState('90');
  const [expenseNote, setExpenseNote] = useState('');

  // Maintenance-Before-Mod Gate state
  const [modName, setModName] = useState('إكسسوار داخلي أو تظليل');
  const [modPrice, setModPrice] = useState('450');
  const [gateFeedback, setGateFeedback] = useState<string | null>(null);

  const health = useMemo(() => calculateVehicleHealth(vehicle), [vehicle]);

  const modGate = useMemo(
    () =>
      evaluateGarageModGate(
        vehicle,
        modName,
        Number(modPrice) || 0,
        finance.availableBalance,
        finance.emergencyReserve
      ),
    [vehicle, modName, modPrice, finance.availableBalance, finance.emergencyReserve]
  );

  const maintenanceAlreadyInWishlist = useMemo(() => {
    if (!modGate.priorityMaintenanceItem) return false;
    const expectedName = `صيانة: ${modGate.priorityMaintenanceItem.label}`;
    return wishlist.some((w) => w.name === expectedName);
  }, [wishlist, modGate.priorityMaintenanceItem]);

  const handleSaveName = () => {
    if (draftName.trim()) {
      hapticsService.light();
      onUpdateVehicleProfile(vehicle.type, draftName.trim());
    }
    setEditingName(false);
  };

  const handleSubmitOdometer = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Math.round(Number(odometerInput));
    if (!Number.isFinite(parsed) || parsed < 0) return;
    hapticsService.success();
    onUpdateOdometer(parsed);
  };

  const handleSubmitExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Math.round(Number(expenseAmount));
    if (!Number.isFinite(amount) || amount <= 0) return;
    hapticsService.light();
    onLogGarageExpense(
      expenseKind,
      amount,
      expenseNote.trim() || (expenseKind === 'fuel' ? 'تعبئة وقود' : 'صيانة دورية')
    );
    setExpenseNote('');
  };

  const showTempGateFeedback = (msg: string) => {
    setGateFeedback(msg);
    setTimeout(() => {
      setGateFeedback((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  return (
    <div className="space-y-5 pb-4">
      {/* Vehicle Profile Card */}
      <section className="mizan-card rounded-3xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#2DD4BF]/12 border border-[#2DD4BF]/30 text-[#2DD4BF]">
              {vehicle.type === 'car' ? (
                <Car className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Bike className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              {!editingName ? (
                <div className="flex items-center gap-1.5">
                  <h2 className="text-sm font-semibold text-[#F8FAFC] truncate">
                    {vehicle.name}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftName(vehicle.name);
                      setEditingName(true);
                    }}
                    aria-label="تعديل اسم المركبة"
                    className="h-7 w-7 flex items-center justify-center rounded-lg text-[#8191A6] hover:text-[#CBD5E1]"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    className="min-h-[34px] w-40 rounded-lg bg-[#0B0F14] border border-white/15 px-2.5 text-xs text-[#F8FAFC] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSaveName}
                    className="min-h-[34px] px-2.5 rounded-lg bg-[#2DD4BF] text-[#0B0F14] text-xs font-semibold"
                  >
                    حفظ
                  </button>
                </div>
              )}
              <p className="text-[11px] text-[#94A3B8] mt-0.5 tabular-nums">
                {VEHICLE_TYPE_LABELS[vehicle.type]} · العداد الحالي{' '}
                {vehicle.odometerKm.toLocaleString('en-US')} كم ·{' '}
                {vehicle.oilSpec || '5W-30'} · {vehicle.tirePsi || '32 PSI'}
              </p>
            </div>
          </div>

          <div className="text-left shrink-0 tabular-nums">
            <span
              className={`text-base font-semibold ${
                health.dueOrOverdueCount > 0 ? 'text-[#E5B869]' : 'text-[#2DD4BF]'
              }`}
            >
              {health.overallHealthPercent}%
            </span>
            <p className="text-[11px] text-[#8191A6]">جاهزية الصيانة</p>
          </div>
        </div>

        {/* Vehicle Type Switcher */}
        <div className="grid grid-cols-2 gap-2">
          {(['car', 'motorcycle'] as VehicleType[]).map((type) => {
            const active = vehicle.type === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => {
                  hapticsService.selection();
                  onUpdateVehicleProfile(type, vehicle.name);
                }}
                className={`min-h-[40px] rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-all ${
                  active
                    ? 'bg-[#2DD4BF]/15 border border-[#2DD4BF]/50 text-[#F8FAFC]'
                    : 'bg-white/[0.03] border border-white/[0.06] text-[#94A3B8]'
                }`}
              >
                {type === 'car' ? (
                  <Car className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Bike className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{VEHICLE_TYPE_LABELS[type]}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Fast Odometer Update + Quick Expense Logger */}
      <section className="mizan-card rounded-3xl p-5 space-y-4">
        <form onSubmit={handleSubmitOdometer} className="space-y-2.5">
          <div className="flex items-center gap-2">
            <Gauge className="h-4 w-4 text-[#2DD4BF]" aria-hidden="true" />
            <h3 className="text-xs font-semibold text-[#F8FAFC]">تحديث العداد الآن</h3>
          </div>
          <div className="flex gap-2">
            <input
              type="number"
              min={0}
              value={odometerInput}
              onChange={(e) => setOdometerInput(e.target.value)}
              placeholder="قراءة العداد (كم)"
              className="flex-1 min-h-[44px] rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-sm text-[#F8FAFC] tabular-nums focus:outline-none focus:border-[#2DD4BF]/60"
            />
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-semibold whitespace-nowrap active:scale-95 transition-all"
            >
              تحديث العداد
            </button>
          </div>
        </form>

        <div className="pt-3 border-t border-white/[0.06]">
          <form onSubmit={handleSubmitExpense} className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Fuel className="h-4 w-4 text-[#E5B869]" aria-hidden="true" />
                <span className="text-xs font-semibold text-[#F8FAFC]">
                  تسجيل وقود أو مصروف صيانة
                </span>
              </div>

              <div className="flex gap-1 p-0.5 rounded-lg bg-[#0B0F14] border border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setExpenseKind('fuel')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium ${
                    expenseKind === 'fuel' ? 'bg-[#131A22] text-[#E5B869]' : 'text-[#94A3B8]'
                  }`}
                >
                  وقود
                </button>
                <button
                  type="button"
                  onClick={() => setExpenseKind('maintenance')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium ${
                    expenseKind === 'maintenance'
                      ? 'bg-[#131A22] text-[#2DD4BF]'
                      : 'text-[#94A3B8]'
                  }`}
                >
                  صيانة
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                min={1}
                value={expenseAmount}
                onChange={(e) => setExpenseAmount(e.target.value)}
                placeholder="المبلغ"
                className="min-h-[42px] rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] tabular-nums focus:outline-none"
              />
              <input
                type="text"
                value={expenseNote}
                onChange={(e) => setExpenseNote(e.target.value)}
                placeholder="ملاحظة (اختياري)"
                className="col-span-2 min-h-[42px] rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] placeholder:text-[#8191A6] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="w-full min-h-[42px] rounded-xl bg-white/[0.05] border border-white/[0.08] text-xs font-semibold text-[#F8FAFC] hover:bg-white/[0.08] active:scale-[0.985] transition-all"
            >
              تسجيل المصروف في السجل الموحد
            </button>
          </form>
        </div>
      </section>

      {/* 4 Predictive Health Rings */}
      <section className="mizan-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-[#2DD4BF]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[#F8FAFC]">حلقات الصيانة التنبؤية</h3>
          </div>
          <span className="text-[11px] text-[#8191A6]">كل 8–40 ألف كم</span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {health.items.map((item) => {
            const radius = 28;
            const circumference = 2 * Math.PI * radius;
            const dashOffset =
              circumference - (item.remainingPercent / 100) * circumference;

            const ringColor =
              item.status === 'overdue'
                ? '#D97706' // Warm calm amber — never harsh red
                : item.status === 'due_soon'
                  ? '#E5B869' // Clarity gold alert
                  : '#2DD4BF'; // Recovery teal healthy

            return (
              <div
                key={item.key}
                className="rounded-2xl bg-[#0B0F14]/70 border border-white/[0.06] p-3.5 flex flex-col items-center text-center gap-2.5"
              >
                <div className="relative h-[72px] w-[72px] flex items-center justify-center">
                  <svg className="h-[72px] w-[72px] -rotate-90" viewBox="0 0 72 72">
                    <circle
                      cx="36"
                      cy="36"
                      r={radius}
                      fill="none"
                      stroke="rgba(255,255,255,0.07)"
                      strokeWidth="5"
                    />
                    <circle
                      cx="36"
                      cy="36"
                      r={radius}
                      fill="none"
                      stroke={ringColor}
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={dashOffset}
                      className="transition-all duration-500"
                    />
                  </svg>
                  <span
                    className="absolute text-xs font-semibold tabular-nums"
                    style={{ color: ringColor }}
                  >
                    {item.remainingPercent}%
                  </span>
                </div>

                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-[#F8FAFC]">{item.label}</p>
                  <p
                    className={`text-[11px] tabular-nums ${
                      item.status === 'overdue'
                        ? 'text-[#F59E0B]'
                        : item.status === 'due_soon'
                          ? 'text-[#E5B869]'
                          : 'text-[#94A3B8]'
                    }`}
                  >
                    {item.remainingKm <= 0
                      ? `متجاوزة ${Math.abs(item.remainingKm).toLocaleString('en-US')} كم`
                      : `متبقي ${item.remainingKm.toLocaleString('en-US')} كم`}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    hapticsService.success();
                    onCompleteVehicleService(item.key);
                  }}
                  className="w-full min-h-[36px] rounded-xl bg-white/[0.04] border border-white/[0.08] text-[11px] font-medium text-[#CBD5E1] hover:border-[#2DD4BF]/40 hover:text-[#2DD4BF] active:scale-95 transition-all flex items-center justify-center gap-1"
                >
                  <Check className="h-3 w-3" aria-hidden="true" />
                  <span>تمت الصيانة</span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Maintenance-Before-Mod Gate */}
      <section className="mizan-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          {modGate.allowed ? (
            <ShieldCheck className="h-4.5 w-4.5 text-[#2DD4BF]" aria-hidden="true" />
          ) : (
            <ShieldAlert className="h-4.5 w-4.5 text-[#E5B869]" aria-hidden="true" />
          )}
          <div>
            <h3 className="text-sm font-semibold text-[#F8FAFC]">بوابة الصيانة قبل التعديل</h3>
            <p className="text-[11px] text-[#94A3B8]">
              تقييم هادئ قبل إضافة تعديل أو إكسسوار للمركبة
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <input
            type="text"
            value={modName}
            onChange={(e) => setModName(e.target.value)}
            placeholder="اسم التعديل / الإكسسوار"
            className="col-span-2 min-h-[42px] rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] focus:outline-none"
          />
          <input
            type="number"
            min={0}
            value={modPrice}
            onChange={(e) => setModPrice(e.target.value)}
            placeholder="التكلفة"
            className="min-h-[42px] rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] tabular-nums focus:outline-none"
          />
        </div>

        <div
          className={`rounded-2xl p-4 border space-y-3 ${
            modGate.allowed
              ? 'bg-[#2DD4BF]/[0.07] border-[#2DD4BF]/30'
              : 'bg-[#D97706]/[0.08] border-[#D97706]/35'
          }`}
        >
          <p
            className={`text-xs font-semibold leading-relaxed ${
              modGate.allowed ? 'text-[#2DD4BF]' : 'text-[#F59E0B]'
            }`}
          >
            {modGate.headline}
          </p>
          <p className="text-xs leading-relaxed text-[#CBD5E1]">{modGate.detail}</p>

          {modGate.priorityMaintenanceItem && (
            <button
              type="button"
              disabled={maintenanceAlreadyInWishlist}
              onClick={() => {
                if (!modGate.priorityMaintenanceItem) return;
                hapticsService.success();
                onAddMaintenanceToTier1(
                  modGate.priorityMaintenanceItem.label,
                  modGate.priorityMaintenanceItem.estimatedCost
                );
                showTempGateFeedback(
                  `تمت إضافة «صيانة: ${modGate.priorityMaintenanceItem.label}» إلى المستوى 1 في الأمنيات.`
                );
              }}
              className={`w-full min-h-[44px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                maintenanceAlreadyInWishlist
                  ? 'bg-white/[0.05] text-[#94A3B8] cursor-default'
                  : 'bg-[#E5B869] text-[#0B0F14] active:scale-[0.985]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {maintenanceAlreadyInWishlist
                  ? 'موجودة بالفعل في المستوى 1 للأمنيات'
                  : `إضافة الصيانة (${modGate.priorityMaintenanceItem.estimatedCost} ر.س) إلى المستوى 1`}
              </span>
            </button>
          )}

          {modGate.allowed && (Number(modPrice) || 0) > 0 && modName.trim() && (
            <button
              type="button"
              onClick={() => {
                hapticsService.success();
                onAddWishlistItem(modName.trim(), Math.round(Number(modPrice)), 2);
                showTempGateFeedback(`تمت إضافة «${modName.trim()}» إلى أمنيات المستوى 2.`);
              }}
              className="w-full min-h-[44px] rounded-xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-semibold active:scale-[0.985] transition-all"
            >
              إضافة التعديل إلى قائمة الأمنيات (المستوى 2)
            </button>
          )}
        </div>

        {gateFeedback && (
          <p className="text-xs text-[#2DD4BF] bg-[#2DD4BF]/10 border border-[#2DD4BF]/25 rounded-xl px-3 py-2">
            {gateFeedback}
          </p>
        )}
      </section>

      {/* Recent Logs */}
      {garage.logs.length > 0 && (
        <section className="mizan-card rounded-3xl p-5 space-y-3">
          <h3 className="text-xs font-semibold text-[#94A3B8]">آخر حركات الكراج</h3>
          <div className="divide-y divide-white/[0.06]">
            {garage.logs.slice(0, 4).map((log) => (
              <div key={log.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#F1F5F9] truncate">{log.note}</p>
                  <p className="text-[11px] text-[#8191A6] tabular-nums">
                    عند {log.odometerKm.toLocaleString('en-US')} كم
                  </p>
                </div>
                {typeof log.amount === 'number' && log.amount > 0 && (
                  <span className="text-xs font-semibold text-[#E5B869] tabular-nums shrink-0">
                    {log.amount} ر.س
                  </span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
