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

export type BranchOption = { id: number; label: string; company: string };

export type LtoDefaults = {
  branch_id?: string;
  lto_reference?: string | null;
  issue_date?: string | null;
  expiry_date?: string | null;
  renewal_status?: string | null;
  notes?: string | null;
};

function StatusSelect({ value, error, allowCancelled }: { value: string; error?: string; allowCancelled: boolean }) {
  return (
    <FormField
      id="renewal_status"
      label="Status"
      required
      error={error}
      hint="Choose “Renewal in progress” while the renewal is being processed with NMDPRA."
    >
      {/* key: React applies a select's defaultValue only on mount, so remount it when the kept value changes
          (otherwise the form reset after a rejected save would blank the choice). */}
      <select key={value} id="renewal_status" name="renewal_status" defaultValue={value} className={ctl(error)}>
        <option value="active">Active</option>
        <option value="renewal_in_progress">Renewal in progress</option>
        {allowCancelled ? <option value="cancelled">Cancelled (no longer operating)</option> : null}
      </select>
    </FormField>
  );
}

function CommonFields({
  state,
  defaults,
  expiryHint,
  allowCancelled,
}: {
  state: FormState;
  defaults: LtoDefaults;
  expiryHint?: string;
  allowCancelled: boolean;
}) {
  const e = state.fieldErrors;
  const v = (k: keyof LtoDefaults) => state.values[k] ?? defaults[k] ?? "";
  return (
    <>
      <FormField id="lto_reference" label="LTO reference" error={e.lto_reference} hint="The reference number printed on the certificate.">
        <input
          id="lto_reference"
          name="lto_reference"
          maxLength={60}
          autoComplete="off"
          defaultValue={v("lto_reference")}
          aria-invalid={Boolean(e.lto_reference)}
          aria-describedby={e.lto_reference ? "lto_reference-error" : "lto_reference-hint"}
          className={ctl(e.lto_reference)}
        />
      </FormField>

      <div className="grid gap-5 sm:grid-cols-2">
        <FormField id="issue_date" label="Issue date" error={e.issue_date}>
          <input
            id="issue_date"
            name="issue_date"
            type="date"
            defaultValue={v("issue_date")}
            aria-invalid={Boolean(e.issue_date)}
            className={ctl(e.issue_date)}
          />
        </FormField>
        <FormField id="expiry_date" label="Expiry date" required error={e.expiry_date} hint={expiryHint}>
          <input
            id="expiry_date"
            name="expiry_date"
            type="date"
            required
            defaultValue={v("expiry_date")}
            aria-invalid={Boolean(e.expiry_date)}
            aria-describedby={e.expiry_date ? "expiry_date-error" : expiryHint ? "expiry_date-hint" : undefined}
            className={ctl(e.expiry_date)}
          />
        </FormField>
      </div>

      <StatusSelect value={v("renewal_status") || "active"} error={e.renewal_status} allowCancelled={allowCancelled} />

      <FormField id="notes" label="Notes" error={e.notes} hint="Visible to all staff.">
        <textarea id="notes" name="notes" rows={3} maxLength={1000} defaultValue={v("notes")} className={ctl(e.notes)} />
      </FormField>
    </>
  );
}

