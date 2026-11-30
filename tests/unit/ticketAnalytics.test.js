import { describe, it, expect } from "vitest";
import {
  normalizeStatusBucket,
  applyFilters,
  computeKpis,
  groupAgentHours,
  groupClientHours,
  buildTimeSpentRows,
  buildAssigneeSummary,
  getFacets,
  monthLabel,
  scopedWorklogHours,
  scopedWorklogs,
  buildAssigneeProfile,
  reconcile,
  KPI_BUCKETS,
} from "@/lib/ticketAnalytics.calc";

const records = [
  { id: "1", key: "PLAT-1", assignee: "Amelia Stone", assigneeId: "u-amelia", project: "Platform Core", projectKey: "PLAT", client: "Platform Core", category: "Engineering", status: "To Do", month: "2026-08", hours: 5, worklogs: [{ timeSpentSec: 18000, started: "2026-08-10T10:00:00Z" }], worklogCount: 1, createdAt: "2026-08-10T10:00:00Z" },
  { id: "2", key: "PLAT-2", assignee: "Amelia Stone", assigneeId: "u-amelia", project: "Platform Core", projectKey: "PLAT", client: "Platform Core", category: "QA", status: "To Do", month: "2026-08", hours: 4, worklogs: [{ timeSpentSec: 14400, started: "2026-08-12T10:00:00Z" }], worklogCount: 1, createdAt: "2026-08-12T10:00:00Z" },
  { id: "3", key: "WEB-1", assignee: "Brian Carter", assigneeId: "u-brian", project: "Web Portal", projectKey: "WEB", client: "Web Portal", category: "Design", status: "Completed", month: "2026-07", hours: 3, worklogs: [{ timeSpentSec: 10800, started: "2026-07-12T10:00:00Z" }], worklogCount: 1, createdAt: "2026-07-12T10:00:00Z" },
  { id: "4", key: "PLAT-3", assignee: null, assigneeId: null, project: "Platform Core", projectKey: "PLAT", client: "Platform Core", category: "Engineering", status: "In Progress", month: "2026-08", hours: 2, worklogs: [{ timeSpentSec: 7200, started: "2026-08-15T10:00:00Z" }], worklogCount: 1, createdAt: "2026-08-15T10:00:00Z" },
];

describe("normalizeStatusBucket", () => {
  it("maps known statuses to buckets", () => {
    expect(normalizeStatusBucket("To Do")).toBe("toDo");
    expect(normalizeStatusBucket("New Prospect")).toBe("newProspect");
    expect(normalizeStatusBucket("Not started")).toBe("toDo");
    expect(normalizeStatusBucket("Approved")).toBe("toDo");
    expect(normalizeStatusBucket("Backlog")).toBe("toDo");
    expect(normalizeStatusBucket("In Progress")).toBe("inProgress");
    expect(normalizeStatusBucket("Planning")).toBe("inProgress");
    expect(normalizeStatusBucket("On Hold")).toBe("onHold");
    expect(normalizeStatusBucket("In Review")).toBe("inReview");
    expect(normalizeStatusBucket("Ready for review")).toBe("inReview");
    expect(normalizeStatusBucket("Awaiting Client Feedback")).toBe("awaitingClient");
    expect(normalizeStatusBucket("PENDING CLIENT")).toBe("awaitingClient");
    expect(normalizeStatusBucket("Project Info")).toBe("awaitingClient");
    expect(normalizeStatusBucket("QA Assigned")).toBe("qaAssigned");
    expect(normalizeStatusBucket("Assigned to QA")).toBe("qaAssigned");
    expect(normalizeStatusBucket("Completed")).toBe("completed");
    expect(normalizeStatusBucket("Done")).toBe("completed");
  });

  it("maps every status seen in live data to exactly one bucket", () => {
    const dist = {
      Completed: 4072,
      "To Do": 593,
      Cancelled: 245,
      "In Review": 177,
      Done: 171,
      "In Progress": 113,
      "Awaiting Client Feedback": 38,
      "On Hold": 28,
      "Closed Lost": 27,
      "COMPLETED/WON": 22,
      "PENDING CLIENT": 18,
      "Pending Client Feedback": 14,
      "Not started": 11,
      Approved: 9,
      Planning: 7,
      "Ready for review": 6,
      "Project Info": 5,
      "Assigned to QA": 3,
      Backlog: 3,
      "Audit Completed": 2,
      "Estimation Quoted": 2,
      "New Prospect": 1,
    };
    const counts = Object.fromEntries(KPI_BUCKETS.map((b) => [b.key, 0]));
    let total = 0;
    for (const [status, n] of Object.entries(dist)) {
      const bucket = normalizeStatusBucket(status);
      expect(bucket, status).toBeTruthy();
      counts[bucket] += n;
      total += n;
    }
    expect(Object.values(counts).reduce((s, v) => s + v, 0)).toBe(total);
    expect(total).toBe(5567);
    expect(counts.toDo).toBe(618);
    expect(counts.newProspect).toBe(1);
    expect(counts.inProgress).toBe(120);
    expect(counts.onHold).toBe(28);
    expect(counts.inReview).toBe(183);
    expect(counts.awaitingClient).toBe(75);
    expect(counts.qaAssigned).toBe(3);
    expect(counts.completed).toBe(4267);
    expect(counts.cancelled).toBe(272);
  });
});

