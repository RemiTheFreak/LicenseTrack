import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { LtoEditForm } from "@/components/lto-forms";
import { Reveal } from "@/components/motion/reveal";
import { PageHeader } from "@/components/ui/page-header";
import { createClient } from "@/lib/supabase/server";
import { parseId } from "@/lib/validation/records";
import { updateLto } from "../../actions";

export const metadata: Metadata = { title: "Edit LTO record" };

export default function EditLtoPage(props: PageProps<"/ltos/[id]/edit">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-card border border-line bg-surface" aria-hidden="true" />}>
      <EditLtoContent params={props.params} />
    </Suspense>
  );
}

async function EditLtoContent({ params }: { params: PageProps<"/ltos/[id]/edit">["params"] }) {
  const id = parseId((await params).id);
  if (id === null) notFound();

  const supabase = await createClient();
  const { data: lto } = await supabase
    .from("lto_records")
    .select(
      "id, lto_reference, issue_date, expiry_date, renewal_status, notes, branch:branches(branch_name, archived_at, company:companies(company_name, archived_at))",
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

  return (
    <Reveal className="max-w-2xl space-y-6">
      <PageHeader
        title="Edit LTO record"
        description={branch ? `${branch.company?.company_name ?? ""} · ${branch.branch_name}` : undefined}
        back={{ href: `/ltos/${id}`, label: "Back to LTO record" }}
      />
      <section data-reveal className="rounded-card border border-line bg-surface p-5 shadow-card sm:p-6">
        <LtoEditForm
          action={updateLto.bind(null, id)}
          defaults={lto}
          cancelHref={`/ltos/${id}`}
        />
      </section>
    </Reveal>
  );
}
