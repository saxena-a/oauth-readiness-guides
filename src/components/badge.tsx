import type { ReactNode } from "react";

const TONES = {
  neutral: { chip: "border-zinc-200 bg-white text-zinc-700", dot: "bg-zinc-400" },
  good: { chip: "border-emerald-200 bg-emerald-50/60 text-emerald-900", dot: "bg-emerald-500" },
  info: { chip: "border-accent-line bg-accent-soft text-accent", dot: "bg-accent" },
  warn: { chip: "border-amber-200 bg-amber-50/70 text-amber-900", dot: "bg-amber-500" },
  bad: { chip: "border-rose-200 bg-rose-50/70 text-rose-900", dot: "bg-rose-500" },
} as const;

export type BadgeTone = keyof typeof TONES;

// The text always names the state; the dot only reinforces it.
export function Badge({ tone = "neutral", children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span
      className={`label-mono inline-flex items-center gap-1.5 rounded-sm border px-1.5 py-0.5 whitespace-nowrap ${TONES[tone].chip}`}
    >
      <span aria-hidden="true" className={`size-1.5 rounded-full ${TONES[tone].dot}`} />
      {children}
    </span>
  );
}
