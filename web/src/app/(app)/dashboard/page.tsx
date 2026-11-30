import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Reveal } from "@/components/motion/reveal";
import { buttonClass } from "@/components/ui/button";
import { ExpiryBadge } from "@/components/ui/expiry-badge";
import {
  BellIcon,
  BuildingIcon,
  CalendarIcon,
  HistoryIcon,
  LicenceIcon,
  PinIcon,
  ShieldCheckIcon,
} from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { Pill } from "@/components/ui/pill";
import { StatCard } from "@/components/ui/stat-card";
import { type ExpiryBucket, formatDate, isExpiryBucket } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}

type Stats = {
  companies: number;
  branches: number;
  active_ltos: number;
  expired: number;
  expiring_7_days: number;
  expiring_30_days: number;
  healthy: number;
  renewals_in_progress: number;
  active_ltos_without_client_email: number;
};

type AttentionRow = {
  lto_id: number;
  company_name: string;
  branch_name: string;
  lto_reference: string | null;
  expiry_date: string;
  days_left: number;
  expiry_bucket: string;
  renewal_status: string;
  company_email: string | null;
};

type RecentRenewal = {
  id: number;
  lto_id: number;
  renewed_on: string;
  previous_expiry_date: string;
  new_expiry_date: string;
  branch: { branch_name: string; company: { company_name: string } | null } | null;
};

