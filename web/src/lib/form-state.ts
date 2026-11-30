import type { FieldErrors } from "@/lib/validation/records";

/** What a form action hands back to its form when it does not redirect. */
export type FormState = {
  error: string | null;
  fieldErrors: FieldErrors;
  /** What the person typed, so a rejected form is not wiped. */
  values: Record<string, string>;
};

export const initialFormState: FormState = { error: null, fieldErrors: {}, values: {} };

/** For one-button actions such as archive and restore. */
export type ActionState = { error: string | null };
export const initialActionState: ActionState = { error: null };

export function valuesOf(formData: FormData, keys: string[]): Record<string, string> {
  return Object.fromEntries(keys.map((k) => [k, String(formData.get(k) ?? "")]));
}
