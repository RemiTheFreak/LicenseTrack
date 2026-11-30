"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { friendlyDbError } from "@/lib/db-errors";
import {
  type ActionState,
  type FormState,
  valuesOf,
} from "@/lib/form-state";
import { createClient } from "@/lib/supabase/server";
import { parseBranchForm, parseCompanyForm, parseId } from "@/lib/validation/records";

const COMPANY_KEYS = ["company_name", "contact_name", "phone", "email", "notes"];
const BRANCH_KEYS = ["branch_name", "address"];

const GENERIC = "Something went wrong. Nothing was changed. Please try again.";

/** Every action re-checks the session; the proxy alone is not trusted. */
async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");
  return supabase;
}

// ───────────── companies ─────────────

export async function createCompany(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = valuesOf(formData, COMPANY_KEYS);
  const parsed = parseCompanyForm(formData);
  if (!parsed.ok) return { error: null, fieldErrors: parsed.errors, values };

  const supabase = await requireUser();
  const { data, error } = await supabase
    .from("companies")
    .insert(parsed.data)
    .select("id")
    .single();

  if (error || !data) {
    return { error: friendlyDbError(error, "company"), fieldErrors: {}, values };
  }
  revalidatePath("/", "layout");
  redirect(`/companies/${data.id}`);
}

export async function updateCompany(
  id: number,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = valuesOf(formData, COMPANY_KEYS);
  if (parseId(id) === null) return { error: GENERIC, fieldErrors: {}, values };
  const parsed = parseCompanyForm(formData);
  if (!parsed.ok) return { error: null, fieldErrors: parsed.errors, values };

  const supabase = await requireUser();
  const { data, error } = await supabase
    .from("companies")
    .update(parsed.data)
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) return { error: friendlyDbError(error, "company"), fieldErrors: {}, values };
  if (!data) {
    return { error: friendlyDbError({ code: "PGRST116" }, "company"), fieldErrors: {}, values };
  }
  revalidatePath("/", "layout");
  redirect(`/companies/${id}`);
}

/** Archive (restore = false) or restore (restore = true) a company and, with it, its branches. */
export async function setCompanyArchived(
  id: number,
  restore: boolean,
): Promise<ActionState> {
  if (parseId(id) === null) return { error: GENERIC };
  const supabase = await requireUser();
  const { data, error } = await supabase
    .from("companies")
    .update({ archived_at: restore ? null : new Date().toISOString() })
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) return { error: friendlyDbError(error, "company") };
  if (!data) return { error: friendlyDbError({ code: "PGRST116" }, "company") };
  revalidatePath("/", "layout");
  redirect(restore ? `/companies/${id}` : "/companies");
}

// ───────────── branches ─────────────

export async function createBranch(
  companyId: number,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = valuesOf(formData, BRANCH_KEYS);
  if (parseId(companyId) === null) return { error: GENERIC, fieldErrors: {}, values };
  const parsed = parseBranchForm(formData);
  if (!parsed.ok) return { error: null, fieldErrors: parsed.errors, values };

  const supabase = await requireUser();

  // A branch cannot be added to an archived company.
  const { data: company } = await supabase
    .from("companies")
    .select("id, archived_at")
    .eq("id", companyId)
    .maybeSingle();
  if (!company) {
    return { error: friendlyDbError({ code: "PGRST116" }, "company"), fieldErrors: {}, values };
  }
  if (company.archived_at) {
    return {
      error: "This company is archived. Restore it before adding branches.",
      fieldErrors: {},
      values,
    };
  }

  const { error } = await supabase
    .from("branches")
    .insert({ company_id: companyId, ...parsed.data });
  if (error) return { error: friendlyDbError(error, "branch"), fieldErrors: {}, values };

  revalidatePath("/", "layout");
  redirect(`/companies/${companyId}`);
}

export async function updateBranch(
  id: number,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = valuesOf(formData, BRANCH_KEYS);
  if (parseId(id) === null) return { error: GENERIC, fieldErrors: {}, values };
  const parsed = parseBranchForm(formData);
  if (!parsed.ok) return { error: null, fieldErrors: parsed.errors, values };

  const supabase = await requireUser();
  const { data, error } = await supabase
    .from("branches")
    .update(parsed.data)
    .eq("id", id)
    .select("company_id")
    .maybeSingle();

  if (error) return { error: friendlyDbError(error, "branch"), fieldErrors: {}, values };
  if (!data) {
    return { error: friendlyDbError({ code: "PGRST116" }, "branch"), fieldErrors: {}, values };
  }
  revalidatePath("/", "layout");
  redirect(`/companies/${data.company_id}`);
}

export async function setBranchArchived(
  id: number,
  restore: boolean,
): Promise<ActionState> {
  if (parseId(id) === null) return { error: GENERIC };
  const supabase = await requireUser();

  if (restore) {
    // A branch cannot come back while its company is archived.
    const { data: b } = await supabase
      .from("branches")
      .select("company:companies(archived_at)")
      .eq("id", id)
      .maybeSingle();
    const company = b?.company as { archived_at: string | null } | null | undefined;
    if (company?.archived_at) {
      return { error: "Restore the company first, then its branches." };
    }
  }

  const { data, error } = await supabase
    .from("branches")
    .update({ archived_at: restore ? null : new Date().toISOString() })
    .eq("id", id)
    .select("company_id")
    .maybeSingle();

  if (error) return { error: friendlyDbError(error, "branch") };
  if (!data) return { error: friendlyDbError({ code: "PGRST116" }, "branch") };
  revalidatePath("/", "layout");
  redirect(`/companies/${data.company_id}`);
}
