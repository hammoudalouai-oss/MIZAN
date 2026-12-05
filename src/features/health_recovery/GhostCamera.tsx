import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Eye,
  EyeOff,
  FlipHorizontal,
  Layers,
  Lock,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { hapticsService } from '../../services/hapticsService';
import type { GhostCheckInPhoto, GhostPhotoCategory } from '../../types/mizan';

interface GhostCameraProps {
  photos: GhostCheckInPhoto[];
  hideByDefault: boolean;
  onToggleHideByDefault: () => void;
  onSavePhoto: (category: GhostPhotoCategory, dataUrl: string) => void;
  onDeletePhoto: (photoId: string) => void;
}

const CATEGORY_LABELS: Record<GhostPhotoCategory, string> = {
  skin: 'البشرة',
  hair: 'الشعر',
  physique: 'الجسم',
};

function compressImageDataUrl(
  source: HTMLVideoElement | HTMLImageElement,
  naturalWidth: number,
  naturalHeight: number
): string {
  const maxDim = 640;
  const scale = Math.min(1, maxDim / Math.max(naturalWidth, naturalHeight));
  const w = Math.max(1, Math.round(naturalWidth * scale));
  const h = Math.max(1, Math.round(naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(source, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', 0.78);
}

export const GhostCamera: React.FC<GhostCameraProps> = ({
  photos,
  hideByDefault,
  onToggleHideByDefault,
  onSavePhoto,
  onDeletePhoto,
}) => {
  const [category, setCategory] = useState<GhostPhotoCategory>('skin');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [revealed, setRevealed] = useState(!hideByDefault);
  const [comparePercent, setComparePercent] = useState(50);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setRevealed(!hideByDefault);
  }, [hideByDefault]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const startCamera = async (mode: 'user' | 'environment' = facingMode) => {
    setCameraError(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraError('الكاميرا المباشرة غير متاحة في هذا المتصفح — يمكنك رفع صورة محلية.');
      return;
    }

    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
    } catch {
      setCameraError('تعذر فتح الكاميرا (تحقق من الإذن) — استخدم الرفع المحلي أدناه للمعاينة.');
    }
  };

  const categoryPhotos = photos
    .filter((p) => p.category === category)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const baselinePhoto =
    categoryPhotos.find((p) => p.isBaseline) ?? categoryPhotos[0] ?? null;
  const latestPhoto =
    categoryPhotos.length >= 2
      ? categoryPhotos[categoryPhotos.length - 1]
      : null;

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    hapticsService.success();
    const dataUrl = compressImageDataUrl(video, video.videoWidth, video.videoHeight);
    if (dataUrl) {
      onSavePhoto(category, dataUrl);
      stopCamera();
    }
  };

  const handleFileFallback = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const compressed = compressImageDataUrl(img, img.width, img.height);
        if (compressed) {
          hapticsService.success();
          onSavePhoto(category, compressed);
        }
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <section className="mizan-card rounded-3xl p-5 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-xs text-[#2DD4BF]">
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>محفوظ محلياً داخل التطبيق فقط</span>
          </div>
          <h2 className="text-sm font-semibold text-[#F8FAFC] mt-0.5">
            كاميرا الشبح للمتابعة الأسبوعية
          </h2>
        </div>

        <button
          type="button"
          onClick={() => {
            hapticsService.selection();
            setRevealed((prev) => !prev);
          }}
          className="h-9 px-3 rounded-xl bg-white/[0.05] border border-white/[0.08] text-[11px] text-[#CBD5E1] flex items-center gap-1.5 shrink-0"
        >
          {revealed ? (
            <>
              <EyeOff className="h-3.5 w-3.5 text-[#E5B869]" aria-hidden="true" />
              <span>إخفاء</span>
            </>
          ) : (
            <>
              <Eye className="h-3.5 w-3.5 text-[#2DD4BF]" aria-hidden="true" />
              <span>إظهار الصور</span>
            </>
          )}
        </button>
      </div>

      {/* Category Switcher */}
      <div className="grid grid-cols-3 gap-1.5">
        {(['skin', 'hair', 'physique'] as GhostPhotoCategory[]).map((cat) => {
          const active = category === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => {
                hapticsService.selection();
                setCategory(cat);
              }}
              className={`min-h-[38px] rounded-xl text-xs font-medium transition-all ${
                active
                  ? 'bg-[#2DD4BF]/18 border border-[#2DD4BF]/50 text-[#F8FAFC]'
                  : 'bg-white/[0.03] border border-white/[0.06] text-[#94A3B8]'
              }`}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          );
        })}
      </div>

      {/* Live Ghost Overlay Viewfinder */}
      {cameraActive ? (
        <div className="relative rounded-2xl overflow-hidden bg-[#0B0F14] border border-[#2DD4BF]/40 aspect-[3/4] max-h-[340px] mx-auto w-full">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover"
          />

          {/* 35% Opacity Baseline Ghost Overlay */}
          {baselinePhoto && (
            <img
              src={baselinePhoto.dataUrl}
              alt="مرجع الشبح الأساسي"
              className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-35"
            />
          )}

          {/* Subtle Framing Crosshair */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-32 w-24 rounded-full border border-dashed border-[#E5B869]/45" />
          </div>

          {baselinePhoto && (
            <div className="absolute top-3 right-3 rounded-lg bg-[#0B0F14]/80 px-2.5 py-1 text-[10.5px] text-[#E5B869]">
              تطابق الشبح 35% مفعّل
            </div>
          )}

          <div className="absolute bottom-3 inset-x-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                const next = facingMode === 'user' ? 'environment' : 'user';
                setFacingMode(next);
                void startCamera(next);
              }}
              aria-label="تبديل الكاميرا"
              className="h-11 w-11 rounded-full bg-[#0B0F14]/80 border border-white/15 text-[#F8FAFC] flex items-center justify-center"
            >
              <FlipHorizontal className="h-4.5 w-4.5" />
            </button>

            <button
              type="button"
              onClick={handleCaptureFrame}
              className="h-12 px-6 rounded-full bg-[#E5B869] text-[#0B0F14] text-xs font-semibold flex items-center gap-1.5 shadow-lg"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              <span>التقاط وحفظ</span>
            </button>

            <button
              type="button"
              onClick={stopCamera}
              aria-label="إغلاق الكاميرا"
              className="h-11 w-11 rounded-full bg-[#0B0F14]/80 border border-white/15 text-[#F8FAFC] flex items-center justify-center"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              hapticsService.light();
              void startCamera();
            }}
            className="min-h-[46px] rounded-2xl bg-[#0F766E] text-[#F8FAFC] text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition-all"
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            <span>فتح كاميرا الشبح</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileFallback}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[46px] rounded-2xl bg-white/[0.05] border border-white/[0.08] text-[#CBD5E1] text-xs font-medium flex items-center justify-center gap-1.5 active:scale-95 transition-all"
          >
            <Upload className="h-4 w-4 text-[#2DD4BF]" aria-hidden="true" />
            <span>رفع صورة محلية</span>
          </button>
        </div>
      )}

      {cameraError && <p className="text-xs text-[#E5B869] leading-relaxed">{cameraError}</p>}

      {/* Privacy Toggle */}
      <div className="flex items-center justify-between text-xs pt-1">
        <span className="text-[#94A3B8] flex items-center gap-1.5">
          <Lock className="h-3.5 w-3.5 text-[#2DD4BF]" aria-hidden="true" />
          <span>إخفاء المعاينة افتراضياً للخصوصية</span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={hideByDefault}
          onClick={() => {
            hapticsService.selection();
            onToggleHideByDefault();
          }}
          className={`relative h-6 w-11 rounded-full transition-colors ${
            hideByDefault ? 'bg-[#0F766E]' : 'bg-white/15'
          }`}
        >
          <span
            className={`block h-4 w-4 rounded-full bg-white mt-1 transition-transform ${
              hideByDefault ? '-translate-x-6' : '-translate-x-1'
            }`}
          />
        </button>
      </div>

      {/* Before / After Interactive Slider Comparator */}
      {baselinePhoto && latestPhoto && (
        <div className="space-y-2.5 pt-2 border-t border-white/[0.06]">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#CBD5E1]">مقارنة قبل وبعد</span>
            <span className="text-[11px] text-[#94A3B8] tabular-nums">{comparePercent}%</span>
          </div>

          <div className="relative rounded-2xl overflow-hidden bg-[#0B0F14] border border-white/[0.08] aspect-[4/3]">
            {/* Latest Image (Right / Underlying) */}
            <img
              src={latestPhoto.dataUrl}
              alt="أحدث صورة متابعة"
              className={`w-full h-full object-cover transition-all duration-300 ${
                revealed ? 'blur-0' : 'blur-xl scale-105'
              }`}
            />

            {/* Baseline Image Clipped by Slider */}
            <div
              style={{ clipPath: `inset(0 ${100 - comparePercent}% 0 0)` }}
              className="absolute inset-0"
            >
              <img
                src={baselinePhoto.dataUrl}
                alt="صورة الأساس"
                className={`w-full h-full object-cover transition-all duration-300 ${
                  revealed ? 'blur-0' : 'blur-xl scale-105'
                }`}
              />
            </div>

            {!revealed && (
              <button
                type="button"
                onClick={() => setRevealed(true)}
                className="absolute inset-0 flex flex-col items-center justify-center bg-[#0B0F14]/55 text-xs font-medium text-[#F8FAFC] gap-1.5"
              >
                <Eye className="h-5 w-5 text-[#2DD4BF]" />
                <span>اضغط لإظهار المقارنة</span>
              </button>
            )}

            <span className="absolute top-2 right-2 rounded-md bg-[#0B0F14]/75 px-2 py-0.5 text-[10px] text-[#94A3B8]">
              الأساس
            </span>
            <span className="absolute top-2 left-2 rounded-md bg-[#0B0F14]/75 px-2 py-0.5 text-[10px] text-[#2DD4BF]">
              الأحدث
            </span>
          </div>

          <input
            type="range"
            min={0}
            max={100}
            value={comparePercent}
            onChange={(e) => setComparePercent(Number(e.target.value))}
            aria-label="مؤشر مقارنة قبل وبعد"
            className="mizan-slider w-full"
          />
        </div>
      )}

      {/* Local Gallery Strip (Blurred by Default when hidden) */}
      {categoryPhotos.length > 0 && (
        <div className="pt-2 border-t border-white/[0.06] space-y-2">
          <p className="text-[11px] text-[#64748B]">
            صور {CATEGORY_LABELS[category]} المحفوظة ({categoryPhotos.length})
          </p>
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {categoryPhotos.map((photo) => (
              <div
                key={photo.id}
                className="relative h-20 w-16 shrink-0 rounded-xl overflow-hidden border border-white/[0.08] bg-[#0B0F14]"
              >
                <img
                  src={photo.dataUrl}
                  alt={CATEGORY_LABELS[photo.category]}
                  className={`h-full w-full object-cover transition-all ${
                    revealed ? 'blur-0' : 'blur-md scale-110'
                  }`}
                />
                {photo.isBaseline && (
                  <span className="absolute bottom-1 right-1 rounded bg-[#0B0F14]/80 px-1 text-[9px] text-[#E5B869]">
                    أساس
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onDeletePhoto(photo.id)}
                  aria-label="حذف الصورة"
                  className="absolute top-1 left-1 h-5 w-5 rounded-full bg-[#0B0F14]/80 text-[#CBD5E1] flex items-center justify-center"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
