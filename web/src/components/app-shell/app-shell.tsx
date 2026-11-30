"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { getLenis } from "@/components/motion/lenis-provider";
import { ThemeToggle } from "@/components/theme-toggle";
import { CloseIcon, MenuIcon } from "@/components/ui/icons";
import { NAV_GROUPS, isActivePath } from "@/lib/nav";
import { useMediaQuery } from "@/lib/use-media-query";
import { LagosDate } from "./lagos-date";
import { Logo } from "./logo";
import { NavIcon } from "./nav-icon";

/**
 * The signed-in frame: sidebar (a slide-in drawer on phones and tablets),
 * top bar, and the page area. `userMenu` is a server-rendered node (it reads
 * the session), passed in so this client component stays free of data access.
 */
export function AppShell({
  children,
  userMenu,
  notificationBadge,
}: {
  children: ReactNode;
  userMenu: ReactNode;
  /** Server-rendered count of waiting alerts, shown beside "Notifications". */
  notificationBadge?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const isDrawer = useMediaQuery("(max-width: 1023px)");
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  // Drawer open: lock page scroll, close on Escape, move focus into it,
  // and hand focus back to the menu button afterwards.
  const drawerOpen = open && isDrawer;
  useEffect(() => {
    if (!drawerOpen) return;
    const button = menuButton.current;
    getLenis()?.stop();
    closeButton.current?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      getLenis()?.start();
      button?.focus();
    };
  }, [drawerOpen]);

  return (
    <div className="min-h-screen">
      <a
        href="#content"
        className="sr-only z-[60] rounded-control bg-brand px-4 py-2 text-sm font-semibold text-brand-fg focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>

      {/* Dimmed backdrop behind the drawer (phones / tablets only) */}
      <div
        aria-hidden="true"
        onClick={() => setOpen(false)}
        className={`fixed inset-0 z-30 bg-black/55 backdrop-blur-[2px] transition-opacity duration-300 lg:hidden ${
          drawerOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      <aside
        id="sidebar"
        aria-label="Main navigation"
        // Off-screen drawer must not be reachable by keyboard / screen reader.
        inert={isDrawer && !open}
        data-lenis-prevent
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col overflow-y-auto border-r border-line bg-surface transition-transform duration-300 ease-out lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between px-5">
          <Logo />
          <button
            ref={closeButton}
            type="button"
            onClick={() => setOpen(false)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-control text-ink-muted hover:bg-brand-soft hover:text-ink lg:hidden"
          >
            <CloseIcon />
            <span className="sr-only">Close menu</span>
          </button>
        </div>

        <Suspense fallback={<SidebarNav pathname="" onNavigate={() => {}} />}>
          <ActiveSidebarNav onNavigate={() => setOpen(false)} notificationBadge={notificationBadge} />
        </Suspense>

        <div className="shrink-0 border-t border-line p-3">{userMenu}</div>
      </aside>

      <div className="lg:pl-72">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-canvas/80 px-4 backdrop-blur-md sm:px-6">
          <button
            ref={menuButton}
            type="button"
            onClick={() => setOpen(true)}
            aria-expanded={drawerOpen}
            aria-controls="sidebar"
            className="inline-flex h-10 w-10 items-center justify-center rounded-control border border-line bg-surface text-ink-muted shadow-card hover:bg-brand-soft hover:text-ink lg:hidden"
          >
            <MenuIcon />
            <span className="sr-only">Open menu</span>
          </button>
          <Logo className="lg:hidden" />
          <LagosDate className="hidden text-sm text-ink-muted lg:block" />
          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </header>

        <main id="content" className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
          {children}
        </main>
      </div>
    </div>
  );
}

/**
 * Reads the current URL, which on pages with a variable address (such as
 * /companies/12) is only known per request, so it must sit inside <Suspense>.
 */
function ActiveSidebarNav({
  onNavigate,
  notificationBadge,
}: {
  onNavigate: () => void;
  notificationBadge?: ReactNode;
}) {
  const pathname = usePathname();
  return <SidebarNav pathname={pathname} onNavigate={onNavigate} notificationBadge={notificationBadge} />;
}

function SidebarNav({
  pathname,
  onNavigate,
  notificationBadge,
}: {
  pathname: string;
  onNavigate: () => void;
  notificationBadge?: ReactNode;
}) {
  return (
    <nav className="flex-1 space-y-6 px-3 py-4">
    {NAV_GROUPS.map((group) => (
      <div key={group.title}>
        <p className="px-3 pb-2 text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-ink-muted">
          {group.title}
        </p>
        <ul className="space-y-1">
          {group.items.map((item) => {
            const active = item.ready && isActivePath(pathname, item.href);
            const rowClass =
              "flex items-center gap-3 rounded-control px-3 py-2.5 text-sm font-medium";

            if (!item.ready) {
              return (
                <li key={item.href}>
                  <span
                    aria-disabled="true"
                    className={`${rowClass} cursor-not-allowed text-ink-muted/60`}
                  >
                    <NavIcon name={item.icon} />
                    {item.label}
                    <span className="ml-auto rounded-full border border-line px-2 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wide">
                      Soon
                    </span>
                  </span>
                </li>
              );
            }

            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={`${rowClass} transition-colors ${
                    active
                      ? "bg-brand-soft text-brand-soft-ink"
                      : "text-ink-muted hover:bg-brand-soft/60 hover:text-ink"
                  }`}
                >
                  <NavIcon name={item.icon} />
                  {item.label}
                  {item.href === "/notifications" ? notificationBadge : null}
                  {active && !(item.href === "/notifications" && notificationBadge) ? (
                    <span
                      aria-hidden="true"
                      className="ml-auto h-1.5 w-1.5 rounded-full bg-accent"
                    />
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    ))}
  </nav>
  );
}
