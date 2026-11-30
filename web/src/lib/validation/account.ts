import type { FieldErrors } from "@/lib/validation/records";

export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 72; // bcrypt (used by Supabase) ignores anything longer

type Parsed = { ok: true; password: string } | { ok: false; errors: FieldErrors };

/** Checks the "new password" form. The password itself is never echoed back or logged. */
export function parsePasswordForm(formData: FormData): Parsed {
  const password = String(formData.get("new_password") ?? "");
  const confirm = String(formData.get("confirm_password") ?? "");
  const errors: FieldErrors = {};

  if (password.length < MIN_PASSWORD_LENGTH) {
    errors.new_password = `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  } else if (password.length > MAX_PASSWORD_LENGTH) {
    errors.new_password = `Use at most ${MAX_PASSWORD_LENGTH} characters.`;
  } else if (password.trim() !== password) {
    errors.new_password = "Remove the spaces at the start or end of the password.";
  }
  if (!errors.new_password && confirm !== password) {
    errors.confirm_password = "The two passwords do not match.";
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, password };
}
