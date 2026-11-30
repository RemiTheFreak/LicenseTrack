import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Reveal } from "@/components/motion/reveal";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ExpiryBadge } from "@/components/ui/expiry-badge";
import { LicenceIcon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { PAGE_SIZE, Pagination } from "@/components/ui/pagination";
import { Pill } from "@/components/ui/pill";
import { SearchBox } from "@/components/ui/search-box";
import { type ExpiryBucket, formatDate, isExpiryBucket } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { cleanSearch } from "@/lib/validation/records";

export const metadata: Metadata = { title: "LTO records" };

export default function LtosPage(props: PageProps<"/ltos">) {
  return (
    <Suspense fallback={<div className="h-72 animate-pulse rounded-card border border-line bg-surface" aria-hidden="true" />}>
      <LtosContent searchParams={props.searchParams} />
    </Suspense>
  );
}

type Row = {
  lto_id: number;
  company_id: number;
  company_name: string;
  branch_name: string;
  company_email: string | null;
  lto_reference: string | null;
  expiry_date: string;
  renewal_status: string;
  days_left: number;
  expiry_bucket: string;
};

const FILTERS: { key: string; label: string; stat: string | null }[] = [
  { key: "all", label: "All active", stat: "active_ltos" },
  { key: "expired", label: "Expired", stat: "expired" },
  { key: "within_7", label: "Within 7 days", stat: "expiring_7_days" },
  { key: "within_30", label: "Within 30 days", stat: "expiring_30_days" },
  { key: "ok", label: "Valid", stat: "healthy" },
  { key: "cancelled", label: "Cancelled", stat: null },
];

async function LtosContent({ searchParams }: { searchParams: PageProps<"/ltos">["searchParams"] }) {
  const sp = await searchParams;
  const q = cleanSearch(typeof sp.q === "string" ? sp.q : "");
  const filter = typeof sp.f === "string" && FILTERS.some((f) => f.key === sp.f) ? sp.f : "all";
  const page = Math.max(1, Number.parseInt(typeof sp.page === "string" ? sp.page : "1", 10) || 1);
  const from = (page - 1) * PAGE_SIZE;

  const supabase = await createClient();
  let query = supabase
    .from("v_lto_overview")
    .select(
      "lto_id, company_id, company_name, branch_name, company_email, lto_reference, expiry_date, renewal_status, days_left, expiry_bucket",
      { count: "exact" },
    )
    // Oldest expiry first: expired ones (longest overdue first), then the soonest to expire.
    .order("expiry_date", { ascending: true })
    .order("lto_id", { ascending: true })
    .range(from, from + PAGE_SIZE - 1);
  query = filter === "all" ? query.neq("expiry_bucket", "cancelled") : query.eq("expiry_bucket", filter);
  if (q) {
    query = query.or(`company_name.ilike.%${q}%,branch_name.ilike.%${q}%,lto_reference.ilike.%${q}%`);
  }

  const [{ data, count, error }, { data: stats }] = await Promise.all([
    query,
    supabase.from("v_dashboard_stats").select("*").maybeSingle(),
  ]);

  if (error?.code === "PGRST103") {
    const back = new URLSearchParams();
    if (q) back.set("q", q);
    if (filter !== "all") back.set("f", filter);
    redirect(back.size ? `/ltos?${back}` : "/ltos");
  }
  const rows = (data ?? []) as unknown as Row[];
  const counts = (stats ?? {}) as Record<string, number | null>;

  return (
    <Reveal className="space-y-6">
      <PageHeader
        title="LTO records"
        description="Licences to Operate, with the ones that need attention first."
        actions={
          <Link href="/ltos/new" className={buttonClass()}>
            Add LTO record
          </Link>
        }
      />

      <div data-reveal className="space-y-4">
        <nav aria-label="Filter by expiry" className="flex flex-wrap gap-2">
          {FILTERS.map((f) => {
            const active = f.key === filter;
            const n = f.stat ? counts[f.stat] : null;
            const href = `/ltos?${new URLSearchParams({ ...(f.key === "all" ? {} : { f: f.key }), ...(q ? { q } : {}) })}`;
            return (
              <Link
                key={f.key}
                href={href.endsWith("?") ? "/ltos" : href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  active
                    ? "border-brand bg-brand text-brand-fg"
                    : "border-line-strong bg-surface text-ink-muted hover:border-accent/50 hover:text-ink"
                }`}
              >
                {f.label}
                {typeof n === "number" ? (
                  <span className={`rounded-full px-1.5 text-xs ${active ? "bg-white/20" : "bg-surface-sunken"}`}>{n}</span>
                ) : null}
              </Link>
            );
          })}
        </nav>
        <SearchBox
          placeholder="Search company, branch or reference"
          defaultValue={q}
          hidden={{ f: filter === "all" ? undefined : filter }}
          label="Search LTO records"
        />
      </div>

      {error ? (
        <p role="alert" className="rounded-card border border-status-expired/20 bg-status-expired-soft p-4 text-sm text-status-expired">
          The LTO records could not be loaded. Refresh the page; if it keeps happening, tell your administrator.
        </p>
      ) : rows.length === 0 ? (
        <div data-reveal>
          <EmptyState
            icon={<LicenceIcon />}
            title={q ? "No LTO records match your search" : filter === "all" ? "No LTO records yet" : "Nothing in this group"}
            action={
              !q && filter === "all" ? (
                <Link href="/ltos/new" className={buttonClass()}>
                  Add the first LTO record
                </Link>
              ) : undefined
            }
          >
            {q
              ? "Try a shorter search, or pick a different filter."
              : filter === "all"
                ? "Add a company and a branch first, then record the branch's licence."
                : "Good news: no LTO falls in this group right now."}
          </EmptyState>
        </div>
      ) : (
        <ul data-reveal className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
          {rows.map((r) => {
            const bucket: ExpiryBucket = isExpiryBucket(r.expiry_bucket) ? r.expiry_bucket : "ok";
            return (
              <li key={r.lto_id}>
                <Link
                  href={`/ltos/${r.lto_id}`}
                  className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-4 transition-colors hover:bg-brand-soft"
                >
                  <div className="min-w-0">
                    <p className="font-semibold [overflow-wrap:anywhere]">{r.company_name}</p>
                    <p className="mt-0.5 text-sm text-ink-muted [overflow-wrap:anywhere]">
                      {r.branch_name} · {r.lto_reference || "No reference yet"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {r.renewal_status === "renewal_in_progress" ? <Pill tone="ok">Renewal in progress</Pill> : null}
                    {bucket !== "cancelled" && !r.company_email ? <Pill tone="warn">No client email</Pill> : null}
                    <span className="text-sm text-ink-muted">{formatDate(r.expiry_date)}</span>
                    <ExpiryBadge bucket={bucket} daysLeft={r.days_left} />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <Pagination
        basePath="/ltos"
        page={page}
        total={count ?? 0}
        params={{ q: q || undefined, f: filter === "all" ? undefined : filter }}
      />
    </Reveal>
  );
}
