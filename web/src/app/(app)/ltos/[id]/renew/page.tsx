import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { RenewForm } from "@/components/lto-forms";
import { Reveal } from "@/components/motion/reveal";
import { buttonClass } from "@/components/ui/button";
import { ExpiryBadge } from "@/components/ui/expiry-badge";
import { PageHeader } from "@/components/ui/page-header";
import { daysUntil, expiryBucket, formatDate, type WorkflowStatus } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { parseId } from "@/lib/validation/records";
import { renewLto } from "../../actions";

export const metadata: Metadata = { title: "Renew LTO" };

export default function RenewLtoPage(props: PageProps<"/ltos/[id]/renew">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-card border border-line bg-surface" aria-hidden="true" />}>
      <RenewContent params={props.params} />
    </Suspense>
  );
}

async function RenewContent({ params }: { params: PageProps<"/ltos/[id]/renew">["params"] }) {
  const id = parseId((await params).id);
  if (id === null) notFound();

  const supabase = await createClient();
  const { data: lto } = await supabase
    .from("lto_records")
    .select(
      "id, lto_reference, expiry_date, renewal_status, branch:branches(branch_name, archived_at, company:companies(company_name, archived_at))",
    )
    .eq("id", id)
    .maybeSingle();
  if (!lto) notFound();

  const branch = lto.branch as unknown as {
    branch_name: string;
    archived_at: string | null;
    company: { company_name: string; archived_at: string | null } | null;
  } | null;
  if (branch?.archived_at || branch?.company?.archived_at) redirect(`/ltos/${id}`);

  const status = lto.renewal_status as WorkflowStatus;
  const daysLeft = daysUntil(lto.expiry_date);

  return (
    <Reveal className="max-w-2xl space-y-6">
      <PageHeader
        title="Renew LTO"
        description={branch ? `${branch.company?.company_name ?? ""} · ${branch.branch_name}` : undefined}
        back={{ href: `/ltos/${id}`, label: "Back to LTO record" }}
      />

      <section data-reveal className="rounded-card border border-line bg-surface p-5 shadow-card sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-control border border-line bg-surface-sunken px-4 py-3 text-sm">
          <p>
            Current expiry: <strong>{formatDate(lto.expiry_date)}</strong>
            {lto.lto_reference ? <span className="text-ink-muted"> · {lto.lto_reference}</span> : null}
          </p>
          <ExpiryBadge bucket={expiryBucket(daysLeft, status)} daysLeft={daysLeft} />
        </div>

        {status === "cancelled" ? (
          <div className="space-y-3 text-sm">
            <p>A cancelled LTO cannot be renewed. Set its status back to Active first, then renew it.</p>
            <Link href={`/ltos/${id}/edit`} className={buttonClass({ variant: "secondary" })}>
              Edit status
            </Link>
          </div>
        ) : (
          <RenewForm
            action={renewLto.bind(null, id)}
            currentReference={lto.lto_reference}
            cancelHref={`/ltos/${id}`}
          />
        )}
      </section>
    </Reveal>
  );
}
