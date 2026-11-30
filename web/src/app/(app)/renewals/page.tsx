import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Reveal } from "@/components/motion/reveal";
import { EmptyState } from "@/components/ui/empty-state";
import { HistoryIcon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { PAGE_SIZE, Pagination } from "@/components/ui/pagination";
import { formatDate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Renewal history" };

export default function RenewalsPage(props: PageProps<"/renewals">) {
  return (
    <Suspense fallback={<div className="h-72 animate-pulse rounded-card border border-line bg-surface" aria-hidden="true" />}>
      <RenewalsContent searchParams={props.searchParams} />
    </Suspense>
  );
}

type Row = {
  id: number;
  lto_id: number;
  renewed_on: string;
  previous_reference: string | null;
  previous_expiry_date: string;
  new_reference: string | null;
  new_expiry_date: string;
  renewed_by: string | null;
  notes: string | null;
  branch: { branch_name: string; company: { company_name: string } | null } | null;
};

async function RenewalsContent({ searchParams }: { searchParams: PageProps<"/renewals">["searchParams"] }) {
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(typeof sp.page === "string" ? sp.page : "1", 10) || 1);
  const from = (page - 1) * PAGE_SIZE;

  const supabase = await createClient();
  const { data, count, error } = await supabase
    .from("lto_renewal_history")
    .select(
      "id, lto_id, renewed_on, previous_reference, previous_expiry_date, new_reference, new_expiry_date, renewed_by, notes, branch:branches(branch_name, company:companies(company_name))",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .range(from, from + PAGE_SIZE - 1);

  if (error?.code === "PGRST103") redirect("/renewals");
  const rows = (data ?? []) as unknown as Row[];

  const ids = [...new Set(rows.map((r) => r.renewed_by).filter((x): x is string => Boolean(x)))];
  const names = new Map<string, string>();
  if (ids.length) {
    const { data: people } = await supabase.from("profiles").select("id, full_name, email").in("id", ids);
    for (const p of people ?? []) names.set(p.id, p.full_name || p.email || "Staff member");
  }

  return (
    <Reveal className="space-y-6">
      <PageHeader
        title="Renewal history"
        description="Every renewal ever recorded, newest first. Entries are permanent and cannot be edited."
      />

      {error ? (
        <p role="alert" className="rounded-card border border-status-expired/20 bg-status-expired-soft p-4 text-sm text-status-expired">
          The renewal history could not be loaded. Refresh the page; if it keeps happening, tell your administrator.
        </p>
      ) : rows.length === 0 ? (
        <div data-reveal>
          <EmptyState icon={<HistoryIcon />} title="No renewals recorded yet">
            When staff use Renew on an LTO record, each renewal is listed here with the old and new dates.
          </EmptyState>
        </div>
      ) : (
        <ul data-reveal className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/ltos/${r.lto_id}`} className="block px-5 py-4 transition-colors hover:bg-brand-soft">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold [overflow-wrap:anywhere]">
                    {r.branch?.company?.company_name ?? "Company unavailable"}
                    <span className="font-normal text-ink-muted"> · {r.branch?.branch_name ?? "Branch unavailable"}</span>
                  </p>
                  <p className="text-xs text-ink-muted">
                    {formatDate(r.renewed_on)}
                    {r.renewed_by ? ` · ${names.get(r.renewed_by) ?? "a staff member"}` : ""}
                  </p>
                </div>
                <p className="mt-1 text-sm">
                  {formatDate(r.previous_expiry_date)} <span aria-hidden="true">→</span>
                  <span className="sr-only"> renewed to </span> {formatDate(r.new_expiry_date)}
                  {r.new_reference ? <span className="text-ink-muted"> · {r.new_reference}</span> : null}
                </p>
                {r.notes ? <p className="mt-1 text-sm text-ink-muted [overflow-wrap:anywhere]">{r.notes}</p> : null}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Pagination basePath="/renewals" page={page} total={count ?? 0} params={{}} />
    </Reveal>
  );
}
