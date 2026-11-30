import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Reveal } from "@/components/motion/reveal";
import { PasswordForm, ReminderSwitch } from "@/components/settings-forms";
import { PageHeader } from "@/components/ui/page-header";
import { Pill } from "@/components/ui/pill";
import { getSessionUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { changePassword, setRemindersEnabled } from "./actions";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage(props: PageProps<"/settings">) {
  return (
    <Suspense fallback={<div className="h-72 animate-pulse rounded-card border border-line bg-surface" aria-hidden="true" />}>
      <SettingsContent searchParams={props.searchParams} />
    </Suspense>
  );
}

/** The stored reminder days as a clean ascending list; falls back to the company rule. */
function readDays(value: unknown): number[] {
  if (!Array.isArray(value)) return [30, 7];
  const days = value.filter((d): d is number => Number.isInteger(d) && d > 0);
  return days.length ? [...new Set(days)].sort((a, b) => b - a) : [30, 7];
}

async function SettingsContent({ searchParams }: { searchParams: PageProps<"/settings">["searchParams"] }) {
  const me = await getSessionUser();
  if (!me) redirect("/login");
  const sp = await searchParams;

  const supabase = await createClient();
  const { data, error } = await supabase.from("app_settings").select("key, value");
  const byKey = new Map((data ?? []).map((r) => [r.key as string, r.value as unknown]));
  const days = readDays(byKey.get("reminder_days"));
  const enabled = byKey.get("reminders_enabled") !== false;

  return (
    <Reveal className="max-w-3xl space-y-6">
      <PageHeader title="Settings" description="How client reminders behave, and your own account." />

      {sp.password === "1" ? (
        <p role="status" className="rounded-control border border-accent/30 bg-brand-soft px-3 py-2 text-sm font-medium text-brand-soft-ink">
          Your password was changed.
        </p>
      ) : null}

      <section data-reveal className="rounded-card border border-line bg-surface p-5 shadow-card sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Client reminders</h2>
          {error ? <Pill tone="warn">Could not load</Pill> : <Pill tone={enabled ? "ok" : "warn"}>{enabled ? "On" : "Paused"}</Pill>}
        </div>

        <dl className="mt-4 space-y-3 text-sm">
          <div>
            <dt className="font-medium">When clients are emailed</dt>
            <dd className="mt-0.5 text-ink-muted">
              {days.map((d) => `${d} days`).join(" and ")} before a licence expires. This is the company rule and is fixed here.
            </dd>
          </div>
          <div>
            <dt className="font-medium">What they receive</dt>
            <dd className="mt-0.5 text-ink-muted">
              One combined email per company listing all of its licences that are due. Nothing is sent on or after the expiry date;
              expired licences are followed up by staff from the Notifications page.
            </dd>
          </div>
          <div>
            <dt className="font-medium">Sending</dt>
            <dd className="mt-0.5 text-ink-muted">
              Automatic emails are being set up in the next stage. Until then nothing is sent to clients, whatever this switch says.
            </dd>
          </div>
        </dl>

        <div className="mt-5 border-t border-line pt-4">
          {me.isAdmin ? (
            <ReminderSwitch key={String(enabled)} enabled={enabled} action={setRemindersEnabled} />
          ) : (
            <p className="text-sm text-ink-muted">Only an administrator can pause or resume client reminders.</p>
          )}
        </div>
      </section>

      <section data-reveal className="rounded-card border border-line bg-surface p-5 shadow-card sm:p-6">
        <h2 className="text-base font-semibold">Your account</h2>
        <p className="mt-1 text-sm text-ink-muted">Choose a new password. You stay signed in on this device.</p>
        <div className="mt-4">
          <PasswordForm action={changePassword} />
        </div>
      </section>
    </Reveal>
  );
}
