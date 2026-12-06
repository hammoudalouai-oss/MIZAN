import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CloudSun,
  Droplets,
  Layers,
  Moon,
  Plus,
  RefreshCw,
  Shirt,
  Sparkles,
  Sun,
  Wind,
} from 'lucide-react';
import {
  CLOTHING_CATEGORY_LABELS,
  FORMALITY_LABELS,
  OCCASION_LABELS,
  SCENT_VIBE_LABELS,
  SEASON_LABELS,
  calculateCostPerWear,
  detectWardrobeGaps,
  recommendOutfitAndScent,
} from '../../engine/wardrobeEngine';
import { hapticsService } from '../../services/hapticsService';
import type {
  ClothingCategory,
  ClothingFormality,
  ScentVibe,
  SeasonTag,
  WardrobeOccasion,
  WardrobeState,
} from '../../types/mizan';

interface WardrobeStudioViewProps {
  wardrobe: WardrobeState;
  onRefreshWeather: () => Promise<void> | void;
  onSelectOccasion: (occasion: WardrobeOccasion) => void;
  onAcceptOutfit: (clothingIds: string[], scentId: string | null) => void;
  onToggleItemLaundry: (itemId: string) => void;
  onWashAllLaundry: () => void;
  onAddClothingItem: (item: {
    name: string;
    category: ClothingCategory;
    color: string;
    formality: ClothingFormality;
    season: SeasonTag;
    price: number;
    photoDataUrl?: string;
  }) => void;
  onAddScentItem: (name: string, vibe: ScentVibe) => void;
}

const OCCASION_KEYS: WardrobeOccasion[] = [
  'study_work',
  'outing',
  'workout',
  'mosque_friday',
];

const CATEGORY_KEYS: ClothingCategory[] = [
  'top',
  'outerwear',
  'bottom',
  'shoes',
  'accessory',
];

const FORMALITY_KEYS: ClothingFormality[] = [
  'casual',
  'formal_study',
  'sport',
  'mosque',
];

const SEASON_KEYS: SeasonTag[] = ['all_season', 'summer', 'winter'];

const SCENT_VIBE_KEYS: ScentVibe[] = [
  'fresh_day',
  'warm_oud',
  'evening_occasion',
  'versatile',
];

async function compressWardrobePhoto(file: File): Promise<string | undefined> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 480;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(undefined);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = () => resolve(undefined);
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      } else {
        resolve(undefined);
      }
    };
    reader.onerror = () => resolve(undefined);
    reader.readAsDataURL(file);
  });
}

