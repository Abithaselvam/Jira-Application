import { describe, it, expect } from "vitest";
import {
  hashString,
  colorFromPalette,
  normalizeStatus,
  colorForStatus,
  colorForPriority,
  colorForIssueType,
  colorForStatusCategory,
} from "@/lib/constants";

describe("hashString", () => {
  it("is deterministic", () => {
    expect(hashString("hello")).toBe(hashString("hello"));
  });

  it("handles empty strings", () => {
    expect(hashString("")).toBe(0);
  });

  it("produces non-negative integers", () => {
    expect(hashString("JIRA-123")).toBeGreaterThanOrEqual(0);
  });
});

describe("colorFromPalette", () => {
  it("returns a hex color", () => {
    expect(colorFromPalette("anything")).toMatch(/^#[0-9A-F]{6}$/i);
  });

  it("is stable for the same seed", () => {
    expect(colorFromPalette("ABC")).toBe(colorFromPalette("ABC"));
  });
});

describe("normalizeStatus", () => {
  it("maps common statuses to canonical buckets", () => {
    expect(normalizeStatus("Done")).toBe("Done");
    expect(normalizeStatus("Closed")).toBe("Done");
    expect(normalizeStatus("In Progress")).toBe("In Progress");
    expect(normalizeStatus("To Do")).toBe("To Do");
    expect(normalizeStatus("Backlog")).toBe("To Do");
    expect(normalizeStatus("Cancelled")).toBe("Cancelled");
    expect(normalizeStatus("Blocked")).toBe("Blocked");
    expect(normalizeStatus("In Review")).toBe("In Review");
  });

  it("handles null and unknown statuses gracefully", () => {
    expect(normalizeStatus(null)).toBe("No Status");
    expect(normalizeStatus("CustomWeird")).toBe("Customweird");
  });
});

describe("colorForStatus", () => {
  it("returns hex colors", () => {
    expect(colorForStatus("Done")).toMatch(/^#/);
    expect(colorForStatus("In Progress")).toMatch(/^#/);
  });

  it("is deterministic", () => {
    expect(colorForStatus("Blocked")).toBe(colorForStatus("Blocked"));
  });
});

describe("colorForStatusCategory", () => {
  it("maps jira status categories", () => {
    expect(colorForStatusCategory("done")).toBe("#36B37E");
    expect(colorForStatusCategory("indeterminate")).toBe("#2684FF");
    expect(colorForStatusCategory("new")).toBe("#A5ADBA");
  });

  it("handles missing category", () => {
    expect(colorForStatusCategory(null)).toMatch(/^#/);
  });
});

describe("colorForPriority", () => {
  it("maps known priorities", () => {
    expect(colorForPriority("Highest")).toBe("#DE350B");
    expect(colorForPriority("High")).toBe("#FF8B00");
    expect(colorForPriority("medium")).toBe("#FFC400");
    expect(colorForPriority("Low")).toBe("#00C7E5");
  });

  it("falls back to default for unknown priorities", () => {
    expect(colorForPriority("None")).toBe("#A5ADBA");
    expect(colorForPriority(null)).toBe("#A5ADBA");
  });
});

describe("colorForIssueType", () => {
  it("maps known issue types", () => {
    expect(colorForIssueType("Bug")).toBe("#FF5630");
    expect(colorForIssueType("Story")).toBe("#36B37E");
    expect(colorForIssueType("Epic")).toBe("#8777D9");
  });

  it("falls back deterministically for unknown types", () => {
    expect(colorForIssueType("Custom Type")).toMatch(/^#/);
    expect(colorForIssueType("Custom Type")).toBe(colorForIssueType("Custom Type"));
  });
});