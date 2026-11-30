import Link from "next/link";
import type { ReactNode } from "react";
import { CountUp } from "@/components/motion/count-up";

/** A headline number with a label and an icon. Entrance-animated via data-reveal. */
export function StatCard({
  label,
  value,
  icon,
  hint,
  href,
  tone = "default",
}: {
  label: string;
  value: number | null;
  icon: ReactNode;
  hint?: ReactNode;
  /** Makes the whole card a link, e.g. to the matching filtered list. */
  href?: string;
  /** Colours the icon and number for urgent groups. */
  tone?: "default" | "expired" | "soon" | "ok";
}) {
  const iconTone = {
    default: "bg-brand-soft text-accent",
    expired: "bg-status-expired-soft text-status-expired",
    soon: "bg-status-soon-soft text-status-soon",
    ok: "bg-status-ok-soft text-status-ok",
  }[tone];
  const card = (
    <div
      data-reveal
      className="group h-full rounded-card border border-line bg-surface p-5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/40"
    >
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-ink-muted">{label}</p>
        <span className={`flex h-9 w-9 items-center justify-center rounded-control ${iconTone} transition-transform duration-200 group-hover:scale-105`}>
          {icon}
        </span>
      </div>
      <p className="mt-3 text-3xl font-semibold tracking-tight text-ink">
        {value === null ? "—" : <CountUp value={value} />}
      </p>
      {hint ? <p className="mt-1.5 text-xs text-ink-muted">{hint}</p> : null}
    </div>
  );
  return href ? (
    <Link href={href} className="block rounded-card focus-visible:outline-offset-2">
      {card}
    </Link>
  ) : (
    card
  );
}
