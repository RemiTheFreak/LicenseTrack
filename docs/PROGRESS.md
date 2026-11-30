# LicenseTrack — Project Progress

*Last updated: 2026-11-24 (Phase 5 delivered: staff, settings, notification centre, calendar; needs owner check)*

## Status

| Phase | Status |
|---|---|
| 1 Audit & planning | ✅ Complete — see `docs/PHASE1_AUDIT.md` |
| 2 Project foundation | ✅ Complete — owner confirmed sign-in works against the live Supabase project |
| 3 UI/UX foundation | ✅ Delivered, **needs your visual check** (see Outstanding). Green/white brand, dark default + light mode toggle, app shell, motion |
| 4 Core business functionality | ✅ Complete — slice 1 (companies + branches) and slice 2 (LTOs, renewal, history, dashboard) both confirmed working by owner |
| 5 Advanced management (staff accounts, settings, notification centre, calendar) | ✅ Delivered, **needs your check** (see Outstanding) |
| 6 Notifications (Gmail SMTP email → WhatsApp later) | ⬜ |
| 7 Testing & security | ⬜ |
| 8 Deployment | ⬜ |

## Completed
- Housekeeping done by owner 2026-11-23: public signups switched off in Supabase Auth; confirmed `.env` was never committed to git.
- **Phase 1:** audit of all files, schema inference, risks, architecture, costing.
- **Phase 2:** `web/` Next.js 16 + TS + Tailwind 4 app with Supabase cookie auth, proxy redirecting signed-out visitors, security headers, Lagos date utilities, env validation, first-run `Date.now()` fix.
- **Database rebuild (applied live 2026-11-23 via the Supabase connector, migration `licensetrack_rebuild_schema_001`)**; source: `supabase/migrations/001_rebuild_schema.sql`.
  - Data-preserving: 2 prototype companies, 2 branches, 2 LTOs, 1 profile restored with ids and counts verified. Backup: `supabase/backups/pre-rebuild-2026-11-23.json` (git-ignored, contains client data).
  - Tables: profiles, companies, branches, lto_records, lto_renewal_history (immutable), reminder_logs, reminder_runs, notifications, activity_logs (immutable), app_settings (`reminder_days [30,7]`).
  - Functions/views: `renew_lto()` (atomic renewal + history), `get_due_reminders()` (30/7 catch-up rule), `lagos_today()`, `v_lto_overview`, `v_dashboard_stats`.
  - Guards: 21 RLS policies; archive and role changes admin-only; last-admin protection; non-admins cannot move an expiry forward except via `renew_lto`; audit log; first signup becomes admin, later signups start inactive.
  - Tested on a local Postgres engine (99/99 checks) before applying; security advisors reviewed (only intentional warnings).
- **Phase 3 (web/):** `globals.css` token system (light + dark, WCAG AA measured), theme toggle with no-flash init script, responsive app shell (sidebar, mobile drawer, user menu, Lagos date), UI kit (Button, StatusBadge, StatCard, field styles), GSAP reveal and count-up, Lenis smooth scroll (both off under reduced motion), redesigned login, dashboard with live counts and an explicit warning if a table cannot be read, dev-only `/design` preview page (404/redirect in production). 26 unit tests.

- **Phase 4, slice 1 (web/):** Companies (list with Active/Archived tabs, search, 25 per page; add; edit; detail page) and Branches (added from a company page; flat list across companies; edit). Archive/restore is admin-only with a two-step confirm; archiving a company archives its branches and restoring brings back only those. Server-side validation (name, email, phone, lengths), duplicate names refused with plain messages (database rule: case and spacing ignored), a "No email" warning on companies that cannot receive reminders, themed not-found pages. Sidebar fix so pages with variable addresses build. 45 unit tests.
- **Phase 4, slice 2 (web/):** LTO records list (needs-attention first: oldest expiry first, cancelled excluded from "All active"; chips Expired / Within 7 / Within 30 / Valid / Cancelled with live counts; search by company, branch or reference; paging), add LTO (only branches without a licence are offered), LTO page (countdown in plain words, client-email warning, per-LTO renewal history), edit (corrections, status incl. Cancelled; moving the expiry forward is refused and points to Renew), Renew (new issue date + expiry required, optional new reference and notes; recorded through the database function so history is written in the same step), Renewal history page (all renewals, who recorded each), and a real dashboard (expiry statistics from the database view, needs-attention list, overview counts, recent renewals). `dates.ts` buckets now identical to the database view (expired / within_7 / within_30 / ok / cancelled). 68 unit tests.

