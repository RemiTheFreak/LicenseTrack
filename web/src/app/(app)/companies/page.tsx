import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Reveal } from "@/components/motion/reveal";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { BuildingIcon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { PAGE_SIZE, Pagination } from "@/components/ui/pagination";
import { Pill } from "@/components/ui/pill";
import { SearchBox } from "@/components/ui/search-box";
import { createClient } from "@/lib/supabase/server";
import { cleanSearch } from "@/lib/validation/records";

export const metadata: Metadata = { title: "Companies" };

export default function CompaniesPage(props: PageProps<"/companies">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <CompaniesContent searchParams={props.searchParams} />
    </Suspense>
  );
}

type Row = {
  id: number;
  company_name: string;
  contact_name: string | null;
  phone: string | null;
  email: string | null;
  archived_at: string | null;
  branches: { id: number; archived_at: string | null }[];
};

async function CompaniesContent({
  searchParams,
}: {
  searchParams: PageProps<"/companies">["searchParams"];
}) {
  const sp = await searchParams;
  const q = cleanSearch(typeof sp.q === "string" ? sp.q : "");
  const archived = sp.view === "archived";
  const page = Math.max(1, Number.parseInt(typeof sp.page === "string" ? sp.page : "1", 10) || 1);
  const from = (page - 1) * PAGE_SIZE;

  const supabase = await createClient();
  let query = supabase
    .from("companies")
    .select("id, company_name, contact_name, phone, email, archived_at, branches(id, archived_at)", {
      count: "exact",
    })
    .order("company_name")
    .range(from, from + PAGE_SIZE - 1);
  query = archived ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  if (q) {
    query = query.or(`company_name.ilike.%${q}%,contact_name.ilike.%${q}%,email.ilike.%${q}%`);
  }
  const { data, count, error } = await query;
  const rows = (data ?? []) as unknown as Row[];

  // A bookmarked page number past the end (rows were removed): go back to page 1.
  if (error?.code === "PGRST103") {
    const back = new URLSearchParams();
    if (q) back.set("q", q);
    if (archived) back.set("view", "archived");
    redirect(back.size ? `/companies?${back}` : "/companies");
  }

  return (
    <Reveal className="space-y-6">
      <PageHeader
        title="Companies"
        description="The client companies whose licences you track."
        actions={
          <Link href="/companies/new" className={buttonClass()}>
            Add company
          </Link>
        }
      />

      <div data-reveal className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Company status" className="flex gap-1 rounded-control border border-line bg-surface p-1">
          <TabLink href={q ? `/companies?q=${encodeURIComponent(q)}` : "/companies"} active={!archived}>
            Active
          </TabLink>
          <TabLink
            href={`/companies?view=archived${q ? `&q=${encodeURIComponent(q)}` : ""}`}
            active={archived}
          >
            Archived
          </TabLink>
        </nav>
        <SearchBox
          placeholder="Search name, contact or email"
          defaultValue={q}
          hidden={{ view: archived ? "archived" : undefined }}
          label="Search companies"
        />
      </div>

      {error ? (
        <p role="alert" className="rounded-card border border-status-expired/20 bg-status-expired-soft p-4 text-sm text-status-expired">
          The companies could not be loaded. Refresh the page; if it keeps happening, tell your administrator.
        </p>
      ) : rows.length === 0 ? (
        <div data-reveal>
          <EmptyState
            icon={<BuildingIcon />}
            title={q ? "No companies match your search" : archived ? "No archived companies" : "No companies yet"}
            action={
              !q && !archived ? (
                <Link href="/companies/new" className={buttonClass()}>
                  Add the first company
                </Link>
              ) : undefined
            }
          >
            {q
              ? "Try a shorter search, or check the Archived tab."
              : archived
                ? "Companies an administrator archives will be listed here."
                : "Add a company, then its branches and their licences."}
          </EmptyState>
        </div>
      ) : (
        <ul data-reveal className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
          {rows.map((c) => {
            const active = c.branches.filter((b) => !b.archived_at).length;
            return (
              <li key={c.id}>
                <Link
                  href={`/companies/${c.id}`}
                  className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-4 transition-colors hover:bg-brand-soft"
                >
                  <div className="min-w-0">
                    <p className="font-semibold [overflow-wrap:anywhere]">{c.company_name}</p>
                    <p className="mt-0.5 text-sm text-ink-muted [overflow-wrap:anywhere]">
                      {[c.contact_name, c.phone, c.email].filter(Boolean).join(" · ") || "No contact details yet"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {!c.email && !c.archived_at ? <Pill tone="warn">No email</Pill> : null}
                    {c.archived_at ? <Pill>Archived</Pill> : null}
                    <Pill tone="ok">
                      {active} {active === 1 ? "branch" : "branches"}
                    </Pill>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <Pagination
        basePath="/companies"
        page={page}
        total={count ?? 0}
        params={{ q: q || undefined, view: archived ? "archived" : undefined }}
      />
    </Reveal>
  );
}

function TabLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`rounded-[0.5rem] px-3.5 py-1.5 text-sm font-medium transition-colors ${
        active ? "bg-brand text-brand-fg" : "text-ink-muted hover:text-ink"
      }`}
    >
      {children}
    </Link>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      <div className="h-8 w-48 animate-pulse rounded-control bg-line" />
      <div className="h-64 animate-pulse rounded-card border border-line bg-surface" />
    </div>
  );
}
