import type {
  GarageState,
  ServiceIntervalItem,
  ServiceTaskKey,
  VehicleProfile,
  VehicleType,
} from '../types/mizan';

export const VEHICLE_TYPE_LABELS: Record<VehicleType, string> = {
  car: 'سيارة',
  motorcycle: 'دراجة نارية',
};

export const SERVICE_TASK_ORDER: ServiceTaskKey[] = [
  'engine_oil',
  'filters',
  'brakes',
  'tires',
];

export interface VehicleServiceHealth {
  key: ServiceTaskKey;
  label: string;
  intervalKm: number;
  lastServiceKm: number;
  estimatedCost: number;
  usedKm: number;
  remainingKm: number;
  remainingPercent: number;
  status: 'healthy' | 'due_soon' | 'overdue';
}

export interface GarageModGateResult {
  allowed: boolean;
  reason: 'clear' | 'maintenance_priority' | 'reserve_protection';
  headline: string;
  detail: string;
  priorityMaintenanceItem: {
    key: ServiceTaskKey;
    label: string;
    estimatedCost: number;
    remainingKm: number;
  } | null;
}

export function calculateVehicleHealth(vehicle: VehicleProfile): {
  items: VehicleServiceHealth[];
  overallHealthPercent: number;
  dueOrOverdueCount: number;
} {
  const items: VehicleServiceHealth[] = vehicle.intervals.map((interval: ServiceIntervalItem) => {
    const usedKm = Math.max(0, vehicle.odometerKm - interval.lastServiceKm);
    const remainingKm = interval.intervalKm - usedKm;
    const rawPct = Math.round((remainingKm / Math.max(1, interval.intervalKm)) * 100);
    const kmRemainingPercent = Math.max(0, Math.min(100, rawPct));
    const defaultMonths =
      interval.key === 'engine_oil' || interval.key === 'filters' ? 6 : 12;
    const intervalMonths = interval.intervalMonths ?? defaultMonths;
    const monthsElapsed = interval.lastServiceDate
      ? Math.max(
          0,
          (Date.now() - new Date(interval.lastServiceDate).getTime()) / (30 * 24 * 3600_000)
        )
      : 0;
    const timeRemainingPercent = interval.lastServiceDate
      ? Math.max(0, Math.round(((intervalMonths - monthsElapsed) / intervalMonths) * 100))
      : 100;
    const remainingPercent = Math.min(kmRemainingPercent, timeRemainingPercent);

    let status: VehicleServiceHealth['status'] = 'healthy';
    if (remainingKm <= 0 || remainingPercent === 0) {
      status = 'overdue';
    } else if (remainingPercent <= 15) {
      status = 'due_soon';
    }

    return {
      key: interval.key,
      label: interval.label,
      intervalKm: interval.intervalKm,
      lastServiceKm: interval.lastServiceKm,
      estimatedCost: interval.estimatedCost,
      usedKm,
      remainingKm,
      remainingPercent,
      status,
    };
  });

  const dueOrOverdueCount = items.filter((i) => i.status !== 'healthy').length;
  const avg =
    items.length > 0
      ? Math.round(items.reduce((sum, i) => sum + i.remainingPercent, 0) / items.length)
      : 100;

  return {
    items,
    overallHealthPercent: avg,
    dueOrOverdueCount,
  };
}

