import type { ReactNode } from "react";

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function Panel({
  children,
  className,
  as: Tag = "div",
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "section" | "article";
}) {
  return <Tag className={cn("panel", className)}>{children}</Tag>;
}

export function SectionTitle({
  eyebrow,
  title,
  sub,
  right,
}: {
  eyebrow?: string;
  title: string;
  sub?: string;
  right?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h2 className="mt-1.5 font-display text-xl leading-none tracking-[-0.04em] sm:text-2xl">
          {title}
        </h2>
        {sub ? <p className="mt-2 max-w-2xl text-[12px] leading-relaxed text-muted">{sub}</p> : null}
      </div>
      {right}
    </div>
  );
}

export function Stat({
  label,
  value,
  sub,
  tone = "ink",
  className,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "ink" | "orange" | "green" | "amber" | "red" | "muted";
  className?: string;
}) {
  const toneClass = {
    ink: "text-ink",
    orange: "text-orange",
    green: "text-green",
    amber: "text-amber",
    red: "text-red",
    muted: "text-muted",
  }[tone];
  return (
    <div className={cn("min-w-0", className)}>
      <p className="label">{label}</p>
      <p className={cn("mt-2 font-display text-2xl leading-none tracking-[-0.04em] num", toneClass)}>
        {value}
      </p>
      {sub ? <p className="mt-1.5 text-[11px] leading-relaxed text-faint">{sub}</p> : null}
    </div>
  );
}

export function RiskPill({
  level,
  children,
}: {
  level: "red" | "amber" | "green" | "orange" | "neutral";
  children?: ReactNode;
}) {
  const map = {
    red: "pill-red",
    amber: "pill-amber",
    green: "pill-green",
    orange: "pill-orange",
    neutral: "",
  } as const;
  return <span className={cn("pill", map[level])}>{children ?? level.toUpperCase()}</span>;
}

export function StatusDot({ tone = "green" }: { tone?: "green" | "amber" | "red" | "orange" }) {
  const color = {
    green: "bg-green",
    amber: "bg-amber",
    red: "bg-red",
    orange: "bg-orange",
  }[tone];
  return <span className={cn("inline-block size-1.5 rounded-full", color, tone === "green" && "pulse-dot")} />;
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn("h-px w-full bg-line", className)} />;
}

export function DataRow({
  label,
  value,
  hint,
  tone = "ink",
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "ink" | "muted" | "green" | "red" | "amber" | "orange";
}) {
  const toneClass = {
    ink: "text-ink",
    muted: "text-muted",
    green: "text-green",
    red: "text-red",
    amber: "text-amber",
    orange: "text-orange",
  }[tone];
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line/60 py-2 last:border-0">
      <div className="min-w-0">
        <p className="text-[12px] text-muted">{label}</p>
        {hint ? <p className="mt-0.5 text-[10px] leading-snug text-faint">{hint}</p> : null}
      </div>
      <p className={cn("shrink-0 font-mono text-[12px] num", toneClass)}>{value}</p>
    </div>
  );
}

export function Flag({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "red" | "amber" | "green" | "orange" }) {
  const map = {
    neutral: "border-line2 text-muted",
    red: "border-red/30 text-red bg-red/5",
    amber: "border-amber/30 text-amber bg-amber/5",
    green: "border-green/30 text-green bg-green/5",
    orange: "border-orange/30 text-orange bg-orange/5",
  } as const;
  return (
    <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[9px] leading-none tracking-[0.04em]", map[tone])}>
      {children}
    </span>
  );
}

export function MiniBar({
  value,
  max,
  tone = "orange",
  height = 5,
}: {
  value: number;
  max: number;
  tone?: "orange" | "green" | "amber" | "red" | "muted" | "pale";
  height?: number;
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  const color = {
    orange: "bg-orange",
    green: "bg-green",
    amber: "bg-amber",
    red: "bg-red",
    muted: "bg-faint",
    pale: "bg-[#dbe4ff]",
  }[tone];
  return (
    <div className="w-full overflow-hidden rounded-full bg-line/70" style={{ height }}>
      <div className={cn("h-full rounded-full", color)} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Sparkline({
  values,
  width = 120,
  height = 30,
  tone = "orange",
}: {
  values: number[];
  width?: number;
  height?: number;
  tone?: "orange" | "green" | "red" | "muted";
}) {
  const clean = values.filter((v) => Number.isFinite(v));
  if (clean.length < 2) {
    return <div className="h-[30px] w-[120px] rounded bg-line/40" aria-hidden />;
  }
  const min = Math.min(...clean);
  const max = Math.max(...clean);
  const span = max - min || 1;
  const step = width / (clean.length - 1);
  const points = clean
    .map((v, i) => `${(i * step).toFixed(2)},${(height - ((v - min) / span) * (height - 4) - 2).toFixed(2)}`)
    .join(" ");
  const color = {
    orange: "var(--orange)",
    green: "var(--green)",
    red: "var(--red)",
    muted: "var(--muted)",
  }[tone];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden className="overflow-visible">
      <polyline points={points} fill="none" stroke={color} strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" opacity="0.9" />
    </svg>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-line2 px-6 py-14 text-center">
      <p className="font-display text-lg tracking-[-0.03em]">{title}</p>
      <p className="max-w-md text-[12px] leading-relaxed text-muted">{body}</p>
      {action}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <span className="rounded border border-line2 bg-panel2 px-1.5 py-0.5 font-mono text-[9px] text-muted">
      {children}
    </span>
  );
}