describe("scopedWorklogHours", () => {
  it("sums all worklogs when no month is selected", () => {
    expect(scopedWorklogHours(records[0], "")).toBe(5);
  });

  it("sums only worklogs started in the selected month", () => {
    expect(scopedWorklogHours(records[0], "2026-08")).toBe(5);
    expect(scopedWorklogHours(records[2], "2026-08")).toBe(0);
    expect(scopedWorklogHours(records[2], "2026-07")).toBe(3);
  });

  it("treats missing worklogs as zero hours", () => {
    expect(scopedWorklogHours({ ...records[0], worklogs: [] }, "")).toBe(0);
  });
});

describe("applyFilters", () => {
  it("returns all records when no filters are set", () => {
    expect(applyFilters(records, {})).toHaveLength(4);
  });

  it("filters by the period in which time was logged (worklog started month)", () => {
    const jul = applyFilters(records, { month: "2026-07" });
    expect(jul).toHaveLength(1);
    expect(jul[0].key).toBe("WEB-1");
    expect(jul[0].hours).toBe(3);

    const aug = applyFilters(records, { month: "2026-08" });
    expect(aug).toHaveLength(3);
    expect(aug.reduce((s, r) => s + r.hours, 0)).toBe(11);
  });

  it("filters by assignee and unassigned", () => {
    expect(applyFilters(records, { assignee: "u-amelia" })).toHaveLength(2);
    expect(applyFilters(records, { assignee: "__unassigned__" })).toHaveLength(1);
  });

  it("filters by project, category and status", () => {
    expect(applyFilters(records, { project: "WEB" })).toHaveLength(1);
    expect(applyFilters(records, { category: "Engineering" })).toHaveLength(2);
    expect(applyFilters(records, { status: "To Do" })).toHaveLength(2);
  });

  it("combines multiple filters", () => {
    expect(applyFilters(records, { month: "2026-08", assignee: "u-amelia" })).toHaveLength(2);
    expect(applyFilters(records, { month: "2026-07", assignee: "u-amelia" })).toHaveLength(0);
  });
});

describe("computeKpis", () => {
  it("counts tickets per status bucket and totals", () => {
    const k = computeKpis(records);
    expect(k.total).toBe(4);
    expect(k.buckets.toDo).toBe(2);
    expect(k.buckets.completed).toBe(1);
    expect(k.buckets.inProgress).toBe(1);
    expect(k.totalHours).toBe(14);
    expect(k.buckets.onHold).toBe(0);
    expect(k.buckets.cancelled).toBe(0);
  });

  it("returns zeros for an empty set", () => {
    const k = computeKpis([]);
    expect(k.total).toBe(0);
    expect(Object.values(k.buckets).every((v) => v === 0)).toBe(true);
  });
});

describe("groupAgentHours", () => {
  it("sums hours per assignee and sorts descending", () => {
    const rows = groupAgentHours(records);
    expect(rows[0].assignee).toBe("Amelia Stone");
    expect(rows[0].hours).toBe(9);
    const unassigned = rows.find((r) => r.assigneeId === "__unassigned__");
    expect(unassigned.hours).toBe(2);
  });
});