export function evaluateGarageModGate(
  vehicle: VehicleProfile,
  modName: string,
  modPrice: number,
  availableBalance: number,
  emergencyReserve: number,
  currency: string = 'ر.س'
): GarageModGateResult {
  const cleanName = modName.trim() || 'تعديل / إكسسوار المركبة';
  const safePrice = Number.isFinite(modPrice) && modPrice > 0 ? Math.round(modPrice) : 0;
  const { items } = calculateVehicleHealth(vehicle);

  const urgentItems = items
    .filter((i) => i.status === 'overdue' || i.status === 'due_soon')
    .sort((a, b) => a.remainingPercent - b.remainingPercent);

  if (urgentItems.length > 0) {
    const topUrgent = urgentItems[0];
    const remainingLabel =
      topUrgent.remainingKm <= 0
        ? `متجاوزة بـ ${Math.abs(topUrgent.remainingKm).toLocaleString('en-US')} كم`
        : `متبقي ${topUrgent.remainingKm.toLocaleString('en-US')} كم فقط (${topUrgent.remainingPercent}%)`;

    return {
      allowed: false,
      reason: 'maintenance_priority',
      headline:
        'الأولوية لصيانة المركبة أولاً قبل التعديلات الشكلية لضمان الأمان وتقليل التكلفة',
      detail: `بند «${topUrgent.label}» يحتاج عناية قريباً (${remainingLabel}) بتكلفة تقديرية ${topUrgent.estimatedCost} ${currency}. تأجيل «${cleanName}» يحفظ أمانك وميزانيتك.`,
      priorityMaintenanceItem: {
        key: topUrgent.key,
        label: topUrgent.label,
        estimatedCost: topUrgent.estimatedCost,
        remainingKm: topUrgent.remainingKm,
      },
    };
  }

  const freeSpendable = Math.max(0, availableBalance - emergencyReserve);
  if (safePrice > freeSpendable) {
    return {
      allowed: false,
      reason: 'reserve_protection',
      headline: 'حماية ميزانية الصيانة والطوارئ أولاً',
      detail: `سعر «${cleanName}» (${safePrice} ${currency}) يتجاوز الرصيد الحر المتاح بعد احتياطي الطوارئ (${freeSpendable} ${currency}).`,
      priorityMaintenanceItem: null,
    };
  }

  return {
    allowed: true,
    reason: 'clear',
    headline: 'جاهزية الصيانة والميزانية ممتازة',
    detail: `جميع بنود صيانة المركبة في النطاق السليم والميزانية الحرة تغطي «${cleanName}» بهدوء.`,
    priorityMaintenanceItem: null,
  };
}

export function createDemoGarageState(nowIso: string = new Date().toISOString()): GarageState {
  const nowMs = new Date(nowIso).getTime();
  return {
    vehicle: {
      id: 'veh_demo_primary',
      type: 'car',
      name: 'كامري 2022 — اليومية',
      odometerKm: 54400,
      intervals: [
        {
          key: 'engine_oil',
          label: 'زيت المحرك',
          intervalKm: 8000,
          lastServiceKm: 46100, // overdue by 300 km -> triggers calm Maintenance-Before-Mod gate!
          estimatedCost: 240,
        },
        {
          key: 'filters',
          label: 'الفلاتر (هواء / زيت / مكيف)',
          intervalKm: 15000,
          lastServiceKm: 41200, // 12% remaining -> due_soon
          estimatedCost: 180,
        },
        {
          key: 'brakes',
          label: 'المكابح / الفرامل',
          intervalKm: 25000,
          lastServiceKm: 39000, // 38% remaining
          estimatedCost: 420,
        },
        {
          key: 'tires',
          label: 'الإطارات',
          intervalKm: 40000,
          lastServiceKm: 28000, // 34% remaining
          estimatedCost: 1200,
        },
      ],
    },
    logs: [
      {
        id: 'gar_demo_1',
        kind: 'odometer',
        odometerKm: 54400,
        note: 'تحديث قراءة العداد قبل أسبوع الصيانة',
        createdAt: nowIso,
      },
      {
        id: 'gar_demo_2',
        kind: 'fuel',
        amount: 95,
        odometerKm: 54120,
        note: 'تعبئة وقود كاملة',
        createdAt: new Date(nowMs - 3 * 24 * 3600_000).toISOString(),
      },
      {
        id: 'gar_demo_3',
        kind: 'maintenance',
        amount: 180,
        odometerKm: 46100,
        note: 'غيار زيت محرك دوري سابق',
        createdAt: new Date(nowMs - 45 * 24 * 3600_000).toISOString(),
      },
    ],
  };
}
