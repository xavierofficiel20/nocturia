import type { ReactNode } from "react";

interface RadialGaugeProps {
  value: number;
  size?: number;
  strokeWidth?: number;
  tone?: "healthy" | "warning" | "critical" | "maintenance" | "primary";
  label?: string;
  sublabel?: string;
  valueText?: string;
}

const TONE_STROKE: Record<NonNullable<RadialGaugeProps["tone"]>, string> = {
  healthy: "#10b981",
  warning: "#f59e0b",
  critical: "#ef4444",
  maintenance: "#f59e0b",
  primary: "var(--primary)",
};

export function RadialGauge({
  value,
  size = 96,
  strokeWidth = 7,
  tone = "healthy",
  label,
  sublabel,
  valueText,
}: RadialGaugeProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const stroke = TONE_STROKE[tone];

  return (
    <div className="inline-flex flex-col items-center gap-1.5">
      <div
        className="relative grid place-items-center"
        style={{ width: size, height: size }}
        role="img"
        aria-label={`${label ?? "Indicateur"} : ${valueText ?? `${clamped}%`}`}
      >
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          aria-hidden="true"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-[stroke-dashoffset] duration-500 ease-out"
          />
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span
            className="font-mono font-semibold tabular-nums text-white"
            style={{ fontSize: size >= 92 ? "1.2rem" : "0.875rem", lineHeight: 1.1 }}
          >
            {valueText ?? `${clamped}%`}
          </span>
          {sublabel ? <span className="mt-0.5 text-[10px] text-zinc-400">{sublabel}</span> : null}
        </div>
      </div>
      {label ? <span className="text-xs font-medium text-zinc-400">{label}</span> : null}
    </div>
  );
}

interface AreaSparklineProps {
  values: number[];
  color?: string;
  width?: number;
  height?: number;
}

export function AreaSparkline({
  values,
  color = "#10b981",
  width = 84,
  height = 24,
}: AreaSparklineProps) {
  if (!values || values.length === 0) {
    return (
      <span className="inline-block w-[84px] text-right font-mono text-[11px] text-zinc-600">
        —
      </span>
    );
  }
  const max = Math.max(40, ...values);
  const padY = 3;
  const step = values.length > 1 ? width / (values.length - 1) : width;
  const coords = values.map((v, idx) => {
    const x = Math.round(idx * step);
    const y = Math.round(height - padY - (v / max) * (height - padY * 2));
    return { x, y };
  });
  const linePath = coords.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ");
  const last = coords[coords.length - 1] ?? { x: width, y: height - padY };
  const first = coords[0] ?? { x: 0, y: height - padY };
  const areaPath = `${linePath} L${last.x},${height} L${first.x},${height} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      className="shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <path d={areaPath} fill={color} fillOpacity="0.14" />
      <path
        d={linePath}
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last.x} cy={last.y} r="2.2" fill={color} />
    </svg>
  );
}

interface HorizontalMeterProps {
  pct: number;
  tone?: "primary" | "emerald" | "sky" | "amber" | "red";
  height?: "sm" | "md";
}

const METER_TONES: Record<NonNullable<HorizontalMeterProps["tone"]>, string> = {
  primary: "bg-primary",
  emerald: "bg-emerald-400",
  sky: "bg-sky-400",
  amber: "bg-amber-400",
  red: "bg-red-400",
};

export function HorizontalMeter({ pct, tone = "primary", height = "sm" }: HorizontalMeterProps) {
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div
      className={`w-full overflow-hidden rounded-full bg-white/[0.07] ${
        height === "md" ? "h-2" : "h-1.5"
      }`}
    >
      <div
        className={`h-full rounded-full transition-[width] duration-300 ${METER_TONES[tone]}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

interface VisualPaneHeaderProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}

export function VisualPaneHeader({ title, subtitle, action }: VisualPaneHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4">
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold tracking-tight text-white">{title}</h2>
        {subtitle ? <p className="mt-0.5 text-xs text-zinc-400">{subtitle}</p> : null}
      </div>
      {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
    </div>
  );
}
