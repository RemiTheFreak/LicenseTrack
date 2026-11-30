"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { friendlyDbError } from "@/lib/db-errors";
import { type FormState, valuesOf } from "@/lib/form-state";
import { createClient } from "@/lib/supabase/server";
import { parseLtoCreateForm, parseLtoEditForm, parseRenewForm } from "@/lib/validation/lto";
import { parseId } from "@/lib/validation/records";

const CREATE_KEYS = ["branch_id", "lto_reference", "issue_date", "expiry_date", "renewal_status", "notes"];
const EDIT_KEYS = ["lto_reference", "issue_date", "expiry_date", "renewal_status", "notes"];
const RENEW_KEYS = ["new_issue_date", "new_expiry_date", "new_reference", "notes"];

const GENERIC = "Something went wrong. Nothing was changed. Please try again.";
const NOT_FOUND = "That LTO record could not be found. It may have been removed. Go back and refresh.";

async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");
  return supabase;
}

export async function createLto(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = valuesOf(formData, CREATE_KEYS);
  const parsed = parseLtoCreateForm(formData);
  if (!parsed.ok) return { error: null, fieldErrors: parsed.errors, values };

  const supabase = await requireUser();

  // The branch must exist and neither it nor its company may be archived.
  const { data: branch } = await supabase
    .from("branches")
    .select("id, archived_at, company:companies(archived_at)")
    .eq("id", parsed.data.branch_id)
    .maybeSingle();
  const company = branch?.company as unknown as { archived_at: string | null } | null | undefined;
  if (!branch || branch.archived_at || company?.archived_at) {
    return {
      error: "That branch is not available (it may be archived). Choose another branch.",
      fieldErrors: {},
      values,
    };
  }

  const { data, error } = await supabase.from("lto_records").insert(parsed.data).select("id").single();
  if (error || !data) return { error: friendlyDbError(error, "lto"), fieldErrors: {}, values };
  revalidatePath("/", "layout");
  redirect(`/ltos/${data.id}`);
}

export async function updateLto(id: number, _prev: FormState, formData: FormData): Promise<FormState> {
  const values = valuesOf(formData, EDIT_KEYS);
  if (parseId(id) === null) return { error: GENERIC, fieldErrors: {}, values };

  const supabase = await requireUser();
  const { data: current } = await supabase
    .from("lto_records")
    .select("expiry_date")
    .eq("id", id)
    .maybeSingle();
  if (!current) return { error: NOT_FOUND, fieldErrors: {}, values };

  const parsed = parseLtoEditForm(formData, current.expiry_date);
  if (!parsed.ok) return { error: null, fieldErrors: parsed.errors, values };

  const { data, error } = await supabase
    .from("lto_records")
    .update(parsed.data)
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) return { error: friendlyDbError(error, "lto"), fieldErrors: {}, values };
  if (!data) return { error: NOT_FOUND, fieldErrors: {}, values };
  revalidatePath("/", "layout");
  redirect(`/ltos/${id}`);
}

/**
 * Renew through the database function, the only route that moves an expiry
 * date forward: it records the old and new values in the permanent history in
 * the same step, so a renewal can never happen without its history row.
 */
export async function renewLto(id: number, _prev: FormState, formData: FormData): Promise<FormState> {
  const values = valuesOf(formData, RENEW_KEYS);
  if (parseId(id) === null) return { error: GENERIC, fieldErrors: {}, values };

  const supabase = await requireUser();
  const { data: current } = await supabase
    .from("lto_records")
    .select("expiry_date, renewal_status")
    .eq("id", id)
    .maybeSingle();
  if (!current) return { error: NOT_FOUND, fieldErrors: {}, values };
  if (current.renewal_status === "cancelled") {
    return {
      error: "A cancelled LTO cannot be renewed. Change its status back to Active first.",
      fieldErrors: {},
      values,
    };
  }

  const parsed = parseRenewForm(formData, current.expiry_date);
  if (!parsed.ok) return { error: null, fieldErrors: parsed.errors, values };

  const { error } = await supabase.rpc("renew_lto", {
    p_lto_id: id,
    p_new_expiry_date: parsed.data.new_expiry_date,
    p_new_issue_date: parsed.data.new_issue_date,
    p_new_reference: parsed.data.new_reference ?? undefined,
    p_notes: parsed.data.notes ?? undefined,
  });
  if (error) return { error: friendlyDbError(error, "lto"), fieldErrors: {}, values };

  revalidatePath("/", "layout");
  redirect(`/ltos/${id}?renewed=1`);
}