async function DashboardContent() {
  const supabase = await createClient();

  // Verified read of the session. The proxy already blocks signed-out visitors;
  // this re-check keeps the page safe even if the proxy were bypassed.
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/login");

  // Everything is read through Row Level Security as the signed-in user.
  const [statsRes, attentionRes, renewalsRes] = await Promise.all([
    supabase.from("v_dashboard_stats").select("*").maybeSingle(),
    supabase
      .from("v_lto_overview")
      .select("lto_id, company_name, branch_name, lto_reference, expiry_date, days_left, expiry_bucket, renewal_status, company_email")
      .in("expiry_bucket", ["expired", "within_7", "within_30"])
      .order("expiry_date", { ascending: true })
      .order("lto_id", { ascending: true })
      .limit(8),
    supabase
      .from("lto_renewal_history")
      .select("id, lto_id, renewed_on, previous_expiry_date, new_expiry_date, branch:branches(branch_name, company:companies(company_name))")
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  const stats = statsRes.data as Stats | null;
  const failed = [
    statsRes.error ? "statistics" : null,
    attentionRes.error ? "the attention list" : null,
    renewalsRes.error ? "recent renewals" : null,
  ].filter((x): x is string => x !== null);

  const attention = (attentionRes.data ?? []) as unknown as AttentionRow[];
  const renewals = (renewalsRes.data ?? []) as unknown as RecentRenewal[];
  const n = (key: keyof Stats) => (stats ? Number(stats[key] ?? 0) : null);
  const needing = (n("expired") ?? 0) + (n("expiring_7_days") ?? 0) + (n("expiring_30_days") ?? 0);

  return (
    <Reveal className="space-y-8">
      <PageHeader
        title="Dashboard"
        description="Your clients and licences at a glance."
        actions={
          <Link href="/ltos/new" className={buttonClass()}>
            Add LTO record
          </Link>
        }
      />

      {failed.length ? (
        <p
          role="alert"
          data-reveal
          className="rounded-card border border-status-expired/20 bg-status-expired-soft p-4 text-sm text-status-expired"
        >
          Could not read {failed.join(", ")}. Refresh the page; if it keeps happening, tell your administrator.
        </p>
      ) : null}

      <section data-reveal aria-labelledby="expiry-heading" className="space-y-3">
        <h2 id="expiry-heading" className="text-sm font-semibold">
          Licence expiry
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Expired" tone="expired" icon={<LicenceIcon />} value={n("expired")} href="/ltos?f=expired" hint="Staff follow-up needed" />
          <StatCard label="Within 7 days" tone="expired" icon={<BellIcon />} value={n("expiring_7_days")} href="/ltos?f=within_7" hint="Includes expiring today" />
          <StatCard label="Within 30 days" tone="soon" icon={<CalendarIcon />} value={n("expiring_30_days")} href="/ltos?f=within_30" />
          <StatCard label="Valid" tone="ok" icon={<ShieldCheckIcon />} value={n("healthy")} href="/ltos?f=ok" hint="More than 30 days left" />
        </div>
      </section>

      <section data-reveal aria-labelledby="attention-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="attention-heading" className="text-base font-semibold">
            Needs attention {needing > 0 ? <span className="font-normal text-ink-muted">({needing})</span> : null}
          </h2>
          {needing > attention.length ? (
            <Link href="/ltos" className="text-sm text-accent underline-offset-2 hover:underline">
              See all {needing}
            </Link>
          ) : null}
        </div>
        {attention.length === 0 ? (
          <p className="rounded-card border border-dashed border-line-strong bg-surface p-5 text-sm text-ink-muted">
            {attentionRes.error
              ? "The list could not be loaded."
              : "Nothing needs attention right now. No licence is expired or due within 30 days."}
          </p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
            {attention.map((r) => {
              const bucket: ExpiryBucket = isExpiryBucket(r.expiry_bucket) ? r.expiry_bucket : "ok";
              return (
                <li key={r.lto_id}>
                  <Link
                    href={`/ltos/${r.lto_id}`}
                    className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-3.5 transition-colors hover:bg-brand-soft"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold [overflow-wrap:anywhere]">{r.company_name}</p>
                      <p className="mt-0.5 text-sm text-ink-muted [overflow-wrap:anywhere]">
                        {r.branch_name} · {r.lto_reference || "No reference yet"}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {r.renewal_status === "renewal_in_progress" ? <Pill tone="ok">Renewal in progress</Pill> : null}
                      {!r.company_email ? <Pill tone="warn">No client email</Pill> : null}
                      <span className="text-sm text-ink-muted">{formatDate(r.expiry_date)}</span>
                      <ExpiryBadge bucket={bucket} daysLeft={r.days_left} />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section data-reveal aria-labelledby="overview-heading" className="space-y-3">
        <h2 id="overview-heading" className="text-sm font-semibold">
          Overview
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Companies" icon={<BuildingIcon />} value={n("companies")} href="/companies" />
          <StatCard label="Branches" icon={<PinIcon />} value={n("branches")} href="/branches" />
          <StatCard label="Renewals in progress" icon={<HistoryIcon />} value={n("renewals_in_progress")} href="/ltos" />
          <StatCard
            label="LTOs with no client email"
            tone={(n("active_ltos_without_client_email") ?? 0) > 0 ? "soon" : "default"}
            icon={<BellIcon />}
            value={n("active_ltos_without_client_email")}
            hint="No reminder can be sent for these"
            href="/companies"
          />
        </div>
      </section>

      <section data-reveal aria-labelledby="recent-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="recent-heading" className="text-base font-semibold">
            Recent renewals
          </h2>
          {renewals.length > 0 ? (
            <Link href="/renewals" className="text-sm text-accent underline-offset-2 hover:underline">
              Full history
            </Link>
          ) : null}
        </div>
        {renewals.length === 0 ? (
          <p className="rounded-card border border-dashed border-line-strong bg-surface p-5 text-sm text-ink-muted">
            No renewals recorded yet.
          </p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
            {renewals.map((r) => (
              <li key={r.id}>
                <Link href={`/ltos/${r.lto_id}`} className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-3.5 transition-colors hover:bg-brand-soft">
                  <p className="text-sm font-medium [overflow-wrap:anywhere]">
                    {r.branch?.company?.company_name ?? "Company unavailable"}
                    <span className="font-normal text-ink-muted"> · {r.branch?.branch_name ?? "Branch unavailable"}</span>
                  </p>
                  <p className="text-sm text-ink-muted">
                    {formatDate(r.previous_expiry_date)} <span aria-hidden="true">→</span>
                    <span className="sr-only"> renewed to </span> {formatDate(r.new_expiry_date)}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Reveal>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-8" aria-hidden="true">
      <div className="space-y-2">
        <div className="h-7 w-40 animate-pulse rounded-control bg-line" />
        <div className="h-4 w-64 animate-pulse rounded-control bg-line" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[7.5rem] animate-pulse rounded-card border border-line bg-surface" />
        ))}
      </div>
      <div className="h-56 animate-pulse rounded-card border border-line bg-surface" />
    </div>
  );
}