- **Phase 5 (database, applied live 2026-11-24 as `licensetrack_phase5_notifications_002`; source `supabase/migrations/002_phase5_notifications.sql`):** `refresh_notifications()` creates, updates and clears the stored alerts (one per expired or expiring LTO; urgent within 7 days or expired; escalates from "expiring" to "expired"; clears itself on renewal, cancellation or archiving; idempotent). Staff can only claim or release an alert; only the system resolves one.
- **Phase 5 (web/):** *Notifications* (alerts needing someone / being followed up with who and since / recently cleared; "I'm following up" and "Hand back"; a stale click cannot steal a claimed alert; missing client email is called out; sidebar badge shows unclaimed count). *Calendar* (month grid Monday-first with colour + count + marker per day, day list, Today / Previous / Next, phone layout lists the month by date; cancelled hidden). *Staff* (admin only: list, edit name / role / access, own role and access locked, banner for people with access off, step-by-step for adding people in Supabase; no powerful key stored in the app). *Settings* (reminder days shown and fixed at 30 and 7; admin-only pause/resume switch with confirmation; anyone can change their own password, 10+ characters). 92 unit tests.

## Owner decisions
| Topic | Decision |
|---|---|
| Hosting budget | Free Supabase plan only (keep-alive + backup exports by the worker) |
| Existing data | None in production; the 2 prototype rows are kept |
| Sender | Dedicated Gmail account via SMTP + app password |
| Staff access | All staff view/edit all records; only admin manages staff, settings, archiving |
| Client emails | One combined email per company, **only at 30 and 7 days before expiry**, never on/after expiry |
| After expiry | Staff follow-up: dashboard + in-app notification centre, no client email |
| Catch-up rule | **Confirmed.** An LTO added or missed inside a window gets that window's email on the next daily run, never on or after the expiry date |
| Phase 4 choices | Two slices; duplicates blocked case-insensitively; staff type the renewal dates themselves; LTO list shows needs-attention first (expired, then soonest) with filter chips and search |
| UI | Dark default, modern dashboard, green and white brand, light mode toggle |
| Phase 5 choices | Staff are created in the Supabase dashboard and managed in the app (no service key in the app); notification centre = stored alerts staff can claim; reminder days shown but locked, with an on/off pause switch; calendar = month grid + day list |

## Phase 3 verification
| Check | Result |
|---|---|
| Typecheck, lint, 26 tests, production build | Pass |
| Both themes, login, desktop and phone widths, mobile drawer | Verified by screenshot |
| Production: `/design` and `/dashboard` redirect when signed out; security headers; no secret strings in browser bundle | Pass |
| Signed-in dashboard against a local stand-in for Supabase (user card, live counts, nav state, sign-out control, no console errors, no horizontal scroll on phone) | Pass |
| Failure path: one table refused → card shows "—" and a warning (a bug here was found and fixed: the check relied on an error code that count requests do not return) | Pass |
| **Signed-in dashboard against your real Supabase project** | **Not tested** (no credentials in my sandbox) |
| Real Safari / iPhone | Not tested |

