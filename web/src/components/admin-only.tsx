import { ShieldCheckIcon } from "@/components/ui/icons";
import { EmptyState } from "@/components/ui/empty-state";

/** Shown instead of an admin-only page to everyone else. The database enforces this too. */
export function AdminOnly({ what }: { what: string }) {
  return (
    <EmptyState icon={<ShieldCheckIcon />} title="Administrators only">
      Only an administrator can manage {what}. If you need a change made, ask your administrator.
    </EmptyState>
  );
}
