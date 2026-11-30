import { z } from "zod";

/**
 * Validation for company and branch forms. Runs on the server (the browser's
 * own checks are only a convenience). The database repeats the important
 * rules, so a bug here can never let bad data in.
 */

export type FieldErrors = Record<string, string>;

export type CompanyInput = {
  company_name: string;
  contact_name: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
};

export type BranchInput = {
  branch_name: string;
  address: string | null;
};

type Parsed<T> = { ok: true; data: T } | { ok: false; errors: FieldErrors };

/** Collapse runs of spaces and trim, so "  Ikeja   Ltd " equals "Ikeja Ltd". */
export function tidy(value: FormDataEntryValue | null | undefined): string {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

/** Keep line breaks in free text, but trim the ends. */
function tidyText(value: FormDataEntryValue | null | undefined): string {
  return String(value ?? "").replace(/\r\n/g, "\n").trim();
}

const emptyToNull = (s: string) => (s === "" ? null : s);

// Digits plus the usual separators; 7 to 20 characters. Deliberately lenient:
// the phone is for staff to read and call, so a strict national format would
// only reject numbers staff actually use.
const PHONE = /^\+?\(?[0-9][0-9 ()\-]{5,18}[0-9]$/;

const companySchema = z.object({
  company_name: z
    .string()
    .min(1, "Enter the company name.")
    .max(150, "Keep the company name under 150 characters."),
  contact_name: z.string().max(120, "Keep the contact name under 120 characters."),
  phone: z
    .string()
    .refine((v) => v === "" || PHONE.test(v), "Enter a phone number such as 0803 123 4567 or +234 803 123 4567."),
  email: z
    .string()
    .max(254, "That email address is too long.")
    .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email address, for example name@company.com."),
  notes: z.string().max(1000, "Keep notes under 1,000 characters."),
});

const branchSchema = z.object({
  branch_name: z
    .string()
    .min(1, "Enter the branch name.")
    .max(120, "Keep the branch name under 120 characters."),
  address: z.string().max(300, "Keep the address under 300 characters."),
});

function toErrors(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!(key in errors)) errors[key] = issue.message;
  }
  return errors;
}

export function parseCompanyForm(formData: FormData): Parsed<CompanyInput> {
  const raw = {
    company_name: tidy(formData.get("company_name")),
    contact_name: tidy(formData.get("contact_name")),
    phone: tidy(formData.get("phone")),
    // Stored lower-case so the same address is never written two ways.
    email: tidy(formData.get("email")).toLowerCase(),
    notes: tidyText(formData.get("notes")),
  };
  const result = companySchema.safeParse(raw);
  if (!result.success) return { ok: false, errors: toErrors(result.error) };
  const d = result.data;
  return {
    ok: true,
    data: {
      company_name: d.company_name,
      contact_name: emptyToNull(d.contact_name),
      phone: emptyToNull(d.phone),
      email: emptyToNull(d.email),
      notes: emptyToNull(d.notes),
    },
  };
}

export function parseBranchForm(formData: FormData): Parsed<BranchInput> {
  const raw = {
    branch_name: tidy(formData.get("branch_name")),
    address: tidy(formData.get("address")),
  };
  const result = branchSchema.safeParse(raw);
  if (!result.success) return { ok: false, errors: toErrors(result.error) };
  return {
    ok: true,
    data: {
      branch_name: result.data.branch_name,
      address: emptyToNull(result.data.address),
    },
  };
}

/** A route id such as "12". Returns null for anything that is not a plain positive integer. */
export function parseId(value: unknown): number | null {
  const s = String(value ?? "");
  if (!/^[1-9][0-9]{0,15}$/.test(s)) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) ? n : null;
}

/**
 * Make a user-typed search safe to put inside a PostgREST filter: drop the
 * characters that have meaning there (commas, brackets, wildcards, quotes).
 */
export function cleanSearch(value: unknown): string {
  return String(value ?? "")
    .replace(/[,()%*_\\"'`:]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}
