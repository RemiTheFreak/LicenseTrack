"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { type ActionState, initialActionState } from "@/lib/form-state";

/** One-button form for claiming or releasing an alert. `action` is already bound to the alert id. */
export function ClaimButton({
  action,
  label,
  variant = "primary",
}: {
  action: (prev: ActionState) => Promise<ActionState>;
  label: string;
  variant?: "primary" | "secondary" | "ghost";
}) {
  const [state, formAction, pending] = useActionState(action, initialActionState);
  return (
    <form action={formAction} className="flex flex-col items-start gap-1">
      <Button type="submit" size="sm" variant={variant} disabled={pending}>
        {pending ? "Working…" : label}
      </Button>
      {state.error ? (
        <p role="alert" className="max-w-[16rem] text-xs font-medium text-status-expired">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
