import { ShieldCheckIcon } from "@/components/ui/icons";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <span className="flex h-9 w-9 items-center justify-center rounded-[0.7rem] bg-brand text-brand-fg shadow-card">
        <ShieldCheckIcon width={20} height={20} strokeWidth={2} />
      </span>
      <span className="text-[1.0625rem] font-semibold tracking-tight text-ink">
        License<span className="text-accent">Track</span>
      </span>
    </span>
  );
}
