"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type LoginState = { error: string | null };

const loginSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(200),
});

export async function login(
  _previous: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
  });

  if (!parsed.success) {
    return { error: "Enter a valid email address and your password." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    // Show a clear, safe message. Never echo raw provider errors to the page.
    switch (error.code) {
      case "invalid_credentials":
        return { error: "Incorrect email or password." };
      case "email_not_confirmed":
        return {
          error:
            "This email address has not been confirmed yet. Ask an administrator for help.",
        };
      case "over_request_rate_limit":
      case "over_email_send_rate_limit":
        return {
          error: "Too many attempts. Wait a few minutes, then try again.",
        };
      default:
        return {
          error: "We could not sign you in right now. Please try again.",
        };
    }
  }

  redirect("/dashboard");
}
