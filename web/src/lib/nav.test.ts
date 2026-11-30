import { describe, expect, it } from "vitest";
import { NAV_GROUPS, isActivePath } from "./nav";

describe("isActivePath", () => {
  it("matches the page itself and pages beneath it", () => {
    expect(isActivePath("/companies", "/companies")).toBe(true);
    expect(isActivePath("/companies/12", "/companies")).toBe(true);
  });

  it("does not confuse similar prefixes", () => {
    expect(isActivePath("/companies-archive", "/companies")).toBe(false);
    expect(isActivePath("/dashboard", "/companies")).toBe(false);
  });
});

describe("NAV_GROUPS", () => {
  const items = NAV_GROUPS.flatMap((group) => group.items);

  it("has unique routes", () => {
    const hrefs = items.map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("links to every page that exists", () => {
    expect(items.filter((item) => item.ready).map((item) => item.href)).toEqual([
      "/dashboard",
      "/calendar",
      "/companies",
      "/branches",
      "/ltos",
      "/renewals",
      "/notifications",
      "/staff",
      "/settings",
    ]);
  });
});