export function LtoCreateForm({
  action,
  branches,
  defaultBranchId,
  cancelHref,
}: {
  action: Action;
  branches: BranchOption[];
  defaultBranchId?: string;
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const e = state.fieldErrors;
  const selected = state.values.branch_id ?? defaultBranchId ?? "";

  // Group the branch choices under their company.
  const groups = new Map<string, BranchOption[]>();
  for (const b of branches) groups.set(b.company, [...(groups.get(b.company) ?? []), b]);

  return (
    <form action={formAction} className="space-y-5" noValidate>
      <FormError message={state.error} />
      <FormField
        id="branch_id"
        label="Branch"
        required
        error={e.branch_id}
        hint="Each branch has one LTO record. Branches that already have one are not listed."
      >
        <select
          key={selected}
          id="branch_id"
          name="branch_id"
          required
          defaultValue={selected}
          aria-invalid={Boolean(e.branch_id)}
          aria-describedby={e.branch_id ? "branch_id-error" : "branch_id-hint"}
          className={ctl(e.branch_id)}
        >
          <option value="">Choose a branch…</option>
          {[...groups].map(([company, list]) => (
            <optgroup key={company} label={company}>
              {list.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </FormField>

      <CommonFields state={state} defaults={{}} allowCancelled={false} />

      <div className="flex flex-wrap gap-2 pt-1">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Add LTO record"}
        </Button>
        <Link href={cancelHref} className={buttonClass({ variant: "ghost" })}>
          Cancel
        </Link>
      </div>
    </form>
  );
}

export function LtoEditForm({
  action,
  defaults,
  cancelHref,
}: {
  action: Action;
  defaults: LtoDefaults;
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  return (
    <form action={formAction} className="space-y-5" noValidate>
      <FormError message={state.error} />
      <CommonFields
        state={state}
        defaults={defaults}
        allowCancelled
        expiryHint="Use this only to correct a mistake. To record a renewal, use Renew on the LTO page."
      />
      <div className="flex flex-wrap gap-2 pt-1">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save changes"}
        </Button>
        <Link href={cancelHref} className={buttonClass({ variant: "ghost" })}>
          Cancel
        </Link>
      </div>
    </form>
  );
}

export function RenewForm({
  action,
  currentReference,
  cancelHref,
}: {
  action: Action;
  currentReference: string | null;
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const e = state.fieldErrors;
  const v = (k: string) => state.values[k] ?? "";
  return (
    <form action={formAction} className="space-y-5" noValidate>
      <FormError message={state.error} />
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField id="new_issue_date" label="New issue date" required error={e.new_issue_date} hint="From the new certificate.">
          <input
            id="new_issue_date"
            name="new_issue_date"
            type="date"
            required
            defaultValue={v("new_issue_date")}
            aria-invalid={Boolean(e.new_issue_date)}
            aria-describedby={e.new_issue_date ? "new_issue_date-error" : "new_issue_date-hint"}
            className={ctl(e.new_issue_date)}
          />
        </FormField>
        <FormField id="new_expiry_date" label="New expiry date" required error={e.new_expiry_date} hint="From the new certificate.">
          <input
            id="new_expiry_date"
            name="new_expiry_date"
            type="date"
            required
            defaultValue={v("new_expiry_date")}
            aria-invalid={Boolean(e.new_expiry_date)}
            aria-describedby={e.new_expiry_date ? "new_expiry_date-error" : "new_expiry_date-hint"}
            className={ctl(e.new_expiry_date)}
          />
        </FormField>
      </div>
      <FormField
        id="new_reference"
        label="New LTO reference"
        error={e.new_reference}
        hint={
          currentReference
            ? `Leave blank to keep the current reference (${currentReference}).`
            : "Leave blank if the reference is unchanged or unknown."
        }
      >
        <input
          id="new_reference"
          name="new_reference"
          maxLength={60}
          autoComplete="off"
          defaultValue={v("new_reference")}
          aria-invalid={Boolean(e.new_reference)}
          aria-describedby={e.new_reference ? "new_reference-error" : "new_reference-hint"}
          className={ctl(e.new_reference)}
        />
      </FormField>
      <FormField id="notes" label="Notes about this renewal" error={e.notes} hint="Saved with the renewal history.">
        <textarea id="notes" name="notes" rows={3} maxLength={1000} defaultValue={v("notes")} className={ctl(e.notes)} />
      </FormField>
      <div className="flex flex-wrap gap-2 pt-1">
        <Button type="submit" disabled={pending}>
          {pending ? "Recording…" : "Record renewal"}
        </Button>
        <Link href={cancelHref} className={buttonClass({ variant: "ghost" })}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
