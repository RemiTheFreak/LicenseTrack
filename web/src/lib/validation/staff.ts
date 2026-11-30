import { z } from "zod";
import { type FieldErrors, tidy } from "@/lib/validation/records";

/**
 * Validation for the staff form (administrators only). The database repeats
 * the important rules: only an administrator can change a role or access, and
 * at least one active administrator must always remain.
 */

export type StaffInput = {
  full_name: string;
  role: "admin" | "staff";
  active: boolean;
};

type Parsed<T> = { ok: true; data: T } | { ok: false; errors: FieldErrors };

const staffSchema = z.object({
  full_name: z
    .string()
    .min(1, "Enter the person's name.")
    .max(100, "Keep the name under 100 characters."),
  role: z.enum(["admin", "staff"], { error: "Choose Staff or Administrator." }),
  active: z.enum(["yes", "no"], { error: "Choose whether this person can use the app." }),
});

export function parseStaffForm(formData: FormData): Parsed<StaffInput> {
  const result = staffSchema.safeParse({
    full_name: tidy(formData.get("full_name")),
    role: String(formData.get("role") ?? ""),
    active: String(formData.get("active") ?? ""),
  });
  if (!result.success) {
    const errors: FieldErrors = {};
    for (const issue of result.error.issues) {
      const key = String(issue.path[0] ?? "form");
      errors[key] ??= issue.message;
    }
    return { ok: false, errors };
  }
  const { full_name, role, active } = result.data;
  return { ok: true, data: { full_name, role, active: active === "yes" } };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A staff id from the address bar. Returns null for anything that is not a UUID. */
export function parseUuid(value: unknown): string | null {
  const s = String(value ?? "");
  return UUID.test(s) ? s.toLowerCase() : null;
}
