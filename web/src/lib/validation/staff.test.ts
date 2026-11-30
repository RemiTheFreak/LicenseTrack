import { describe, expect, it } from "vitest";
import { parseStaffForm, parseUuid } from "./staff";
import { parsePasswordForm } from "./account";

function form(entries: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) fd.set(k, v);
  return fd;
}

describe("parseStaffForm", () => {
  it("accepts a valid form and tidies the name", () => {
    const r = parseStaffForm(form({ full_name: "  Ada   Obi ", role: "staff", active: "yes" }));
    expect(r).toEqual({ ok: true, data: { full_name: "Ada Obi", role: "staff", active: true } });
  });
  it("turns access off", () => {
    const r = parseStaffForm(form({ full_name: "Ada", role: "admin", active: "no" }));
    expect(r.ok && r.data.active).toBe(false);
    expect(r.ok && r.data.role).toBe("admin");
  });
  it("requires a name", () => {
    const r = parseStaffForm(form({ full_name: "   ", role: "staff", active: "yes" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.full_name).toMatch(/name/i);
  });
  it("rejects unknown roles and access values", () => {
    const r = parseStaffForm(form({ full_name: "Ada", role: "superuser", active: "maybe" }));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.role).toBeDefined();
      expect(r.errors.active).toBeDefined();
    }
  });
  it("rejects very long names", () => {
    const r = parseStaffForm(form({ full_name: "x".repeat(101), role: "staff", active: "yes" }));
    expect(r.ok).toBe(false);
  });
});

describe("parseUuid", () => {
  it("accepts a UUID and lower-cases it", () => {
    expect(parseUuid("462D76B9-26EF-4769-AF22-9C2C7E141574")).toBe("462d76b9-26ef-4769-af22-9c2c7e141574");
  });
  it("rejects everything else", () => {
    for (const bad of ["", "12", "not-a-uuid", "462d76b9-26ef-4769-af22-9c2c7e14157", undefined, "462d76b9-26ef-4769-af22-9c2c7e141574 "]) {
      expect(parseUuid(bad)).toBeNull();
    }
  });
});

describe("parsePasswordForm", () => {
  it("accepts a long matching password", () => {
    const r = parsePasswordForm(form({ new_password: "correct horse 9", confirm_password: "correct horse 9" }));
    expect(r).toEqual({ ok: true, password: "correct horse 9" });
  });
  it("rejects short passwords", () => {
    const r = parsePasswordForm(form({ new_password: "short", confirm_password: "short" }));
    expect(r.ok).toBe(false);
  });
  it("rejects mismatches", () => {
    const r = parsePasswordForm(form({ new_password: "long enough pass", confirm_password: "long enough pasz" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.confirm_password).toMatch(/match/i);
  });
  it("rejects passwords with outer spaces and over-long ones", () => {
    expect(parsePasswordForm(form({ new_password: " spaced password ", confirm_password: " spaced password " })).ok).toBe(false);
    const long = "a".repeat(73);
    expect(parsePasswordForm(form({ new_password: long, confirm_password: long })).ok).toBe(false);
  });
});
