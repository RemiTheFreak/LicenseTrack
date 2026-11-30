"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { FormError, FormField } from "@/components/ui/form-field";
import { type FormState, initialFormState } from "@/lib/form-state";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

function ctl(error?: string) {
  return `${inputClass} ${error ? "!border-status-expired" : ""}`;
}

export function StaffForm({
  action,
  defaults,
  isSelf,
  email,
}: {
  action: Action;
  defaults: { full_name: string; role: "admin" | "staff"; active: boolean };
  /** Your own row: role and access are shown but cannot be changed here. */
  isSelf: boolean;
  email: string;
}) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const e = state.fieldErrors;
  const name = state.values.full_name ?? defaults.full_name;
  const role = state.values.role ?? defaults.role;
  const active = state.values.active ?? (defaults.active ? "yes" : "no");

  return (
    <form action={formAction} className="space-y-5" noValidate>
      <FormError message={state.error} />

      <FormField id="full_name" label="Name" required error={e.full_name}>
        <input
          id="full_name"
          name="full_name"
          required
          maxLength={100}
          autoComplete="off"
          defaultValue={name}
          aria-invalid={Boolean(e.full_name)}
          aria-describedby={e.full_name ? "full_name-error" : undefined}
          className={ctl(e.full_name)}
        />
      </FormField>

      <div className="space-y-1.5">
        <p className="text-sm font-medium text-ink">Email</p>
        <p className="rounded-control border border-line bg-surface-sunken px-3.5 py-2.5 text-sm text-ink-muted [overflow-wrap:anywhere]">
          {email}
        </p>
        <p className="text-xs text-ink-muted">The sign-in email is set in Supabase and cannot be changed here.</p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <FormField
          id="role"
          label="Role"
          required
          error={e.role}
          hint={isSelf ? "You cannot change your own role." : "Administrators can also manage staff, settings and archiving."}
        >
          <select
            id="role"
            name="role"
            key={`role-${role}`}
            defaultValue={role}
            disabled={isSelf}
            aria-invalid={Boolean(e.role)}
            className={ctl(e.role)}
          >
            <option value="staff">Staff</option>
            <option value="admin">Administrator</option>
          </select>
          {isSelf ? <input type="hidden" name="role" value={role} /> : null}
        </FormField>

        <FormField
          id="active"
          label="Access"
          required
          error={e.active}
          hint={isSelf ? "You cannot switch off your own access." : "People with access off can sign in but see no data."}
        >
          <select
            id="active"
            name="active"
            key={`active-${active}`}
            defaultValue={active}
            disabled={isSelf}
            aria-invalid={Boolean(e.active)}
            className={ctl(e.active)}
          >
            <option value="yes">Access on</option>
            <option value="no">Access off</option>
          </select>
          {isSelf ? <input type="hidden" name="active" value={active} /> : null}
        </FormField>
      </div>

      <div className="flex flex-wrap gap-3 pt-1">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save changes"}
        </Button>
        <Link href="/staff" className={buttonClass({ variant: "secondary" })}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
