import { describe, expect, it } from "vitest";
import {
  DEFAULT_THEME,
  THEME_STORAGE_KEY,
  parseTheme,
  themeInitScript,
} from "./theme";

/** Run the inline script against a fake <html> element and fake storage. */
function runInitScript(storage: () => string | null) {
  const attributes: Record<string, string> = {};
  const fakeDocument = {
    documentElement: {
      setAttribute: (name: string, value: string) => {
        attributes[name] = value;
      },
    },
  };
  const fakeStorage = {
    getItem: (key: string) => {
      expect(key).toBe(THEME_STORAGE_KEY);
      return storage();
    },
  };
  new Function("document", "localStorage", themeInitScript)(
    fakeDocument,
    fakeStorage,
  );
  return attributes;
}

describe("parseTheme", () => {
  it("accepts only light or dark", () => {
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("dark")).toBe("dark");
    expect(parseTheme("blue")).toBe(DEFAULT_THEME);
    expect(parseTheme(null)).toBe(DEFAULT_THEME);
    expect(parseTheme(undefined)).toBe(DEFAULT_THEME);
  });

  it("defaults to dark", () => {
    expect(DEFAULT_THEME).toBe("dark");
  });
});

describe("themeInitScript (runs before first paint)", () => {
  it("uses dark when nothing is stored", () => {
    expect(runInitScript(() => null)["data-theme"]).toBe("dark");
  });

  it("restores a stored light choice", () => {
    expect(runInitScript(() => "light")["data-theme"]).toBe("light");
  });

  it("restores a stored dark choice", () => {
    expect(runInitScript(() => "dark")["data-theme"]).toBe("dark");
  });

  it("ignores junk in storage", () => {
    expect(runInitScript(() => "<script>")["data-theme"]).toBe("dark");
  });

  it("falls back to dark when storage is blocked and throws", () => {
    const attributes = runInitScript(() => {
      throw new Error("SecurityError");
    });
    expect(attributes["data-theme"]).toBe("dark");
  });

  it("flags that scripting works so animations may hide elements", () => {
    expect(runInitScript(() => null)["data-motion"]).toBe("ok");
  });
});
