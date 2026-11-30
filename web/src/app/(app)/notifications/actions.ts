"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type ActionState } from "@/lib/form-state";
import { createClient } from "@/lib/supabase/server";
import { parseId } from "@/lib/validation/records";

const GENERIC = "Something went wrong. Nothing was changed. Please try again.";
const TAKEN = "This alert changed while you were looking at it. The list has been refreshed.";

async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");
  return supabase;
}

/**
 * "I'm following up on this." Records who and when (the database stamps the
 * person) so two staff do not chase the same client. Only an unclaimed, open
 * alert can be claimed, so a double-click or a race cannot overwrite someone.
 */
export async function claimNotification(id: number): Promise<ActionState> {
  if (parseId(id) === null) return { error: GENERIC };
  const supabase = await requireUser();
  const { data, error } = await supabase
    .from("notifications")
    .update({ acknowledged_at: new Date().toISOString() })
    .eq("id", id)
    .is("acknowledged_at", null)
    .is("resolved_at", null)
    .select("id")
    .maybeSingle();
  if (error) return { error: GENERIC };
  revalidatePath("/", "layout");
  return data ? { error: null } : { error: TAKEN };
}

/** Hand an alert back so someone else can take it. */
export async function releaseNotification(id: number): Promise<ActionState> {
  if (parseId(id) === null) return { error: GENERIC };
  const supabase = await requireUser();
  const { data, error } = await supabase
    .from("notifications")
    .update({ acknowledged_at: null })
    .eq("id", id)
    .not("acknowledged_at", "is", null)
    .is("resolved_at", null)
    .select("id")
    .maybeSingle();
  if (error) return { error: GENERIC };
  revalidatePath("/", "layout");
  return data ? { error: null } : { error: TAKEN };
}
