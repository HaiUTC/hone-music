"use client";

type Props = { value: number; max: number; onChange: (v: number) => void; className?: string; label: string };

export default function Slider({ value, max, onChange, className = "", label }: Props) {
  const pct = max ? Math.min(100, (value / max) * 100) : 0;
  return (
    <input
      type="range" min={0} max={max || 1} step="any" value={value} aria-label={label}
      onChange={(e) => onChange(Number(e.target.value))}
      className={`slider ${className}`}
      style={{ "--pct": `${pct}%` } as React.CSSProperties}
    />
  );
}
