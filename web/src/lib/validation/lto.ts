import { compareIsoDates, isValidIsoDate } from "@/lib/dates";
import { type FieldErrors, parseId, tidy } from "@/lib/validation/records";

/**
 * Validation for LTO forms. The renewal rules mirror the database function
 * `renew_lto` (new expiry later than the current one, never before the issue
 * date), so staff get a clear message here before the database ever has to refuse.
 */

type Parsed<T> = { ok: true; data: T } | { ok: false; errors: FieldErrors };

export type LtoStatus = "active" | "renewal_in_progress" | "cancelled";
const CREATE_STATUSES: readonly LtoStatus[] = ["active", "renewal_in_progress"];
const EDIT_STATUSES: readonly LtoStatus[] = ["active", "renewal_in_progress", "cancelled"];

const MIN_YEAR = 2000;
const MAX_YEAR = 2100;

function tidyText(value: FormDataEntryValue | null | undefined): string {
  return String(value ?? "").replace(/\r\n/g, "\n").trim();
}

/** Returns an error message, or null when the value is a sensible date. */
function checkDate(value: string, label: string, required: boolean): string | null {
  if (value === "") return required ? `Enter the ${label}.` : null;
  if (!isValidIsoDate(value)) return `Enter the ${label} as a real date.`;
  const year = Number(value.slice(0, 4));
  if (year < MIN_YEAR || year > MAX_YEAR) return `Check the year in the ${label}.`;
  return null;
}

function checkReference(value: string): string | null {
  return value.length > 60 ? "Keep the reference under 60 characters." : null;
}

function checkNotes(value: string): string | null {
  return value.length > 1000 ? "Keep notes under 1,000 characters." : null;
}

function collect(entries: [string, string | null][]): FieldErrors {
  const errors: FieldErrors = {};
  for (const [key, message] of entries) if (message && !(key in errors)) errors[key] = message;
  return errors;
}

const nullIfEmpty = (s: string) => (s === "" ? null : s);

// ───────────── create ─────────────

export type LtoCreateInput = {
  branch_id: number;
  lto_reference: string | null;
  issue_date: string | null;
  expiry_date: string;
  renewal_status: LtoStatus;
  notes: string | null;
};

export function parseLtoCreateForm(formData: FormData): Parsed<LtoCreateInput> {
  const branchId = parseId(tidy(formData.get("branch_id")));
  const reference = tidy(formData.get("lto_reference"));
  const issue = tidy(formData.get("issue_date"));
  const expiry = tidy(formData.get("expiry_date"));
  const status = tidy(formData.get("renewal_status")) || "active";
  const notes = tidyText(formData.get("notes"));

  const errors = collect([
    ["branch_id", branchId === null ? "Choose the branch this licence belongs to." : null],
    ["lto_reference", checkReference(reference)],
    ["issue_date", checkDate(issue, "issue date", false)],
    ["expiry_date", checkDate(expiry, "expiry date", true)],
    ["renewal_status", (CREATE_STATUSES as readonly string[]).includes(status) ? null : "Choose a valid status."],
    ["notes", checkNotes(notes)],
  ]);
  if (!errors.issue_date && !errors.expiry_date && issue && expiry && compareIsoDates(expiry, issue) < 0) {
    errors.expiry_date = "The expiry date cannot be before the issue date.";
  }
  if (Object.keys(errors).length || branchId === null) return { ok: false, errors };

  return {
    ok: true,
    data: {
      branch_id: branchId,
      lto_reference: nullIfEmpty(reference),
      issue_date: nullIfEmpty(issue),
      expiry_date: expiry,
      renewal_status: status as LtoStatus,
      notes: nullIfEmpty(notes),
    },
  };
}

// ───────────── edit (corrections only; moving the expiry forward is a renewal) ─────────────

export type LtoEditInput = Omit<LtoCreateInput, "branch_id">;

export function parseLtoEditForm(formData: FormData, currentExpiry: string): Parsed<LtoEditInput> {
  const reference = tidy(formData.get("lto_reference"));
  const issue = tidy(formData.get("issue_date"));
  const expiry = tidy(formData.get("expiry_date"));
  const status = tidy(formData.get("renewal_status")) || "active";
  const notes = tidyText(formData.get("notes"));

  const errors = collect([
    ["lto_reference", checkReference(reference)],
    ["issue_date", checkDate(issue, "issue date", false)],
    ["expiry_date", checkDate(expiry, "expiry date", true)],
    ["renewal_status", (EDIT_STATUSES as readonly string[]).includes(status) ? null : "Choose a valid status."],
    ["notes", checkNotes(notes)],
  ]);
  if (!errors.expiry_date && expiry && compareIsoDates(expiry, currentExpiry) > 0) {
    errors.expiry_date = "To move the expiry date forward, use Renew. That keeps the renewal history.";
  }
  if (!errors.issue_date && !errors.expiry_date && issue && expiry && compareIsoDates(expiry, issue) < 0) {
    errors.expiry_date = "The expiry date cannot be before the issue date.";
  }
  if (Object.keys(errors).length) return { ok: false, errors };

  return {
    ok: true,
    data: {
      lto_reference: nullIfEmpty(reference),
      issue_date: nullIfEmpty(issue),
      expiry_date: expiry,
      renewal_status: status as LtoStatus,
      notes: nullIfEmpty(notes),
    },
  };
}

// ───────────── renew ─────────────

export type RenewInput = {
  new_issue_date: string;
  new_expiry_date: string;
  new_reference: string | null;
  notes: string | null;
};

export function parseRenewForm(formData: FormData, currentExpiry: string): Parsed<RenewInput> {
  const issue = tidy(formData.get("new_issue_date"));
  const expiry = tidy(formData.get("new_expiry_date"));
  const reference = tidy(formData.get("new_reference"));
  const notes = tidyText(formData.get("notes"));

  const errors = collect([
    ["new_issue_date", checkDate(issue, "new issue date", true)],
    ["new_expiry_date", checkDate(expiry, "new expiry date", true)],
    ["new_reference", checkReference(reference)],
    ["notes", checkNotes(notes)],
  ]);
  if (!errors.new_expiry_date && expiry && compareIsoDates(expiry, currentExpiry) <= 0) {
    errors.new_expiry_date = "The new expiry date must be later than the current expiry date.";
  }
  if (!errors.new_issue_date && !errors.new_expiry_date && compareIsoDates(expiry, issue) < 0) {
    errors.new_expiry_date = "The new expiry date cannot be before the new issue date.";
  }
  if (Object.keys(errors).length) return { ok: false, errors };

  return {
    ok: true,
    data: {
      new_issue_date: issue,
      new_expiry_date: expiry,
      new_reference: nullIfEmpty(reference),
      notes: nullIfEmpty(notes),
    },
  };
}
