import { describeDaysLeft, type ExpiryBucket } from "@/lib/dates";
import { StatusBadge } from "@/components/ui/status-badge";

/** The coloured expiry label with a plain-words countdown ("Expired 3 days ago", "12 days left"). */
export function ExpiryBadge({ bucket, daysLeft }: { bucket: ExpiryBucket; daysLeft: number }) {
  if (bucket === "cancelled") return <StatusBadge bucket="cancelled" />;
  return <StatusBadge bucket={bucket} label={describeDaysLeft(daysLeft)} />;
}
