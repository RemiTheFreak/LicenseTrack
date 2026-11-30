import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { SearchIcon } from "@/components/ui/icons";

/** Shown inside the app frame when a record or page does not exist. */
export default function AppNotFound() {
  return (
    <div className="mx-auto max-w-lg pt-10">
      <EmptyState
        icon={<SearchIcon />}
        title="We could not find that"
        action={
          <Link href="/dashboard" className={buttonClass()}>
            Go to the dashboard
          </Link>
        }
      >
        The page or record may have been removed, or the address may be mistyped.
      </EmptyState>
    </div>
  );
}
