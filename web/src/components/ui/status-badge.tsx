import type { ExpiryBucket } from "@/lib/dates";

type Tone = "expired" | "soon" | "ok" | "neutral";

const toneClass: Record<Tone, string> = {
  expired: "bg-status-expired-soft text-status-expired",
  soon: "bg-status-soon-soft text-status-soon",
  ok: "bg-status-ok-soft text-status-ok",
  neutral: "bg-status-neutral-soft text-status-neutral",
};

/**
 * One look per expiry bucket, used everywhere (tables, cards, calendar).
 * Colour is never the only signal: every badge also has a text label, and
 * urgent ones carry a marker shape, so it reads for colour-blind users too.
 */
export const BUCKET_STYLE: Record<
  ExpiryBucket,
  { label: string; tone: Tone; marker: string }
> = {
  expired: { label: "Expired", tone: "expired", marker: "!" },
  within_7: { label: "Within 7 days", tone: "expired", marker: "!" },
  within_30: { label: "Within 30 days", tone: "soon", marker: "▲" },
  ok: { label: "Valid", tone: "ok", marker: "✓" },
  cancelled: { label: "Cancelled", tone: "neutral", marker: "–" },
};

export function StatusBadge({
  bucket,
  label,
}: {
  bucket: ExpiryBucket;
  /** Override the default text, e.g. "12 days left". */
  label?: string;
}) {
  const style = BUCKET_STYLE[bucket];
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${toneClass[style.tone]}`}
    >
      <span aria-hidden="true" className="text-[0.65rem] leading-none">
        {style.marker}
      </span>
      {label ?? style.label}
    </span>
  );
}
