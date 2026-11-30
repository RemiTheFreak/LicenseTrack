import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell/app-shell";
import { UserCard } from "@/components/app-shell/user-menu";
import { LenisProvider } from "@/components/motion/lenis-provider";
import { Reveal } from "@/components/motion/reveal";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { BuildingIcon, LicenceIcon, PinIcon } from "@/components/ui/icons";
import { StatCard } from "@/components/ui/stat-card";
import { BUCKET_STYLE, StatusBadge } from "@/components/ui/status-badge";
import type { ExpiryBucket } from "@/lib/dates";

export const metadata: Metadata = { title: "Design preview" };

/**
 * Development-only page for reviewing the look of every building block in
 * both themes. It does not exist in production builds (404) and shows no
 * real data.
 */
export default function DesignPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <LenisProvider>
      <AppShell
        userMenu={
          <UserCard
            email="preview@licensetrack.test"
            name="Preview User"
            roleLabel="Administrator"
          />
        }
      >
        <Reveal className="space-y-10">
          <header data-reveal>
            <h1 className="text-2xl font-semibold tracking-tight">Design preview</h1>
            <p className="mt-1 text-sm text-ink-muted">
              Every building block, in the current theme. Use the sun / moon
              button (top right) to compare light and dark.
            </p>
          </header>

          <Section title="Stat cards">
            <div className="grid gap-4 sm:grid-cols-3">
              <StatCard label="Companies" value={128} icon={<BuildingIcon />} hint="3 added this month" />
              <StatCard label="Branches" value={342} icon={<PinIcon />} />
              <StatCard label="LTO records" value={1204} icon={<LicenceIcon />} hint="Counts up on arrival" />
            </div>
          </Section>

          <Section title="Expiry status badges">
            <div className="flex flex-wrap gap-2.5">
              {(Object.keys(BUCKET_STYLE) as ExpiryBucket[]).map((bucket) => (
                <StatusBadge key={bucket} bucket={bucket} />
              ))}
              <StatusBadge bucket="within_30" label="12 days left" />
            </div>
          </Section>

          <Section title="Buttons">
            <div className="flex flex-wrap items-center gap-3">
              <Button>Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="danger">Archive</Button>
              <Button disabled>Disabled</Button>
              <Button size="sm">Small</Button>
            </div>
          </Section>

          <Section title="Form fields">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5 text-sm font-medium">
                Company name
                <input className={`${inputClass} font-normal`} placeholder="e.g. Alpha Energy Ltd" />
              </label>
              <label className="space-y-1.5 text-sm font-medium">
                Contact email
                <input type="email" className={`${inputClass} font-normal`} defaultValue="accounts@alpha.example" />
              </label>
            </div>
          </Section>

          <Section title="Data table (scrolls sideways on phones)">
            <div
              data-lenis-prevent
              className="overflow-x-auto rounded-card border border-line bg-surface shadow-card"
            >
              <table className="w-full min-w-[34rem] text-left text-sm">
                <thead className="border-b border-line text-xs uppercase tracking-wide text-ink-muted">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Company</th>
                    <th className="px-4 py-3 font-semibold">Branch</th>
                    <th className="px-4 py-3 font-semibold">Expires</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {SAMPLE_ROWS.map((row) => (
                    <tr key={row.company + row.branch} className="transition-colors hover:bg-brand-soft/50">
                      <td className="px-4 py-3 font-medium">{row.company}</td>
                      <td className="px-4 py-3 text-ink-muted">{row.branch}</td>
                      <td className="px-4 py-3 tabular-nums text-ink-muted">{row.expires}</td>
                      <td className="px-4 py-3"><StatusBadge bucket={row.bucket} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          <Section title="Colour tokens">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {SWATCHES.map(({ name, className }) => (
                <div key={name} className="overflow-hidden rounded-control border border-line">
                  <div className={`h-12 ${className}`} />
                  <p className="px-2.5 py-2 text-xs text-ink-muted">{name}</p>
                </div>
              ))}
            </div>
          </Section>
        </Reveal>
      </AppShell>
    </LenisProvider>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section data-reveal className="space-y-3">
      <h2 className="text-sm font-semibold text-ink-muted">{title}</h2>
      {children}
    </section>
  );
}

const SAMPLE_ROWS: { company: string; branch: string; expires: string; bucket: ExpiryBucket }[] = [
  { company: "Alpha Energy Ltd", branch: "Ikeja", expires: "12 Nov 2026", bucket: "expired" },
  { company: "Beta Fuels", branch: "Lekki", expires: "24 Nov 2026", bucket: "within_7" },
  { company: "Gamma Oil & Gas", branch: "Abuja", expires: "09 Dec 2026", bucket: "within_30" },
  { company: "Delta Petroleum", branch: "Kano", expires: "18 Feb 2027", bucket: "ok" },
  { company: "Omega Stations", branch: "Port Harcourt", expires: "02 Sep 2027", bucket: "ok" },
  { company: "Sigma Energy", branch: "Ibadan", expires: "—", bucket: "cancelled" },
];

const SWATCHES = [
  { name: "canvas", className: "bg-canvas" },
  { name: "surface", className: "bg-surface" },
  { name: "brand", className: "bg-brand" },
  { name: "accent", className: "bg-accent" },
  { name: "brand-soft", className: "bg-brand-soft" },
  { name: "status-ok", className: "bg-status-ok" },
  { name: "status-soon", className: "bg-status-soon" },
  { name: "status-expired", className: "bg-status-expired" },
];
