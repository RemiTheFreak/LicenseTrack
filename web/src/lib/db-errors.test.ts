import { describe, expect, it } from "vitest";
import { friendlyDbError } from "./db-errors";

describe("friendlyDbError", () => {
  it("explains duplicates per subject", () => {
    expect(friendlyDbError({ code: "23505" }, "company")).toMatch(/company with this name/);
    expect(friendlyDbError({ code: "23505" }, "branch")).toMatch(/already has a branch/);
  });
  it("explains the admin-only archive rule", () => {
    expect(
      friendlyDbError({ code: "42501", message: "Only an administrator can archive or restore records" }, "company"),
    ).toBe("Only an administrator can archive or restore records.");
  });
  it("handles plain permission denial", () => {
    expect(friendlyDbError({ code: "42501", message: "permission denied for table x" }, "branch")).toMatch(/permission/);
  });
  it("never leaks raw database text", () => {
    const m = friendlyDbError({ code: "XX000", message: 'relation "companies" column "secret"' }, "company");
    expect(m).not.toMatch(/companies|secret|relation/);
  });
  it("copes with no error object", () => {
    expect(friendlyDbError(null, "company")).toMatch(/Something went wrong/);
  });
});

describe("friendlyDbError for LTOs", () => {
  it("explains one-LTO-per-branch", () => {
    expect(friendlyDbError({ code: "23505" }, "lto")).toMatch(/already has an LTO/);
  });
  it("points staff to Renew when the database refuses a forward edit", () => {
    expect(
      friendlyDbError({ code: "42501", message: 'Use "Renew" to move the expiry date forward, so the renewal history is kept' }, "lto"),
    ).toMatch(/use Renew/i);
  });
  it("explains renewal refusals from the database function", () => {
    expect(friendlyDbError({ code: "P0001", message: "A cancelled LTO cannot be renewed. Reactivate it first." }, "lto")).toMatch(/cancelled/i);
    expect(friendlyDbError({ code: "P0001", message: "The new expiry date (2026-01-01) must be later than the current expiry date (2026-05-01)" }, "lto")).toMatch(/later than/);
  });
  it("does not leak raw text for unknown errors", () => {
    expect(friendlyDbError({ code: "XX000", message: "relation lto_records broke" }, "lto")).not.toMatch(/relation|lto_records/);
  });
  it("explains the last-administrator rule for staff", () => {
    expect(friendlyDbError({ code: "P0001", message: "At least one active administrator is required" }, "staff")).toMatch(/at least one active administrator/i);
  });
  it("explains staff permission errors without leaking text", () => {
    const msg = friendlyDbError({ code: "42501", message: "Only an administrator can change roles or access" }, "staff");
    expect(msg).toMatch(/only an administrator/i);
    expect(msg).not.toMatch(/roles or access/);
  });
});
