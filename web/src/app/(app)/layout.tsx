import { Suspense } from "react";
import { AppShell } from "@/components/app-shell/app-shell";
import { NotificationBadge } from "@/components/app-shell/notification-badge";
import { UserMenu, UserMenuSkeleton } from "@/components/app-shell/user-menu";
import { LenisProvider } from "@/components/motion/lenis-provider";

/**
 * Every signed-in page lives in this route group and shares the sidebar /
 * top-bar frame. The group name "(app)" does not appear in the URL:
 * (app)/dashboard/page.tsx is served at /dashboard.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <LenisProvider>
      <AppShell
        notificationBadge={
          <Suspense fallback={null}>
            <NotificationBadge />
          </Suspense>
        }
        userMenu={
          <Suspense fallback={<UserMenuSkeleton />}>
            <UserMenu />
          </Suspense>
        }
      >
        {children}
      </AppShell>
    </LenisProvider>
  );
}
