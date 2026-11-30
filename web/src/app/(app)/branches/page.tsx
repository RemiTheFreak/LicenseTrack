import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Reveal } from "@/components/motion/reveal";
import { EmptyState } from "@/components/ui/empty-state";
import { PinIcon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { PAGE_SIZE, Pagination } from "@/components/ui/pagination";
import { Pill } from "@/components/ui/pill";
import { SearchBox } from "@/components/ui/search-box";
import { createClient } from "@/lib/supabase/server";
import { cleanSearch } from "@/lib/validation/records";

export const metadata: Metadata = { title: "Branches" };

export default function BranchesPage(props: PageProps<"/branches">) {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-card border border-line bg-surface" aria-hidden="true" />}>
      <BranchesContent searchParams={props.searchParams} />
    </Suspense>
  );
}

type Row = {
  id: number;
  branch_name: string;
  address: string | null;
  archived_at: string | null;
  company: { id: number; company_name: string } | null;
};

async function BranchesContent({ searchParams }: { searchParams: PageProps<"/branches">["searchParams"] }) {
  const sp = await searchParams;
  const q = cleanSearch(typeof sp.q === "string" ? sp.q : "");
  const page = Math.max(1, Number.parseInt(typeof sp.page === "string" ? sp.page : "1", 10) || 1);
  const from = (page - 1) * PAGE_SIZE;

  const supabase = await createClient();
  let query = supabase
    .from("branches")
    .select("id, branch_name, address, archived_at, company:companies(id, company_name)", { count: "exact" })
    .is("archived_at", null)
    .order("branch_name")
    .range(from, from + PAGE_SIZE - 1);
  if (q) query = query.or(`branch_name.ilike.%${q}%,address.ilike.%${q}%`);
  const { data, count, error } = await query;
  const rows = (data ?? []) as unknown as Row[];

  // A bookmarked page number past the end (rows were removed): go back to page 1.
  if (error?.code === "PGRST103") {
    const back = new URLSearchParams();
    if (q) back.set("q", q);
    
    redirect(back.size ? `/branches?${back}` : "/branches");
  }

  return (
    <Reveal className="space-y-6">
      <PageHeader
        title="Branches"
        description="Every active branch across all companies. Add branches from a company's page."
      />
      <div data-reveal>
        <SearchBox placeholder="Search branch name or address" defaultValue={q} label="Search branches" />
      </div>

      {error ? (
        <p role="alert" className="rounded-card border border-status-expired/20 bg-status-expired-soft p-4 text-sm text-status-expired">
          The branches could not be loaded. Refresh the page; if it keeps happening, tell your administrator.
        </p>
      ) : rows.length === 0 ? (
        <div data-reveal>
          <EmptyState icon={<PinIcon />} title={q ? "No branches match your search" : "No branches yet"}>
            {q ? "Try a shorter search." : "Open a company and add its first branch."}
          </EmptyState>
        </div>
      ) : (
        <ul data-reveal className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
          {rows.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div className="min-w-0">
                <p className="font-medium [overflow-wrap:anywhere]">{b.branch_name}</p>
                <p className="mt-0.5 text-sm text-ink-muted [overflow-wrap:anywhere]">{b.address || "No address"}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {b.company ? (
                  <Link href={`/companies/${b.company.id}`} className="text-sm text-accent underline-offset-2 hover:underline">
                    {b.company.company_name}
                  </Link>
                ) : (
                  <Pill>Company unavailable</Pill>
                )}
                <Link href={`/branches/${b.id}/edit`} className="text-sm text-ink-muted underline-offset-2 hover:text-ink hover:underline">
                  Edit
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Pagination basePath="/branches" page={page} total={count ?? 0} params={{ q: q || undefined }} />
    </Reveal>
  );
}
