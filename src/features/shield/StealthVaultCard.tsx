import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, Plus, RotateCcw, Unlock } from 'lucide-react';
import { hapticsService } from '../../services/hapticsService';
import type { StealthVaultState } from '../../types/mizan';
import { hashVaultPin, verifyVaultPinWithStatus } from '../../utils/pinHash';

interface StealthVaultCardProps {
  vault: StealthVaultState;
  onSetPin: (pin: string) => void;
  onToggleLock: (locked: boolean) => void;
  onUpdatePersonalMessage: (message: string) => void;
  onAddStealthHabit: (alias: string, realTitle: string) => void;
  onResetHabitStreak: (habitId: string) => void;
}

function daysSince(iso: string): number {
  const diff = Date.now() - new Date(iso).getTime();
  return Math.max(0, Math.floor(diff / (24 * 3600_000)));
}

export const StealthVaultCard: React.FC<StealthVaultCardProps> = ({
  vault,
  onSetPin,
  onToggleLock,
  onUpdatePersonalMessage,
  onAddStealthHabit,
  onResetHabitStreak,
}) => {
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [showRealNames, setShowRealNames] = useState(false);

  const [newAlias, setNewAlias] = useState('');
  const [newRealTitle, setNewRealTitle] = useState('');
  const [addingHabit, setAddingHabit] = useState(false);

  const [editingMsg, setEditingMsg] = useState(false);
  const [msgDraft, setMsgDraft] = useState(vault.personalMessage);
  const [failedAttempts, setFailedAttempts] = useState<number>(() => {
    try {
      return Number(window.localStorage.getItem('mizan:v1:vault_fail_count') || '0');
    } catch {
      return 0;
    }
  });
  const [lockUntilMs, setLockUntilMs] = useState<number>(() => {
    try {
      return Number(window.localStorage.getItem('mizan:v1:vault_lock_until') || '0');
    } catch {
      return 0;
    }
  });

  // First-time PIN setup if not configured yet
  if (!vault.pin) {
    return (
      <section className="mizan-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.04] border border-white/[0.08] text-[#E5B869]">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-[#F8FAFC]">الخزنة المحلية المحمية</h3>
              <span className="rounded-lg bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-[#CBD5E1]">
                قفل للشاشة فقط
              </span>
            </div>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              عيّن رمز PIN من 4 أرقام لقفل شاشة الخزنة محلياً (يُحفظ كـ PBKDF2 Hash دون تشفير كامل لتخزين المتصفح)
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!/^\d{4}$/.test(pinInput)) {
              setPinError('أدخل 4 أرقام فقط');
              return;
            }
            const rawPin = pinInput;
            setPinInput('');
            setPinError(null);
            void hashVaultPin(rawPin).then((hashedPin) => {
              hapticsService.success();
              onSetPin(hashedPin);
            });
          }}
          className="space-y-3"
        >
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            placeholder="•••• (4 أرقام)"
            value={pinInput}
            onChange={(e) => {
              setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
              setPinError(null);
            }}
            className="w-full h-12 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-4 text-center text-lg tracking-[0.45em] text-[#F8FAFC] outline-none focus:border-[#E5B869]/60"
          />
          {pinError && <p className="text-xs text-[#E5B869]">{pinError}</p>}
          <button
            type="submit"
            className="w-full min-h-[44px] rounded-xl bg-[#E5B869] text-[#0B0F14] text-xs font-semibold active:scale-95 transition-all"
          >
            تفعيل قفل الخزنة المحلي
          </button>
        </form>
      </section>
    );
  }

  // Locked Vault View
  if (vault.isLocked) {
    return (
      <section className="mizan-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Lock className="h-4.5 w-4.5 text-[#E5B869]" aria-hidden="true" />
            <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-[#F8FAFC]">الخزنة المحلية مقفلة</h3>
              <span className="rounded-lg bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-[#CBD5E1]">
                قفل للشاشة فقط
              </span>
            </div>
              <p className="text-xs text-[#8191A6]">أدخل رمز PIN المكون من 4 أرقام للفتح</p>
            </div>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const nowMs = Date.now();
            if (lockUntilMs > nowMs) {
              const sec = Math.ceil((lockUntilMs - nowMs) / 1000);
              setPinError(`تم تأمين الخزنة مؤقتاً — انتظر ${sec} ثانية`);
              return;
            }
            const candidate = pinInput;
            void verifyVaultPinWithStatus(candidate, vault.pin).then(async ({ valid, needsRehash }) => {
              if (valid) {
                hapticsService.light();
                setFailedAttempts(0);
                setLockUntilMs(0);
                try {
                  window.localStorage.removeItem('mizan:v1:vault_fail_count');
                  window.localStorage.removeItem('mizan:v1:vault_lock_until');
                } catch {
                  // ignore
                }
                if (needsRehash) {
                  const upgraded = await hashVaultPin(candidate);
                  onSetPin(upgraded);
                }
                onToggleLock(false);
                setPinInput('');
                setPinError(null);
              } else {
                hapticsService.medium();
                const nextFail = failedAttempts + 1;
                setFailedAttempts(nextFail);
                try {
                  window.localStorage.setItem('mizan:v1:vault_fail_count', String(nextFail));
                } catch {
                  // ignore
                }
                if (nextFail >= 5) {
                  const cooldownSec = Math.min(300, 30 * Math.pow(2, nextFail - 5));
                  const nextLock = Date.now() + cooldownSec * 1000;
                  setLockUntilMs(nextLock);
                  try {
                    window.localStorage.setItem('mizan:v1:vault_lock_until', String(nextLock));
                  } catch {
                    // ignore
                  }
                  setPinError(`محاولات خاطئة متعددة — انتظر ${cooldownSec} ثانية`);
                } else {
                  setPinError(`الرمز غير متطابق (${5 - nextFail} محاولات متبقية)`);
                }
              }
            });
          }}
          className="flex items-center gap-2"
        >
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            placeholder="••••"
            value={pinInput}
            onChange={(e) => {
              setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
              setPinError(null);
            }}
            className="flex-1 h-11 rounded-xl bg-[#0B0F14] border border-white/[0.08] px-3 text-center text-base tracking-[0.4em] text-[#F8FAFC] outline-none focus:border-[#2DD4BF]/60"
          />
          <button
            type="submit"
            className="h-11 px-5 rounded-xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-semibold active:scale-95 transition-all"
          >
            فتح
          </button>
        </form>
        {pinError && <p className="text-xs text-[#94A3B8]">{pinError}</p>}
      </section>
    );
  }

  // Unlocked Stealth Vault View
  return (
    <section className="mizan-card rounded-3xl p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Unlock className="h-4.5 w-4.5 text-[#2DD4BF]" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-[#F8FAFC]">الخزنة المحلية</h3>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              hapticsService.selection();
              setShowRealNames((prev) => !prev);
            }}
            className="min-h-[44px] px-3 rounded-xl bg-white/[0.05] text-[11px] text-[#CBD5E1] flex items-center gap-1"
          >
            {showRealNames ? (
              <>
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>إخفاء الاسم الحقيقي</span>
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>كشف</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              hapticsService.selection();
              onToggleLock(true);
            }}
            className="min-h-[44px] px-3 rounded-xl bg-white/[0.05] text-[11px] text-[#E5B869] flex items-center gap-1"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>قفل</span>
          </button>
        </div>
      </div>

      <p className="text-[11px] text-[#8191A6]">
        قفل للشاشة فقط — بيانات الخزنة تبقى محلياً على هذا الجهاز لحفظ خصوصيتك اليومية.
      </p>

      {/* Disguised Habits List */}
      <div className="space-y-2">
        {vault.habits.map((habit) => {
          const cleanDays = daysSince(habit.cleanSince);
          return (
            <div
              key={habit.id}
              className="rounded-2xl bg-white/[0.03] border border-white/[0.06] px-3.5 py-3 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#F8FAFC] truncate">
                  {showRealNames ? habit.realTitle : habit.alias}
                </p>
                <p className="text-[11px] text-[#2DD4BF] mt-0.5 tabular-nums">
                  {cleanDays} يوم صفاء
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  hapticsService.light();
                  onResetHabitStreak(habit.id);
                }}
                className="h-8 px-2.5 rounded-lg bg-white/[0.04] text-[11px] text-[#94A3B8] hover:text-[#CBD5E1] flex items-center gap-1 shrink-0"
                title="تصفير المسار بهدوء"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>تصفير لطيف</span>
              </button>
            </div>
          );
        })}

        {addingHabit ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newAlias.trim() || !newRealTitle.trim()) return;
              hapticsService.light();
              onAddStealthHabit(newAlias.trim(), newRealTitle.trim());
              setNewAlias('');
              setNewRealTitle('');
              setAddingHabit(false);
            }}
            className="rounded-2xl bg-[#0B0F14] border border-white/[0.08] p-3 space-y-2.5"
          >
            <input
              type="text"
              placeholder="الاسم المموه (مثلاً: المسار الصامت 2)"
              value={newAlias}
              onChange={(e) => setNewAlias(e.target.value)}
              className="w-full h-10 rounded-xl bg-[#131A22] border border-white/[0.07] px-3 text-xs text-[#F8FAFC] outline-none"
            />
            <input
              type="text"
              placeholder="العنوان الحقيقي (محفوظ داخل الخزنة فقط)"
              value={newRealTitle}
              onChange={(e) => setNewRealTitle(e.target.value)}
              className="w-full h-10 rounded-xl bg-[#131A22] border border-white/[0.07] px-3 text-xs text-[#F8FAFC] outline-none"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 h-9 rounded-xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-semibold"
              >
                حفظ المسار
              </button>
              <button
                type="button"
                onClick={() => setAddingHabit(false)}
                className="px-3 h-9 rounded-xl bg-white/[0.06] text-xs text-[#CBD5E1]"
              >
                إلغاء
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setAddingHabit(true)}
            className="w-full h-10 rounded-xl border border-dashed border-white/[0.12] text-xs text-[#94A3B8] hover:text-[#F8FAFC] flex items-center justify-center gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>إضافة مسار مموه جديد</span>
          </button>
        )}
      </div>

      {/* Personal Message shown inside Wave Breaker */}
      <div className="pt-3 border-t border-white/[0.06] space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium text-[#E5B869]">رسالتي لنفسي في لحظة الصفاء</p>
          <button
            type="button"
            onClick={() => {
              setMsgDraft(vault.personalMessage);
              setEditingMsg((prev) => !prev);
            }}
            className="text-[11px] text-[#2DD4BF]"
          >
            {editingMsg ? 'إغلاق' : 'تعديل'}
          </button>
        </div>

        {editingMsg ? (
          <div className="space-y-2">
            <textarea
              rows={3}
              value={msgDraft}
              onChange={(e) => setMsgDraft(e.target.value)}
              className="w-full rounded-xl bg-[#0B0F14] border border-white/[0.08] p-3 text-xs leading-relaxed text-[#F8FAFC] outline-none focus:border-[#E5B869]/50"
            />
            <button
              type="button"
              onClick={() => {
                hapticsService.light();
                onUpdatePersonalMessage(msgDraft.trim() || vault.personalMessage);
                setEditingMsg(false);
              }}
              className="w-full h-9 rounded-xl bg-[#E5B869] text-[#0B0F14] text-xs font-semibold"
            >
              حفظ الرسالة
            </button>
          </div>
        ) : (
          <p className="text-xs leading-relaxed text-[#CBD5E1]">«{vault.personalMessage}»</p>
        )}
      </div>
    </section>
  );
};
