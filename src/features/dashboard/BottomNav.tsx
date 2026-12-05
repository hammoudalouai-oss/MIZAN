import React from 'react';
import { Activity, Gift, MoreHorizontal, Shield, Sun } from 'lucide-react';
import { hapticsService } from '../../services/hapticsService';
import type { DashboardTab } from '../../types/mizan';

interface BottomNavProps {
  activeTab: DashboardTab;
  onSelectTab: (tab: DashboardTab) => void;
}

const NAV_ITEMS: Array<{
  id: DashboardTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'today', label: 'اليوم', icon: Sun },
  { id: 'performance', label: 'الأداء', icon: Activity },
  { id: 'shield', label: 'الدرع', icon: Shield },
  { id: 'wishlist', label: 'الأمنيات', icon: Gift },
  { id: 'more', label: 'المزيد', icon: MoreHorizontal },
];

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onSelectTab }) => {
  return (
    <div className="pointer-events-none fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-40 px-3 pb-[max(env(safe-area-inset-bottom,0px),12px)]">
      <nav
        aria-label="التنقل الرئيسي"
        className="pointer-events-auto liquid-glass-dock rounded-[28px] p-1.5"
      >
        <div className="grid grid-cols-5 items-center gap-1 h-[56px]">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (!isActive) {
                    hapticsService.selection();
                    onSelectTab(item.id);
                  }
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center h-[50px] rounded-[22px] transition-all duration-200 whitespace-nowrap shrink-0 active:scale-95 ${
                  isActive
                    ? 'liquid-glass-active text-[#E5B869]'
                    : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                }`}
              >
                <Icon
                  className={`h-[19px] w-[19px] transition-transform duration-200 ${
                    isActive ? 'scale-105 stroke-[2.2]' : 'stroke-[1.7]'
                  }`}
                  aria-hidden="true"
                />
                <span className="mt-1 text-[10px] font-semibold leading-none">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