describe("groupClientHours", () => {
  it("groups by client and computes percentages", () => {
    const { rows, total } = groupClientHours(records);
    expect(total).toBe(14);
    expect(rows[0].name).toBe("Platform Core");
    expect(rows[0].pct + rows[1].pct).toBeCloseTo(100, 5);
  });
});

describe("buildTimeSpentRows", () => {
  it("groups by assignee + category and sums hours", () => {
    const rows = buildTimeSpentRows(records);
    const ameliaEng = rows.find((r) => r.assignee === "Amelia Stone" && r.category === "Engineering");
    expect(ameliaEng.hours).toBe(5);
    expect(rows).toHaveLength(4);
  });
});

describe("buildAssigneeSummary", () => {
  it("returns one row per ticket", () => {
    const rows = buildAssigneeSummary(records);
    expect(rows).toHaveLength(4);
    expect(rows[0].key).toBeDefined();
    expect(rows[0].project).toBeDefined();
  });
});

describe("getFacets", () => {
  it("produces labelled facets for filters", () => {
    const f = getFacets(records);
    expect(f.months.map((m) => m.value)).toEqual(["2026-07", "2026-08"]);
    expect(f.projects.find((p) => p.value === "PLAT").label).toBe("Platform Core");
    expect(f.assignees.find((a) => a.value === "__unassigned__").label).toBe("Unassigned");
    expect(f.statuses.find((s) => s.value === "To Do").count).toBe(2);
  });

  it("builds month facets from worklog started dates", () => {
    const multi = [
      { ...records[0], worklogs: [
        { timeSpentSec: 3600, started: "2026-08-01T00:00:00Z" },
        { timeSpentSec: 7200, started: "2026-09-01T00:00:00Z" },
      ] },
    ];
    const f = getFacets(multi);
    expect(f.months.map((m) => m.value)).toEqual(["2026-08", "2026-09"]);
    expect(f.months.find((m) => m.value === "2026-09").count).toBe(1);
  });
});

describe("monthLabel", () => {
  it("formats YYYY-MM as 'Mon YYYY'", () => {
    expect(monthLabel("2026-08")).toBe("Aug 2026");
  });
});

describe("reconcile", () => {
  it("validates ticket and hour reconciliation invariants", () => {
    const rep = reconcile(records);
    expect(rep.statusReconciles).toBe(true);
    expect(rep.statusDiff).toBe(0);
    expect(rep.totalTickets).toBe(4);
    expect(rep.totalHours).toBe(14);
    expect(rep.agentHours).toBe(14);
    expect(rep.clientHours).toBe(14);
    expect(rep.hoursReconcile).toBe(true);
    expect(rep.truncated).toBe(false);
  });

  it("flags unclassified statuses and truncated worklogs", () => {
    const recs = records.map((r) => ({ ...r, worklogs: r.worklogs.map((w) => ({ ...w })) }));
    recs[0].status = "Strange Custom Status";
    recs[1].worklogs = [];
    recs[1].worklogCount = 3;
    const rep = reconcile(recs);
    expect(rep.statusReconciles).toBe(false);
    expect(rep.unclassified).toContain("Strange Custom Status");
    expect(rep.truncated).toBe(true);
    expect(rep.missingWorklogs).toBe(3);
  });

  it("scopes reconciliation to the selected period", () => {
    const aug = applyFilters(records, { month: "2026-08" });
    const rep = reconcile(aug);
    expect(rep.totalTickets).toBe(3);
    expect(rep.totalHours).toBe(11);
    expect(rep.hoursReconcile).toBe(true);
    expect(rep.statusReconciles).toBe(true);
  });
});

