import { describe, it, expect } from "vitest";
import {
  formatNumber,
  formatSeconds,
  formatDurationDays,
  formatDate,
  formatDateTime,
  formatRelative,
  percentage,
  avgResolutionDays,
  escapeCsv,
  toCsv,
} from "@/lib/format";

describe("formatNumber", () => {
  it("formats integers with thousands separators", () => {
    expect(formatNumber(1234567)).toBe("1,234,567");
  });

  it("handles null and undefined", () => {
    expect(formatNumber(null)).toBe("—");
    expect(formatNumber(undefined)).toBe("—");
  });

  it("supports compact notation", () => {
    expect(formatNumber(1500, { compact: true })).toBe("1.5K");
  });

  it("handles zero", () => {
    expect(formatNumber(0)).toBe("0");
  });
});

describe("formatSeconds", () => {
  it("formats hours and minutes", () => {
    expect(formatSeconds(3661)).toBe("1h 1m");
  });

  it("formats minutes and seconds", () => {
    expect(formatSeconds(125)).toBe("2m 5s");
  });

  it("formats seconds only", () => {
    expect(formatSeconds(45)).toBe("45s");
  });

  it("handles zero and negative values", () => {
    expect(formatSeconds(0)).toBe("0s");
    expect(formatSeconds(-3600)).toBe("-1h 0m");
  });

  it("supports compact format", () => {
    expect(formatSeconds(7200, { compact: true })).toBe("2.0h");
  });
});

describe("formatDurationDays", () => {
  it("formats days", () => {
    expect(formatDurationDays(2.5)).toBe("2.5 days");
  });

  it("formats sub-day durations as hours", () => {
    expect(formatDurationDays(0.5)).toBe("12 hours");
  });

  it("formats months", () => {
    expect(formatDurationDays(45)).toBe("1.5 months");
  });

  it("handles null", () => {
    expect(formatDurationDays(null)).toBe("—");
  });
});

describe("formatDate / formatDateTime", () => {
  it("formats a date", () => {
    expect(formatDate("2024-01-05T10:30:00.000Z")).toMatch(/Jan/);
    expect(formatDate("2024-01-05T10:30:00.000Z")).toContain("2024");
  });

  it("formats with time", () => {
    expect(formatDateTime("2024-01-05T10:30:00.000Z")).toMatch(/\d{1,2}:\d{2}/);
    expect(formatDateTime("2024-01-05T10:30:00.000Z")).toContain("2024");
  });

  it("handles invalid input", () => {
    expect(formatDate(null)).toBe("—");
    expect(formatDate("not-a-date")).toBe("—");
  });
});

describe("formatRelative", () => {
  const now = Date.parse("2024-01-10T12:00:00Z");

  it("shows just now for recent timestamps", () => {
    expect(formatRelative(Date.parse("2024-01-10T11:59:30Z"), now)).toBe("just now");
  });

  it("shows minutes for recent activity", () => {
    expect(formatRelative(Date.parse("2024-01-10T11:50:00Z"), now)).toBe("10m ago");
  });

  it("shows hours", () => {
    expect(formatRelative(Date.parse("2024-01-10T09:00:00Z"), now)).toBe("3h ago");
  });

  it("shows days", () => {
    expect(formatRelative(Date.parse("2024-01-07T12:00:00Z"), now)).toBe("3d ago");
  });

  it("shows weeks", () => {
    expect(formatRelative(Date.parse("2023-12-20T12:00:00Z"), now)).toBe("3w ago");
  });

  it("falls back to a date for older timestamps", () => {
    expect(formatRelative(Date.parse("2020-01-01T12:00:00Z"), now)).toContain("2020");
  });
});

describe("percentage", () => {
  it("computes percentages", () => {
    expect(percentage(25, 100)).toBe(25);
  });

  it("returns 0 for empty totals", () => {
    expect(percentage(10, 0)).toBe(0);
  });

  it("rounds to the requested digits", () => {
    expect(percentage(1, 3, 1)).toBe(33.3);
  });
});

describe("avgResolutionDays", () => {
  it("computes resolution time in days", () => {
    const created = "2024-01-01T00:00:00Z";
    const resolved = "2024-01-04T00:00:00Z";
    expect(avgResolutionDays(created, resolved)).toBe(3);
  });

  it("returns null when dates are missing", () => {
    expect(avgResolutionDays(null, "2024-01-04T00:00:00Z")).toBeNull();
    expect(avgResolutionDays("2024-01-01T00:00:00Z", null)).toBeNull();
  });

  it("returns null for invalid dates", () => {
    expect(avgResolutionDays("nope", "2024-01-04T00:00:00Z")).toBeNull();
  });
});

describe("CSV helpers", () => {
  it("escapes fields containing commas, quotes and newlines", () => {
    expect(escapeCsv('a,b')).toBe('"a,b"');
    expect(escapeCsv('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsv("line\nbreak")).toBe('"line\nbreak"');
  });

  it("keeps simple values unquoted", () => {
    expect(escapeCsv("plain")).toBe("plain");
    expect(escapeCsv(42)).toBe("42");
  });

  it("builds CSV rows", () => {
    const csv = toCsv([
      { a: 1, b: "x" },
      { a: 2, b: "y,z" },
    ]);
    expect(csv).toBe('1,x\r\n2,"y,z"');
  });
});