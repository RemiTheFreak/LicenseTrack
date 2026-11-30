import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { AdminOnly } from "@/components/admin-only";
import { Reveal } from "@/components/motion/reveal";
import { StaffForm } from "@/components/staff-form";
import { PageHeader } from "@/components/ui/page-header";
import { getSessionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { parseUuid } from "@/lib/validation/staff";
import { updateStaff } from "../../actions";

export const metadata: Metadata = { title: "Edit staff member" };

export default function EditStaffPage(props: PageProps<"/staff/[id]/edit">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-card border border-line bg-surface" aria-hidden="true" />}>
      <EditStaffContent params={props.params} />
    </Suspense>
  );
}

async function EditStaffContent({ params }: { params: PageProps<"/staff/[id]/edit">["params"] }) {
  const id = parseUuid((await params).id);
  if (!id) notFound();

  const me = await getSessionUser();
  if (!me) redirect("/login");
  if (!me.isAdmin) {
    return (
      <div className="space-y-6">
        <PageHeader title="Staff" back={{ href: "/dashboard", label: "Back to dashboard" }} />
        <AdminOnly what="staff accounts" />
      </div>
    );
  }

  const supabase = await createClient();
  const { data: person } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, active")
    .eq("id", id)
    .maybeSingle();
  if (!person) notFound();

  const display = person.full_name || person.email || "Staff member";
  return (
    <Reveal className="max-w-2xl space-y-6">
      <PageHeader title={`Edit ${display}`} back={{ href: "/staff", label: "Back to staff" }} />
      <section data-reveal className="rounded-card border border-line bg-surface p-5 shadow-card sm:p-6">
        <StaffForm
          action={updateStaff.bind(null, id)}
          defaults={{
            full_name: person.full_name ?? "",
            role: person.role === "admin" ? "admin" : "staff",
            active: person.active === true,
          }}
          isSelf={person.id === me.id}
          email={person.email ?? ""}
        />
      </section>
    </Reveal>
  );
}
