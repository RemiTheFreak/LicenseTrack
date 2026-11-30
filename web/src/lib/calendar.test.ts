import { describe, expect, it } from "vitest";
import {
  daysInMonth,
  firstDay,
  isDayInMonth,
  lastDay,
  monthGrid,
  monthKey,
  monthLabel,
  monthOf,
  parseMonthParam,
  shiftMonth,
  worstBucket,
} from "./calendar";

describe("parseMonthParam", () => {
  it("accepts YYYY-MM", () => {
    expect(parseMonthParam("2026-11")).toEqual({ year: 2026, month: 11 });
  });
  it("rejects anything else", () => {
    for (const bad of ["", "2026-13", "2026-00", "2026-1", "26-11", "2026-11-01", "abc", undefined, null, "1999-12", "2101-01"]) {
      expect(parseMonthParam(bad)).toBeNull();
    }
  });
});

describe("month arithmetic", () => {
  it("shifts across year ends", () => {
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftMonth({ year: 2026, month: 6 }, 0)).toEqual({ year: 2026, month: 6 });
  });
  it("knows month lengths including leap years", () => {
    expect(daysInMonth({ year: 2028, month: 2 })).toBe(29);
    expect(daysInMonth({ year: 2026, month: 2 })).toBe(28);
    expect(daysInMonth({ year: 2026, month: 11 })).toBe(30);
  });
  it("formats keys, labels and edges", () => {
    expect(monthKey({ year: 2026, month: 3 })).toBe("2026-03");
    expect(monthLabel({ year: 2026, month: 11 })).toBe("November 2026");
    expect(firstDay({ year: 2026, month: 2 })).toBe("2026-02-01");
    expect(lastDay({ year: 2028, month: 2 })).toBe("2028-02-29");
    expect(monthOf("2026-11-24")).toEqual({ year: 2026, month: 11 });
  });
  it("checks that a day is inside a month", () => {
    const nov = { year: 2026, month: 11 };
    expect(isDayInMonth("2026-11-30", nov)).toBe(true);
    expect(isDayInMonth("2026-11-31", nov)).toBe(false);
    expect(isDayInMonth("2026-12-01", nov)).toBe(false);
    expect(isDayInMonth("nonsense", nov)).toBe(false);
  });
});

describe("monthGrid", () => {
  it("draws whole Monday-first weeks", () => {
    // 1 Nov 2026 is a Sunday: six leading days from October.
    const weeks = monthGrid({ year: 2026, month: 11 });
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks[0][0].iso).toBe("2026-10-26");
    expect(weeks[0][6].iso).toBe("2026-11-01");
    expect(weeks[0][6].inMonth).toBe(true);
    expect(weeks[0][0].inMonth).toBe(false);
    expect(weeks.flat().filter((d) => d.inMonth)).toHaveLength(30);
  });
  it("starts on the 1st when the month begins on a Monday", () => {
    const weeks = monthGrid({ year: 2026, month: 6 }); // 1 Jun 2026 is a Monday
    expect(weeks[0][0].iso).toBe("2026-06-01");
    expect(weeks.at(-1)?.at(-1)?.iso).toBe("2026-07-05");
  });
  it("fits February 2027 in exactly four weeks", () => {
    const weeks = monthGrid({ year: 2027, month: 2 }); // starts Monday, 28 days
    expect(weeks).toHaveLength(4);
  });
});

describe("worstBucket", () => {
  it("picks the most urgent bucket", () => {
    expect(worstBucket(["ok", "within_30", "expired"])).toBe("expired");
    expect(worstBucket(["ok", "within_7", "within_30"])).toBe("within_7");
    expect(worstBucket(["ok"])).toBe("ok");
  });
  it("is null for no licences", () => {
    expect(worstBucket([])).toBeNull();
  });
});
