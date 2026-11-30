import { describe, expect, it } from "vitest";
import { cleanSearch, parseBranchForm, parseCompanyForm, parseId } from "./records";

function form(values: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) fd.set(k, v);
  return fd;
}

describe("parseCompanyForm", () => {
  it("accepts a minimal company and nulls the empty fields", () => {
    const r = parseCompanyForm(form({ company_name: "  Ikeja   Fuels Ltd " }));
    expect(r).toEqual({
      ok: true,
      data: { company_name: "Ikeja Fuels Ltd", contact_name: null, phone: null, email: null, notes: null },
    });
  });

  it("lower-cases the email and keeps note line breaks", () => {
    const r = parseCompanyForm(
      form({ company_name: "A", email: " Owner@Example.COM ", notes: "line one\r\nline two" }),
    );
    expect(r.ok && r.data.email).toBe("owner@example.com");
    expect(r.ok && r.data.notes).toBe("line one\nline two");
  });

  it("requires a name", () => {
    const r = parseCompanyForm(form({ company_name: "   " }));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors.company_name).toMatch(/company name/i);
  });

  it("rejects a bad email and a bad phone, each with its own message", () => {
    const r = parseCompanyForm(form({ company_name: "A", email: "not-an-email", phone: "abc" }));
    expect(r.ok).toBe(false);
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(["email", "phone"]);
  });

  it.each(["08031234567", "0803 123 4567", "+234 803 123 4567", "(0803) 123-4567"])(
    "accepts phone %s",
    (phone) => {
      expect(parseCompanyForm(form({ company_name: "A", phone })).ok).toBe(true);
    },
  );

  it("rejects over-long values", () => {
    expect(parseCompanyForm(form({ company_name: "x".repeat(151) })).ok).toBe(false);
    expect(parseCompanyForm(form({ company_name: "A", notes: "x".repeat(1001) })).ok).toBe(false);
  });
});

describe("parseBranchForm", () => {
  it("accepts a name with no address", () => {
    expect(parseBranchForm(form({ branch_name: " Ikeja " }))).toEqual({
      ok: true,
      data: { branch_name: "Ikeja", address: null },
    });
  });
  it("requires a name", () => {
    expect(parseBranchForm(form({ branch_name: "" })).ok).toBe(false);
  });
});

describe("parseId", () => {
  it("accepts plain positive integers only", () => {
    expect(parseId("12")).toBe(12);
    for (const bad of ["0", "-1", "1.5", "1e3", "abc", "", "12 ", "01", undefined, null]) {
      expect(parseId(bad)).toBeNull();
    }
  });
});

describe("cleanSearch", () => {
  it("removes filter syntax so a search cannot alter the query", () => {
    expect(cleanSearch("a,b).or(id.eq.1")).toBe("a b .or id.eq.1");
    expect(cleanSearch("100%_off")).toBe("100 off");
  });
  it("limits length", () => {
    expect(cleanSearch("x".repeat(200))).toHaveLength(80);
  });
});
