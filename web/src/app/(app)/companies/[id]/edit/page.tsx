import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Reveal } from "@/components/motion/reveal";
import { CompanyForm } from "@/components/record-forms";
import { PageHeader } from "@/components/ui/page-header";
import { createClient } from "@/lib/supabase/server";
import { parseId } from "@/lib/validation/records";
import { updateCompany } from "../../actions";

export const metadata: Metadata = { title: "Edit company" };

export default function EditCompanyPage(props: PageProps<"/companies/[id]/edit">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-card border border-line bg-surface" aria-hidden="true" />}>
      <EditCompanyContent params={props.params} />
    </Suspense>
  );
}

async function EditCompanyContent({ params }: { params: PageProps<"/companies/[id]/edit">["params"] }) {
  const id = parseId((await params).id);
  if (id === null) notFound();

  const supabase = await createClient();
  const { data: company } = await supabase
    .from("companies")
    .select("id, company_name, contact_name, phone, email, notes, archived_at")
    .eq("id", id)
    .maybeSingle();
  if (!company) notFound();
  // Archived companies are read-only until an administrator restores them.
  if (company.archived_at) redirect(`/companies/${id}`);

  return (
    <Reveal className="max-w-2xl space-y-6">
      <PageHeader
        title={`Edit ${company.company_name}`}
        back={{ href: `/companies/${id}`, label: "Back to company" }}
      />
      <section data-reveal className="rounded-card border border-line bg-surface p-5 shadow-card sm:p-6">
        <CompanyForm
          action={updateCompany.bind(null, id)}
          defaults={company}
          submitLabel="Save changes"
          cancelHref={`/companies/${id}`}
        />
      </section>
    </Reveal>
  );
}
