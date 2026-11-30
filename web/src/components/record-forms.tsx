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

export type CompanyDefaults = {
  company_name?: string | null;
  contact_name?: string | null;
  phone?: string | null;
  email?: string | null;
  notes?: string | null;
};

export function CompanyForm({
  action,
  defaults = {},
  submitLabel,
  cancelHref,
}: {
  action: Action;
  defaults?: CompanyDefaults;
  submitLabel: string;
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const e = state.fieldErrors;
  // After a rejected save, show what the person typed; otherwise the saved values.
  const v = (key: keyof CompanyDefaults) => state.values[key] ?? defaults[key] ?? "";

  return (
    <form action={formAction} className="space-y-5" noValidate>
      <FormError message={state.error} />

      <FormField id="company_name" label="Company name" required error={e.company_name}>
        <input
          id="company_name"
          name="company_name"
          required
          maxLength={150}
          autoComplete="organization"
          defaultValue={v("company_name")}
          aria-invalid={Boolean(e.company_name)}
          aria-describedby={e.company_name ? "company_name-error" : undefined}
          className={ctl(e.company_name)}
        />
      </FormField>

      <div className="grid gap-5 sm:grid-cols-2">
        <FormField id="contact_name" label="Contact person" error={e.contact_name}>
          <input
            id="contact_name"
            name="contact_name"
            maxLength={120}
            autoComplete="off"
            defaultValue={v("contact_name")}
            aria-invalid={Boolean(e.contact_name)}
            className={ctl(e.contact_name)}
          />
        </FormField>
        <FormField id="phone" label="Phone" error={e.phone} hint="For example 0803 123 4567">
          <input
            id="phone"
            name="phone"
            type="tel"
            maxLength={25}
            autoComplete="off"
            defaultValue={v("phone")}
            aria-invalid={Boolean(e.phone)}
            aria-describedby={e.phone ? "phone-error" : "phone-hint"}
            className={ctl(e.phone)}
          />
        </FormField>
      </div>

      <FormField
        id="email"
        label="Email"
        error={e.email}
        hint="Licence reminders for this company are sent here. Without an email, no reminder can be sent."
      >
        <input
          id="email"
          name="email"
          type="email"
          maxLength={254}
          autoComplete="off"
          defaultValue={v("email")}
          aria-invalid={Boolean(e.email)}
          aria-describedby={e.email ? "email-error" : "email-hint"}
          className={ctl(e.email)}
        />
      </FormField>

      <FormField id="notes" label="Notes" error={e.notes} hint="Visible to all staff.">
        <textarea
          id="notes"
          name="notes"
          rows={4}
          maxLength={1000}
          defaultValue={v("notes")}
          aria-invalid={Boolean(e.notes)}
          className={ctl(e.notes)}
        />
      </FormField>

      <div className="flex flex-wrap gap-2 pt-1">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </Button>
        <Link href={cancelHref} className={buttonClass({ variant: "ghost" })}>
          Cancel
        </Link>
      </div>
    </form>
  );
}

export function BranchForm({
  action,
  defaults = {},
  submitLabel,
  cancelHref,
  compact = false,
}: {
  action: Action;
  defaults?: { branch_name?: string | null; address?: string | null };
  submitLabel: string;
  cancelHref?: string;
  /** Inline version used under the company's branch list. */
  compact?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const e = state.fieldErrors;
  const name = state.values.branch_name ?? defaults.branch_name ?? "";
  const address = state.values.address ?? defaults.address ?? "";

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <FormError message={state.error} />
      <div className={compact ? "grid gap-4 sm:grid-cols-2" : "space-y-5"}>
        <FormField id="branch_name" label="Branch name" required error={e.branch_name}>
          <input
            id="branch_name"
            name="branch_name"
            required
            maxLength={120}
            autoComplete="off"
            placeholder="e.g. Ikeja"
            defaultValue={name}
            aria-invalid={Boolean(e.branch_name)}
            aria-describedby={e.branch_name ? "branch_name-error" : undefined}
            className={ctl(e.branch_name)}
          />
        </FormField>
        <FormField id="address" label="Address" error={e.address}>
          <input
            id="address"
            name="address"
            maxLength={300}
            autoComplete="off"
            defaultValue={address}
            aria-invalid={Boolean(e.address)}
            className={ctl(e.address)}
          />
        </FormField>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </Button>
        {cancelHref ? (
          <Link href={cancelHref} className={buttonClass({ variant: "ghost" })}>
            Cancel
          </Link>
        ) : null}
      </div>
    </form>
  );
}
