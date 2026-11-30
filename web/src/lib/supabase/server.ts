import "server-only";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { getPublicEnv } from "@/lib/env";

/**
 * Supabase client for Server Components, Server Actions and Route Handlers.
 *
 * It acts as the signed-in user (their session cookie), so every query is
 * still filtered by Row Level Security. Create a new client per request;
 * never cache it globally.
 */
export async function createClient() {
  // Supabase reads the clock (Date.now()) to check whether the session token
  // has expired. With Next.js Cache Components that is only allowed at request
  // time, so mark everything below as request-time work. During a real request
  // this resolves immediately; during prerendering it suspends, and the page's
  // <Suspense> fallback is shown instead.
  await io();
  const cookieStore = await cookies();
  const env = getPublicEnv();

  return createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component, which cannot write cookies.
            // Safe to ignore: the proxy refreshes the session on every request.
          }
        },
      },
    },
  );
}
