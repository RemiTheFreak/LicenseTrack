import { createClient } from "@/lib/supabase/server";

/**
 * Number of open alerts nobody has taken yet, shown next to "Notifications"
 * in the sidebar. Reads the session, so it must sit inside <Suspense>.
 * If the count cannot be read it shows nothing rather than a wrong number.
 */
export async function NotificationBadge() {
  const supabase = await createClient();
  // Bring the stored alerts up to date with today's dates first, so the number
  // is right even if nobody has opened the Notifications page today.
  await supabase.rpc("refresh_notifications");
  const { count, error } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .is("resolved_at", null)
    .is("acknowledged_at", null);
  if (error || !count) return null;
  return (
    <span
      className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-status-expired px-1.5 text-[0.6875rem] font-bold leading-5 text-white"
      aria-label={`${count} alert${count === 1 ? "" : "s"} waiting`}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}
