import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Reveal } from "@/components/motion/reveal";
import { buttonClass } from "@/components/ui/button";
import { ExpiryBadge } from "@/components/ui/expiry-badge";
import { PageHeader } from "@/components/ui/page-header";
import { Pill } from "@/components/ui/pill";
import {
  daysUntil,
  expiryBucket,
  formatDate,
  type WorkflowStatus,
} from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { parseId } from "@/lib/validation/records";

export const metadata: Metadata = { title: "LTO record" };

export default function LtoPage(props: PageProps<"/ltos/[id]">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-card border border-line bg-surface" aria-hidden="true" />}>
      <LtoContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

const STATUS_LABEL: Record<string, string> = {
  active: "Active",
  renewal_in_progress: "Renewal in progress",
  cancelled: "Cancelled",
};

async function LtoContent({
  params,
  searchParams,
}: {
  params: PageProps<"/ltos/[id]">["params"];
  searchParams: PageProps<"/ltos/[id]">["searchParams"];
}) {
  const id = parseId((await params).id);
  if (id === null) notFound();
  const sp = await searchParams;
  const justRenewed = sp.renewed === "1";

  const supabase = await createClient();
  const [{ data: lto }, { data: history }] = await Promise.all([
    supabase
      .from("lto_records")
      .select(
        "id, lto_reference, issue_date, expiry_date, renewal_status, notes, updated_at, branch:branches(id, branch_name, address, archived_at, company:companies(id, company_name, email, archived_at))",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("lto_renewal_history")
      .select("id, renewed_on, previous_reference, previous_issue_date, previous_expiry_date, new_reference, new_issue_date, new_expiry_date, renewed_by, notes, created_at")
      .eq("lto_id", id)
      .order("created_at", { ascending: false }),
  ]);
  if (!lto) notFound();

  const branch = lto.branch as unknown as {
    id: number;
    branch_name: string;
    address: string | null;
    archived_at: string | null;
    company: { id: number; company_name: string; email: string | null; archived_at: string | null } | null;
  } | null;
  const company = branch?.company ?? null;
  const archived = Boolean(branch?.archived_at || company?.archived_at);

  const status = (lto.renewal_status as WorkflowStatus) ?? "active";
  const daysLeft = daysUntil(lto.expiry_date);
  const bucket = expiryBucket(daysLeft, status);

  // Names of the staff who recorded each renewal (staff may read all profiles).
  const rows = history ?? [];
  const ids = [...new Set(rows.map((h) => h.renewed_by).filter((x): x is string => Boolean(x)))];
  const names = new Map<string, string>();
  if (ids.length) {
    const { data: people } = await supabase.from("profiles").select("id, full_name, email").in("id", ids);
    for (const p of people ?? []) names.set(p.id, p.full_name || p.email || "Staff member");
  }

  const canChange = !archived;
  const canRenew = canChange && status !== "cancelled";

  return (
    <Reveal className="space-y-6">
      <PageHeader
        title={company?.company_name ?? "LTO record"}
        description={branch ? `${branch.branch_name}${branch.address ? ` — ${branch.address}` : ""}` : undefined}
        back={{ href: "/ltos", label: "LTO records" }}
        badge={archived ? <Pill>Archived</Pill> : undefined}
        actions={
          canChange ? (
            <>
              {canRenew ? (
                <Link href={`/ltos/${id}/renew`} className={buttonClass()}>
                  Renew
                </Link>
              ) : null}
              <Link href={`/ltos/${id}/edit`} className={buttonClass({ variant: "secondary" })}>
                Edit
              </Link>
            </>
          ) : null
        }
      />

      {justRenewed ? (
        <p
          role="status"
          data-reveal
          className="rounded-card border border-accent/30 bg-brand-soft px-4 py-3 text-sm font-medium text-brand-soft-ink"
        >
          Renewal recorded. The new dates are below and the change is saved in the renewal history.
        </p>
      ) : null}

      <section data-reveal aria-labelledby="lto-heading" className="rounded-card border border-line bg-surface p-5 shadow-card sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="lto-heading" className="text-sm font-semibold">
            Licence to Operate
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {status === "renewal_in_progress" ? <Pill tone="ok">Renewal in progress</Pill> : null}
            <ExpiryBadge bucket={bucket} daysLeft={daysLeft} />
          </div>
        </div>
        <dl className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-3">
          <Item label="Reference" value={lto.lto_reference} empty="Not recorded yet" />
          <Item label="Issue date" value={lto.issue_date ? formatDate(lto.issue_date) : null} empty="Not recorded" />
          <Item label="Expiry date" value={formatDate(lto.expiry_date)} />
          <Item label="Status" value={STATUS_LABEL[status] ?? status} />
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">Company</dt>
            <dd className="mt-1 text-sm">
              {company ? (
                <Link href={`/companies/${company.id}`} className="text-accent underline-offset-2 hover:underline">
                  {company.company_name}
                </Link>
              ) : (
                <span className="text-ink-muted">Unavailable</span>
              )}
            </dd>
          </div>
          <Item
            label="Client email for reminders"
            value={company?.email ?? null}
            empty="None. No reminder can be sent until the company has an email."
          />
        </dl>
        {lto.notes ? (
          <div className="mt-5 border-t border-line pt-4">
            <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">Notes</p>
            <p className="mt-1 whitespace-pre-line text-sm [overflow-wrap:anywhere]">{lto.notes}</p>
          </div>
        ) : null}
        {status === "cancelled" ? (
          <p className="mt-5 border-t border-line pt-4 text-sm text-ink-muted">
            This LTO is cancelled, so it is left out of reminders and expiry counts. To renew it, edit it and set the status back to Active.
          </p>
        ) : null}
      </section>

      <section data-reveal aria-labelledby="history-heading" className="space-y-3">
        <h2 id="history-heading" className="text-base font-semibold">
          Renewal history <span className="font-normal text-ink-muted">({rows.length})</span>
        </h2>
        {rows.length === 0 ? (
          <p className="rounded-card border border-dashed border-line-strong bg-surface p-5 text-sm text-ink-muted">
            No renewals recorded yet. When you use Renew, each one is saved here permanently.
          </p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
            {rows.map((h) => (
              <li key={h.id} className="px-5 py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm font-medium">
                    {formatDate(h.previous_expiry_date)} <span aria-hidden="true">→</span>
                    <span className="sr-only"> renewed to </span> {formatDate(h.new_expiry_date)}
                  </p>
                  <p className="text-xs text-ink-muted">
                    Recorded {formatDate(h.renewed_on)}
                    {h.renewed_by ? ` by ${names.get(h.renewed_by) ?? "a staff member"}` : ""}
                  </p>
                </div>
                <p className="mt-1 text-sm text-ink-muted [overflow-wrap:anywhere]">
                  Reference {h.previous_reference || "none"}
                  {h.new_reference && h.new_reference !== h.previous_reference ? ` → ${h.new_reference}` : ""}
                  {h.new_issue_date ? ` · issued ${formatDate(h.new_issue_date)}` : ""}
                </p>
                {h.notes ? <p className="mt-1 whitespace-pre-line text-sm [overflow-wrap:anywhere]">{h.notes}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </Reveal>
  );
}

function Item({ label, value, empty = "Not set" }: { label: string; value: string | null; empty?: string }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">{label}</dt>
      <dd className="mt-1 text-sm [overflow-wrap:anywhere]">
        {value ? value : <span className="text-ink-muted">{empty}</span>}
      </dd>
    </div>
  );
}
