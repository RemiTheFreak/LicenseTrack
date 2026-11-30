import type { Metadata } from "next";
import { Reveal } from "@/components/motion/reveal";
import { PageHeader } from "@/components/ui/page-header";
import { CompanyForm } from "@/components/record-forms";
import { createCompany } from "../actions";

export const metadata: Metadata = { title: "Add company" };

export default function NewCompanyPage() {
  return (
    <Reveal className="max-w-2xl space-y-6">
      <PageHeader
        title="Add company"
        description="Add the company first, then its branches on the next screen."
        back={{ href: "/companies", label: "Companies" }}
      />
      <section data-reveal className="rounded-card border border-line bg-surface p-5 shadow-card sm:p-6">
        <CompanyForm action={createCompany} submitLabel="Add company" cancelHref="/companies" />
      </section>
    </Reveal>
  );
}
