import type {
  FinanceState,
  WishlistItem,
  WishlistTier,
} from '../types/mizan';

export interface TierMeta {
  tier: WishlistTier;
  title: string;
  shortLabel: string;
  ruleSummary: string;
}

export const WISHLIST_TIER_META: Record<WishlistTier, TierMeta> = {
  1: {
    tier: 1,
    title: 'المستوى 1 — ضروري / علاجي',
    shortLabel: 'ضروري / علاجي',
    ruleSummary: 'يُفتح تلقائياً بمجرد توفر الميزانية دون بوابة نقاط',
  },
  2: {
    tier: 2,
    title: 'المستوى 2 — أداء واستثمار',
    shortLabel: 'أداء واستثمار',
    ruleSummary: 'يتطلب تغطية الميزانية + نقاط التزام تمنع الشراء الاندفاعي',
  },
  3: {
    tier: 3,
    title: 'المستوى 3 — كمالي ومكافآت',
    shortLabel: 'كمالي ومكافآت',
    ruleSummary: 'يتطلب فائض ميزانية + نقاط أعلى + صفاء مرآة ≥ 65% واكتمال الأساسيات',
  },
};

export interface WishlistUnlockEvaluation {
  isUnlocked: boolean;
  budgetCovered: boolean;
  pointsCovered: boolean;
  clarityCovered: boolean;
  essentialsCovered: boolean;
  remainingPoints: number;
  remainingBudget: number;
  effortHours: number;
  progressPercent: number;
  reasonText: string;
}

export function calculateEffortHours(price: number, hourlyEffortValue: number): number {
  const safeHourly = Math.max(1, hourlyEffortValue);
  const raw = Math.max(0, price) / safeHourly;
  return Math.max(1, Math.round(raw * 10) / 10);
}

export function hasPendingTier1Essentials(
  wishlist: WishlistItem[],
  excludeItemId?: string
): boolean {
  return wishlist.some(
    (item) => item.tier === 1 && item.id !== excludeItemId && !item.unlockedAt
  );
}

export function getDefaultTargetPointsForTier(tier: WishlistTier, price: number): number {
  if (tier === 1) return 0;
  if (tier === 2) {
    return Math.max(250, Math.min(600, Math.round((price / 150) * 300)));
  }
  return Math.max(450, Math.min(900, Math.round((price / 150) * 450)));
}

export function evaluateWishlistItemUnlock(
  item: WishlistItem,
  finance: FinanceState,
  points: number,
  clarity: number,
  allWishlist: WishlistItem[]
): WishlistUnlockEvaluation {
  const surplusAboveReserve = Math.max(
    0,
    finance.availableBalance - finance.emergencyReserve
  );
  const budgetCovered =
    item.tier === 1
      ? finance.availableBalance >= item.price
      : surplusAboveReserve >= item.price;

  const targetPoints = item.tier === 1 ? 0 : Math.max(1, item.targetPoints);
  const pointsCovered = item.tier === 1 ? true : points >= targetPoints;
  const clarityCovered = item.tier === 3 ? clarity >= 65 : true;
  const essentialsCovered =
    item.tier === 3
      ? !allWishlist.some((w) => w.tier === 1 && w.id !== item.id)
      : true;

  const remainingPoints = Math.max(0, targetPoints - points);
  const neededBudgetPool =
    item.tier === 1 ? finance.availableBalance : surplusAboveReserve;
  const remainingBudget = Math.max(0, Math.round(item.price - neededBudgetPool));
  const effortHours = calculateEffortHours(item.price, finance.hourlyEffortValue);

  const isUnlocked =
    budgetCovered && pointsCovered && clarityCovered && essentialsCovered;

  let progressPercent = 100;
  if (item.tier === 1) {
    progressPercent = Math.min(
      100,
      Math.round((finance.availableBalance / Math.max(1, item.price)) * 100)
    );
  } else {
    const ptsRatio = Math.min(1, points / Math.max(1, targetPoints));
    const budgetRatio = Math.min(1, surplusAboveReserve / Math.max(1, item.price));
    progressPercent = Math.round(((ptsRatio * 0.65 + budgetRatio * 0.35) * 100));
  }

  const currencyLabel = item.currency || 'ر.س';
  let reasonText = 'جاهز للفتح والشراء بضمير مرتاح';
  if (!isUnlocked) {
    if (!essentialsCovered) {
      reasonText = 'بانتظار تغطية الضروريات المعلّقة أولاً';
    } else if (!budgetCovered) {
      reasonText =
        item.tier === 1
          ? `ينقصك ${remainingBudget} ${currencyLabel} في الرصيد المتاح`
          : `ينقصك ${remainingBudget} ${currencyLabel} فوق خط الطوارئ`;
    } else if (!pointsCovered) {
      reasonText = `متبقٍ ${remainingPoints} نقطة التزام للفتح`;
    } else if (!clarityCovered) {
      reasonText = `ارفع صفاء المرآة إلى 65% (حالياً ${clarity}%)`;
    }
  }

  return {
    isUnlocked,
    budgetCovered,
    pointsCovered,
    clarityCovered,
    essentialsCovered,
    remainingPoints,
    remainingBudget,
    effortHours,
    progressPercent,
    reasonText,
  };
}

