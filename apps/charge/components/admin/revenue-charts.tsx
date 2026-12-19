'use client';

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
  type TooltipValueType,
} from 'recharts';
import { formatKobo, formatKoboCompact } from '@/lib/money';

const MINT = '#0a7a52';
const LINE = '#dde3d2';
const FOG = '#4f5d50';

export interface RevenueDatum {
  label: string;
  revenue: number;
  transactions: number;
}

const axisProps = {
  stroke: LINE,
  tick: { fill: FOG, fontSize: 12 },
  tickLine: false,
  axisLine: false,
} as const;

function RevenueTooltip({ active, payload, label }: TooltipContentProps<TooltipValueType, number | string>) {
  if (!active || !payload?.length) {
    return null;
  }
  const datum = payload[0].payload as RevenueDatum;
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 text-sm shadow-lift">
      <p className="text-xs text-mute">{label}</p>
      <p className="mt-0.5 font-medium tabular">{formatKobo(datum.revenue)}</p>
      <p className="text-xs text-fog">
        {datum.transactions} transaction{datum.transactions === 1 ? '' : 's'}
      </p>
    </div>
  );
}

export function RevenueChart({ data, variant }: { data: RevenueDatum[]; variant: 'area' | 'bar' }) {
  return (
    <ResponsiveContainer width="100%" height={280}>
      {variant === 'area' ? (
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="revenue-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={MINT} stopOpacity={0.22} />
              <stop offset="100%" stopColor={MINT} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={LINE} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" {...axisProps} />
          <YAxis {...axisProps} width="auto" tickFormatter={(value: number) => formatKoboCompact(value)} />
          <Tooltip content={RevenueTooltip} cursor={{ stroke: LINE }} />
          <Area type="monotone" dataKey="revenue" stroke={MINT} strokeWidth={2} fill="url(#revenue-fill)" />
        </AreaChart>
      ) : (
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={LINE} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" {...axisProps} />
          <YAxis {...axisProps} width="auto" tickFormatter={(value: number) => formatKoboCompact(value)} />
          <Tooltip content={RevenueTooltip} cursor={{ fill: LINE, opacity: 0.4 }} />
          <Bar dataKey="revenue" fill={MINT} radius={[6, 6, 0, 0]} maxBarSize={28} />
        </BarChart>
      )}
    </ResponsiveContainer>
  );
}
