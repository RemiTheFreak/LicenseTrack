"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { type ActionState, initialActionState } from "@/lib/form-state";

/**
 * Archive / Restore with a two-step confirmation. Archiving never deletes
 * anything: the record leaves the lists but its history stays, and an
 * administrator can bring it back. `action` is a server action already bound
 * to the record id.
 */
export function ArchiveControl({
  action,
  restore = false,
  subject,
  warning,
  size = "md",
}: {
  action: (prev: ActionState) => Promise<ActionState>;
  restore?: boolean;
  /** e.g. "Ikeja Fuels Ltd", used in the confirmation text. */
  subject: string;
  warning?: string;
  size?: "sm" | "md";
}) {
  const [state, formAction, pending] = useActionState(action, initialActionState);
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <div className="flex flex-col items-start gap-1">
        <Button
          variant={restore ? "secondary" : "danger"}
          size={size}
          onClick={() => setConfirming(true)}
        >
          {restore ? "Restore" : "Archive"}
        </Button>
        {state.error ? (
          <p role="alert" className="max-w-xs text-xs font-medium text-status-expired">
            {state.error}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <form
      action={formAction}
      className="max-w-sm rounded-control border border-line-strong bg-surface p-3 shadow-pop"
    >
      <p className="text-sm font-medium">
        {restore ? "Restore" : "Archive"} “{subject}”?
      </p>
      <p className="mt-1 text-xs text-ink-muted">
        {restore
          ? "It will appear in the lists again."
          : (warning ?? "It will disappear from the lists. Nothing is deleted, and an administrator can restore it.")}
      </p>
      {state.error ? (
        <p role="alert" className="mt-2 text-xs font-medium text-status-expired">
          {state.error}
        </p>
      ) : null}
      <div className="mt-3 flex gap-2">
        <Button type="submit" size="sm" variant={restore ? "primary" : "danger"} disabled={pending}>
          {pending ? "Working…" : restore ? "Yes, restore" : "Yes, archive"}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setConfirming(false)} disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