export type PurchaseGateVerdictKind = 'green_clear' | 'amber_cooling' | 'slate_defer';

export interface PurchaseGateVerdict {
  kind: PurchaseGateVerdictKind;
  title: string;
  explanation: string;
  effortHours: number;
  allowDirectBuy: boolean;
  allowCoolingVault: boolean;
}

/**
 * Pure 10-second Purchase Gate evaluation engine ("هل أشتريها الآن؟").
 * Returns calm, zero-shame, financially protective guidance.
 */
export function evaluatePurchaseGate(params: {
  itemName: string;
  price: number;
  finance: FinanceState;
  wishlist: WishlistItem[];
  clarity: number;
  points: number;
}): PurchaseGateVerdict {
  const { price, finance, wishlist, clarity, points } = params;
  const safePrice = Math.max(0, price);
  const effortHours = calculateEffortHours(safePrice, finance.hourlyEffortValue);
  const balanceAfter = finance.availableBalance - safePrice;
  const pendingTier1 = wishlist.filter((w) => w.tier === 1);
  const tier1CostSum = pendingTier1.reduce((acc, w) => acc + w.price, 0);

  // 1. Slate Wise Deferral: Dips into Emergency Reserve or leaves unfunded Tier 1 essentials
  if (balanceAfter < finance.emergencyReserve) {
    return {
      kind: 'slate_defer',
      title: 'تأجيل حكيم لصالح هدفك الأكبر',
      explanation: `هذا الشراء سيمسّ احتياطي الطوارئ (${finance.emergencyReserve} ر.س). حماية خطك الأحمر تمنحك أماناً أهم الآن.`,
      effortHours,
      allowDirectBuy: false,
      allowCoolingVault: false,
    };
  }

  if (pendingTier1.length > 0 && balanceAfter - finance.emergencyReserve < tier1CostSum) {
    return {
      kind: 'slate_defer',
      title: 'تأجيل حكيم لصالح أولويتك الضرورية',
      explanation: `لديك عنصر ضروري معلّق (${pendingTier1[0].name}). الأفضل تغطيته أولاً قبل أي شراء جانبي.`,
      effortHours,
      allowDirectBuy: false,
      allowCoolingVault: true,
    };
  }

  // 2. Amber 48-Hour Cooling Vault: Clarity < 60%, low points, or noticeable slice (>30% of surplus)
  const surplus = Math.max(0, finance.availableBalance - finance.emergencyReserve);
  const surplusRatio = surplus > 0 ? safePrice / surplus : 1;

  if (clarity < 60 || points < 100 || surplusRatio > 0.35) {
    const reason =
      clarity < 60
        ? `صفاء مرآتك حالياً ${clarity}% — الانتظار 48 ساعة يحميك من قرار عاطفي مؤقت.`
        : `يمثّل هذا الغرض ${Math.round(surplusRatio * 100)}% من فائضك الحالي (${effortHours} ساعة جهد). ضعه في التبريد 48 ساعة.`;

    return {
      kind: 'amber_cooling',
      title: 'قفل تبريد 48 ساعة',
      explanation: reason,
      effortHours,
      allowDirectBuy: false,
      allowCoolingVault: true,
    };
  }

  // 3. Recovery Teal Clear: Safe & aligned
  return {
    kind: 'green_clear',
    title: 'اشترِ بضمير مرتاح — ميزانيتك وأولوياتك آمنة',
    explanation: `يكلف ${effortHours} ساعة جهد فقط، ولا يمس خط الطوارئ أو أولوياتك الضرورية.`,
    effortHours,
    allowDirectBuy: true,
    allowCoolingVault: true,
  };
}
