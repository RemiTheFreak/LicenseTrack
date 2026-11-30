import type { ExpiryBucket } from "@/lib/dates";

/**
 * Month-grid helpers for the calendar. Everything is plain "YYYY-MM-DD" /
 * "YYYY-MM" strings and UTC arithmetic, so no timezone can shift a day.
 */

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export type YearMonth = { year: number; month: number }; // month 1-12

const MONTH_PARAM = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** Parse "2026-11". Returns null for anything else or years outside 2000–2100. */
export function parseMonthParam(value: unknown): YearMonth | null {
  const m = MONTH_PARAM.exec(String(value ?? ""));
  if (!m) return null;
  const year = Number(m[1]);
  if (year < 2000 || year > 2100) return null;
  return { year, month: Number(m[2]) };
}

export function monthKey({ year, month }: YearMonth): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function monthLabel({ year, month }: YearMonth): string {
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

export function shiftMonth({ year, month }: YearMonth, by: number): YearMonth {
  const index = year * 12 + (month - 1) + by;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** The month a YYYY-MM-DD date falls in. */
export function monthOf(iso: string): YearMonth | null {
  return parseMonthParam(iso.slice(0, 7));
}

export function daysInMonth({ year, month }: YearMonth): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function firstDay(ym: YearMonth): string {
  return `${monthKey(ym)}-01`;
}

export function lastDay(ym: YearMonth): string {
  return `${monthKey(ym)}-${String(daysInMonth(ym)).padStart(2, "0")}`;
}

/** True when `iso` is a real day inside the month. */
export function isDayInMonth(iso: string, ym: YearMonth): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso.slice(0, 7) !== monthKey(ym)) return false;
  const day = Number(iso.slice(8, 10));
  return day >= 1 && day <= daysInMonth(ym);
}

export type GridDay = { iso: string; day: number; inMonth: boolean };

/**
 * The weeks to draw, Monday first. Always whole weeks, so the first and last
 * rows include a few days of the neighbouring months (marked inMonth: false).
 */
export function monthGrid(ym: YearMonth): GridDay[][] {
  const first = new Date(Date.UTC(ym.year, ym.month - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7; // Monday = 0
  const total = Math.ceil((lead + daysInMonth(ym)) / 7) * 7;
  const weeks: GridDay[][] = [];
  for (let i = 0; i < total; i++) {
    const d = new Date(Date.UTC(ym.year, ym.month - 1, 1 - lead + i));
    const iso = d.toISOString().slice(0, 10);
    const cell: GridDay = { iso, day: d.getUTCDate(), inMonth: iso.slice(0, 7) === monthKey(ym) };
    if (i % 7 === 0) weeks.push([]);
    weeks[weeks.length - 1].push(cell);
  }
  return weeks;
}

const SEVERITY: Record<ExpiryBucket, number> = {
  expired: 4,
  within_7: 3,
  within_30: 2,
  ok: 1,
  cancelled: 0,
};

/** The most urgent bucket among several (a day's colour follows its worst licence). */
export function worstBucket(buckets: readonly ExpiryBucket[]): ExpiryBucket | null {
  let worst: ExpiryBucket | null = null;
  for (const b of buckets) if (worst === null || SEVERITY[b] > SEVERITY[worst]) worst = b;
  return worst;
}
