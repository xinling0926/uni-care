"use client";

interface Props {
  label: string;
  pct: number | null;
  remaining: number | null;
  consumed: number;
  unit: string;
}

export default function BudgetRing({ label, pct, remaining: _remaining, consumed, unit }: Props) {
  const hasLimit = pct !== null;
  const p = pct ?? 0;
  const color = !hasLimit ? "#9CA3AF" : p >= 100 ? "#e84040" : p >= 80 ? "#f5a623" : "#34c08b";
  const r = 28;
  const circ = 2 * Math.PI * r;
  const dash = circ * (1 - Math.min(p, 100) / 100);
  const displayVal = consumed >= 1000 ? `${(consumed / 1000).toFixed(1)}k` : `${consumed}`;

  return (
    <div className="flex flex-col items-center gap-1">
      <svg width={72} height={72} viewBox="0 0 72 72">
        <circle cx={36} cy={36} r={r} fill="none" stroke="#f0f0f0" strokeWidth={7} />
        <circle cx={36} cy={36} r={r} fill="none" stroke={color} strokeWidth={7}
          strokeDasharray={circ} strokeDashoffset={hasLimit ? dash : circ}
          strokeLinecap="round" transform="rotate(-90 36 36)" style={{ transition: "stroke-dashoffset 0.5s" }} />
        <text x={36} y={33} textAnchor="middle" fontSize={12} fontWeight={700} fill={color}>
          {consumed > 0 ? displayVal : "—"}
        </text>
        <text x={36} y={47} textAnchor="middle" fontSize={9} fontWeight={500} fill={color}>
          {consumed > 0 ? unit : ""}
        </text>
      </svg>
      <p className="text-xs font-medium text-gray-600">{label}</p>
    </div>
  );
}
