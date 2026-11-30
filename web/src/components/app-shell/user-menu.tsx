import { redirect } from "next/navigation";
import { signOut } from "@/app/actions/auth";
import { LogOutIcon } from "@/components/ui/icons";
import { createClient } from "@/lib/supabase/server";

/** Pure markup, shared by the real menu and the design preview page. */
export function UserCard({
  email,
  name,
  roleLabel,
  signOutAction,
}: {
  email: string;
  name?: string | null;
  roleLabel?: string | null;
  signOutAction?: () => Promise<void>;
}) {
  const initial = (name || email).trim().charAt(0).toUpperCase() || "?";
  return (
    <div className="flex items-center gap-3 rounded-control p-2">
      <span
        aria-hidden="true"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-semibold text-brand-soft-ink"
      >
        {initial}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink">{name || email}</p>
        <p className="truncate text-xs text-ink-muted">
          {roleLabel ? `${roleLabel} · ${email}` : email}
        </p>
      </div>
      {signOutAction ? (
        <form action={signOutAction}>
          <button
            type="submit"
            className="inline-flex h-9 w-9 items-center justify-center rounded-control text-ink-muted transition-colors hover:bg-status-expired-soft hover:text-status-expired"
          >
            <LogOutIcon />
            <span className="sr-only">Sign out</span>
          </button>
        </form>
      ) : null}
    </div>
  );
}

/**
 * The signed-in user, shown at the bottom of the sidebar. Reads the session,
 * so it must sit inside <Suspense> (see the (app) layout).
 */
export async function UserMenu() {
  const supabase = await createClient();

  // Verified read of the session token. The proxy already blocks signed-out
  // visitors; this keeps the UI safe even if the proxy were bypassed.
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");

  const email =
    typeof data.claims.email === "string" ? data.claims.email : "Signed in";

  // Name and role come from the profiles table. If that read is not allowed
  // (for example the database is mid-rebuild) we simply show the email.
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", data.claims.sub)
    .maybeSingle();

  const roleLabel =
    profile?.role === "admin" ? "Administrator" : profile?.role === "staff" ? "Staff" : null;

  return (
    <UserCard
      email={email}
      name={profile?.full_name ?? null}
      roleLabel={roleLabel}
      signOutAction={signOut}
    />
  );
}

export function UserMenuSkeleton() {
  return (
    <div className="flex items-center gap-3 p-2" aria-hidden="true">
      <span className="h-9 w-9 animate-pulse rounded-full bg-line" />
      <span className="h-8 flex-1 animate-pulse rounded-control bg-line" />
    </div>
  );
}
