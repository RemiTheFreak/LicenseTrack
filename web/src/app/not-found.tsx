import Link from "next/link";
import { Logo } from "@/components/app-shell/logo";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchIcon } from "@/components/ui/icons";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-8 px-4">
      <Logo />
      <EmptyState
        icon={<SearchIcon />}
        title="Page not found"
        action={
          <Link href="/dashboard" className={buttonClass()}>
            Go to the dashboard
          </Link>
        }
      >
        That address does not exist. If you followed a link, it may be out of date.
      </EmptyState>
    </main>
  );
}
