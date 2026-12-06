import React, { useEffect, useRef, useState } from 'react';
import { Copy, Download, Share2, X } from 'lucide-react';
import { MUSCLE_LABELS, type AzmWorkoutRecord } from '../data/exercises';
import {
  formatLatinArabicDate,
  isoToLocalDateKey,
  kgToDisplay,
  type AzmUnit,
} from '../core/workoutSession';

interface WorkoutShareCardProps {
  workout: AzmWorkoutRecord;
  unit: AzmUnit;
  onClose: () => void;
}

export function buildTelegramWorkoutText(
  workout: AzmWorkoutRecord,
  unit: AzmUnit
): string {
  const dateStr = formatLatinArabicDate(workout.createdAt, true);
  const musclesStr = workout.muscles.map((m) => MUSCLE_LABELS[m]).join(' · ');
  const vol = kgToDisplay(workout.totalVolumeKg, unit);
  const unitAr = unit === 'lbs' ? 'رطل' : 'كغ';
  const lines = [
    `🏋️‍♂️ حصة تمرين — عَزْم (AZM × مِيزَان)`,
    `📅 ${dateStr}`,
    `💪 العضلات: ${musclesStr}`,
    `🔥 الحجم الكلي: ${vol} ${unitAr}`,
    ``,
    ...workout.exercises.slice(0, 6).map(
      (ex, i) =>
        `${i + 1}. ${ex.name} — ${ex.sets}×${ex.reps} @ ${kgToDisplay(ex.weightKg, unit)} ${unitAr}`
    ),
  ];
  return lines.join('\n');
}

export const WorkoutShareCard: React.FC<WorkoutShareCardProps> = ({
  workout,
  unit,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 800;
    const h = 1000;
    canvas.width = w;
    canvas.height = h;
    const fontFamily = '"IBM Plex Sans Arabic", system-ui, sans-serif';
    const unitLabel = unit === 'lbs' ? 'lbs' : 'كغ';

    // Obsidian background + subtle radial teal/gold glow
    ctx.fillStyle = '#06090D';
    ctx.fillRect(0, 0, w, h);

    const g1 = ctx.createRadialGradient(150, 120, 20, 150, 120, 420);
    g1.addColorStop(0, 'rgba(45, 212, 191, 0.22)');
    g1.addColorStop(1, 'rgba(45, 212, 191, 0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, w, h);

    const g2 = ctx.createRadialGradient(650, 820, 20, 650, 820, 420);
    g2.addColorStop(0, 'rgba(229, 184, 105, 0.18)');
    g2.addColorStop(1, 'rgba(229, 184, 105, 0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, w, h);

    // Card Border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(36, 36, w - 72, h - 72, 40);
    ctx.stroke();

    // RTL Arabic Alignment (right edge = w - 80)
    const rightX = w - 80;
    const leftX = 80;

    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#2DD4BF';
    ctx.font = `bold 36px ${fontFamily}`;
    ctx.fillText('عَزْم · AZM', rightX, 115);

    ctx.fillStyle = '#94A3B8';
    ctx.font = `22px ${fontFamily}`;
    const dateStr = formatLatinArabicDate(workout.createdAt, true);
    ctx.fillText(`منظومة مِيزَان  •  ${dateStr}`, rightX, 156);

    // Big Volume Metric (Latin numerals)
    ctx.fillStyle = '#E5B869';
    ctx.font = `bold 74px ${fontFamily}`;
    ctx.fillText(`${kgToDisplay(workout.totalVolumeKg, unit)} ${unitLabel}`, rightX, 274);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = `24px ${fontFamily}`;
    ctx.fillText(
      `إجمالي الحجم التدريبي  •  ${workout.exercises.length} تمارين`,
      rightX,
      316
    );

    // Muscle Chips from right to left
    let rx = rightX;
    for (const m of workout.muscles.slice(0, 4)) {
      const label = MUSCLE_LABELS[m] ?? m;
      ctx.font = `bold 20px ${fontFamily}`;
      const bw = ctx.measureText(label).width + 36;
      const chipX = rx - bw;
      ctx.fillStyle = 'rgba(45, 212, 191, 0.15)';
      ctx.beginPath();
      ctx.roundRect(chipX, 355, bw, 44, 14);
      ctx.fill();
      ctx.fillStyle = '#2DD4BF';
      ctx.textAlign = 'center';
      ctx.fillText(label, chipX + bw / 2, 384);
      rx = chipX - 14;
    }

    // Exercise Collage List
    let ey = 465;
    for (const ex of workout.exercises.slice(0, 6)) {
      ctx.fillStyle = 'rgba(19, 26, 34, 0.85)';
      ctx.beginPath();
      ctx.roundRect(leftX, ey - 36, w - 160, 68, 18);
      ctx.fill();

      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#F8FAFC';
      ctx.font = `bold 22px ${fontFamily}`;
      ctx.fillText(ex.name.slice(0, 28), rightX - 24, ey + 6);

      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#E5B869';
      ctx.font = `bold 21px ${fontFamily}`;
      const stat = `${ex.sets}×${ex.reps} · ${kgToDisplay(ex.weightKg, unit)} ${unit}`;
      ctx.fillText(stat, leftX + 24, ey + 6);
      ey += 82;
    }

    // Footer
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#64748B';
    ctx.font = `20px ${fontFamily}`;
    ctx.fillText('تم التوليد محلياً بواسطة عَزْم · منظومة مِيزَان', rightX, h - 75);
  }, [workout, unit]);

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `azm-workout-${isoToLocalDateKey(workout.createdAt)}.png`;
    a.click();
  };

  const handleNativeShare = async () => {
    const text = buildTelegramWorkoutText(workout, unit);
    const canvas = canvasRef.current;
    if (canvas && navigator.share) {
      try {
        const blob = await new Promise<Blob | null>((res) =>
          canvas.toBlob((b) => res(b), 'image/png')
        );
        if (blob) {
          const file = new File([blob], 'azm-workout.png', { type: 'image/png' });
          await navigator.share({
            title: 'عَزْم · ملخص التمرين',
            text,
            files: [file],
          });
          return;
        }
      } catch {
        // fallback to text share
      }
      try {
        await navigator.share({ title: 'عَزْم · AZM', text });
        return;
      } catch {
        // ignore cancel
      }
    }
    void navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-[390px] mizan-card rounded-3xl p-4 space-y-3.5 border border-[#2DD4BF]/35">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#F8FAFC]">بطاقة مشاركة التمرين</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white/[0.06] flex items-center justify-center text-[#CBD5E1]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <canvas
          ref={canvasRef}
          className="w-full rounded-2xl border border-white/[0.08] bg-[#06090D]"
        />

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => void handleNativeShare()}
            className="min-h-[44px] rounded-xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-bold flex items-center justify-center gap-1"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>مشاركة</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPng}
            className="min-h-[44px] rounded-xl bg-white/[0.06] border border-white/[0.1] text-xs font-semibold text-[#F8FAFC] flex items-center justify-center gap-1"
          >
            <Download className="h-3.5 w-3.5 text-[#E5B869]" />
            <span>PNG</span>
          </button>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(buildTelegramWorkoutText(workout, unit));
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
            className="min-h-[44px] rounded-xl bg-white/[0.06] border border-white/[0.1] text-xs font-semibold text-[#CBD5E1] flex items-center justify-center gap-1"
          >
            <Copy className="h-3.5 w-3.5 text-[#2DD4BF]" />
            <span>{copied ? 'نُسخ!' : 'تيليجرام'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
