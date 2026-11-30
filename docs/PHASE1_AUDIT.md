# LicenseTrack — Phase 1: Audit, Architecture and Plan

*Date: 2026-11-23 · Status: Phase 1 complete (audit + plan). No application code or database has been changed.*

> **Note:** the reminder schedule (§2.2), the Supabase upgrade advice (§5) and the questions (§7) were written before the owner's decisions. **The Addendum at the end supersedes them.**

---

## 0. What I could and could not verify

| Area | Status |
|---|---|
| Project files (Python, YAML, TOML, requirements) | **Read in full** |
| Git history | Partly read (commit messages only). `git status` / `git diff` could not be run — the shell on your computer was still being set up |
| `.env` | **Deliberately not read** (secrets). File exists, is git-ignored |
| Supabase database (tables, columns, constraints, RLS policies, profiles, data) | **NOT verified.** The project has no SQL/migration files, and I have no database credentials. Everything below about the schema is *inferred from the code* until you run `supabase/diagnostics/00_schema_introspection.sql` |
| Supabase Auth settings, email templates, existing users | Not verified |
| Whether the Streamlit app / GitHub Action were ever deployed | Not verified |

---

## 1. What currently exists

```
LicenseTrack/
├── app.py            Streamlit UI (364 lines): login, dashboard strip, deadlines list,
│                     add company, add branch, add/renew LTO, manual "Email reminder" button
├── reminders.py      Resend email sender + run_daily() batch job (service-role key)
├── reminders.yml     GitHub Actions workflow (daily 07:00 UTC = 08:00 Lagos)
├── config.toml       Streamlit theme
├── requirements.txt  streamlit, supabase, python-dotenv, pandas, resend
├── test_email.py     Resend smoke test (sends to Resend's own test inbox)
├── testconnection.py Supabase smoke test
├── .env              (not read)   .gitignore → .env, venv/, __pycache__/
├── venv/, .git/      (ignored)
```

**Tables the code uses (inferred):**

| Table | Columns used by the code |
|---|---|
| `companies` | `id, company_name, contact_name, phone, email` (+ presumably `created_at`) |
| `branches` | `id, company_id, branch_name, address` (+ `created_at`); app message implies a unique (company, branch name) rule |
| `lto_records` | `id, branch_id` *(must be UNIQUE — the app upserts `on_conflict="branch_id"`)*, `lto_reference, issue_date, expiry_date, renewal_status` (`active / renewal_in_progress / expired / cancelled`), `updated_at` |
| `reminder_log` ⚠ | `id, lto_id, expiry_date, milestone, sent_to` |
| `profiles` | Not referenced by the code at all |

⚠ **You described the table as `reminder_logs`; the code writes to `reminder_log`.** One of them is wrong or the table was renamed — the diagnostic will settle it.

**Auth model:** Streamlit logs in with the *anon* key + the user's JWT, so RLS is what actually protects data (good in principle). The batch job uses the *service-role* key, which bypasses RLS (correct for a server-side worker, as long as it never reaches a browser).

### What is genuinely useful and will be carried forward
- The **business logic shape** is right: one current LTO per branch, bucketed by days left, per-LTO + expiry-date + milestone dedupe key, catch-up milestone logic ("smallest milestone ≥ days left"), weekly overdue cadence.
- The **catch-up design** means a missed cron day self-heals — I will keep this idea.
- HTML-escaping of user data in emails/UI, secrets kept in `.env`/GitHub secrets, `.env` git-ignored.
- The existing Supabase project, auth users and admin profile: **kept.** No new project is needed.

---

## 2. Problems and gaps (against your brief)

### 2.1 Business-rule violations (critical)
| # | Rule | Current behaviour |
|---|---|---|
| R5/R6 | Renewals must preserve history | **Renewal = overwrite.** `upsert` replaces expiry date, reference and status. The old expiry date is lost forever. No renewal-history table exists, no "renewed by", no renewal date |
| R10 | Keep reminder history | Only *successful* sends are logged; failures are only `print()`ed. Nothing records the provider response |
| R12 | No duplicate reminders | Dedupe is **check-then-insert**, and the log row is written *after* sending. If the insert fails after a successful send, tomorrow's run re-sends. Two overlapping runs can both pass the check. No DB unique constraint is visible in the code. Manual "Email reminder" button sends are **not logged**, so they can duplicate the automatic one |
| R11 | Expired stays visible | Mostly OK in the list view (bucket "expired"), but `renewal_status` can be stored as `expired` independently of the date — the two can disagree |

