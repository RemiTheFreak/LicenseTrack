"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { friendlyDbError } from "@/lib/db-errors";
import { type ActionState, type FormState } from "@/lib/form-state";
import { createClient } from "@/lib/supabase/server";
import { parsePasswordForm } from "@/lib/validation/account";

const GENERIC = "Something went wrong. Nothing was changed. Please try again.";

async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");
  return supabase;
}

/**
 * The master switch for client reminder emails. Only an administrator can
 * change it (the database refuses anyone else); the reminder job reads it
 * before every run, so turning it off pauses all client emails.
 */
export async function setRemindersEnabled(enabled: boolean): Promise<ActionState> {
  const supabase = await requireUser();
  const { data, error } = await supabase
    .from("app_settings")
    .update({ value: enabled === true })
    .eq("key", "reminders_enabled")
    .select("key")
    .maybeSingle();

  if (error) {
    return {
      error:
        error.code === "42501"
          ? "Only an administrator can change this setting."
          : friendlyDbError(error, "setting"),
    };
  }
  if (!data) return { error: "Only an administrator can change this setting." };
  revalidatePath("/settings");
  return { error: null };
}

/** Change your own password. Never returns or logs the password. */
export async function changePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = parsePasswordForm(formData);
  if (!parsed.ok) return { error: null, fieldErrors: parsed.errors, values: {} };

  const supabase = await requireUser();
  const { error } = await supabase.auth.updateUser({ password: parsed.password });
  if (error) {
    const text = (error.message ?? "").toLowerCase();
    const message = text.includes("different from the old password") || text.includes("same")
      ? "Choose a password you have not used before."
      : text.includes("weak") || text.includes("pwned") || text.includes("password")
        ? "That password was not accepted. Try a longer or less common one."
        : GENERIC;
    return { error: message, fieldErrors: {}, values: {} };
  }
  redirect("/settings?password=1");
}
