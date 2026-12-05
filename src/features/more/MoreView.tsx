import React, { useEffect } from 'react';
import {
  BookOpen,
  Car,
  ChevronLeft,
  ChevronRight,
  HeartPulse,
  MapPin,
  Shirt,
  SlidersHorizontal,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { buildSpacedReviewQueue } from '../../engine/quranEngine';
import { applySeasonCalibration } from '../../engine/seasonEngine';
import { hapticsService } from '../../services/hapticsService';
import type {
  BodySeasonFocus,
  ClothingCategory,
  ClothingFormality,
  DashboardTab,
  EnabledModules,
  GhostPhotoCategory,
  HealthContextFlag,
  HealthSymptomId,
  LifeDomain,
  MizanState,
  PrayerLocation,
  QuranEaseRating,
  QuranTrackMode,
  ScentVibe,
  SeasonId,
  SeasonTag,
  ServiceTaskKey,
  UserMode,
  VehicleType,
  WardrobeOccasion,
  WishlistTier,
} from '../../types/mizan';
import { AiStudioView } from '../ai_studio/AiStudioView';
import { SettingsView } from '../dashboard/SettingsView';
import { SmartGarageView } from '../garage/SmartGarageView';
import { HealthRecoveryView } from '../health_recovery/HealthRecoveryView';
import { MizanMapsView } from '../maps/MizanMapsView';
import { QuranHifzView } from '../quran_hifz/QuranHifzView';
import { LifeToolsHub } from '../tools/LifeToolsHub';
import { WardrobeStudioView } from '../wardrobe/WardrobeStudioView';

export type MoreSegmentId =
  | 'hub'
  | 'health'
  | 'quran'
  | 'tools'
  | 'ai'
  | 'maps'
  | 'wardrobe'
  | 'garage'
  | 'settings';

interface MoreViewProps {
  state: MizanState;
  activeSegment: MoreSegmentId;
  onChangeSegment: (segment: MoreSegmentId) => void;
  // Health Lab Props
  onToggleHidePhotos: () => void;
  onSaveGhostPhoto: (category: GhostPhotoCategory, dataUrl: string) => void;
  onDeleteGhostPhoto: (photoId: string) => void;
  onToggleContextFlag: (flag: HealthContextFlag) => void;
  onLogSymptom: (symptom: HealthSymptomId) => void;
  onCompleteHabit: (habitId: string) => void;
  onSkipHabit: (habitId: string) => void;
  // V4 Quran & Hifz Props
  onChangeTrackMode: (track: QuranTrackMode) => void;
  onChangeDailyTarget: (pages: number) => void;
  onLogQuranPages: (pagesDelta: number) => void;
  onAddMemorizedUnit: (surahId: number, surahName: string, ayahRange: string) => void;
  onReviewMemorizedUnit: (unitId: string, ease: QuranEaseRating) => void;
  onFetchQuranClip: (surahId: number) => Promise<void> | void;
  onCompleteRecitationListening: (surahName: string) => void;
  // V3 Wardrobe Plug-in Props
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
  // V3 Smart Garage Plug-in Props
  onUpdateVehicleProfile: (type: VehicleType, name: string) => void;
  onUpdateOdometer: (odometerKm: number) => void;
  onLogGarageExpense: (kind: 'fuel' | 'maintenance', amount: number, note: string) => void;
  onCompleteVehicleService: (taskKey: ServiceTaskKey) => void;
  onAddMaintenanceToTier1: (label: string, estimatedCost: number) => void;
  onAddWishlistItem: (name: string, price: number, tier: WishlistTier) => void;
  // Settings + V4 Seasons & Diagnosis + Test Lab Props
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
  // Firebase Auth & Cloud Sync Props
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

const SEGMENT_TITLES: Record<Exclude<MoreSegmentId, 'hub'>, string> = {
  health: 'الصحة والتعافي',
  quran: 'القرآن والحفظ',
  tools: 'مركز الأدوات (20 أداة)',
  ai: 'استوديو الذكاء',
  maps: 'الخريطة والقبلة',
  wardrobe: 'الخزانة الذكية',
  garage: 'الكراج الذكي',
  settings: 'الإعدادات والبيانات',
};

export const MoreView: React.FC<MoreViewProps> = (props) => {
  const { enabledModules } = props.state;

  // Auto-fallback if active plug-in segment gets toggled OFF
  useEffect(() => {
    if (
      (props.activeSegment === 'wardrobe' && !enabledModules.wardrobe) ||
      (props.activeSegment === 'garage' && !enabledModules.garage)
    ) {
      props.onChangeSegment('hub');
    }
  }, [props.activeSegment, enabledModules.wardrobe, enabledModules.garage, props]);

  const todayKey = new Date().toISOString().slice(0, 10);
  const quranPagesToday =
    props.state.quran.lastReadDateKey === todayKey
      ? props.state.quran.pagesReadToday
      : 0;
  const quranDueCount = buildSpacedReviewQueue(props.state.quran.memorizedUnits)
    .dueNow.length;
  const habitsDoneCount = props.state.health.habits.filter(
    (h) => h.lastCompletedDate === todayKey
  ).length;
  const seasonLabel = applySeasonCalibration(props.state).shortLabel;

  const groups: Array<{
    title: string;
    items: Array<{
      id: Exclude<MoreSegmentId, 'hub'>;
      title: string;
      subtitle: string;
      icon: React.ComponentType<{ className?: string }>;
      iconBg: string;
    }>;
  }> = [
    {
      title: 'الروح والعافية',
      items: [
        {
          id: 'quran',
          title: 'القرآن والحفظ',
          subtitle: `اليوم ${quranPagesToday}/${props.state.quran.dailyPagesTarget} ص · ${quranDueCount} للمراجعة`,
          icon: BookOpen,
          iconBg: 'bg-[#2DD4BF]/12 text-[#2DD4BF]',
        },
        {
          id: 'health',
          title: 'الصحة والتعافي',
          subtitle: `${habitsDoneCount}/${props.state.health.habits.length} عادات اليوم · التعافي والنوم`,
          icon: HeartPulse,
          iconBg: 'bg-[#2DD4BF]/12 text-[#2DD4BF]',
        },
        {
          id: 'tools',
          title: 'الأدوات اليومية',
          subtitle: '20 أداة عملية دون إنترنت',
          icon: Wrench,
          iconBg: 'bg-[#E5B869]/12 text-[#E5B869]',
        },
      ],
    },
    {
      title: 'الذكاء والمساحة',
      items: [
        {
          id: 'ai',
          title: 'استوديو الذكاء',
          subtitle: 'مساعد وتوجيه مخصص بالذكاء الاصطناعي',
          icon: Sparkles,
          iconBg: 'bg-[#2DD4BF]/12 text-[#2DD4BF]',
        },
        {
          id: 'maps',
          title: 'الخريطة والقبلة',
          subtitle: `${props.state.spirit.location.label} · مساجد وقبلة`,
          icon: MapPin,
          iconBg: 'bg-[#E5B869]/12 text-[#E5B869]',
        },
        ...(enabledModules.wardrobe
          ? [
              {
                id: 'wardrobe' as Exclude<MoreSegmentId, 'hub'>,
                title: 'الخزانة الذكية',
                subtitle: `${props.state.wardrobe.items.length} قطعة · اقتراح إطلالة اليوم`,
                icon: Shirt,
                iconBg: 'bg-[#2DD4BF]/12 text-[#2DD4BF]',
              },
            ]
          : []),
        ...(enabledModules.garage
          ? [
              {
                id: 'garage' as Exclude<MoreSegmentId, 'hub'>,
                title: 'الكراج الذكي',
                subtitle: `${props.state.garage.vehicle.name} · متابعة الصيانة`,
                icon: Car,
                iconBg: 'bg-[#E5B869]/12 text-[#E5B869]',
              },
            ]
          : []),
      ],
    },
    {
      title: 'النظام والبيانات',
      items: [
        {
          id: 'settings',
          title: 'الإعدادات والنسخ الاحتياطي',
          subtitle: `${seasonLabel} · السحابة · تصدير JSON`,
          icon: SlidersHorizontal,
          iconBg: 'bg-[#E5B869]/12 text-[#E5B869]',
        },
      ],
    },
  ];

  if (props.activeSegment === 'hub') {
    return (
      <div className="space-y-6 pb-6" data-testid="more-launcher-hub">
        <header className="pt-1">
          <h1 className="text-xl font-semibold tracking-tight text-[#F8FAFC]">المزيد</h1>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            أدواتك ووحداتك مصنّفة بهدوء حسب الغرض
          </p>
        </header>

        <div className="space-y-5">
          {groups.map((group) => (
            <section key={group.title} className="space-y-2">
              <h2 className="text-xs font-medium text-[#94A3B8] px-1">{group.title}</h2>
              <div className="mizan-card rounded-3xl divide-y divide-white/[0.06] overflow-hidden">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`more-hub-item-${item.id}`}
                      onClick={() => {
                        hapticsService.selection();
                        props.onChangeSegment(item.id);
                      }}
                      className="w-full min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 text-right hover:bg-white/[0.025] active:bg-white/[0.04] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`liquid-glass-btn h-10 w-10 shrink-0 rounded-2xl flex items-center justify-center ${item.iconBg}`}
                        >
                          <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <span className="block text-sm font-medium text-[#F8FAFC] truncate">
                            {item.title}
                          </span>
                          <span className="block text-[11px] text-[#94A3B8] truncate tabular-nums mt-0.5">
                            {item.subtitle}
                          </span>
                        </div>
                      </div>
                      <ChevronLeft
                        className="h-4 w-4 text-[#64748B] shrink-0"
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    );
  }

  const activeTitle = SEGMENT_TITLES[props.activeSegment];

  return (
    <div className="space-y-4 pb-6">
      {/* Compact Sticky Drill-Down Liquid Glass Back Bar (<= 52px) */}
      <header className="sticky top-0 z-30 -mx-5 px-4 h-[52px] liquid-glass-header flex items-center justify-between gap-2">
        <button
          type="button"
          data-testid="more-back-to-hub"
          onClick={() => {
            hapticsService.selection();
            props.onChangeSegment('hub');
          }}
          className="min-h-[44px] px-2.5 rounded-xl text-xs font-semibold text-[#2DD4BF] hover:bg-white/[0.04] flex items-center gap-1 shrink-0 whitespace-nowrap"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
          <span>العودة للمزيد</span>
        </button>

        <h1 className="text-sm font-semibold text-[#F8FAFC] truncate">{activeTitle}</h1>

        <span className="w-[72px] shrink-0" aria-hidden="true" />
      </header>

      {props.activeSegment === 'health' && (
        <HealthRecoveryView
          health={props.state.health}
          lifeEvents={props.state.lifeEvents}
          sleepLogs={props.state.body.sleepLogs}
          onToggleHidePhotos={props.onToggleHidePhotos}
          onSaveGhostPhoto={props.onSaveGhostPhoto}
          onDeleteGhostPhoto={props.onDeleteGhostPhoto}
          onToggleContextFlag={props.onToggleContextFlag}
          onLogSymptom={props.onLogSymptom}
          onCompleteHabit={props.onCompleteHabit}
          onSkipHabit={props.onSkipHabit}
        />
      )}

      {props.activeSegment === 'quran' && (
        <QuranHifzView
          quran={props.state.quran}
          mode={props.state.profile?.mode ?? 'balanced'}
          activeSeason={props.state.season.activeSeason}
          onChangeTrackMode={props.onChangeTrackMode}
          onChangeDailyTarget={props.onChangeDailyTarget}
          onLogQuranPages={props.onLogQuranPages}
          onAddMemorizedUnit={props.onAddMemorizedUnit}
          onReviewMemorizedUnit={props.onReviewMemorizedUnit}
          onFetchQuranClip={props.onFetchQuranClip}
          onCompleteRecitationListening={props.onCompleteRecitationListening}
        />
      )}

      {props.activeSegment === 'tools' && (
        <LifeToolsHub
          state={props.state}
          onLogToolEvent={props.onLogToolEvent}
          onImportBackupState={props.onImportBackupState}
          onNavigateTab={props.onNavigateTab}
        />
      )}

      {props.activeSegment === 'ai' && (
        <AiStudioView state={props.state} authUid={props.authUid} />
      )}

      {props.activeSegment === 'maps' && (
        <MizanMapsView
          location={props.state.spirit.location}
          onSelectLocation={props.onSelectCity}
        />
      )}

      {props.activeSegment === 'wardrobe' && enabledModules.wardrobe && (
        <WardrobeStudioView
          wardrobe={props.state.wardrobe}
          onRefreshWeather={props.onRefreshWeather}
          onSelectOccasion={props.onSelectOccasion}
          onAcceptOutfit={props.onAcceptOutfit}
          onToggleItemLaundry={props.onToggleItemLaundry}
          onWashAllLaundry={props.onWashAllLaundry}
          onAddClothingItem={props.onAddClothingItem}
          onAddScentItem={props.onAddScentItem}
        />
      )}

      {props.activeSegment === 'garage' && enabledModules.garage && (
        <SmartGarageView
          garage={props.state.garage}
          finance={props.state.finance}
          wishlist={props.state.wishlist}
          onUpdateVehicleProfile={props.onUpdateVehicleProfile}
          onUpdateOdometer={props.onUpdateOdometer}
          onLogGarageExpense={props.onLogGarageExpense}
          onCompleteVehicleService={props.onCompleteVehicleService}
          onAddMaintenanceToTier1={props.onAddMaintenanceToTier1}
          onAddWishlistItem={props.onAddWishlistItem}
        />
      )}

      {props.activeSegment === 'settings' && (
        <SettingsView
          state={props.state}
          onUpdateClarity={props.onUpdateClarity}
          onSwitchMode={props.onSwitchMode}
          onSelectCity={props.onSelectCity}
          onToggleModule={props.onToggleModule}
          onSelectSeason={props.onSelectSeason}
          onSelectBodySeasonFocus={props.onSelectBodySeasonFocus}
          onRefreshWeeklyDiagnosis={props.onRefreshWeeklyDiagnosis}
          onSimulateSevenDayStreak={props.onSimulateSevenDayStreak}
          onAccelerateTimers={props.onAccelerateTimers}
          onResetVaultPin={props.onResetVaultPin}
          onSimulateThreeWeekFitness={props.onSimulateThreeWeekFitness}
          onSimulateLateNightRisk={props.onSimulateLateNightRisk}
          onSeedFourteenDayData={props.onSeedFourteenDayData}
          onSeedDemoWardrobe={props.onSeedDemoWardrobe}
          onSeedDemoGarage={props.onSeedDemoGarage}
          onSeedSevenDayMixedEvents={props.onSeedSevenDayMixedEvents}
          onCyclePreviewSeason={props.onCyclePreviewSeason}
          onResetOnboarding={props.onResetOnboarding}
          authUid={props.authUid}
          authUserEmail={props.authUserEmail}
          authUserName={props.authUserName}
          authLoading={props.authLoading}
          cloudSyncBusy={props.cloudSyncBusy}
          cloudSyncFeedback={props.cloudSyncFeedback}
          onSignInGoogle={props.onSignInGoogle}
          onSignOutGoogle={props.onSignOutGoogle}
          onCloudPush={props.onCloudPush}
          onCloudPull={props.onCloudPull}
          onOpenTools={() => props.onChangeSegment('tools')}
          onImportBackupState={props.onImportBackupState}
        />
      )}
    </div>
  );
};