### 2.2 Reminder-system gaps
- **Schedule doesn't match the brief.** Code uses `[60, 30, 14, 7, 1]`; you asked for 30/14/7/1/**on expiry day**/overdue. There is no "on the day" reminder (day 0 maps to the "1 day" milestone, which was already sent). It is hard-coded, not configurable.
- **`reminders.yml` is in the project root.** GitHub only runs workflows from `.github/workflows/`, so the daily job is **very likely not running** (and I can't see whether the repo has it pushed). Several files (`app.py`, `reminders.py`, `reminders.yml`, `config.toml`) were modified *after* the last commit I can see.
- **No failure tracking, retries, or "not sent" report.** A failed send is silently retried tomorrow only by accident.
- **One email per branch.** A company with 3 branches expiring the same week gets 3 separate emails.
- **Overdue reminders never stop** (weekly forever) unless the status is set to `cancelled`; `renewal_in_progress` is treated the same as `active`.
- **Real delivery has never been tested.** The sender is `onboarding@resend.dev` and the only test targets Resend's own test inbox. To my knowledge that sender can't deliver to arbitrary client addresses — real sending needs a verified domain. Phase 6 will prove this either way.
- No WhatsApp, no in-app notification centre, no staff alerting.

### 2.3 Application gaps (vs sections 5–7 of the brief)
Missing entirely: edit/archive/delete for companies and branches; company/branch detail pages; search, filters, sorting, pagination; calendar; charts; recent activity; "renewals in progress" and "total active LTOs" stats; notification centre; password recovery; **roles/permissions** (the `profiles` table isn't used); staff management and assignments; audit trail; persistent login (a browser refresh logs the user out because tokens live only in Streamlit session memory).

### 2.4 Security observations
| # | Finding | Severity |
|---|---|---|
| S1 | **Authorisation lives only in RLS, which I haven't seen.** The app does no role checks. If the "initial" policies are `using (true)` for all authenticated users, every staff login can edit/delete everything | High — must verify |
| S2 | Raw exception text is shown to users (`st.error(f"...{error}")`) — can leak table/constraint names | Low |
| S3 | `updated_at` is set from the client clock; must be a DB trigger | Low |
| S4 | Manual email button is available to every signed-in user, unlogged | Medium |
| S5 | `.env` is git-ignored ✔ — but I couldn't confirm it was never committed earlier. **Please run:** `git log --all --oneline -- .env` (should print nothing) | Check |
| S6 | Worker uses the service-role key (bypasses RLS) — acceptable server-side only; must stay in GitHub/host secrets, never in the web app | Design rule |
| S7 | `date.today()` uses the server's timezone (UTC on most hosts) → "days left" is wrong between 00:00–01:00 Lagos time. All date maths will use `Africa/Lagos` explicitly | Low |

---

## 3. Database changes required

**Principle: additive only.** No existing column or row is dropped or rewritten. Every change ships as a numbered SQL file in `supabase/migrations/`, and **nothing is applied without your explicit approval**, after a backup/export. Exact SQL will be finalised after the diagnostic confirms the real schema.

| # | Migration | Purpose |
|---|---|---|
| 001 | Roles & helpers | `user_role` enum (`admin`,`staff`), `is_admin()`, `set_updated_at()` trigger |
| 002 | Archive columns | `archived_at`, `archived_by` on companies & branches (safe "delete" — no data loss) |
| 003 | **`lto_renewal_history`** | One immutable row per renewal: `lto_id, branch_id, previous_reference, previous_issue_date, previous_expiry_date, new_reference, new_issue_date, new_expiry_date, renewed_on, renewed_by, notes` |
| 004 | **`activity_logs`** + audit triggers | Who changed what and when (companies, branches, LTOs, staff, settings) |
| 005 | **`notifications`** | Internal notification centre (expiring, expired, failed delivery, follow-ups) |
| 006 | **`staff_assignments`** | `user_id ↔ company_id` responsibilities |
| 007 | Reminder system | `reminder_settings` (configurable schedule/channels), upgrade **reminder logs** (`channel, status, attempts, next_retry_at, provider_message_id, provider_response, error`), **`UNIQUE (lto_id, expiry_date, channel, milestone)`**, `reminder_runs` heartbeat table |
| 008 | RLS rewrite | Per-table, per-role policies (admin full; staff by assignment/setting); no `using (true)` |
| 009 | `renew_lto()` RPC | Single atomic transaction: write history row → update current LTO → write activity log. Impossible to renew without history |
| 010 | Views | `lto_effective_status` (computes *expired / due-soon / ok* from dates in Lagos time, so status can never go stale), dashboard aggregates |
| 011 | Indexes | `expiry_date`, `branch_id`, trigram search on company/branch/reference; `UNIQUE(branch_id)` on `lto_records` and `UNIQUE(company_id, lower(branch_name))` if not already present |

**Status design:** keep stored `renewal_status` for *human workflow* (`active`, `renewal_in_progress`, `cancelled`, legacy `expired`), and **derive** "expired / expiring in N days" from `expiry_date` in the view. The UI shows the derived state, so an expired LTO can never silently disappear.

---

## 4. Recommended architecture

```
 Browser (Next.js, React, TS, Tailwind, GSAP + Lenis + React Bits)
        │  Supabase Auth (cookie sessions via @supabase/ssr)
        ▼
 Next.js server (Server Components / Server Actions / Route Handlers)
        │  user-scoped Supabase client → RLS enforced on every query
        │  renewals via RPC renew_lto() (atomic)
        ▼
 Supabase Postgres  ◄────────────────  Reminder worker (separate process)
   RLS, constraints, triggers,          TypeScript script, service-role key,
   audit tables, views                  runs daily on a scheduler, writes
                                        reminder_logs + reminder_runs
                                               │
                                  Email provider adapter  ·  WhatsApp Cloud API (later)
```

- **Frontend:** Next.js (App Router) + React + TypeScript + Tailwind, current stable versions at install time. Zod for validation, TanStack Table for tables, a small chart library, `date-fns-tz` for Lagos-time maths.
- **Auth:** Supabase Auth with cookie-based sessions (survives refresh), middleware-protected routes, password-recovery flow.
- **Data access:** the browser never gets a service-role key. Reads/writes go through a user-scoped client so RLS is always the enforcement layer; privileged work (user invites, worker) is server-only.
- **Animation layer:** GSAP (entrances, count-up stats, modal transitions, selective ScrollTrigger) using `@gsap/react` `useGSAP` for automatic cleanup; Lenis wired to GSAP's ticker, **disabled** on tables/modals/dropdowns (`data-lenis-prevent`) and when `prefers-reduced-motion` is set; React Bits components copied selectively (TS + Tailwind variants) — nav, a few interactive cards, loaders, text reveals. Not blanket-installed. Licence terms of each will be checked at install time.
- **Project layout:** new `web/` (Next.js), `worker/`, `supabase/migrations/`, `docs/`. The Streamlit files move to `legacy/` only once the new app reaches parity — nothing is deleted.
- **Reminder worker:** idempotent and catch-up based. For each LTO it computes the due milestone; *claims* it by inserting a `pending` log row (the unique key makes duplicate claims impossible even if two runs overlap); sends; then marks `sent` or `failed` with the provider response. Failed rows are retried with back-off up to N attempts and surface in the notification centre. Reminders are keyed to `expiry_date`, so after a renewal the new cycle starts clean while the old log rows are kept.
- **Email provider:** behind an adapter interface, so the provider is a config choice (see §5). You said Resend isn't mandatory — agreed; the adapter makes it swappable.
- **WhatsApp:** official Cloud API only, after email is proven; uses pre-approved *utility* templates.

---

## 5. Reliability and costs — the honest picture

### Email provider options
| Option | Free tier (verified Nov 2026) | Notes |
|---|---|---|
| **Resend** (current) | 3,000/month and 100/day; Cc/Bcc each count as an email | Nice API, already wired. Needs a **verified sending domain** for real client delivery |
| **Brevo** | 300/day | REST/SMTP; also needs sender/domain verification for good deliverability |
| Any SMTP (company mailbox) | Depends on host | Possible, but automated mail from a personal Gmail is fragile |

Your volume (50–200 stations × ~6 reminders a year ≈ 300–1,200 emails/year) is far below any free limit. **The real blocker is not the provider, it's owning a domain/sender address** (e.g. `reminders@yourcompany.ng`). Without one, deliverability to clients will be poor with every provider.

### WhatsApp (official Cloud API)
Meta bills per delivered template message. Press reports put a Nigerian **utility** message at about **$0.0101 (≈ ₦14)** and **marketing** at ≈ $0.062 from 1 Oct 2026; reminder messages should be categorised as *utility*. At ~1,200 messages/year that is roughly **$12/year**, but it also requires a Meta Business verification, a dedicated number, and template approval. I'll re-check Meta's rate card at implementation time.

### Scheduler options
| Option | Cost | Reliability notes |
|---|---|---|
| **GitHub Actions cron** *(recommended to start)* | Free | Runs independently of the website and the DB. Best-effort timing (can be delayed at busy hours); as far as I know GitHub also auto-disables scheduled workflows in *inactive public* repos after 60 days — keep the repo private/active. Mitigations: heartbeat table + dashboard warning if no run in 26h; catch-up logic self-heals a missed day |
| Supabase `pg_cron` + Edge Function | Free tier | Lives *inside* the DB, so if a free project is paused the schedule stops with it |
| Vercel Cron | Hobby: once/day, fires anywhere in the hour; Pro for precision | Tied to the host plan (see below) |

A daily worker run also generates database activity, which helps prevent Supabase free-tier pausing.

### Platform realities you should know before committing
- **Supabase Free pauses a project after a week of low activity**, and the free tier has **no daily backups**. For real client data I recommend **Supabase Pro (≈ $25/month — confirm on their pricing page)** before go-live: no pausing, 7-day backups. Until then I'll add a scheduled export of the key tables as a stop-gap.
- **Vercel's free Hobby plan is for non-commercial, personal use only.** A company's business tool is commercial, so strictly it needs **Vercel Pro (≈ $20/month)**. Free commercial-friendly alternatives (e.g. Cloudflare, Netlify) exist; I'll evaluate them in Phase 8 and give you a recommendation with costs **before** anything is purchased.
- **Realistic recurring cost for a reliable setup:** ~$0 (all-free, with the backup/pausing/commercial-terms caveats above) up to ~$45/month (Supabase Pro + Vercel Pro) plus ~$10–15/year for a domain and ≈$12/year WhatsApp. I will ask before enabling anything that costs money.

---

## 6. Phased implementation plan

| Phase | Deliverable | Exit criteria |
|---|---|---|
| **2 Foundation** | Next.js + TS + Tailwind scaffold in `web/`, design tokens, Supabase SSR client, env handling, lint/test tooling | App builds; login page talks to existing Supabase; no secrets in client bundle |
| **3 UI/UX foundation** | Layout, responsive nav, GSAP + Lenis + selected React Bits integrated, reduced-motion support | Looks right on desktop/tablet/phone; Lenis doesn't interfere with tables/modals; Safari checked |
| **4 Core** | Auth (login/logout/recovery/protected routes), dashboard (real data), companies, branches, LTOs | CRUD against real DB under RLS; unauthenticated access blocked |
| **5 Advanced** | `renew_lto()` + history UI, activity log, search/filter/sort/pagination, calendar, staff & roles, notification centre | Renewal preserves history; staff can't escalate privileges; 200+ rows stay fast |
| **6 Notifications** | Worker, configurable schedule, dedupe, retries, delivery logs, first real email test; then WhatsApp | Duplicate-run test sends nothing twice; failure is logged and retried; real email received |
| **7 Testing & security** | Automated + end-to-end tests for your 15 test cases, RLS permission tests | All 15 pass; findings fixed |
| **8 Deployment** | Hosting decision with costs, env/secrets, backups, error monitoring, runbook | Staff can use it online; maintenance doc written |

**Safe-migration gates:** migrations (Phase 4–6 as needed) are written first, reviewed with you, tested on a throwaway local Postgres, and applied to Supabase only on your go-ahead.

---

## 7. Decisions / information needed

**Please do (needed for Phase 4 migrations, not for starting Phase 2):**
1. Run `supabase/diagnostics/00_schema_introspection.sql` in the Supabase SQL Editor (read-only) and paste the single JSON result back.
2. Run `git log --all --oneline -- .env` in the project folder and tell me if it prints anything.

**Questions (recommended defaults in brackets — say "go with defaults" if happy):**
1. **Do you own a domain / sender address** for reminders? *(Needed by Phase 6; blocking for real client emails.)*
2. **Who receives reminders and how many emails?** *[Default: client company email; one daily digest per company listing all its due branches; plus internal staff alerts for failures/overdue.]*
3. **What can staff see and edit?** *[Default: all staff can view everything; edit only companies assigned to them; admin toggles this in settings.]*
4. **Is the data currently in Supabase real or test data**, and roughly how many rows?
5. **When status is "renewal in progress", should client reminders continue?** *[Default: pre-expiry reminders continue; overdue client reminders pause and staff get a follow-up task instead.]*
6. **Overdue cadence:** *[Default: weekly until renewed or cancelled.]*
7. **Budget stance:** comfortable moving to paid Supabase (~$25/mo) before real go-live? *[Default: build on free, upgrade before go-live.]*

---

## Sources
- Resend limits: https://resend.com/docs/knowledge-base/resend-sending-limits · https://resend.com/docs/knowledge-base/what-is-resend-pricing
- Brevo free plan: https://help.brevo.com/hc/en-us/articles/208580669
- WhatsApp Nigeria rates (press): https://thenigerialawyer.com/?p=470823 · Meta pricing: https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing
- Supabase pausing: https://supabase.com/docs/guides/platform/free-project-pausing.md · free-tier limits summary: https://dev.to/mahdi_benrhouma_fe1c6005/supabase-free-tier-limits-in-2026-what-you-actually-get-and-when-you-will-hit-them-4mhe
- Vercel Hobby (non-commercial): https://vercel.com/docs/plans/hobby · Hobby cron timing: https://examples.vercel.com/docs/cron-jobs/usage-and-pricing


---

## Addendum — owner decisions (2026-11-23)

These supersede the defaults and the reminder schedule proposed above.

- **Client reminder schedule: only 30 days and 7 days before expiry**, one **combined email per company** listing every due branch. No email on the expiry day, none after it. (The original brief's 14-day, 1-day, expiry-day and overdue client reminders are dropped by the owner's decision.)
- **After expiry the client is never emailed.** It becomes an internal staff follow-up: expired LTOs stay prominent on the dashboard and in the notification centre; the worker may also email staff (to be confirmed in Phase 6).
- **Renewal in progress** does not suppress the 30/7-day client emails before expiry.
- **Email transport:** dedicated company Gmail via SMTP app password (no domain needed). Resend/Brevo remain optional later if a domain is acquired.
- **Staff access:** all staff view/edit all records; administrator-only for staff management, settings and archiving. A `staff_assignments` table is therefore not needed now.
- **Free tier only:** no paid Supabase. Mitigations in the worker: daily database activity (keep-alive) and automatic backup exports of the key tables. A paused free project can be restored from the dashboard, so the realistic failure mode is a delayed reminder, not data loss — but backups are still built.
- **No existing data**, so migrations carry no data-loss risk.
- Combined-email design: reminders are still logged **one row per LTO** with a `reminder_type` (`30_day` / `7_day`) and a database-unique key on (LTO, expiry date, channel, type), so duplicates stay impossible. Rows sent in the same combined email share a `batch_id`.
