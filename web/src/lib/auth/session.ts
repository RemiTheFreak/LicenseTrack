import { createClient } from "@/lib/supabase/server";

export type SessionUser = {
  id: string;
  name: string | null;
  role: "admin" | "staff";
  /** Inactive accounts can sign in but the database shows them no data. */
  active: boolean;
  isAdmin: boolean;
};

/**
 * The signed-in person, read from the verified session plus their profile.
 * Used only to decide what to SHOW (for example hide the archive button from
 * staff). The database enforces the real permissions either way.
 * Must be called inside a <Suspense> boundary (it reads the session).
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  if (!id) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role, active")
    .eq("id", id)
    .maybeSingle();

  const role = profile?.role === "admin" ? "admin" : "staff";
  const active = profile?.active === true;
  return { id, name: profile?.full_name ?? null, role, active, isAdmin: role === "admin" && active };
}