## Phase 4 slice 1 verification
| Check | Result |
|---|---|
| Typecheck, lint, 45 unit tests, production build | Pass |
| 33 browser checks against a local stand-in for Supabase that mimics the live rules (add, validation, duplicates, branches, edit, archive/restore + cascade, search, pagination edge, 404s, phone widths, both roles) | Pass |
| Staff role sees no archive/restore buttons; archive rule itself is the database trigger, tested earlier on local Postgres | Pass |
| **Against your real Supabase project** | **Not tested** (no credentials in my sandbox); real queries use embedded selects and filters that the stand-in only imitates |

## Phase 4 slice 2 verification
| Check | Result |
|---|---|
| Typecheck, lint, 68 unit tests, production build | Pass |
| 49 browser checks (admin) + 2 (staff) against a local stand-in for Supabase: dashboard numbers, list order and filters, search, add/edit/cancel/reactivate, renew (blank, earlier, valid), history, archive interplay, not-found, phone widths | Pass |
| Real database, run inside a block that always rolls back: `renew_lto` called exactly as the app calls it (optional arguments omitted) wrote the history row, updated the LTO, moved the statistics; a backwards renewal was refused with the message the app maps; afterwards nothing had changed | Pass |
| Bug found by testing and fixed: after a rejected save the branch and status dropdowns reset to blank | Fixed |
| **Full screens against your real Supabase project** | **Not tested** (no credentials in my sandbox) |

## Phase 5 verification
| Check | Result |
|---|---|
| Typecheck, lint, 92 unit tests, production build (all new routes build) | Pass |
| 49 browser checks (admin) + 6 (staff) against a local stand-in for Supabase: alert creation and wording, claim / hand back, stale-click race, badge counts, renewal clearing an alert, calendar grid / day list / navigation / junk addresses / empty month / phone layout, staff list and edit (blank name, kept selections, self locked, promote), settings pause / resume / password rules, staff-role restrictions, no console errors | Pass |
| Real database, rollback-only blocks: `refresh_notifications()` created 2 alerts then 0 on a repeat run; claim stamped the signed-in person and release cleared it; a direct attempt to resolve an alert was refused; renewing an LTO then refreshing cleared its alert; moving an expiry far out cleared the other. Afterwards the tables were unchanged | Pass |
| Bug found by testing and fixed: the calendar read today's date before any request data, which Next.js refuses | Fixed |
| **Full screens against your real Supabase project** | **Not tested** (no credentials in my sandbox) |

## Deviations from the Phase 1 plan
- React Bits components were not used. Count-up and reveal animations are built directly on GSAP instead (fewer dependencies, reduced-motion handling in one place).
- `src/app/design/page.tsx` is a development-only component preview.

## Outstanding
- **User:** copy the Phase 5 files into the project (they could not be written to your computer automatically because it was not connected), run `npm run dev` in `web/`, and try: Notifications (claim and hand back an alert), Calendar, Staff, Settings (pause then resume reminders; change your password). Real renewals and password changes are permanent, so resume reminders before you finish.
- **User:** when you add the first real staff member, create them in Supabase (Authentication → Users → Add user, tick Auto Confirm), then switch their access on in the Staff page.
- **User:** no automatic client email exists until Phase 6, so licences inside the 30 and 7 day windows (see Notifications) need manual follow-up until then.
- **User (Phase 6):** create the dedicated Gmail account, enable 2-Step Verification, create an app password.
- **Phase 6:** the daily job must call `refresh_notifications()` (service role) and read `reminders_enabled` before sending. The reminder days stay locked in the app; the database would still let an administrator edit them through the API directly.
- **Later:** generate TypeScript types from the live schema (the app currently reads rows without generated types).
- The legacy Streamlit app (`app.py`, `reminders.py`, `reminders.yml`) is no longer compatible with the rebuilt tables and should not be run against this database.

## Costs (nothing purchased)
- Supabase free plan: pauses after ~1 week of inactivity, no daily backups → daily keep-alive + exported backups.
- Vercel Hobby is non-commercial only → Pro or another host in Phase 8.
- WhatsApp: per-message Meta fee (~$0.0101 utility, Nigeria, press-reported).
