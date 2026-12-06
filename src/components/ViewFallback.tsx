import React from 'react';

export const ViewFallback: React.FC = () => (
  <div
    role="status"
    aria-live="polite"
    className="mizan-card rounded-3xl p-8 flex flex-col items-center justify-center gap-3 min-h-[220px]"
  >
    <div className="h-8 w-8 rounded-full border-2 border-[#2DD4BF]/30 border-t-[#2DD4BF] animate-spin" />
    <p className="text-xs text-[#94A3B8]">جارٍ التحميل بهدوء...</p>
  </div>
);
