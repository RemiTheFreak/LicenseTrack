import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArchiveControl } from "@/components/archive-control";
import { Reveal } from "@/components/motion/reveal";
import { BranchForm } from "@/components/record-forms";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PinIcon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { Pill } from "@/components/ui/pill";
import { getSessionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { parseId } from "@/lib/validation/records";
import { createBranch, setBranchArchived, setCompanyArchived } from "../actions";

export const metadata: Metadata = { title: "Company" };

export default function CompanyPage(props: PageProps<"/companies/[id]">) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <CompanyContent params={props.params} />
    </Suspense>
  );
}

async function CompanyContent({ params }: { params: PageProps<"/companies/[id]">["params"] }) {
  const id = parseId((await params).id);
  if (id === null) notFound();

  const supabase = await createClient();
  const [{ data: company }, { data: branches }, user] = await Promise.all([
    supabase
      .from("companies")
      .select("id, company_name, contact_name, phone, email, notes, archived_at")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("branches")
      .select("id, branch_name, address, archived_at")
      .eq("company_id", id)
      .order("branch_name"),
    getSessionUser(),
  ]);
  if (!company) notFound();

  const isArchived = Boolean(company.archived_at);
  const all = branches ?? [];
  const active = all.filter((b) => !b.archived_at);
  const archivedBranches = all.filter((b) => b.archived_at);

  return (
    <Reveal className="space-y-6">
      <PageHeader
        title={company.company_name}
        back={{ href: "/companies", label: "Companies" }}
        badge={isArchived ? <Pill>Archived</Pill> : undefined}
        actions={
          <>
            {!isArchived ? (
              <Link href={`/companies/${id}/edit`} className={buttonClass({ variant: "secondary" })}>
                Edit
              </Link>
            ) : null}
            {user?.isAdmin ? (
              <ArchiveControl
                action={setCompanyArchived.bind(null, id, isArchived)}
                restore={isArchived}
                subject={company.company_name}
                warning="It and its branches will disappear from the lists. Nothing is deleted, and an administrator can restore them."
              />
            ) : null}
          </>
        }
      />

      <section data-reveal aria-labelledby="details-heading" className="rounded-card border border-line bg-surface p-5 shadow-card sm:p-6">
        <h2 id="details-heading" className="text-sm font-semibold">
          Contact details
        </h2>
        <dl className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-3">
          <Detail label="Contact person" value={company.contact_name} />
          <Detail label="Phone" value={company.phone} />
          <Detail
            label="Email"
            value={company.email}
            empty="No email. Reminders cannot be sent until one is added."
            href={company.email ? `mailto:${company.email}` : undefined}
          />
        </dl>
        {company.notes ? (
          <div className="mt-5 border-t border-line pt-4">
            <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">Notes</p>
            <p className="mt-1 whitespace-pre-line text-sm [overflow-wrap:anywhere]">{company.notes}</p>
          </div>
        ) : null}
      </section>

      <section data-reveal aria-labelledby="branches-heading" className="space-y-4">
        <h2 id="branches-heading" className="text-base font-semibold">
          Branches <span className="font-normal text-ink-muted">({active.length})</span>
        </h2>

        {active.length === 0 ? (
          <EmptyState icon={<PinIcon />} title="No branches yet">
            {isArchived
              ? "This company is archived. Restore it to add branches."
              : "Add each filling station that needs its own licence."}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
            {active.map((b) => (
              <li key={b.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
                <div className="min-w-0">
                  <p className="font-medium [overflow-wrap:anywhere]">{b.branch_name}</p>
                  <p className="mt-0.5 text-sm text-ink-muted [overflow-wrap:anywhere]">
                    {b.address || "No address"}
                  </p>
                </div>
                <div className="flex flex-wrap items-start gap-2">
                  <Link href={`/branches/${b.id}/edit`} className={buttonClass({ variant: "secondary", size: "sm" })}>
                    Edit
                  </Link>
                  {user?.isAdmin ? (
                    <ArchiveControl
                      size="sm"
                      action={setBranchArchived.bind(null, b.id, false)}
                      subject={b.branch_name}
                    />
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}

        {!isArchived ? (
          <div className="rounded-card border border-line bg-surface p-5 shadow-card sm:p-6">
            <h3 className="text-sm font-semibold">Add a branch</h3>
            <div className="mt-4">
              {/* The key remounts the form after each save so its fields start empty. */}
              <BranchForm
                key={all.length}
                compact
                action={createBranch.bind(null, id)}
                submitLabel="Add branch"
              />
            </div>
          </div>
        ) : null}

        {archivedBranches.length > 0 && !isArchived ? (
          <details className="rounded-card border border-line bg-surface p-4 shadow-card">
            <summary className="cursor-pointer text-sm font-medium">
              Archived branches ({archivedBranches.length})
            </summary>
            <ul className="mt-3 divide-y divide-line">
              {archivedBranches.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <p className="text-sm text-ink-muted [overflow-wrap:anywhere]">{b.branch_name}</p>
                  {user?.isAdmin ? (
                    <ArchiveControl
                      size="sm"
                      restore
                      action={setBranchArchived.bind(null, b.id, true)}
                      subject={b.branch_name}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </section>
    </Reveal>
  );
}

function Detail({
  label,
  value,
  empty = "Not set",
  href,
}: {
  label: string;
  value: string | null;
  empty?: string;
  href?: string;
}) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-ink-muted">{label}</dt>
      <dd className="mt-1 text-sm [overflow-wrap:anywhere]">
        {value ? (
          href ? (
            <a href={href} className="text-accent underline-offset-2 hover:underline">
              {value}
            </a>
          ) : (
            value
          )
        ) : (
          <span className="text-ink-muted">{empty}</span>
        )}
      </dd>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      <div className="h-8 w-64 animate-pulse rounded-control bg-line" />
      <div className="h-40 animate-pulse rounded-card border border-line bg-surface" />
      <div className="h-48 animate-pulse rounded-card border border-line bg-surface" />
    </div>
  );
}
