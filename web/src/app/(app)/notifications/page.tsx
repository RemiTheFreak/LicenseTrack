import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ClaimButton } from "@/components/claim-button";
import { Reveal } from "@/components/motion/reveal";
import { EmptyState } from "@/components/ui/empty-state";
import { BellIcon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { formatDate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { claimNotification, releaseNotification } from "./actions";

export const metadata: Metadata = { title: "Notifications" };

export default function NotificationsPage() {
  return (
    <Suspense fallback={<div className="h-72 animate-pulse rounded-card border border-line bg-surface" aria-hidden="true" />}>
      <NotificationsContent />
    </Suspense>
  );
}

type Alert = {
  id: number;
  type: string;
  severity: "info" | "warning" | "critical";
  title: string;
  body: string | null;
  lto_id: number | null;
  created_at: string;
  acknowledged_at: string | null;
  acknowledged_by: string | null;
  resolved_at: string | null;
};

const SELECT = "id, type, severity, title, body, lto_id, created_at, acknowledged_at, acknowledged_by, resolved_at";

/** Lagos calendar date of a timestamp, for display. */
function dayOf(timestamp: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date(timestamp));
}

function SeverityMark({ severity }: { severity: Alert["severity"] }) {
  const style =
    severity === "critical"
      ? "bg-status-expired-soft text-status-expired"
      : severity === "warning"
        ? "bg-status-soon-soft text-status-soon"
        : "bg-status-neutral-soft text-status-neutral";
  const text = severity === "critical" ? "Urgent" : severity === "warning" ? "Soon" : "Info";
  const marker = severity === "critical" ? "!" : severity === "warning" ? "▲" : "i";
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${style}`}>
      <span aria-hidden="true" className="text-[0.65rem] leading-none">{marker}</span>
      {text}
    </span>
  );
}

async function NotificationsContent() {
  const supabase = await createClient();

  // Bring the stored alerts up to date with today's licence dates. Safe to run
  // any number of times; the daily reminder job will do the same.
  const { error: refreshError } = await supabase.rpc("refresh_notifications");

  const [open, cleared] = await Promise.all([
    supabase.from("notifications").select(SELECT).is("resolved_at", null).order("created_at", { ascending: false }).limit(200),
    supabase.from("notifications").select(SELECT).not("resolved_at", "is", null).order("resolved_at", { ascending: false }).limit(10),
  ]);

  const loadFailed = Boolean(open.error);
  // Most urgent first: severity, then already-expired before about-to-expire,
  // then the oldest alert first (it has been waiting longest).
  const openAlerts = ((open.data ?? []) as Alert[]).sort((a, b) => {
    const severity = (s: Alert["severity"]) => (s === "critical" ? 0 : s === "warning" ? 1 : 2);
    const kind = (t: string) => (t === "lto_expired" ? 0 : 1);
    return severity(a.severity) - severity(b.severity) || kind(a.type) - kind(b.type) || a.id - b.id;
  });
  const unclaimed = openAlerts.filter((a) => !a.acknowledged_at);
  const claimed = openAlerts.filter((a) => a.acknowledged_at);
  const recent = (cleared.data ?? []) as Alert[];

  const ids = [...new Set(claimed.map((a) => a.acknowledged_by).filter((x): x is string => Boolean(x)))];
  const names = new Map<string, string>();
  if (ids.length) {
    const { data: people } = await supabase.from("profiles").select("id, full_name, email").in("id", ids);
    for (const p of people ?? []) names.set(p.id, p.full_name || p.email || "A staff member");
  }

  return (
    <Reveal className="space-y-6">
      <PageHeader
        title="Notifications"
        description="Licences that are expired or about to expire. Take an alert to show you are following it up. It clears by itself once the licence is renewed."
      />

      {refreshError ? (
        <p role="status" className="rounded-card border border-status-soon/30 bg-status-soon-soft p-4 text-sm text-status-soon">
          The alerts could not be brought up to date just now, so the list below may be out of date. Refresh the page to try again.
        </p>
      ) : null}

      {loadFailed ? (
        <p role="alert" className="rounded-card border border-status-expired/20 bg-status-expired-soft p-4 text-sm text-status-expired">
          The notifications could not be loaded. Refresh the page; if it keeps happening, tell your administrator.
        </p>
      ) : openAlerts.length === 0 ? (
        <div data-reveal>
          <EmptyState icon={<BellIcon />} title="Nothing needs attention">
            No licence is expired or within 30 days of expiry. New alerts appear here automatically.
          </EmptyState>
        </div>
      ) : (
        <>
          <section data-reveal aria-labelledby="unclaimed-heading" className="space-y-3">
            <h2 id="unclaimed-heading" className="text-sm font-semibold uppercase tracking-wide text-ink-muted">
              Needs someone ({unclaimed.length})
            </h2>
            {unclaimed.length === 0 ? (
              <p className="rounded-card border border-line bg-surface p-4 text-sm text-ink-muted">
                Every alert is being followed up.
              </p>
            ) : (
              <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
                {unclaimed.map((a) => (
                  <AlertRow key={a.id} alert={a}>
                    <ClaimButton action={claimNotification.bind(null, a.id)} label="I'm following up" />
                  </AlertRow>
                ))}
              </ul>
            )}
          </section>

          {claimed.length > 0 ? (
            <section data-reveal aria-labelledby="claimed-heading" className="space-y-3">
              <h2 id="claimed-heading" className="text-sm font-semibold uppercase tracking-wide text-ink-muted">
                Being followed up ({claimed.length})
              </h2>
              <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
                {claimed.map((a) => (
                  <AlertRow
                    key={a.id}
                    alert={a}
                    note={`${a.acknowledged_by ? (names.get(a.acknowledged_by) ?? "A staff member") : "A staff member"} is following this up · since ${formatDate(dayOf(a.acknowledged_at as string))}`}
                  >
                    <ClaimButton action={releaseNotification.bind(null, a.id)} label="Hand back" variant="secondary" />
                  </AlertRow>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}

      {recent.length > 0 ? (
        <section data-reveal aria-labelledby="cleared-heading" className="space-y-3">
          <h2 id="cleared-heading" className="text-sm font-semibold uppercase tracking-wide text-ink-muted">
            Recently cleared
          </h2>
          <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
            {recent.map((a) => (
              <li key={a.id} className="px-5 py-3 text-sm text-ink-muted">
                <span className="[overflow-wrap:anywhere]">{a.title}</span>
                <span className="ml-2 text-xs">cleared {formatDate(dayOf(a.resolved_at as string))}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </Reveal>
  );
}

function AlertRow({ alert, note, children }: { alert: Alert; note?: string; children: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-start justify-between gap-4 px-5 py-4">
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <SeverityMark severity={alert.severity} />
          <span className="text-xs text-ink-muted">raised {formatDate(dayOf(alert.created_at))}</span>
        </div>
        <p className="font-semibold [overflow-wrap:anywhere]">
          {alert.lto_id ? (
            <Link href={`/ltos/${alert.lto_id}`} className="hover:text-accent hover:underline">
              {alert.title}
            </Link>
          ) : (
            alert.title
          )}
        </p>
        {alert.body ? <p className="text-sm text-ink-muted [overflow-wrap:anywhere]">{alert.body}</p> : null}
        {note ? <p className="text-sm font-medium text-brand-soft-ink">{note}</p> : null}
      </div>
      <div className="shrink-0">{children}</div>
    </li>
  );
}
