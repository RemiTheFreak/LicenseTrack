# LicenseTrack — web app

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Supabase (Auth + Postgres + RLS)

This is the new website that replaces the Streamlit prototype in the project root.
It connects to your **existing** Supabase project.

## First-time setup (on your Mac)

You need Node.js 20.9 or newer (`node -v` to check; Node 22 is recommended).

```bash
cd web
cp .env.example .env.local
# open .env.local and fill in the two values (see below)
npm install
npm run dev
```

Then open http://localhost:3000 and sign in with your Supabase administrator account.

### The two values in `.env.local`

| Variable | Where to find it |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Same value as `SUPABASE_URL` in the project's old `.env` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Same value as `SUPABASE_KEY` in the old `.env` (it is a publishable key, safe for browsers) |

Never put a Supabase **secret / service-role** key in either variable. The app refuses to start if it detects one.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Production build |
| `npm run start` | Run the production build |
| `npm test` | Unit tests (dates, environment safeguards) |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | Lint |

## Structure

```
src/
  proxy.ts                  Runs before every page: refreshes the session, redirects signed-out visitors to /login
  lib/
    env.ts                  Validates public configuration; blocks secret keys in the browser
    dates.ts                Africa/Lagos day maths + expiry buckets (tested)
    supabase/
      client.ts             Browser client (subject to RLS)
      server.ts             Server client acting as the signed-in user (subject to RLS)
      proxy.ts              Session refresh + route protection used by src/proxy.ts
  app/
    login/                  Sign-in page and server action
    dashboard/              Protected page (Phase 2: live connection check; full dashboard in Phase 4)
    actions/auth.ts         Sign-out action
    globals.css             Design tokens (colours, radii, shadows)
```

## Security notes

- The browser only ever receives the publishable key. What a signed-in user can read or change is decided by **Row Level Security** in the database, not by this app's buttons.
- Pages re-check the session on the server; the proxy is a convenience layer, not the security boundary.
- Server-only secrets (reminder worker, Phase 6) will use non-`NEXT_PUBLIC_` variables and never be imported by browser code.