export const WardrobeStudioView: React.FC<WardrobeStudioViewProps> = ({
  wardrobe,
  onRefreshWeather,
  onSelectOccasion,
  onAcceptOutfit,
  onToggleItemLaundry,
  onWashAllLaundry,
  onAddClothingItem,
  onAddScentItem,
}) => {
  const [refreshingWeather, setRefreshingWeather] = useState(false);
  const [inventoryTab, setInventoryTab] = useState<'clothes' | 'scents'>('clothes');
  const [showAddClothing, setShowAddClothing] = useState(false);
  const [showAddScent, setShowAddScent] = useState(false);

  // Add Clothing form state
  const [clothName, setClothName] = useState('');
  const [clothCategory, setClothCategory] = useState<ClothingCategory>('top');
  const [clothColor, setClothColor] = useState('');
  const [clothFormality, setClothFormality] = useState<ClothingFormality>('casual');
  const [clothSeason, setClothSeason] = useState<SeasonTag>('all_season');
  const [clothPrice, setClothPrice] = useState('150');
  const [clothPhoto, setClothPhoto] = useState<string | undefined>(undefined);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Add Scent form state
  const [scentName, setScentName] = useState('');
  const [scentVibe, setScentVibe] = useState<ScentVibe>('fresh_day');

  const recommendation = useMemo(
    () =>
      recommendOutfitAndScent(
        wardrobe.items,
        wardrobe.scents,
        wardrobe.weather,
        wardrobe.selectedOccasion
      ),
    [wardrobe.items, wardrobe.scents, wardrobe.weather, wardrobe.selectedOccasion]
  );

  const gaps = useMemo(
    () => detectWardrobeGaps(wardrobe.items, wardrobe.scents),
    [wardrobe.items, wardrobe.scents]
  );

  const laundryCount = useMemo(
    () => wardrobe.items.filter((i) => i.inLaundry).length,
    [wardrobe.items]
  );

  const handleWeatherRefresh = async () => {
    setRefreshingWeather(true);
    hapticsService.selection();
    try {
      await onRefreshWeather();
    } finally {
      setRefreshingWeather(false);
    }
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressWardrobePhoto(file);
    if (compressed) {
      setClothPhoto(compressed);
    }
  };

  const handleSubmitClothing = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clothName.trim()) return;
    hapticsService.success();
    onAddClothingItem({
      name: clothName.trim(),
      category: clothCategory,
      color: clothColor.trim() || 'محايد',
      formality: clothFormality,
      season: clothSeason,
      price: Math.max(0, Number(clothPrice) || 0),
      photoDataUrl: clothPhoto,
    });
    setClothName('');
    setClothColor('');
    setClothPrice('150');
    setClothPhoto(undefined);
    setShowAddClothing(false);
  };

  const handleSubmitScent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scentName.trim()) return;
    hapticsService.success();
    onAddScentItem(scentName.trim(), scentVibe);
    setScentName('');
    setShowAddScent(false);
  };

  return (
    <div className="space-y-5 pb-4">
      {/* Live Weather + Source Header */}
      <section className="mizan-card rounded-3xl p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#2DD4BF]/12 border border-[#2DD4BF]/30 text-[#2DD4BF]">
            {wardrobe.weather.isDay ? (
              <Sun className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Moon className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-lg font-semibold text-[#F8FAFC] tabular-nums">
                {wardrobe.weather.tempC}°C
              </span>
              <span className="text-xs font-medium text-[#CBD5E1] truncate">
                {wardrobe.weather.conditionLabel}
              </span>
            </div>
            <p className="text-[11px] text-[#8191A6] mt-0.5 truncate">
              {wardrobe.weather.source === 'open_meteo'
                ? 'طقس مباشر · Open-Meteo'
                : 'وضع محلي · يعمل بدون اتصال'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleWeatherRefresh}
          disabled={refreshingWeather}
          className="min-h-[40px] px-3 rounded-xl bg-white/[0.04] border border-white/[0.08] text-xs font-medium text-[#2DD4BF] flex items-center gap-1.5 shrink-0 active:scale-95 transition-all whitespace-nowrap"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${refreshingWeather ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>تحديث</span>
        </button>
      </section>

      {/* Occasion Selector + Weather-Aware Outfit & Scent Recommendation */}
      <section className="mizan-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CloudSun className="h-4.5 w-4.5 text-[#E5B869]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#F8FAFC]">منسّق الإطلالة والعطر</h2>
          </div>
          {laundryCount > 0 && (
            <button
              type="button"
              onClick={() => {
                hapticsService.light();
                onWashAllLaundry();
              }}
              className="min-h-[34px] px-2.5 rounded-lg bg-[#2DD4BF]/12 border border-[#2DD4BF]/30 text-[11px] font-medium text-[#2DD4BF] flex items-center gap-1 active:scale-95 transition-all whitespace-nowrap"
            >
              <Droplets className="h-3 w-3" aria-hidden="true" />
              <span>غسل الكل ({laundryCount})</span>
            </button>
          )}
        </div>

        {/* Occasion Pills */}
        <div className="grid grid-cols-2 gap-2">
          {OCCASION_KEYS.map((occ) => {
            const active = wardrobe.selectedOccasion === occ;
            return (
              <button
                key={occ}
                type="button"
                onClick={() => {
                  hapticsService.selection();
                  onSelectOccasion(occ);
                }}
                className={`min-h-[40px] rounded-xl px-2.5 text-xs font-medium transition-all whitespace-nowrap ${
                  active
                    ? 'bg-[#2DD4BF]/15 border border-[#2DD4BF]/50 text-[#F8FAFC]'
                    : 'bg-white/[0.03] border border-white/[0.06] text-[#94A3B8] hover:text-[#CBD5E1]'
                }`}
              >
                {OCCASION_LABELS[occ]}
              </button>
            );
          })}
        </div>

        {/* Recommended Outfit Pieces */}
        {recommendation.items.length > 0 || recommendation.scent ? (
          <div className="space-y-3 pt-1">
            <div className="space-y-2">
              {recommendation.items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-[#0B0F14]/70 border border-white/[0.06] p-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {item.photoDataUrl ? (
                      <img
                        src={item.photoDataUrl}
                        alt={item.name}
                        className="h-10 w-10 rounded-xl object-cover border border-white/10 shrink-0"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.04] border border-white/[0.06] text-[#2DD4BF]">
                        <Shirt className="h-4.5 w-4.5" aria-hidden="true" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#F8FAFC] truncate">{item.name}</p>
                      <p className="text-[11px] text-[#94A3B8] truncate">
                        {CLOTHING_CATEGORY_LABELS[item.category]} · {item.color}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] text-[#8191A6] shrink-0">
                    {FORMALITY_LABELS[item.formality]}
                  </span>
                </div>
              ))}

              {recommendation.scent && (
                <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#E5B869]/[0.07] border border-[#E5B869]/25 p-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E5B869]/15 text-[#E5B869]">
                      <Wind className="h-4.5 w-4.5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#F8FAFC] truncate">
                        {recommendation.scent.name}
                      </p>
                      <p className="text-[11px] text-[#E5B869]/90 truncate">
                        العطر المقترح · {SCENT_VIBE_LABELS[recommendation.scent.vibe]}
                      </p>
                    </div>
                  </div>
                  <Sparkles className="h-4 w-4 text-[#E5B869] shrink-0" aria-hidden="true" />
                </div>
              )}
            </div>

            <p className="text-xs leading-relaxed text-[#CBD5E1] bg-white/[0.025] rounded-2xl p-3 border border-white/[0.05]">
              {recommendation.reason}
              {wardrobe.weather.tempC <= 18
                ? ' · نصيحة الطقس: اعتمد تنسيق الطبقات (قميص خفيف + سترة) مع ألوان محايدة متناغمة.'
                : ' · نصيحة الأناقة: حافظ على قاعدة 3 ألوان كحد أقصى وتجنب تكرار طقم الأمس.'}
            </p>

            {/* Barber & Grooming Cadence Summary */}
            <div className="rounded-2xl bg-[#0B0F14]/65 border border-white/[0.06] p-3 text-[11px] text-[#94A3B8] flex flex-wrap items-center justify-between gap-2">
              <span>
                الحلاقة:{' '}
                <strong className="text-[#CBD5E1]">
                  {wardrobe.lastHaircutAt
                    ? `منذ ${Math.max(0, Math.floor((Date.now() - new Date(wardrobe.lastHaircutAt).getTime()) / 86400_000))} يوم`
                    : 'كل 21 يوم'}
                </strong>
              </span>
              <span>
                اللحية:{' '}
                <strong className="text-[#CBD5E1]">
                  {wardrobe.lastBeardTrimAt
                    ? `منذ ${Math.max(0, Math.floor((Date.now() - new Date(wardrobe.lastBeardTrimAt).getTime()) / 86400_000))} يوم`
                    : 'كل 5 أيام'}
                </strong>
              </span>
              <span className="text-[#2DD4BF]">حدّثها بالأمر الذكي في «اليوم»</span>
            </div>

            <button
              type="button"
              onClick={() => {
                hapticsService.success();
                onAcceptOutfit(
                  recommendation.items.map((i) => i.id),
                  recommendation.scent?.id ?? null
                );
              }}
              className="w-full min-h-[48px] rounded-2xl bg-[#2DD4BF] text-[#0B0F14] text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.985] transition-all"
            >
              <Check className="h-4 w-4 stroke-[2.6]" aria-hidden="true" />
              <span>اعتماد الطقم اليوم (+10 نقاط)</span>
            </button>
          </div>
        ) : (
          <div className="rounded-2xl bg-[#0B0F14]/60 border border-white/[0.06] p-4 text-center space-y-3">
            <p className="text-xs leading-relaxed text-[#94A3B8]">{recommendation.reason}</p>
            {laundryCount > 0 ? (
              <button
                type="button"
                onClick={() => {
                  hapticsService.success();
                  onWashAllLaundry();
                }}
                className="min-h-[44px] px-4 rounded-xl bg-[#2DD4BF]/15 border border-[#2DD4BF]/40 text-xs font-semibold text-[#2DD4BF]"
              >
                إخراج جميع القطع من الغسيل ({laundryCount})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  hapticsService.selection();
                  setInventoryTab('clothes');
                  setShowAddClothing(true);
                }}
                className="min-h-[44px] px-4 rounded-xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-semibold"
              >
                أضف أول قطعة ملابس
              </button>
            )}
          </div>
        )}
      </section>

      {/* Gap Detector */}
      {gaps.length > 0 && (
        <section className="mizan-card rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#2DD4BF]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[#F8FAFC]">رادار توازن الخزانة</h3>
          </div>
          <div className="space-y-2">
            {gaps.map((gap) => (
              <div
                key={gap.id}
                className={`rounded-2xl p-3 border ${
                  gap.tone === 'gold'
                    ? 'bg-[#E5B869]/[0.06] border-[#E5B869]/25'
                    : gap.tone === 'teal'
                      ? 'bg-[#2DD4BF]/[0.06] border-[#2DD4BF]/25'
                      : 'bg-white/[0.025] border-white/[0.06]'
                }`}
              >
                <p className="text-xs font-semibold text-[#F8FAFC]">{gap.title}</p>
                <p className="text-[11px] text-[#94A3B8] mt-1 leading-relaxed">
                  {gap.description}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Inventory & Add Forms */}
      <section className="mizan-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#0B0F14] border border-white/[0.06]">
            <button
              type="button"
              onClick={() => {
                hapticsService.selection();
                setInventoryTab('clothes');
              }}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
                inventoryTab === 'clothes'
                  ? 'bg-[#131A22] text-[#2DD4BF]'
                  : 'text-[#94A3B8]'
              }`}
            >
              الملابس ({wardrobe.items.length})
            </button>
            <button
              type="button"
              onClick={() => {
                hapticsService.selection();
                setInventoryTab('scents');
              }}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
                inventoryTab === 'scents'
                  ? 'bg-[#131A22] text-[#E5B869]'
                  : 'text-[#94A3B8]'
              }`}
            >
              العطور ({wardrobe.scents.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              hapticsService.selection();
              if (inventoryTab === 'clothes') {
                setShowAddClothing((v) => !v);
              } else {
                setShowAddScent((v) => !v);
              }
            }}
            className="min-h-[38px] px-3 rounded-xl bg-[#2DD4BF]/15 border border-[#2DD4BF]/35 text-xs font-semibold text-[#2DD4BF] flex items-center gap-1 whitespace-nowrap active:scale-95 transition-all"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{inventoryTab === 'clothes' ? 'إضافة قطعة' : 'إضافة عطر'}</span>
          </button>
        </div>

        {/* Add Clothing Form */}
        {inventoryTab === 'clothes' && showAddClothing && (
          <form
            onSubmit={handleSubmitClothing}
            className="rounded-2xl bg-[#0B0F14]/80 border border-white/[0.08] p-4 space-y-3"
          >
            <p className="text-xs font-semibold text-[#F8FAFC]">قطعة ملابس جديدة</p>

            <input
              type="text"
              value={clothName}
              onChange={(e) => setClothName(e.target.value)}
              placeholder="الاسم (مثال: قميص كتان أبيض)"
              required
              className="w-full min-h-[44px] rounded-xl bg-[#131A22] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] placeholder:text-[#8191A6] focus:outline-none focus:border-[#2DD4BF]/60"
            />

            <div className="grid grid-cols-2 gap-2">
              <select
                value={clothCategory}
                onChange={(e) => setClothCategory(e.target.value as ClothingCategory)}
                className="min-h-[44px] rounded-xl bg-[#131A22] border border-white/[0.08] px-2.5 text-xs text-[#F8FAFC] focus:outline-none"
              >
                {CATEGORY_KEYS.map((cat) => (
                  <option key={cat} value={cat}>
                    {CLOTHING_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={clothColor}
                onChange={(e) => setClothColor(e.target.value)}
                placeholder="اللون (كحلي، أبيض...)"
                className="min-h-[44px] rounded-xl bg-[#131A22] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] placeholder:text-[#8191A6] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={clothFormality}
                onChange={(e) => setClothFormality(e.target.value as ClothingFormality)}
                className="min-h-[44px] rounded-xl bg-[#131A22] border border-white/[0.08] px-2.5 text-xs text-[#F8FAFC] focus:outline-none"
              >
                {FORMALITY_KEYS.map((fm) => (
                  <option key={fm} value={fm}>
                    {FORMALITY_LABELS[fm]}
                  </option>
                ))}
              </select>

              <select
                value={clothSeason}
                onChange={(e) => setClothSeason(e.target.value as SeasonTag)}
                className="min-h-[44px] rounded-xl bg-[#131A22] border border-white/[0.08] px-2.5 text-xs text-[#F8FAFC] focus:outline-none"
              >
                {SEASON_KEYS.map((sn) => (
                  <option key={sn} value={sn}>
                    {SEASON_LABELS[sn]}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2 items-center">
              <input
                type="number"
                min={0}
                value={clothPrice}
                onChange={(e) => setClothPrice(e.target.value)}
                placeholder="سعر الشراء (ر.س)"
                className="min-h-[44px] rounded-xl bg-[#131A22] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] tabular-nums focus:outline-none"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] rounded-xl bg-white/[0.04] border border-white/[0.08] px-3 text-xs text-[#CBD5E1] flex items-center justify-center gap-1.5"
              >
                <Camera className="h-3.5 w-3.5 text-[#2DD4BF]" aria-hidden="true" />
                <span>{clothPhoto ? 'تم إرفاق صورة' : 'صورة محلية (اختياري)'}</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoSelect}
                className="hidden"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-xl bg-[#2DD4BF] text-[#0B0F14] text-xs font-semibold"
              >
                حفظ في الخزانة
              </button>
              <button
                type="button"
                onClick={() => setShowAddClothing(false)}
                className="min-h-[44px] px-4 rounded-xl bg-white/[0.05] text-xs text-[#94A3B8]"
              >
                إلغاء
              </button>
            </div>
          </form>
        )}

        {/* Add Scent Form */}
        {inventoryTab === 'scents' && showAddScent && (
          <form
            onSubmit={handleSubmitScent}
            className="rounded-2xl bg-[#0B0F14]/80 border border-white/[0.08] p-4 space-y-3"
          >
            <p className="text-xs font-semibold text-[#F8FAFC]">عطر جديد</p>

            <input
              type="text"
              value={scentName}
              onChange={(e) => setScentName(e.target.value)}
              placeholder="اسم العطر"
              required
              className="w-full min-h-[44px] rounded-xl bg-[#131A22] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] placeholder:text-[#8191A6] focus:outline-none focus:border-[#E5B869]/60"
            />

            <select
              value={scentVibe}
              onChange={(e) => setScentVibe(e.target.value as ScentVibe)}
              className="w-full min-h-[44px] rounded-xl bg-[#131A22] border border-white/[0.08] px-3 text-xs text-[#F8FAFC] focus:outline-none"
            >
              {SCENT_VIBE_KEYS.map((vb) => (
                <option key={vb} value={vb}>
                  {SCENT_VIBE_LABELS[vb]}
                </option>
              ))}
            </select>

            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-xl bg-[#E5B869] text-[#0B0F14] text-xs font-semibold"
              >
                حفظ العطر
              </button>
              <button
                type="button"
                onClick={() => setShowAddScent(false)}
                className="min-h-[44px] px-4 rounded-xl bg-white/[0.05] text-xs text-[#94A3B8]"
              >
                إلغاء
              </button>
            </div>
          </form>
        )}

        {/* Clothing List */}
        {inventoryTab === 'clothes' && (
          <div className="space-y-2.5">
            {wardrobe.items.length === 0 ? (
              <p className="text-xs text-[#8191A6] text-center py-4">
                لا توجد قطع مضافة بعد — أضف قطعتك الأولى أو جرّب البيانات التجريبية من الإعدادات.
              </p>
            ) : (
              wardrobe.items.map((item) => {
                const cpw = calculateCostPerWear(item.price, item.wearCount);
                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl p-3 border transition-all flex items-center justify-between gap-3 ${
                      item.inLaundry
                        ? 'bg-[#0B0F14]/50 border-white/[0.04] opacity-70'
                        : 'bg-white/[0.025] border-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {item.photoDataUrl ? (
                        <img
                          src={item.photoDataUrl}
                          alt={item.name}
                          className="h-11 w-11 rounded-xl object-cover border border-white/10 shrink-0"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/[0.04] text-[#94A3B8]">
                          <Shirt className="h-4.5 w-4.5" aria-hidden="true" />
                        </div>
                      )}

                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#F8FAFC] truncate">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-[#94A3B8] mt-0.5 truncate tabular-nums">
                          {item.color} · {SEASON_LABELS[item.season]} · لبس {item.wearCount}×
                        </p>
                        <p className="text-[11px] text-[#E5B869] mt-0.5 tabular-nums">
                          {cpw !== null ? `تكلفة اللبس: ${cpw} ر.س` : 'سعر غير مسجل'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        hapticsService.selection();
                        onToggleItemLaundry(item.id);
                      }}
                      className={`min-h-[36px] px-2.5 rounded-xl text-[11px] font-medium shrink-0 whitespace-nowrap border transition-all ${
                        item.inLaundry
                          ? 'bg-[#64748B]/20 border-[#64748B]/40 text-[#CBD5E1]'
                          : 'bg-[#2DD4BF]/12 border-[#2DD4BF]/30 text-[#2DD4BF]'
                      }`}
                    >
                      {item.inLaundry ? 'في الغسيل' : 'نظيف'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Scent List */}
        {inventoryTab === 'scents' && (
          <div className="space-y-2.5">
            {wardrobe.scents.length === 0 ? (
              <p className="text-xs text-[#8191A6] text-center py-4">
                لا توجد عطور مضافة بعد — أضف عطراً لترشيحه تلقائياً مع الطقس والمناسبة.
              </p>
            ) : (
              wardrobe.scents.map((scent) => (
                <div
                  key={scent.id}
                  className="rounded-2xl p-3 bg-white/[0.025] border border-white/[0.06] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E5B869]/12 text-[#E5B869]">
                      <Wind className="h-4.5 w-4.5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#F8FAFC] truncate">
                        {scent.name}
                      </p>
                      <p className="text-[11px] text-[#94A3B8] truncate">
                        {SCENT_VIBE_LABELS[scent.vibe]}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] text-[#8191A6] tabular-nums shrink-0">
                    {scent.wearCount} استخدام
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </section>
    </div>
  );
};
