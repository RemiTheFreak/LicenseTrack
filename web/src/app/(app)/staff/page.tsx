import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AdminOnly } from "@/components/admin-only";
import { Reveal } from "@/components/motion/reveal";
import { buttonClass } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Pill } from "@/components/ui/pill";
import { getSessionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Staff" };

export default function StaffPage(props: PageProps<"/staff">) {
  return (
    <Suspense fallback={<div className="h-72 animate-pulse rounded-card border border-line bg-surface" aria-hidden="true" />}>
      <StaffContent searchParams={props.searchParams} />
    </Suspense>
  );
}

type Person = {
  id: string;
  full_name: string | null;
  email: string | null;
  role: "admin" | "staff";
  active: boolean;
};

async function StaffContent({ searchParams }: { searchParams: PageProps<"/staff">["searchParams"] }) {
  const me = await getSessionUser();
  if (!me) redirect("/login");
  if (!me.isAdmin) {
    return (
      <div className="space-y-6">
        <PageHeader title="Staff" />
        <AdminOnly what="staff accounts" />
      </div>
    );
  }

  const sp = await searchParams;
  const saved = sp.saved === "1";

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, active")
    .order("full_name", { ascending: true });
  const people = (data ?? []) as Person[];
  const waiting = people.filter((p) => !p.active);
  const activeAdmins = people.filter((p) => p.active && p.role === "admin").length;

  return (
    <Reveal className="space-y-6">
      <PageHeader
        title="Staff"
        description="Everyone who can sign in to LicenseTrack. Only administrators see this page."
      />

      {saved ? (
        <p role="status" className="rounded-control border border-accent/30 bg-brand-soft px-3 py-2 text-sm font-medium text-brand-soft-ink">
          Changes saved.
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-card border border-status-expired/20 bg-status-expired-soft p-4 text-sm text-status-expired">
          The staff list could not be loaded. Refresh the page; if it keeps happening, check the database connection.
        </p>
      ) : (
        <>
          {waiting.length > 0 ? (
            <p data-reveal role="status" className="rounded-card border border-status-soon/30 bg-status-soon-soft p-4 text-sm text-status-soon">
              {waiting.length === 1 ? "1 person has" : `${waiting.length} people have`} access switched off. If someone is new,
              open them below, check their name and switch access on.
            </p>
          ) : null}

          <ul data-reveal className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
            {people.map((p) => {
              const isMe = p.id === me.id;
              const display = p.full_name || p.email || "Staff member";
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                  <span
                    aria-hidden="true"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-semibold text-brand-soft-ink"
                  >
                    {display.trim().charAt(0).toUpperCase() || "?"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold [overflow-wrap:anywhere]">
                      {display}
                      {isMe ? <span className="ml-2 text-xs font-normal text-ink-muted">(you)</span> : null}
                    </p>
                    <p className="text-sm text-ink-muted [overflow-wrap:anywhere]">{p.email}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Pill tone={p.role === "admin" ? "ok" : "neutral"}>{p.role === "admin" ? "Administrator" : "Staff"}</Pill>
                    <Pill tone={p.active ? "ok" : "warn"}>{p.active ? "Access on" : "Access off"}</Pill>
                    <Link
                      href={`/staff/${p.id}/edit`}
                      className={buttonClass({ variant: "secondary", size: "sm" })}
                      aria-label={`Edit ${display}`}
                    >
                      Edit
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
          {activeAdmins < 2 ? (
            <p data-reveal className="text-xs text-ink-muted">
              There is one active administrator. Consider making a second person an administrator so the company is never locked out.
            </p>
          ) : null}
        </>
      )}

      <section data-reveal className="rounded-card border border-line bg-surface p-5 shadow-card sm:p-6">
        <h2 className="text-base font-semibold">Adding a new staff member</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Public sign-up is switched off on purpose, so accounts are created by you in Supabase. No powerful key is stored in this app.
        </p>
        <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm">
          <li>Open your Supabase project, then <strong>Authentication → Users → Add user → Create new user</strong>.</li>
          <li>Enter their email and a temporary password, and tick <strong>Auto Confirm User</strong>.</li>
          <li>Give them the email and temporary password. They sign in and can change it under <strong>Settings → Your account</strong>.</li>
          <li>They then appear in the list above with <strong>Access off</strong>. Open them, check the name and switch access on.</li>
        </ol>
        <p className="mt-3 text-xs text-ink-muted">
          To remove someone, set their access to off. Their name stays on past renewals and alerts.
        </p>
      </section>
    </Reveal>
  );
}
