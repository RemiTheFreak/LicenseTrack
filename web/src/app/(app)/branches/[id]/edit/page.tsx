import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Reveal } from "@/components/motion/reveal";
import { BranchForm } from "@/components/record-forms";
import { PageHeader } from "@/components/ui/page-header";
import { createClient } from "@/lib/supabase/server";
import { parseId } from "@/lib/validation/records";
import { updateBranch } from "../../../companies/actions";

export const metadata: Metadata = { title: "Edit branch" };

export default function EditBranchPage(props: PageProps<"/branches/[id]/edit">) {
  return (
    <Suspense fallback={<div className="h-72 animate-pulse rounded-card border border-line bg-surface" aria-hidden="true" />}>
      <EditBranchContent params={props.params} />
    </Suspense>
  );
}

async function EditBranchContent({ params }: { params: PageProps<"/branches/[id]/edit">["params"] }) {
  const id = parseId((await params).id);
  if (id === null) notFound();

  const supabase = await createClient();
  const { data: branch } = await supabase
    .from("branches")
    .select("id, branch_name, address, archived_at, company_id, company:companies(company_name)")
    .eq("id", id)
    .maybeSingle();
  if (!branch) notFound();
  if (branch.archived_at) redirect(`/companies/${branch.company_id}`);

  const company = branch.company as unknown as { company_name: string } | null;

  return (
    <Reveal className="max-w-2xl space-y-6">
      <PageHeader
        title={`Edit ${branch.branch_name}`}
        description={company?.company_name}
        back={{ href: `/companies/${branch.company_id}`, label: "Back to company" }}
      />
      <section data-reveal className="rounded-card border border-line bg-surface p-5 shadow-card sm:p-6">
        <BranchForm
          action={updateBranch.bind(null, id)}
          defaults={branch}
          submitLabel="Save changes"
          cancelHref={`/companies/${branch.company_id}`}
        />
      </section>
    </Reveal>
  );
}
