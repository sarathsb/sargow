import { useId } from 'react';
import { compact, monthLabel } from './format';

export type GrowthPoint = {
  month: string;
  newUsers: number;
  newPremium: number;
  totalUsers: number;
  totalPremium: number;
};

function niceMax(v: number) {
  if (v <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(v));
  const step = [1, 2, 2.5, 5, 10].find((s) => s * pow * 4 >= v) ?? 10;
  return step * pow * 4;
}

/** Tiny trend line for stat cards. Renders nothing when there's no change to show. */
export function Sparkline({ values, color }: { values: number[]; color: string }) {
  const id = useId().replace(/:/g, '');
  if (values.length < 2 || values.every((v) => v === values[0])) return null;
  const w = 96;
  const h = 40;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pts = values.map((v, i) => [
    (i / (values.length - 1)) * w,
    h - 4 - ((v - min) / Math.max(max - min, 1)) * (h - 8),
  ]);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  return (
    <svg className="spark" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <defs>
        <linearGradient id={`s${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.25" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${w} ${h} L0 ${h}Z`} fill={`url(#s${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Two-series growth chart: total learners and premium subscriptions started (running totals). */
export function GrowthChart({ points }: { points: GrowthPoint[] }) {
  const id = useId().replace(/:/g, '');
  const W = 640;
  const H = 240;
  const L = 44;
  const R = 16;
  const T = 24;
  const B = 28;
  const max = niceMax(Math.max(1, ...points.map((p) => Math.max(p.totalUsers, p.totalPremium))));
  const x = (i: number) => L + (i / Math.max(points.length - 1, 1)) * (W - L - R);
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const path = (key: 'totalUsers' | 'totalPremium') =>
    points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p[key]).toFixed(1)}`).join(' ');
  const users = path('totalUsers');
  const premium = path('totalPremium');
  const last = points[points.length - 1];
  const ticks = [0, 1, 2, 3, 4].map((i) => (max / 4) * i);

  const summary = `Learners grew from ${points[0]?.totalUsers ?? 0} to ${last?.totalUsers ?? 0}; premium subscriptions from ${points[0]?.totalPremium ?? 0} to ${last?.totalPremium ?? 0} over ${points.length} months.`;

  return (
    <div className="chart-box">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary}>
        <defs>
          <linearGradient id={`u${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#1255A5" stopOpacity="0.22" />
            <stop offset="1" stopColor="#1255A5" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`p${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#6A2FB3" stopOpacity="0.18" />
            <stop offset="1" stopColor="#6A2FB3" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#EEF2F7" />
            <text x={L - 10} y={y(t) + 4} textAnchor="end">{compact(Math.round(t))}</text>
          </g>
        ))}
        {points.map((p, i) => (
          <text key={p.month} x={x(i)} y={H - 6} textAnchor="middle">{monthLabel(p.month)}</text>
        ))}
        <path d={`${users} L${x(points.length - 1)} ${y(0)} L${x(0)} ${y(0)}Z`} fill={`url(#u${id})`} />
        <path d={`${premium} L${x(points.length - 1)} ${y(0)} L${x(0)} ${y(0)}Z`} fill={`url(#p${id})`} />
        <path d={users} fill="none" stroke="#1255A5" strokeWidth="2.5" strokeLinejoin="round" />
        <path d={premium} fill="none" stroke="#6A2FB3" strokeWidth="2.5" strokeLinejoin="round" />
        {points.map((p, i) => (
          <g key={`d${p.month}`}>
            <circle cx={x(i)} cy={y(p.totalUsers)} r="4" fill="#fff" stroke="#1255A5" strokeWidth="2" />
            <circle cx={x(i)} cy={y(p.totalPremium)} r="4" fill="#fff" stroke="#6A2FB3" strokeWidth="2" />
          </g>
        ))}
        {last ? (
          <>
            <Bubble x={x(points.length - 1)} y={y(last.totalUsers) - 14} text={compact(last.totalUsers)} color="#1255A5" />
            {last.totalPremium !== last.totalUsers ? (
              <Bubble x={x(points.length - 1)} y={y(last.totalPremium) - 14} text={compact(last.totalPremium)} color="#6A2FB3" />
            ) : null}
          </>
        ) : null}
      </svg>
    </div>
  );
}

function Bubble({ x, y, text, color }: { x: number; y: number; text: string; color: string }) {
  const w = Math.max(30, text.length * 8 + 14);
  return (
    <g transform={`translate(${Math.min(x - w / 2, 640 - w)} ${Math.max(y - 12, 0)})`}>
      <rect width={w} height="22" rx="8" fill={color} />
      <text x={w / 2} y="15" textAnchor="middle" style={{ fill: '#fff', fontWeight: 700 }}>{text}</text>
    </g>
  );
}

export type Slice = { label: string; value: number; color: string };

export function Donut({ slices, center, sub }: { slices: Slice[]; center: string; sub: string }) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  const r = 52;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <svg width="140" height="140" viewBox="0 0 140 140" role="img" aria-label={slices.map((s) => `${s.label} ${s.value}`).join(', ')}>
      <circle cx="70" cy="70" r={r} fill="none" stroke="#EEF2F7" strokeWidth="18" />
      {total > 0
        ? slices.map((s) => {
            const len = (s.value / total) * c;
            const el = (
              <circle
                key={s.label}
                cx="70"
                cy="70"
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth="18"
                strokeDasharray={`${len} ${c - len}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 70 70)"
              />
            );
            offset += len;
            return el;
          })
        : null}
      <text x="70" y="70" textAnchor="middle" className="donut-center">{center}</text>
      <text x="70" y="88" textAnchor="middle" className="donut-sub">{sub}</text>
    </svg>
  );
}
