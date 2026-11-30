import type { ReactNode } from "react";

const TONES = {
  neutral: "border-line-strong bg-surface-sunken text-ink-muted",
  warn: "border-status-soon/30 bg-status-soon-soft text-status-soon",
  ok: "border-accent/30 bg-brand-soft text-brand-soft-ink",
} as const;

/** A small rounded label, e.g. "Archived" or "3 branches". */
export function Pill({ tone = "neutral", children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${TONES[tone]}`}>
      {children}
    </span>
  );
}
