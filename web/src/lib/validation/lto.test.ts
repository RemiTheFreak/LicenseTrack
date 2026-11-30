import { describe, expect, it } from "vitest";
import { parseLtoCreateForm, parseLtoEditForm, parseRenewForm } from "./lto";

function form(values: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) fd.set(k, v);
  return fd;
}

describe("parseLtoCreateForm", () => {
  it("accepts the minimum: a branch and an expiry date", () => {
    const r = parseLtoCreateForm(form({ branch_id: "7", expiry_date: "2027-03-01" }));
    expect(r).toEqual({
      ok: true,
      data: { branch_id: 7, lto_reference: null, issue_date: null, expiry_date: "2027-03-01", renewal_status: "active", notes: null },
    });
  });
  it("accepts an already-expired licence (staff may be recording one that lapsed)", () => {
    expect(parseLtoCreateForm(form({ branch_id: "7", expiry_date: "2026-01-01" })).ok).toBe(true);
  });
  it("requires a branch and an expiry date", () => {
    const r = parseLtoCreateForm(form({}));
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(["branch_id", "expiry_date"]);
  });
  it("rejects impossible dates, silly years and expiry before issue", () => {
    expect(parseLtoCreateForm(form({ branch_id: "1", expiry_date: "2027-02-30" })).ok).toBe(false);
    expect(parseLtoCreateForm(form({ branch_id: "1", expiry_date: "1999-01-01" })).ok).toBe(false);
    const r = parseLtoCreateForm(form({ branch_id: "1", issue_date: "2026-05-01", expiry_date: "2026-04-01" }));
    expect(!r.ok && r.errors.expiry_date).toMatch(/before the issue date/);
  });
  it("does not allow 'cancelled' on creation", () => {
    expect(parseLtoCreateForm(form({ branch_id: "1", expiry_date: "2027-01-01", renewal_status: "cancelled" })).ok).toBe(false);
  });
  it("rejects a forged branch id", () => {
    expect(parseLtoCreateForm(form({ branch_id: "1; drop", expiry_date: "2027-01-01" })).ok).toBe(false);
  });
});

describe("parseLtoEditForm", () => {
  const current = "2026-11-24";
  it("allows keeping or correcting the expiry date backwards", () => {
    expect(parseLtoEditForm(form({ expiry_date: "2026-11-24" }), current).ok).toBe(true);
    expect(parseLtoEditForm(form({ expiry_date: "2026-10-01" }), current).ok).toBe(true);
  });
  it("refuses to move the expiry forward and says to use Renew", () => {
    const r = parseLtoEditForm(form({ expiry_date: "2027-11-24" }), current);
    expect(!r.ok && r.errors.expiry_date).toMatch(/use Renew/);
  });
  it("allows cancelling and reactivating", () => {
    expect(parseLtoEditForm(form({ expiry_date: current, renewal_status: "cancelled" }), current).ok).toBe(true);
    expect(parseLtoEditForm(form({ expiry_date: current, renewal_status: "renewal_in_progress" }), current).ok).toBe(true);
    expect(parseLtoEditForm(form({ expiry_date: current, renewal_status: "expired" }), current).ok).toBe(false);
  });
});

describe("parseRenewForm", () => {
  const current = "2026-11-24";
  it("accepts a later expiry with its issue date", () => {
    expect(parseRenewForm(form({ new_issue_date: "2026-11-20", new_expiry_date: "2027-11-19", new_reference: " BR/2027 " }), current)).toEqual({
      ok: true,
      data: { new_issue_date: "2026-11-20", new_expiry_date: "2027-11-19", new_reference: "BR/2027", notes: null },
    });
  });
  it("requires both dates", () => {
    const r = parseRenewForm(form({}), current);
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(["new_expiry_date", "new_issue_date"]);
  });
  it("refuses an expiry that is the same as or earlier than the current one", () => {
    for (const d of ["2026-11-24", "2026-11-01"]) {
      const r = parseRenewForm(form({ new_issue_date: "2026-10-01", new_expiry_date: d }), current);
      expect(!r.ok && r.errors.new_expiry_date).toMatch(/later than the current/);
    }
  });
  it("refuses an expiry before the new issue date", () => {
    const r = parseRenewForm(form({ new_issue_date: "2028-01-01", new_expiry_date: "2027-01-01" }), current);
    expect(!r.ok && r.errors.new_expiry_date).toMatch(/before the new issue date/);
  });
  it("keeps the old reference when the field is blank (null)", () => {
    const r = parseRenewForm(form({ new_issue_date: "2026-11-20", new_expiry_date: "2027-11-19" }), current);
    expect(r.ok && r.data.new_reference).toBeNull();
  });
});
