import { describe, expect, it } from "vitest";
import { deskShortTime } from "../src/frappe/list/cells";
import { datetimeEpoch } from "../src/frappe/services/format";
import { defaultMessages } from "../src/theme/messages";

const t = (k: keyof typeof defaultMessages.en) => defaultMessages.en[k];

describe("deskShortTime (pretty_date.js mini)", () => {
  const now = new Date(2026, 11, 6, 15, 0, 0).getTime();
  const at = (y: number, mo: number, d: number, h = 0, mi = 0, s = 0) => new Date(y, mo, d, h, mi, s).getTime();
  it("matches Desk's buckets", () => {
    expect(deskShortTime(at(2026, 11, 6, 14, 59, 30), t, now)).toBe("now");
    expect(deskShortTime(at(2026, 11, 6, 14, 15), t, now)).toBe("45 m");
    expect(deskShortTime(at(2026, 11, 6, 9, 0), t, now)).toBe("6 h");
    expect(deskShortTime(at(2026, 11, 5, 23, 0), t, now)).toBe("1 d");
    expect(deskShortTime(at(2026, 10, 26), t, now)).toBe("1 w");
    expect(deskShortTime(at(2026, 8, 6), t, now)).toBe("3 M");
    expect(deskShortTime(at(2024, 11, 1), t, now)).toBe("2 y");
    expect(deskShortTime(at(2026, 11, 7), t, now)).toBe("");
  });
  it("Arabic", () => {
    expect(deskShortTime(at(2026, 10, 26), (k) => defaultMessages.ar[k], now)).toBe("1 أ");
  });
});

describe("datetimeEpoch", () => {
  it("reads the stored value in the system time zone", () => {
    expect(datetimeEpoch("2026-12-06 12:00:00.000000", { timeZone: { system: "Asia/Riyadh" } })).toBe(Date.UTC(2026, 11, 6, 9, 0, 0));
    expect(datetimeEpoch("2026-12-06 12:00:00", { timeZone: { system: "UTC" } })).toBe(Date.UTC(2026, 11, 6, 12, 0, 0));
  });
  it("browser-local without a system zone; NaN when unparsable", () => {
    expect(datetimeEpoch("2026-12-06 12:00:00")).toBe(new Date(2026, 11, 6, 12, 0, 0).getTime());
    expect(datetimeEpoch("")).toBeNaN();
  });
});
