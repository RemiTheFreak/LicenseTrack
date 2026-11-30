import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Reveal } from "@/components/motion/reveal";
import { EmptyState } from "@/components/ui/empty-state";
import { CalendarIcon } from "@/components/ui/icons";
import { ExpiryBadge } from "@/components/ui/expiry-badge";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  WEEKDAYS,
  firstDay,
  isDayInMonth,
  lastDay,
  monthGrid,
  monthKey,
  monthLabel,
  monthOf,
  parseMonthParam,
  shiftMonth,
  worstBucket,
} from "@/lib/calendar";
import { type ExpiryBucket, formatDate, isExpiryBucket, todayInLagos } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Calendar" };

export default function CalendarPage(props: PageProps<"/calendar">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-card border border-line bg-surface" aria-hidden="true" />}>
      <CalendarContent searchParams={props.searchParams} />
    </Suspense>
  );
}

type Row = {
  lto_id: number;
  company_name: string;
  branch_name: string;
  lto_reference: string | null;
  expiry_date: string;
  days_left: number;
  expiry_bucket: ExpiryBucket;
};

const href = (month: string, day?: string) => `/calendar?month=${month}${day ? `&day=${day}` : ""}`;

async function CalendarContent({ searchParams }: { searchParams: PageProps<"/calendar">["searchParams"] }) {
  const sp = await searchParams;
  // Read the session first: "today" changes every day, so it may only be
  // worked out at request time, after something dynamic has been read.
  const supabase = await createClient();
  const today = todayInLagos();
  const thisMonth = monthOf(today) ?? { year: 2026, month: 1 };
  const ym = parseMonthParam(typeof sp.month === "string" ? sp.month : "") ?? thisMonth;
  const dayParam = typeof sp.day === "string" ? sp.day : "";
  const selected = isDayInMonth(dayParam, ym) ? dayParam : isDayInMonth(today, ym) ? today : null;

  const { data, error } = await supabase
    .from("v_lto_overview")
    .select("lto_id, company_name, branch_name, lto_reference, expiry_date, days_left, expiry_bucket")
    .gte("expiry_date", firstDay(ym))
    .lte("expiry_date", lastDay(ym))
    .neq("expiry_bucket", "cancelled")
    .order("expiry_date", { ascending: true })
    .limit(1000);

  const rows = ((data ?? []) as Row[]).filter((r) => isExpiryBucket(r.expiry_bucket));
  const byDay = new Map<string, Row[]>();
  for (const r of rows) byDay.set(r.expiry_date, [...(byDay.get(r.expiry_date) ?? []), r]);

  const prev = monthKey(shiftMonth(ym, -1));
  const next = monthKey(shiftMonth(ym, 1));
  const navLink =
    "inline-flex h-9 items-center rounded-control border border-line-strong bg-surface px-3 text-sm font-medium shadow-card transition-colors hover:bg-brand-soft";
  const selectedRows = selected ? (byDay.get(selected) ?? []) : [];

  return (
    <Reveal className="space-y-6">
      <PageHeader
        title="Calendar"
        description="The day each licence expires. Cancelled licences are not shown."
        actions={
          <>
            <Link href={href(prev)} className={navLink} aria-label="Previous month">
              <span aria-hidden="true">←</span>
              <span className="ml-1.5 hidden sm:inline">Previous</span>
            </Link>
            <Link href={href(monthKey(thisMonth), today)} className={navLink}>
              Today
            </Link>
            <Link href={href(next)} className={navLink} aria-label="Next month">
              <span className="mr-1.5 hidden sm:inline">Next</span>
              <span aria-hidden="true">→</span>
            </Link>
          </>
        }
      />

      <h2 data-reveal className="text-lg font-semibold" aria-live="polite">
        {monthLabel(ym)}
      </h2>

      {error ? (
        <p role="alert" className="rounded-card border border-status-expired/20 bg-status-expired-soft p-4 text-sm text-status-expired">
          The calendar could not be loaded. Refresh the page; if it keeps happening, tell your administrator.
        </p>
      ) : (
        <>
          <div data-reveal className="flex flex-wrap gap-2 text-xs text-ink-muted" aria-label="Colour key">
            <StatusBadge bucket="expired" />
            <StatusBadge bucket="within_7" />
            <StatusBadge bucket="within_30" />
            <StatusBadge bucket="ok" />
          </div>

          {rows.length === 0 ? (
            <div data-reveal>
              <EmptyState icon={<CalendarIcon />} title="No licences expire this month">
                Use Previous and Next to look at other months.
              </EmptyState>
            </div>
          ) : null}

          {/* Month grid: tablets and larger */}
          <div data-reveal className="hidden overflow-hidden rounded-card border border-line bg-surface shadow-card sm:block">
            <div className="grid grid-cols-7 border-b border-line bg-surface-sunken text-center text-xs font-semibold uppercase tracking-wide text-ink-muted">
              {WEEKDAYS.map((d) => (
                <div key={d} className="py-2">{d}</div>
              ))}
            </div>
            {monthGrid(ym).map((week) => (
              <div key={week[0].iso} className="grid grid-cols-7 border-b border-line last:border-b-0">
                {week.map((cell) => {
                  const items = byDay.get(cell.iso) ?? [];
                  const worst = worstBucket(items.map((i) => i.expiry_bucket));
                  const isToday = cell.iso === today;
                  const isSelected = cell.iso === selected;
                  const label = `${formatDate(cell.iso)}${
                    items.length ? `: ${items.length} licence${items.length === 1 ? "" : "s"} expire` : ""
                  }`;
                  const inner = (
                    <>
                      <span
                        className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-semibold ${
                          isToday ? "bg-brand text-brand-fg" : cell.inMonth ? "text-ink" : "text-ink-muted/50"
                        }`}
                      >
                        {cell.day}
                      </span>
                      {worst ? (
                        <span className="mt-1.5 block">
                          <StatusBadge bucket={worst} label={`${items.length}`} />
                        </span>
                      ) : null}
                    </>
                  );
                  const base = "min-h-[5.5rem] border-r border-line p-2 text-left last:border-r-0";
                  return cell.inMonth ? (
                    <Link
                      key={cell.iso}
                      href={href(monthKey(ym), cell.iso)}
                      aria-label={label}
                      aria-current={isSelected ? "date" : undefined}
                      className={`${base} block transition-colors hover:bg-brand-soft ${isSelected ? "bg-brand-soft ring-2 ring-inset ring-accent" : ""}`}
                    >
                      {inner}
                    </Link>
                  ) : (
                    <div key={cell.iso} aria-hidden="true" className={`${base} bg-surface-sunken/50`}>
                      {inner}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>

          {/* Day detail: tablets and larger */}
          <section data-reveal aria-labelledby="day-heading" className="hidden space-y-3 sm:block">
            <h3 id="day-heading" className="text-sm font-semibold uppercase tracking-wide text-ink-muted">
              {selected ? formatDate(selected) : "Pick a day"}
            </h3>
            {!selected ? (
              <p className="rounded-card border border-line bg-surface p-4 text-sm text-ink-muted">
                Choose a day in the grid to see which licences expire on it.
              </p>
            ) : selectedRows.length === 0 ? (
              <p className="rounded-card border border-line bg-surface p-4 text-sm text-ink-muted">
                No licences expire on this day.
              </p>
            ) : (
              <LicenceList rows={selectedRows} />
            )}
          </section>

          {/* Phones: the grid is too cramped, so list the whole month by date */}
          {rows.length > 0 ? (
            <section data-reveal aria-label="Licences this month" className="space-y-4 sm:hidden">
              {[...byDay.entries()].map(([iso, list]) => (
                <div key={iso} className="space-y-2">
                  <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-muted">{formatDate(iso)}</h3>
                  <LicenceList rows={list} />
                </div>
              ))}
            </section>
          ) : null}
        </>
      )}
    </Reveal>
  );
}

function LicenceList({ rows }: { rows: Row[] }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
      {rows.map((r) => (
        <li key={r.lto_id}>
          <Link href={`/ltos/${r.lto_id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-brand-soft">
            <div className="min-w-0">
              <p className="font-semibold [overflow-wrap:anywhere]">{r.company_name}</p>
              <p className="text-sm text-ink-muted [overflow-wrap:anywhere]">
                {r.branch_name}
                {r.lto_reference ? ` · ${r.lto_reference}` : ""}
              </p>
            </div>
            <ExpiryBadge bucket={r.expiry_bucket} daysLeft={r.days_left} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
