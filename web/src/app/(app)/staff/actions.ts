"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { friendlyDbError } from "@/lib/db-errors";
import { type FormState, valuesOf } from "@/lib/form-state";
import { createClient } from "@/lib/supabase/server";
import { parseStaffForm, parseUuid } from "@/lib/validation/staff";

const STAFF_KEYS = ["full_name", "role", "active"];
const GENERIC = "Something went wrong. Nothing was changed. Please try again.";

/** Every action re-checks the session; the proxy alone is not trusted. */
async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");
  return { supabase, userId };
}

/**
 * Change a staff member's name, role or access. The database lets only an
 * administrator change role or access and refuses to remove the last active
 * administrator; the checks here just give clearer messages first.
 */
export async function updateStaff(
  id: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = valuesOf(formData, STAFF_KEYS);
  const staffId = parseUuid(id);
  if (!staffId) return { error: GENERIC, fieldErrors: {}, values };

  const parsed = parseStaffForm(formData);
  if (!parsed.ok) return { error: null, fieldErrors: parsed.errors, values };

  const { supabase, userId } = await requireUser();

  if (staffId === userId && (parsed.data.role !== "admin" || !parsed.data.active)) {
    return {
      error: "You cannot remove your own administrator access. Ask another administrator to do it.",
      fieldErrors: {},
      values,
    };
  }

  const { data, error } = await supabase
    .from("profiles")
    .update(parsed.data)
    .eq("id", staffId)
    .select("id")
    .maybeSingle();

  if (error) return { error: friendlyDbError(error, "staff"), fieldErrors: {}, values };
  if (!data) {
    return {
      error: "That person could not be found, or you are not allowed to change them.",
      fieldErrors: {},
      values,
    };
  }
  revalidatePath("/staff");
  redirect("/staff?saved=1");
}
