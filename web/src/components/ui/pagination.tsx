import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export const PAGE_SIZE = 25;

/** Previous / next links that keep the current search and tab in the address. */
export function Pagination({
  basePath,
  page,
  total,
  params,
}: {
  basePath: string;
  page: number;
  total: number;
  params: Record<string, string | undefined>;
}) {
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (pageCount <= 1) return null;

  const hrefFor = (p: number) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) qs.set(k, v);
    if (p > 1) qs.set("page", String(p));
    const s = qs.toString();
    return s ? `${basePath}?${s}` : basePath;
  };

  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-3 pt-2 text-sm">
      <p className="text-ink-muted">
        Page {page} of {pageCount} · {total} in total
      </p>
      <div className="flex gap-2">
        {page > 1 ? (
          <Link href={hrefFor(page - 1)} className={buttonClass({ variant: "secondary", size: "sm" })}>
            Previous
          </Link>
        ) : null}
        {page < pageCount ? (
          <Link href={hrefFor(page + 1)} className={buttonClass({ variant: "secondary", size: "sm" })}>
            Next
          </Link>
        ) : null}
      </div>
    </nav>
  );
}
