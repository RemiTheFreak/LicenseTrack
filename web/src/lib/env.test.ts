import { afterEach, describe, expect, it, vi } from "vitest";
import { getPublicEnv } from "./env";

const GOOD_URL = "https://abcdefghijklmnop.supabase.co";
const GOOD_KEY = "sb_publishable_abcdefghijklmnopqrstuvwxyz123456";

afterEach(() => {
  vi.unstubAllEnvs();
});

function setEnv(url: string | undefined, key: string | undefined) {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url as string);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", key as string);
}

describe("getPublicEnv", () => {
  it("accepts a valid URL and publishable key", () => {
    setEnv(GOOD_URL, GOOD_KEY);
    expect(getPublicEnv()).toEqual({
      NEXT_PUBLIC_SUPABASE_URL: GOOD_URL,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: GOOD_KEY,
    });
  });

  it("refuses a Supabase SECRET key in the browser variable", () => {
    setEnv(GOOD_URL, "sb_secret_abcdefghijklmnopqrstuvwxyz123456");
    expect(() => getPublicEnv()).toThrow(/looks like a SECRET key/);
  });

  it("fails with a clear message when values are missing", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    expect(() => getPublicEnv()).toThrow(/Invalid environment configuration/);
  });

  it("refuses a non-https Supabase URL (except localhost)", () => {
    setEnv("http://example.com", GOOD_KEY);
    expect(() => getPublicEnv()).toThrow(/https/);
    setEnv("http://localhost:54321", GOOD_KEY);
    expect(() => getPublicEnv()).not.toThrow();
  });
});
