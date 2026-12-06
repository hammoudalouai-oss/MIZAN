import React, { useEffect, useState } from 'react';
import { CheckCircle2, CloudOff, HardDrive, RefreshCw, AlertCircle } from 'lucide-react';
import { storageService } from '../services/storageService';
import type { SyncState } from '../types/mizan';

interface SyncStatusIndicatorProps {
  variant?: 'compact' | 'detailed';
  className?: string;
}

function formatSyncClock(iso: string | null): string {
  if (!iso) return 'جاهز للحفظ';
  try {
    const date = new Date(iso);
    return new Intl.DateTimeFormat('ar-SA', {
      hour: '2-digit',
      minute: '2-digit',
      numberingSystem: 'latn',
    }).format(date);
  } catch {
    return 'محفوظ الآن';
  }
}

export const SyncStatusIndicator: React.FC<SyncStatusIndicatorProps> = ({
  variant = 'compact',
  className = '',
}) => {
  const [syncState, setSyncState] = useState<SyncState>(() => storageService.getSyncState());

  useEffect(() => {
    return storageService.subscribeSyncStatus(setSyncState);
  }, []);

  const isSyncing = syncState.status === 'syncing';
  const isOffline = syncState.status === 'offline_saved' || !syncState.isOnline;
  const isError = syncState.status === 'error';

  const statusText = isSyncing
    ? 'جارٍ الحفظ...'
    : isError
      ? syncState.errorMessage || 'تعذر الحفظ المحلي'
      : isOffline
        ? 'محفوظ دون اتصال'
        : 'محفوظ محلياً';

  const iconColor = isSyncing
    ? 'text-[#2DD4BF]'
    : isError
      ? 'text-[#E5B869]'
      : isOffline
        ? 'text-[#94A3B8]'
        : 'text-[#2DD4BF]';

  const StatusIcon = isSyncing
    ? RefreshCw
    : isError
      ? AlertCircle
      : isOffline
        ? CloudOff
        : CheckCircle2;

  if (variant === 'compact') {
    return (
      <div
        role="status"
        aria-live="polite"
        title={
          syncState.lastSyncedAt
            ? `آخر حفظ محلي: ${formatSyncClock(syncState.lastSyncedAt)}`
            : 'التخزين المحلي مفعل على جهازك'
        }
        className={`inline-flex items-center gap-1.5 text-xs text-[#94A3B8] whitespace-nowrap shrink-0 ${className}`}
      >
        <StatusIcon
          className={`h-3.5 w-3.5 shrink-0 ${iconColor} ${isSyncing ? 'animate-spin' : ''}`}
          aria-hidden="true"
        />
        <span className="font-medium text-[#CBD5E1]">{statusText}</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`mizan-card rounded-2xl p-4 flex items-center justify-between gap-3 ${className}`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.04] border border-white/[0.06]">
          <HardDrive className="h-4.5 w-4.5 text-[#2DD4BF]" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <StatusIcon
              className={`h-3.5 w-3.5 shrink-0 ${iconColor} ${isSyncing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-[#F1F5F9] truncate">{statusText}</p>
          </div>
          <p className="text-xs text-[#94A3B8] mt-0.5 truncate">
            بياناتك محفوظة على جهازك فقط 100%
          </p>
        </div>
      </div>

      <div className="text-left shrink-0">
        <p className="text-[11px] text-[#8191A6]">آخر حفظ</p>
        <p className="text-xs font-medium text-[#CBD5E1] tabular-nums mt-0.5">
          {formatSyncClock(syncState.lastSyncedAt)}
        </p>
      </div>
    </div>
  );
};