describe("buildAssigneeProfile", () => {
  it("returns only that assignee's tickets with month-scoped hours", () => {
    const { tickets, kpis } = buildAssigneeProfile(records, "u-amelia", "2026-08");
    expect(tickets.map((t) => t.key).sort()).toEqual(["PLAT-1", "PLAT-2"]);
    expect(tickets[0].key).toBe("PLAT-1"); // sorted by hours desc
    expect(tickets[0].hours).toBe(5);
    expect(tickets[1].hours).toBe(4);
    expect(kpis.tickets).toBe(2);
    expect(kpis.totalHours).toBe(9);
    expect(kpis.projects).toBe(1);
    expect(kpis.worklogs).toBe(2);
    expect(kpis.buckets.toDo).toBe(2);
  });

  it("matches the Overview chart numbers for the same assignee and month", () => {
    const filtered = applyFilters(records, { month: "2026-08", assignee: "u-amelia" });
    const chartRow = groupAgentHours(filtered).find((r) => r.assigneeId === "u-amelia");
    const { kpis } = buildAssigneeProfile(records, "u-amelia", "2026-08");
    expect(kpis.totalHours).toBe(chartRow.hours);
    expect(kpis.tickets).toBe(chartRow.tickets);
  });

  it("excludes tickets without worklogs in the selected month", () => {
    expect(buildAssigneeProfile(records, "u-brian", "2026-08").tickets).toHaveLength(0);
    expect(buildAssigneeProfile(records, "u-brian", "2026-07").tickets).toHaveLength(1);
  });

  it("reports last worklog and last issue update per ticket", () => {
    const withUpdated = records.map((r) => ({ ...r, updatedAt: "2026-08-20T09:00:00.000Z" }));
    const { tickets, kpis } = buildAssigneeProfile(withUpdated, "u-amelia", "2026-08");
    expect(tickets[0].updatedAt).toBe("2026-08-20T09:00:00.000Z");
    expect(tickets[0].lastWorklogAt).toBe("2026-08-10T10:00:00Z");
    expect(kpis.lastActivity).toBe("2026-08-20T09:00:00.000Z");
  });

  it("scopes worklogs to the month and sorts them newest first", () => {
    const rec = [
      {
        ...records[0],
        worklogs: [
          { timeSpentSec: 3600, started: "2026-08-05T10:00:00Z", author: "Amelia Stone" },
          { timeSpentSec: 7200, started: "2026-09-01T10:00:00Z", author: "Amelia Stone" },
          { timeSpentSec: 1800, started: "2026-08-15T10:00:00Z", author: "Amelia Stone" },
        ],
      },
    ];
    const { tickets, kpis } = buildAssigneeProfile(rec, "u-amelia", "2026-08");
    expect(tickets[0].worklogs.map((w) => w.started)).toEqual([
      "2026-08-15T10:00:00Z",
      "2026-08-05T10:00:00Z",
    ]);
    expect(tickets[0].worklogCountInMonth).toBe(2);
    expect(tickets[0].hours).toBe(1.5); // (3600 + 1800) / 3600 — Sep excluded
    expect(kpis.worklogs).toBe(2);
  });

  it("supports the unassigned sentinel", () => {
    const { tickets, kpis } = buildAssigneeProfile(records, "__unassigned__", "");
    expect(tickets).toHaveLength(1);
    expect(tickets[0].key).toBe("PLAT-3");
    expect(kpis.totalHours).toBe(2);
  });

  it("returns zeroed KPIs for an unknown assignee", () => {
    const { tickets, kpis } = buildAssigneeProfile(records, "nobody", "2026-08");
    expect(tickets).toHaveLength(0);
    expect(kpis).toMatchObject({
      tickets: 0,
      totalHours: 0,
      projects: 0,
      worklogs: 0,
      lastActivity: null,
    });
  });
});

describe("scopedWorklogs", () => {
  it("returns all dated worklogs newest first when no month is given", () => {
    const logs = scopedWorklogs(
      { worklogs: [{ started: "2026-08-05T10:00:00Z" }, { started: "2026-07-05T10:00:00Z" }] },
      ""
    );
    expect(logs.map((w) => w.started)).toEqual([
      "2026-08-05T10:00:00Z",
      "2026-07-05T10:00:00Z",
    ]);
  });

  it("drops undated worklogs", () => {
    expect(scopedWorklogs({ worklogs: [{ timeSpentSec: 60 }, { started: null }] }, "")).toEqual([]);
  });
});

describe("KPI_BUCKETS", () => {
  it("exposes the nine required buckets", () => {
    expect(KPI_BUCKETS.map((b) => b.key)).toEqual([
      "toDo",
      "newProspect",
      "inProgress",
      "onHold",
      "inReview",
      "awaitingClient",
      "qaAssigned",
      "completed",
      "cancelled",
    ]);
  });
});