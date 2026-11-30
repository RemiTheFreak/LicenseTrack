"use client";

import { THEME_STORAGE_KEY } from "@/lib/theme";
import { MoonIcon, SunIcon } from "@/components/ui/icons";

/**
 * Light / dark switch. The icon and the screen-reader text come from CSS
 * (the "dark:" variant follows <html data-theme>), so the button renders
 * identically on server and client and never causes a hydration mismatch.
 */
export function ThemeToggle({ className = "" }: { className?: string }) {
  function toggle() {
    const root = document.documentElement;
    const next = root.getAttribute("data-theme") === "light" ? "dark" : "light";

    // Briefly enable the colour cross-fade (see globals.css).
    root.setAttribute("data-theme-transition", "");
    root.setAttribute("data-theme", next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Storage blocked (private mode): the choice just won't be remembered.
    }
    window.setTimeout(() => root.removeAttribute("data-theme-transition"), 320);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className={`inline-flex h-10 w-10 items-center justify-center rounded-control border border-line bg-surface text-ink-muted shadow-card transition-colors hover:bg-brand-soft hover:text-ink ${className}`}
    >
      <SunIcon className="hidden dark:block" />
      <MoonIcon className="dark:hidden" />
      <span className="sr-only dark:hidden">Switch to dark mode</span>
      <span className="sr-only hidden dark:block">Switch to light mode</span>
    </button>
  );
}
