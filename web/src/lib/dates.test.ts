import { describe, expect, it } from "vitest";
import {
  compareIsoDates,
  daysUntil,
  describeDaysLeft,
  expiryBucket,
  formatDate,
  isExpiryBucket,
  isValidIsoDate,
  todayInLagos,
} from "./dates";

describe("todayInLagos", () => {
  it("uses Lagos time, which is UTC+1", () => {
    // 22:59:59 UTC is still 23:59:59 on the same day in Lagos.
    expect(todayInLagos(new Date("2026-11-23T22:59:59Z"))).toBe("2026-11-23");
    // One second later it is already midnight, the next day, in Lagos.
    expect(todayInLagos(new Date("2026-11-23T23:00:00Z"))).toBe("2026-11-24");
  });

  it("rolls over month and year boundaries", () => {
    expect(todayInLagos(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
  });
});

describe("daysUntil", () => {
  const now = new Date("2026-11-23T10:00:00Z"); // 11:00 in Lagos

  it("is positive for future dates, 0 for today, negative when overdue", () => {
    expect(daysUntil("2026-11-24", now)).toBe(1);
    expect(daysUntil("2026-12-23", now)).toBe(30);
    expect(daysUntil("2026-11-23", now)).toBe(0);
    expect(daysUntil("2026-11-22", now)).toBe(-1);
    expect(daysUntil("2026-10-24", now)).toBe(-30);
  });

  it("does not drift between 00:00 and 01:00 Lagos time", () => {
    // 23:30 UTC on the 23rd is 00:30 on the 24th in Lagos.
    const justAfterLagosMidnight = new Date("2026-11-23T23:30:00Z");
    expect(daysUntil("2026-11-24", justAfterLagosMidnight)).toBe(0);
    expect(daysUntil("2026-11-25", justAfterLagosMidnight)).toBe(1);
  });

  it("handles leap years", () => {
    const feb28 = new Date("2028-02-28T10:00:00Z");
    expect(daysUntil("2028-03-01", feb28)).toBe(2); // 2028 has a 29 Feb
    const feb28NonLeap = new Date("2027-02-28T10:00:00Z");
    expect(daysUntil("2027-03-01", feb28NonLeap)).toBe(1);
  });

  it("rejects malformed or impossible dates instead of guessing", () => {
    expect(() => daysUntil("23/11/2026", now)).toThrow(/YYYY-MM-DD/);
    expect(() => daysUntil("2026-2-3", now)).toThrow();
    expect(() => daysUntil("2026-02-31", now)).toThrow(/no such calendar day/);
    expect(() => daysUntil("", now)).toThrow();
  });
});

describe("expiryBucket", () => {
  it("marks past-expiry LTOs as expired whatever else is stored", () => {
    expect(expiryBucket(-1, "active")).toBe("expired");
    expect(expiryBucket(-400, "renewal_in_progress")).toBe("expired");
  });

  it("keeps cancelled LTOs out of the urgency buckets", () => {
    expect(expiryBucket(-10, "cancelled")).toBe("cancelled");
    expect(expiryBucket(5, "cancelled")).toBe("cancelled");
  });

  it("uses the same 7 / 30 day boundaries as the database view", () => {
    expect(expiryBucket(0, "active")).toBe("within_7"); // expires today: still time to act
    expect(expiryBucket(7, "active")).toBe("within_7");
    expect(expiryBucket(8, "active")).toBe("within_30");
    expect(expiryBucket(30, "active")).toBe("within_30");
    expect(expiryBucket(31, "active")).toBe("ok");
  });
});

describe("isExpiryBucket", () => {
  it("accepts only the five known buckets", () => {
    for (const b of ["expired", "within_7", "within_30", "ok", "cancelled"]) expect(isExpiryBucket(b)).toBe(true);
    for (const b of ["within_14", "due_today", "", null, undefined, 3]) expect(isExpiryBucket(b)).toBe(false);
  });
});

describe("isValidIsoDate / compareIsoDates", () => {
  it("validates real calendar days only", () => {
    expect(isValidIsoDate("2028-02-29")).toBe(true);
    expect(isValidIsoDate("2027-02-29")).toBe(false);
    expect(isValidIsoDate("2026-13-01")).toBe(false);
    expect(isValidIsoDate("24/11/2026")).toBe(false);
    expect(isValidIsoDate("")).toBe(false);
  });
  it("orders dates", () => {
    expect(compareIsoDates("2026-11-24", "2026-11-23")).toBe(1);
    expect(compareIsoDates("2026-11-23", "2026-11-23")).toBe(0);
    expect(compareIsoDates("2026-01-01", "2025-12-31")).toBe(1);
  });
});

describe("formatDate", () => {
  it("writes dates the way staff read them", () => {
    expect(formatDate("2026-11-24")).toBe("24 Nov 2026");
    expect(formatDate("2027-01-05")).toBe("5 Jan 2027");
  });
  it("shows a dash when there is no valid date", () => {
    expect(formatDate(null)).toBe("—");
    expect(formatDate("")).toBe("—");
    expect(formatDate("not a date")).toBe("—");
  });
});

describe("describeDaysLeft", () => {
  it("describes overdue, today and upcoming in plain words", () => {
    expect(describeDaysLeft(-1)).toBe("Expired 1 day ago");
    expect(describeDaysLeft(-35)).toBe("Expired 35 days ago");
    expect(describeDaysLeft(0)).toBe("Expires today");
    expect(describeDaysLeft(1)).toBe("1 day left");
    expect(describeDaysLeft(45)).toBe("45 days left");
  });
});
