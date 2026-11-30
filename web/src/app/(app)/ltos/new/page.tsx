import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LtoCreateForm, type BranchOption } from "@/components/lto-forms";
import { Reveal } from "@/components/motion/reveal";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PinIcon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { createClient } from "@/lib/supabase/server";
import { parseId } from "@/lib/validation/records";
import { createLto } from "../actions";

export const metadata: Metadata = { title: "Add LTO record" };

export default function NewLtoPage(props: PageProps<"/ltos/new">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-card border border-line bg-surface" aria-hidden="true" />}>
      <NewLtoContent searchParams={props.searchParams} />
    </Suspense>
  );
}

type BranchRow = {
  id: number;
  branch_name: string;
  address: string | null;
  company: { company_name: string; archived_at: string | null } | null;
  // One LTO per branch: PostgREST returns an object, or null when there is none.
  lto: { id: number } | { id: number }[] | null;
};

async function NewLtoContent({ searchParams }: { searchParams: PageProps<"/ltos/new">["searchParams"] }) {
  const sp = await searchParams;
  const preselect = parseId(typeof sp.branch === "string" ? sp.branch : "");

  const supabase = await createClient();
  const { data } = await supabase
    .from("branches")
    .select("id, branch_name, address, company:companies(company_name, archived_at), lto:lto_records(id)")
    .is("archived_at", null)
    .order("branch_name");

  const options: BranchOption[] = ((data ?? []) as unknown as BranchRow[])
    .filter((b) => b.company && !b.company.archived_at)
    .filter((b) => (Array.isArray(b.lto) ? b.lto.length === 0 : b.lto === null))
    .map((b) => ({
      id: b.id,
      label: b.address ? `${b.branch_name} — ${b.address}` : b.branch_name,
      company: b.company!.company_name,
    }))
    .sort((a, b) => a.company.localeCompare(b.company) || a.label.localeCompare(b.label));

  return (
    <Reveal className="max-w-2xl space-y-6">
      <PageHeader
        title="Add LTO record"
        description="Record a branch's Licence to Operate."
        back={{ href: "/ltos", label: "LTO records" }}
      />
      {options.length === 0 ? (
        <div data-reveal>
          <EmptyState
            icon={<PinIcon />}
            title="No branch is waiting for a licence"
            action={
              <Link href="/companies" className={buttonClass()}>
                Go to companies
              </Link>
            }
          >
            Every branch already has an LTO record, or no branches exist yet. Add a branch to a company first.
          </EmptyState>
        </div>
      ) : (
        <section data-reveal className="rounded-card border border-line bg-surface p-5 shadow-card sm:p-6">
          <LtoCreateForm
            action={createLto}
            branches={options}
            defaultBranchId={preselect !== null && options.some((o) => o.id === preselect) ? String(preselect) : undefined}
            cancelHref="/ltos"
          />
        </section>
      )}
    </Reveal>
  );
}
