/**
 * Date helpers for LicenseTrack.
 *
 * All "how many days left" maths is done in Africa/Lagos time, never in the
 * server's own timezone (servers run in UTC, which is one hour behind Lagos and
 * would make every count wrong between 00:00 and 01:00 Lagos time).
 *
 * Dates are exchanged as plain "YYYY-MM-DD" strings (the Postgres `date` type),
 * so there is no time-of-day or timezone attached to an expiry date.
 */

export const LAGOS_TZ = "Africa/Lagos";

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

// en-CA formats as YYYY-MM-DD.
const lagosDateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: LAGOS_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today's calendar date in Lagos, as YYYY-MM-DD. */
export function todayInLagos(now: Date = new Date()): string {
  return lagosDateFormat.format(now);
}

/** Convert a YYYY-MM-DD string to a whole-day number. Throws on invalid dates. */
function toDayNumber(iso: string): number {
  const match = ISO_DATE.exec(iso);
  if (!match) {
    throw new Error(`Invalid date "${iso}": expected YYYY-MM-DD`);
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const ms = Date.UTC(year, month - 1, day);
  const check = new Date(ms);
  // Reject things like 2026-02-31 that JS would silently roll over.
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new Error(`Invalid date "${iso}": no such calendar day`);
  }
  return ms / MS_PER_DAY;
}

/**
 * Whole days from today (Lagos) until `expiryIso`.
 * Positive = days remaining, 0 = expires today, negative = days overdue.
 */
export function daysUntil(expiryIso: string, now: Date = new Date()): number {
  return toDayNumber(expiryIso) - toDayNumber(todayInLagos(now));
}

/** Workflow status stored on an LTO record (matches the database check). */
export type WorkflowStatus = "active" | "renewal_in_progress" | "cancelled";

/**
 * How urgent an LTO is, derived from its dates. These five buckets are the
 * same ones the database view `v_lto_overview` computes (and the reminder
 * rules use), so the dashboard, lists and emails can never disagree.
 * An LTO past its expiry date is always `expired` until it is renewed or
 * cancelled; "expires today" counts as within 7 days (still time to act).
 */
export type ExpiryBucket = "cancelled" | "expired" | "within_7" | "within_30" | "ok";

export const EXPIRY_BUCKETS: readonly ExpiryBucket[] = [
  "expired",
  "within_7",
  "within_30",
  "ok",
  "cancelled",
];

export function isExpiryBucket(value: unknown): value is ExpiryBucket {
  return typeof value === "string" && (EXPIRY_BUCKETS as readonly string[]).includes(value);
}

export function expiryBucket(daysLeft: number, status: WorkflowStatus): ExpiryBucket {
  if (status === "cancelled") return "cancelled";
  if (daysLeft < 0) return "expired";
  if (daysLeft <= 7) return "within_7";
  if (daysLeft <= 30) return "within_30";
  return "ok";
}

/** True for a real calendar day written as YYYY-MM-DD. */
export function isValidIsoDate(value: string): boolean {
  try {
    toDayNumber(value);
    return true;
  } catch {
    return false;
  }
}

/** Compare two YYYY-MM-DD dates: negative if a is earlier, 0 if equal, positive if later. */
export function compareIsoDates(a: string, b: string): number {
  return toDayNumber(a) - toDayNumber(b);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-11-24" → "24 Nov 2026". Returns "—" for empty or invalid input. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso || !isValidIsoDate(iso)) return "—";
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** Plain-words countdown: "Expired 3 days ago", "Expires today", "1 day left", "45 days left". */
export function describeDaysLeft(daysLeft: number): string {
  if (daysLeft < 0) {
    const n = -daysLeft;
    return `Expired ${n} ${n === 1 ? "day" : "days"} ago`;
  }
  if (daysLeft === 0) return "Expires today";
  return `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left`;
}
