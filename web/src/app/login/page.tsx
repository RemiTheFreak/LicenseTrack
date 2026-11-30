import type { Metadata } from "next";
import { Logo } from "@/components/app-shell/logo";
import { Reveal } from "@/components/motion/reveal";
import { ThemeToggle } from "@/components/theme-toggle";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="relative flex flex-1 items-center justify-center px-4 py-12">
      <div className="absolute right-4 top-4 sm:right-6 sm:top-6">
        <ThemeToggle />
      </div>

      <Reveal className="w-full max-w-sm">
        <div data-reveal className="mb-8 flex flex-col items-center text-center">
          <Logo className="scale-110" />
          <p className="mt-4 text-sm text-ink-muted">
            Sign in to manage Licence to Operate renewals.
          </p>
        </div>
        <div
          data-reveal
          className="rounded-card border border-line bg-surface p-6 shadow-pop"
        >
          <LoginForm />
        </div>
        <p data-reveal className="mt-6 text-center text-xs text-ink-muted">
          Staff access only. Ask your administrator if you need an account.
        </p>
      </Reveal>
    </main>
  );
}
