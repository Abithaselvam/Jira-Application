import { describe, it, expect } from "vitest";
import { deriveCategory, mapIssueToRecord, CATEGORIES } from "@/lib/ticketAnalytics";

const baseIssue = {
  id: "1",
  key: "PLAT-1",
  summary: "Do the thing",
  type: "Task",
  components: [],
  labels: [],
  projectKey: "PLAT",
  projectName: "Platform Core",
  status: "In Progress",
  statusCategory: "indeterminate",
  assignee: { accountId: "u-amelia", displayName: "Amelia Stone" },
  timeSpentSec: 5400,
  worklogCount: 1,
  worklogs: [
    {
      id: "wl1",
      author: "Amelia Stone",
      authorAccountId: "u-amelia",
      comment: "",
      timeSpentSec: 5400,
      started: "2026-08-10T10:00:00Z",
      created: "2026-08-10T11:00:00Z",
    },
  ],
  created: "2026-08-10T10:00:00Z",
};

describe("deriveCategory", () => {
  it("returns a value from the fixed category set for every issue", () => {
    const samples = [
      { type: "Bug" },
      { labels: ["ci"] },
      { summary: "Run a digital marketing campaign" },
      { summary: "Research and estimate options" },
      { components: ["monitoring"] },
      { summary: "Operational runbook" },
      { summary: "Internal request for laptops" },
      { labels: ["internal"] },
      { summary: "Some random task" },
    ];
    for (const patch of samples) {
      const value = deriveCategory({ ...baseIssue, ...patch });
      expect(CATEGORIES).toContain(value);
    }
  });

  it("maps signals to the expected categories", () => {
    expect(deriveCategory({ ...baseIssue, type: "Bug" })).toBe("Service / Support");
    expect(deriveCategory({ ...baseIssue, labels: ["ci"] })).toBe("CI / CD");
    expect(deriveCategory({ ...baseIssue, summary: "Digital marketing request" })).toBe(
      "Digital / Marketing Requests"
    );
    expect(deriveCategory({ ...baseIssue, summary: "Research feasibility" })).toBe(
      "Research / Analysis / Estimation"
    );
    expect(deriveCategory({ ...baseIssue, components: ["monitoring"] })).toBe("Lights on / BAU");
    expect(deriveCategory({ ...baseIssue, summary: "Write runbook" })).toBe("Operational Activities");
    expect(deriveCategory({ ...baseIssue, summary: "Internal request" })).toBe("Internal Requests");
    expect(deriveCategory({ ...baseIssue, labels: ["internal"] })).toBe("Internal");
    expect(deriveCategory({ ...baseIssue })).toBe("Project");
  });
});

describe("mapIssueToRecord", () => {
  it("maps Jira fields to the dashboard record shape", () => {
    const record = mapIssueToRecord(baseIssue);
    expect(record.key).toBe("PLAT-1");
    expect(record.summary).toBe("Do the thing");
    expect(record.status).toBe("In Progress");
    expect(record.statusCategory).toBe("indeterminate");
    expect(record.assignee).toBe("Amelia Stone");
    expect(record.assigneeId).toBe("u-amelia");
    expect(record.project).toBe("Platform Core");
    expect(record.projectKey).toBe("PLAT");
    expect(record.client).toBe("Platform Core");
    expect(record.category).toBe("Project");
    expect(record.month).toBe("2026-08");
    expect(record.hours).toBe(1.5); // 5400s worklog / 3600
    expect(record.worklogCount).toBe(1);
    expect(record.updatedAt).toBeNull(); // `updated` not present on the issue
    expect(record.worklogs).toHaveLength(1);
    expect(record.worklogs[0]).toMatchObject({
      timeSpentSec: 5400,
      author: "Amelia Stone",
      authorAccountId: "u-amelia",
      started: "2026-08-10T10:00:00.000Z",
    });
  });

  it("handles unassigned and no-time entries", () => {
    const record = mapIssueToRecord({
      ...baseIssue,
      assignee: null,
      timeSpentSec: 0,
      worklogs: [],
      worklogCount: 0,
    });
    expect(record.assignee).toBeNull();
    expect(record.assigneeId).toBeNull();
    expect(record.hours).toBe(0);
    expect(record.worklogs).toHaveLength(0);
  });

  it("prefers the Jira category field over the derived fallback", () => {
    const fromJira = mapIssueToRecord({ ...baseIssue, category: "Internal" });
    expect(fromJira.category).toBe("Internal");

    const derived = mapIssueToRecord({ ...baseIssue, category: null });
    expect(derived.category).toBe("Project");
  });

  it("maps the Jira updated field to an ISO updatedAt", () => {
    const record = mapIssueToRecord({ ...baseIssue, updated: "2026-08-20T09:00:00Z" });
    expect(record.updatedAt).toBe("2026-08-20T09:00:00.000Z");
  });

  it("derives hours from worklogs, not the issue-level timeSpentSec aggregate", () => {
    const record = mapIssueToRecord({ ...baseIssue, timeSpentSec: 999999, worklogs: [
      { timeSpentSec: 1800, started: "2026-08-01T00:00:00Z" },
      { timeSpentSec: 900, started: "2026-08-02T00:00:00Z" },
    ], worklogCount: 2 });
    expect(record.hours).toBe(0.75);
  });
});