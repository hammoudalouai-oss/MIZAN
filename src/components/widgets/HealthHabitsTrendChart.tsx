import React from 'react';
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { WeeklyHealthHabitPoint } from '../../engine/clarityEngine';

interface HealthHabitsTrendChartProps {
  data: WeeklyHealthHabitPoint[];
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: WeeklyHealthHabitPoint;
  }>;
}

const HabitTrendTooltip: React.FC<CustomTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }
  const point = payload[0].payload;
  return (
    <div
      dir="rtl"
      className="rounded-xl bg-[#0B0F14]/95 border border-white/10 px-2.5 py-1.5 shadow-lg text-right"
    >
      <p className="text-[11px] font-semibold text-[#F8FAFC]">{point.dayLabel}</p>
      <p className="text-[10.5px] text-[#2DD4BF] tabular-nums" dir="ltr">
        {point.completed} / {point.target}
      </p>
    </div>
  );
};

export const HealthHabitsTrendChart: React.FC<HealthHabitsTrendChartProps> = ({
  data,
}) => {
  const totalCompleted = data.reduce((sum, d) => sum + d.completed, 0);
  const activeDays = data.filter((d) => d.completed > 0).length;
  const maxCompleted = Math.max(
    1,
    ...data.map((d) => Math.max(d.completed, d.target))
  );

  return (
    <div
      data-testid="health-habits-trend-chart"
      className="border-t border-white/[0.06] pt-3 space-y-2"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-[#CBD5E1]">
          اتساق العادات الصحية (7 أيام)
        </span>
        <span
          dir="ltr"
          className="text-[10.5px] text-[#94A3B8] tabular-nums whitespace-nowrap shrink-0"
        >
          {activeDays}/7 أيام · {totalCompleted} إنجاز
        </span>
      </div>

      <div dir="ltr" className="w-full h-[108px] min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 6, right: 2, left: 2, bottom: 0 }}
            barCategoryGap="24%"
          >
            <XAxis
              dataKey="dayLabel"
              axisLine={false}
              tickLine={false}
              interval={0}
              tick={{ fill: '#94A3B8', fontSize: 10 }}
              dy={4}
            />
            <YAxis hide domain={[0, maxCompleted]} />
            <Tooltip
              cursor={{ fill: 'rgba(255,255,255,0.03)', radius: 8 }}
              content={<HabitTrendTooltip />}
            />
            <Bar
              dataKey="completed"
              radius={[6, 6, 3, 3]}
              minPointSize={4}
              isAnimationActive={false}
            >
              {data.map((entry) => {
                const fill =
                  entry.completed === 0
                    ? 'rgba(148, 163, 184, 0.22)'
                    : entry.isToday
                      ? '#E5B869'
                      : '#2DD4BF';
                return <Cell key={entry.dateKey} fill={fill} />;
              })}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
