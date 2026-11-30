"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { FormError, FormField } from "@/components/ui/form-field";
import { type ActionState, type FormState, initialActionState, initialFormState } from "@/lib/form-state";

/** Pause / resume all client reminder emails, with a confirmation before pausing. */
export function ReminderSwitch({
  enabled,
  action,
}: {
  enabled: boolean;
  action: (enabled: boolean) => Promise<ActionState>;
}) {
  const [state, formAction, pending] = useActionState(async () => action(!enabled), initialActionState);
  const [confirming, setConfirming] = useState(false);

  if (enabled && !confirming) {
    return (
      <div className="space-y-1">
        <Button variant="danger" size="sm" onClick={() => setConfirming(true)}>
          Pause client reminders
        </Button>
        {state.error ? <p role="alert" className="text-xs font-medium text-status-expired">{state.error}</p> : null}
      </div>
    );
  }

  return (
    <form action={formAction} className="max-w-md space-y-2">
      {enabled ? (
        <p className="text-sm">
          Pause all client reminder emails? Clients will <strong>not</strong> be warned about expiring licences until you resume.
        </p>
      ) : null}
      {state.error ? <p role="alert" className="text-xs font-medium text-status-expired">{state.error}</p> : null}
      <div className="flex gap-2">
        <Button type="submit" size="sm" variant={enabled ? "danger" : "primary"} disabled={pending}>
          {pending ? "Working…" : enabled ? "Yes, pause" : "Resume client reminders"}
        </Button>
        {enabled ? (
          <Button size="sm" variant="ghost" onClick={() => setConfirming(false)} disabled={pending}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}

function ctl(error?: string) {
  return `${inputClass} ${error ? "!border-status-expired" : ""}`;
}

export function PasswordForm({ action }: { action: (prev: FormState, formData: FormData) => Promise<FormState> }) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const e = state.fieldErrors;
  return (
    <form action={formAction} className="max-w-md space-y-4" noValidate>
      <FormError message={state.error} />
      <FormField id="new_password" label="New password" required error={e.new_password} hint="At least 10 characters.">
        <input
          id="new_password"
          name="new_password"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          maxLength={72}
          aria-invalid={Boolean(e.new_password)}
          aria-describedby={e.new_password ? "new_password-error" : "new_password-hint"}
          className={ctl(e.new_password)}
        />
      </FormField>
      <FormField id="confirm_password" label="Type it again" required error={e.confirm_password}>
        <input
          id="confirm_password"
          name="confirm_password"
          type="password"
          autoComplete="new-password"
          required
          maxLength={72}
          aria-invalid={Boolean(e.confirm_password)}
          aria-describedby={e.confirm_password ? "confirm_password-error" : undefined}
          className={ctl(e.confirm_password)}
        />
      </FormField>
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Change password"}
      </Button>
    </form>
  );
}
