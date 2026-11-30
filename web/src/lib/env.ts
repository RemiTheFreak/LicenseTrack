import { z } from "zod";

/**
 * Public (browser-safe) configuration.
 *
 * NEXT_PUBLIC_* values are embedded in the browser bundle, so only values that
 * are safe to publish may use that prefix. The Supabase *publishable* key is
 * designed for the browser: what it can do is limited by Row Level Security.
 *
 * NEVER put a Supabase secret / service-role key in a NEXT_PUBLIC_ variable.
 * Server-only secrets (used by the reminder worker, added in Phase 6) live in
 * non-prefixed variables and are never imported by this file.
 *
 * Next.js only inlines NEXT_PUBLIC_ variables when they are referenced
 * literally as process.env.NEXT_PUBLIC_X, hence the explicit object below.
 */
const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z
    .url({ message: "NEXT_PUBLIC_SUPABASE_URL must be a valid URL" })
    .refine((value) => value.startsWith("https://") || value.startsWith("http://localhost"), {
      message: "NEXT_PUBLIC_SUPABASE_URL must use https://",
    }),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .min(20, "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is missing or too short")
    .refine((value) => !value.startsWith("sb_secret_"), {
      message:
        "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY looks like a SECRET key. Use the publishable key — secret keys must never reach the browser.",
    }),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

export function getPublicEnv(): PublicEnv {
  const parsed = publicEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });

  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((issue) => `  - ${issue.message}`)
      .join("\n");
    throw new Error(
      `Invalid environment configuration. Check web/.env.local (see .env.example):\n${problems}`,
    );
  }
  return parsed.data;
}
