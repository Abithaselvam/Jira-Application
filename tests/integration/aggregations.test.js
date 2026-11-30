import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient } from "mongodb";

let mongod;
let client;
let db;

let agg;

// YYYY-MM in UTC — matches how the aggregations format months ($dateToString).
function monthKeyUtc(date) {
  return date.toISOString().slice(0, 7);
}

const PROJECTS = [
  { key: "ABC", name: "Alpha", projectTypeKey: "software", avatarUrl: null, syncedAt: new Date() },
  { key: "XYZ", name: "Omega", projectTypeKey: "software", avatarUrl: null, syncedAt: new Date() },
];

const USERS = [
  { accountId: "u1", displayName: "Jane Doe", emailAddress: "jane@example.com", active: true, syncedAt: new Date() },
  { accountId: "u2", displayName: "John Smith", emailAddress: "john@example.com", active: true, syncedAt: new Date() },
];

function makeIssue(overrides = {}) {
  const now = new Date();
  const timeSpentSec = overrides.timeSpentSec ?? 7200;
  return {
    id: overrides.id ?? "10000",
    key: "ABC-1",
    projectKey: "ABC",
    projectName: "Alpha",
    summary: "Sample issue",
    type: "Story",
    typeIconUrl: null,
    status: "In Progress",
    statusCategory: "indeterminate",
    priority: "High",
    assignee: { accountId: "u1", displayName: "Jane Doe", avatarUrl: null, active: true },
    reporter: null,
    created: new Date(now.getTime() - 10 * 86400000),
    updated: new Date(now.getTime() - 1 * 86400000),
    resolutionDate: null,
    labels: [],
    components: [],
    category: "Project",
    timeSpentSec,
    originalEstimateSec: 14400,
    remainingEstimateSec: 7200,
    worklogCount: 1,
    worklogs: [
      { timeSpentSec, started: new Date(now.getTime() - 5 * 86400000) },
    ],
    ...overrides,
  };
}

const ISSUES = [
  makeIssue(),
  makeIssue({
    key: "ABC-2",
    summary: "Fix a bug",
    type: "Bug",
    status: "Done",
    statusCategory: "done",
    priority: "Highest",
    assignee: { accountId: "u2", displayName: "John Smith", avatarUrl: null, active: true },
    resolutionDate: new Date(Date.now() - 2 * 86400000),
    timeSpentSec: 3600,
  }),
  makeIssue({
    key: "ABC-3",
    summary: "Unassigned task",
    status: "To Do",
    statusCategory: "new",
    priority: null,
    assignee: null,
    timeSpentSec: 0,
  }),
  makeIssue({
    key: "XYZ-1",
    projectKey: "XYZ",
    projectName: "Omega",
    summary: "Design work",
    type: "Task",
    status: "In Progress",
    statusCategory: "indeterminate",
    priority: "Medium",
    assignee: { accountId: "u1", displayName: "Jane Doe", avatarUrl: null, active: true },
    timeSpentSec: 10800,
  }),
  makeIssue({
    key: "XYZ-2",
    projectKey: "XYZ",
    projectName: "Omega",
    summary: "Completed design",
    status: "Done",
    statusCategory: "done",
    priority: "Low",
    assignee: { accountId: "u2", displayName: "John Smith", avatarUrl: null, active: true },
    resolutionDate: new Date(Date.now() - 5 * 86400000),
    timeSpentSec: 1800,
  }),
];

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  process.env.MONGODB_URI = uri;
  process.env.MONGODB_DB = "test-dashboard";

  client = new MongoClient(uri);
  await client.connect();
  db = client.db("test-dashboard");
  await db.collection("projects").insertMany(PROJECTS);
  await db.collection("users").insertMany(USERS);
  await db.collection("issues").insertMany(ISSUES);

  agg = await import("@/lib/aggregations");
});

afterAll(async () => {
  await client.close();
  await mongod.stop();
  delete process.env.MONGODB_URI;
  delete process.env.MONGODB_DB;
});

describe("getOverviewStats", () => {
  it("computes KPI totals", async () => {
    const stats = await agg.getOverviewStats();
    expect(stats.kpis.projects).toBe(2);
    expect(stats.kpis.users).toBe(2);
    expect(stats.kpis.tickets).toBe(5);
    expect(stats.kpis.done).toBe(2);
    expect(stats.kpis.inProgress).toBe(2);
    expect(stats.kpis.open).toBe(3);
    expect(stats.kpis.unassigned).toBe(1);
    expect(stats.kpis.totalTimeSpentSec).toBe(7200 + 3600 + 10800 + 1800);
    expect(stats.kpis.completionRate).toBe(40);
  });

  it("computes an average resolution time", async () => {
    const stats = await agg.getOverviewStats();
    expect(stats.kpis.avgResolutionDays).not.toBeNull();
    expect(stats.kpis.avgResolutionDays).toBeGreaterThan(0);
  });

  it("returns status and priority distributions", async () => {
    const stats = await agg.getOverviewStats();
    const statuses = stats.statusCategoryDistribution;
    expect(statuses.find((s) => s.name === "done").count).toBe(2);
    expect(statuses.find((s) => s.name === "indeterminate").count).toBe(2);
    expect(statuses.find((s) => s.name === "new").count).toBe(1);

    const priorities = stats.priorityDistribution;
    expect(priorities.find((p) => p.name === "Highest").count).toBe(1);
  });

  it("returns a 30-day time series with correct totals", async () => {
    const stats = await agg.getOverviewStats();
    expect(stats.timeSeries).toHaveLength(30);
    const totalCreated = stats.timeSeries.reduce((s, d) => s + d.created, 0);
    expect(totalCreated).toBe(5);
  });

  it("ranks top projects and assignees", async () => {
    const stats = await agg.getOverviewStats();
    expect(stats.topProjects[0].key).toBe("ABC");
    expect(stats.topProjects[0].total).toBe(3);
    expect(stats.topAssignees[0].displayName).toBe("Jane Doe");
    expect(stats.topAssignees[0].open).toBe(2);
  });
});

describe("getProjectsList", () => {
  it("returns per-project aggregates", async () => {
    const result = await agg.getProjectsList();
    expect(result.projects).toHaveLength(2);
    const abc = result.projects.find((p) => p.key === "ABC");
    expect(abc.total).toBe(3);
    expect(abc.done).toBe(1);
    expect(abc.open).toBe(2);
    expect(abc.timeSpentSec).toBe(7200 + 3600);
  });

  it("computes completion rates", async () => {
    const result = await agg.getProjectsList();
    const xyz = result.projects.find((p) => p.key === "XYZ");
    expect(xyz.completionRate).toBe(50);
  });
});

describe("getProjectDetail", () => {
  it("returns null for unknown projects", async () => {
    expect(await agg.getProjectDetail("NOPE")).toBeNull();
  });

  it("returns project KPIs and distributions", async () => {
    const detail = await agg.getProjectDetail("ABC");
    expect(detail.project.key).toBe("ABC");
    expect(detail.kpis.total).toBe(3);
    expect(detail.kpis.done).toBe(1);
    expect(detail.kpis.open).toBe(2);
    expect(detail.statusDistribution).toHaveLength(3);
    expect(detail.statusDistribution.find((s) => s.name === "In Progress").count).toBe(1);
    expect(detail.statusDistribution.find((s) => s.name === "Done").count).toBe(1);
    expect(detail.statusDistribution.find((s) => s.name === "To Do").count).toBe(1);
    expect(detail.assigneeDistribution).toHaveLength(3);
    const jane = detail.assigneeDistribution.find((a) => a.accountId === "u1");
    expect(jane.open).toBe(1);
    const unassigned = detail.assigneeDistribution.find((a) => a.accountId === null);
    expect(unassigned.total).toBe(1);
  });
});

describe("getTickets", () => {
  it("paginates and respects filters", async () => {
    const result = await agg.getTickets({ page: 1, pageSize: 2 });
    expect(result.items).toHaveLength(2);
    expect(result.pagination.total).toBe(5);
    expect(result.pagination.totalPages).toBe(3);
  });

  it("filters by status", async () => {
    const result = await agg.getTickets({ status: "Done" });
    expect(result.items.every((i) => i.status === "Done")).toBe(true);
    expect(result.pagination.total).toBe(2);
  });

  it("filters by project", async () => {
    const result = await agg.getTickets({ project: "XYZ" });
    expect(result.items).toHaveLength(2);
  });

  it("filters by assignee accountId", async () => {
    const result = await agg.getTickets({ assignee: "u2" });
    expect(result.items).toHaveLength(2);
    expect(result.items.every((i) => i.assignee.accountId === "u2")).toBe(true);
  });

  it("filters unassigned tickets", async () => {
    const result = await agg.getTickets({ assignee: "__unassigned__" });
    expect(result.items).toHaveLength(1);
    expect(result.items[0].key).toBe("ABC-3");
  });

  it("searches by summary and key", async () => {
    const bySummary = await agg.getTickets({ search: "bug" });
    expect(bySummary.items[0].key).toBe("ABC-2");

    const byKey = await agg.getTickets({ search: "XYZ-1" });
    expect(byKey.items[0].key).toBe("XYZ-1");
  });

  it("sorts by time spent ascending", async () => {
    const result = await agg.getTickets({ sortBy: "timeSpentSec", sortDir: "asc", pageSize: 10 });
    const times = result.items.map((i) => i.timeSpentSec);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
  });

  it("filters by category case-insensitively", async () => {
    const all = await agg.getTickets({ category: "project", pageSize: 50 });
    expect(all.pagination.total).toBe(5);

    const abc = await agg.getTickets({ category: "Project", project: "ABC", pageSize: 50 });
    expect(abc.pagination.total).toBe(3);

    const none = await agg.getTickets({ category: "Internal" });
    expect(none.pagination.total).toBe(0);
  });
});

describe("getTicketFacets", () => {
  it("returns facet options with counts", async () => {
    const facets = await agg.getTicketFacets();
    expect(facets.statuses).toHaveLength(3);
    expect(facets.priorities.find((p) => p.name === "High").count).toBe(1);
    expect(facets.projects.find((p) => p.key === "ABC").count).toBe(3);
    const unassigned = facets.assignees.find((a) => a.accountId === null);
    expect(unassigned.count).toBe(1);
    expect(facets.categories.find((c) => c.name === "Project").count).toBe(5);
  });

  it("scopes facet counts to the selected month", async () => {
    const original = await db.collection("issues").find({}).toArray();
    await db.collection("issues").deleteMany({});
    await db.collection("issues").insertMany([
      makeIssue({ id: "9801", key: "ABC-M1", status: "In Progress", statusCategory: "indeterminate", category: "Project", created: new Date("2026-08-05T00:00:00Z"), worklogs: [{ timeSpentSec: 3600, started: new Date("2026-08-06T00:00:00Z") }] }),
      makeIssue({ id: "9802", key: "ABC-M2", status: "Done", statusCategory: "done", category: "Project", created: new Date("2026-07-05T00:00:00Z"), worklogs: [{ timeSpentSec: 1800, started: new Date("2026-08-07T00:00:00Z") }] }),
      makeIssue({ id: "9803", key: "ABC-M3", status: "Done", statusCategory: "done", category: "Project", created: new Date("2026-07-05T00:00:00Z"), worklogs: [{ timeSpentSec: 900, started: new Date("2026-07-07T00:00:00Z") }] }),
    ]);
    try {
      const aug = await agg.getTicketFacets({ month: "2026-08" });
      // Only Aug cohort tickets (M1 created Aug + M2 worked Aug) count.
      expect(aug.statuses.find((s) => s.name === "In Progress").count).toBe(1);
      expect(aug.statuses.find((s) => s.name === "Done").count).toBe(1);
      expect(aug.projects.find((p) => p.key === "ABC").count).toBe(2);

      const all = await agg.getTicketFacets();
      expect(all.projects.find((p) => p.key === "ABC").count).toBe(3);
    } finally {
      await db.collection("issues").deleteMany({});
      await db.collection("issues").insertMany(original);
    }
  });
});

describe("getUsersList", () => {
  it("computes workload per user", async () => {
    const result = await agg.getUsersList();
    expect(result.users).toHaveLength(2);
    const jane = result.users.find((u) => u.accountId === "u1");
    expect(jane.total).toBe(2);
    expect(jane.open).toBe(2);
    expect(jane.done).toBe(0);
    expect(jane.timeSpentSec).toBe(7200 + 10800);

    const john = result.users.find((u) => u.accountId === "u2");
    expect(john.done).toBe(2);
  });

  it("aggregates unassigned work separately", async () => {
    const result = await agg.getUsersList();
    expect(result.unassigned.total).toBe(1);
  });
});

describe("projects month scoping", () => {
  async function snapshotIssues() {
    return db.collection("issues").find({}).toArray();
  }

  async function restoreIssues(original) {
    await db.collection("issues").deleteMany({});
    await db.collection("issues").insertMany(original);
  }

  it("scopes the projects list to tickets created OR worked in the month (category Project only)", async () => {
    const original = await snapshotIssues();
    await db.collection("issues").deleteMany({});
    await db.collection("issues").insertMany([
      makeIssue({ id: "9001", key: "ABC-M1", created: new Date("2026-08-05T00:00:00Z"), worklogs: [{ timeSpentSec: 3600, started: new Date("2026-08-06T00:00:00Z") }] }),
      makeIssue({ id: "9002", key: "ABC-M2", created: new Date("2026-07-05T00:00:00Z"), worklogs: [{ timeSpentSec: 1800, started: new Date("2026-08-07T00:00:00Z") }] }),
      makeIssue({ id: "9003", key: "ABC-M3", created: new Date("2026-07-05T00:00:00Z"), worklogs: [{ timeSpentSec: 900, started: new Date("2026-07-07T00:00:00Z") }] }),
      makeIssue({ id: "9004", key: "INT-M1", projectKey: "INT", projectName: "Internal", category: "Internal", created: new Date("2026-08-05T00:00:00Z"), worklogs: [{ timeSpentSec: 7200, started: new Date("2026-08-06T00:00:00Z") }] }),
    ]);
    try {
      const list = await agg.getProjectsList({ month: "2026-08" });
      const abc = list.projects.find((p) => p.key === "ABC");
      expect(abc.total).toBe(2); // created Aug + worked Aug (M2 carried over)
      expect(abc.timeSpentSec).toBe(3600 + 1800); // only Aug worklogs
      expect(list.counts.total).toBe(2); // INT-M1 excluded (not Project category)
      expect(list.months.find((m) => m.value === "2026-08").count).toBe(1);
      expect(list.months.find((m) => m.value === "2026-07").count).toBe(1);
    } finally {
      await restoreIssues(original);
    }
  });

  it("scopes getTickets to tickets created OR worked in the month", async () => {
    const original = await snapshotIssues();
    await db.collection("issues").deleteMany({});
    await db.collection("issues").insertMany([
      makeIssue({ id: "9901", key: "ABC-M1", created: new Date("2026-08-05T00:00:00Z"), worklogs: [{ timeSpentSec: 3600, started: new Date("2026-08-06T00:00:00Z") }] }),
      makeIssue({ id: "9902", key: "ABC-M2", created: new Date("2026-07-05T00:00:00Z"), worklogs: [{ timeSpentSec: 1800, started: new Date("2026-08-07T00:00:00Z") }] }),
      makeIssue({ id: "9903", key: "ABC-M3", created: new Date("2026-07-05T00:00:00Z"), worklogs: [{ timeSpentSec: 900, started: new Date("2026-07-07T00:00:00Z") }] }),
    ]);
    try {
      const aug = await agg.getTickets({ month: "2026-08", pageSize: 50 });
      // M1 created Aug + M2 worked Aug => only those two are in the Aug cohort.
      expect(aug.pagination.total).toBe(2);
      const keys = aug.items.map((i) => i.key).sort();
      expect(keys).toEqual(["ABC-M1", "ABC-M2"]);

      const july = await agg.getTickets({ month: "2026-07", pageSize: 50 });
      // M2 (created Jul, worked Aug) + M3 (created & worked Jul) => both in the
      // July cohort via their created date.
      expect(july.pagination.total).toBe(2);
      expect(july.items.map((i) => i.key).sort()).toEqual(["ABC-M2", "ABC-M3"]);

      const all = await agg.getTickets({ pageSize: 50 });
      expect(all.pagination.total).toBe(3);
    } finally {
      await restoreIssues(original);
    }
  });

  it("counts distinct projects per month in the month dropdown, not tickets", async () => {
    const original = await snapshotIssues();
    await db.collection("issues").deleteMany({});
    await db.collection("issues").insertMany([
      makeIssue({ id: "9701", key: "ABC-A1", created: new Date("2026-08-05T00:00:00Z"), worklogs: [{ timeSpentSec: 3600, started: new Date("2026-08-06T00:00:00Z") }] }),
      makeIssue({ id: "9702", key: "ABC-A2", created: new Date("2026-08-05T00:00:00Z"), worklogs: [{ timeSpentSec: 1800, started: new Date("2026-08-06T00:00:00Z") }] }),
      makeIssue({ id: "9703", key: "XYZ-A1", projectKey: "XYZ", created: new Date("2026-08-07T00:00:00Z"), worklogs: [{ timeSpentSec: 900, started: new Date("2026-08-07T00:00:00Z") }] }),
    ]);
    try {
      const list = await agg.getProjectsList({ month: "2026-08" });
      // Two tickets from ABC + one from XYZ in Aug => 2 distinct projects.
      expect(list.months.find((m) => m.value === "2026-08").count).toBe(2);
    } finally {
      await restoreIssues(original);
    }
  });

  it("scopes the project detail by month (created OR worked) and by worklog hours", async () => {
    const original = await snapshotIssues();
    await db.collection("issues").deleteMany({});
    await db.collection("issues").insertMany([
      makeIssue({ id: "9001", key: "ABC-M1", created: new Date("2026-08-05T00:00:00Z"), worklogs: [{ timeSpentSec: 3600, started: new Date("2026-08-06T00:00:00Z") }] }),
      makeIssue({ id: "9002", key: "ABC-M2", created: new Date("2026-07-05T00:00:00Z"), worklogs: [{ timeSpentSec: 1800, started: new Date("2026-08-07T00:00:00Z") }] }),
      makeIssue({ id: "9003", key: "ABC-M3", created: new Date("2026-07-05T00:00:00Z"), worklogs: [{ timeSpentSec: 900, started: new Date("2026-07-07T00:00:00Z") }] }),
    ]);
    try {
      const detail = await agg.getProjectDetail("ABC", { month: "2026-08" });
      expect(detail.kpis.total).toBe(2);
      expect(detail.kpis.totalTimeSpentSec).toBe(3600 + 1800);
      expect(detail.months.find((m) => m.value === "2026-08").count).toBe(2);

      const all = await agg.getProjectDetail("ABC");
      expect(all.kpis.total).toBe(3);
      expect(all.kpis.totalTimeSpentSec).toBe(3600 + 1800 + 900);
    } finally {
      await restoreIssues(original);
    }
  });

  it("hides projects that have no logged work in the selected month from the list", async () => {
    const original = await snapshotIssues();
    await db.collection("issues").deleteMany({});
    await db.collection("issues").insertMany([
      // Created in Aug but no Aug worklog -> should be hidden when filtering Aug.
      makeIssue({ id: "9101", key: "ABC-N1", created: new Date("2026-08-05T00:00:00Z"), worklogs: [{ timeSpentSec: 3600, started: new Date("2026-07-06T00:00:00Z") }] }),
      // Logged work in Aug -> should appear.
      makeIssue({ id: "9102", key: "ABC-W1", created: new Date("2026-07-05T00:00:00Z"), worklogs: [{ timeSpentSec: 1800, started: new Date("2026-08-06T00:00:00Z") }] }),
    ]);
    try {
      const aug = await agg.getProjectsList({ month: "2026-08" });
      const abc = aug.projects.find((p) => p.key === "ABC");
      expect(abc).toBeDefined();
      expect(abc.total).toBe(2); // both tickets in the Aug cohort (created OR worked)
      expect(abc.timeSpentSec).toBe(1800); // only Aug worklogs

      const jul = await agg.getProjectsList({ month: "2026-07" });
      const abcJul = jul.projects.find((p) => p.key === "ABC");
      expect(abcJul).toBeDefined();
      expect(abcJul.timeSpentSec).toBe(3600); // only Jul worklog counts
    } finally {
      await restoreIssues(original);
    }
  });

  it("hides a project entirely when it has no Project-category ticket in the month", async () => {
    const original = await snapshotIssues();
    await db.collection("issues").deleteMany({});
    await db.collection("issues").insertMany([
      // Only created in Aug, no worklogs at all -> still in the Aug cohort via
      // its created date, so the project appears.
      makeIssue({ id: "9201", key: "ABC-Z1", created: new Date("2026-08-05T00:00:00Z"), worklogs: [] }),
      // No Aug ticket (created July, worked July) -> hidden when filtering Aug.
      makeIssue({ id: "9202", key: "ABC-Z2", created: new Date("2026-07-05T00:00:00Z"), worklogs: [{ timeSpentSec: 900, started: new Date("2026-07-07T00:00:00Z") }] }),
    ]);
    try {
      const aug = await agg.getProjectsList({ month: "2026-08" });
      const abc = aug.projects.find((p) => p.key === "ABC");
      expect(abc).toBeDefined();
      expect(abc.total).toBe(1);
      expect(abc.timeSpentSec).toBe(0);
      expect(aug.counts.total).toBe(1);
    } finally {
      await restoreIssues(original);
    }
  });

  it("treats the Project category match case-insensitively", async () => {
    const original = await snapshotIssues();
    await db.collection("issues").deleteMany({});
    await db.collection("issues").insertMany([
      makeIssue({ id: "9501", key: "ABC-LC1", category: "project", created: new Date("2026-08-05T00:00:00Z"), worklogs: [{ timeSpentSec: 3600, started: new Date("2026-08-06T00:00:00Z") }] }),
      makeIssue({ id: "9502", key: "ABC-LC2", category: "PROJECT", created: new Date("2026-08-05T00:00:00Z"), worklogs: [{ timeSpentSec: 1800, started: new Date("2026-08-06T00:00:00Z") }] }),
      makeIssue({ id: "9503", key: "ABC-LC3", category: "Internal", created: new Date("2026-08-05T00:00:00Z"), worklogs: [{ timeSpentSec: 900, started: new Date("2026-08-06T00:00:00Z") }] }),
    ]);
    try {
      const list = await agg.getProjectsList({ month: "2026-08" });
      const abc = list.projects.find((p) => p.key === "ABC");
      expect(abc.total).toBe(2);
      expect(abc.timeSpentSec).toBe(3600 + 1800);
      expect(list.counts.total).toBe(2);
      expect(list.months.find((m) => m.value === "2026-08").count).toBe(1);
    } finally {
      await restoreIssues(original);
    }
  });

  it("filters project detail by category and returns category-dependent assignee options", async () => {
    const original = await snapshotIssues();
    await db.collection("issues").deleteMany({});
    await db.collection("issues").insertMany([
      makeIssue({ id: "9301", key: "ABC-C1", category: "Project", summary: "Proj work", worklogs: [{ timeSpentSec: 3600, started: new Date("2026-08-06T00:00:00Z") }], assignee: { accountId: "u1", displayName: "Jane Doe", avatarUrl: null } }),
      makeIssue({ id: "9302", key: "ABC-C2", category: "Service / Support", summary: "Support work", worklogs: [{ timeSpentSec: 1800, started: new Date("2026-08-06T00:00:00Z") }], assignee: { accountId: "u2", displayName: "John Smith", avatarUrl: null } }),
      makeIssue({ id: "9303", key: "ABC-C3", category: "Project", summary: "More proj work", worklogs: [{ timeSpentSec: 900, started: new Date("2026-08-07T00:00:00Z") }], assignee: { accountId: "u2", displayName: "John Smith", avatarUrl: null } }),
    ]);
    try {
      const all = await agg.getProjectDetail("ABC");
      // Detail board defaults to the Project category only.
      expect(all.kpis.total).toBe(2);
      expect(all.categories.map((c) => c.value).sort()).toEqual(["Project", "Service / Support"]);
      // Assignee facet shows everyone in the Project-category set.
      expect(all.assigneeOptions.map((a) => a.label).sort()).toEqual(["Jane Doe", "John Smith"]);

      const projOnly = await agg.getProjectDetail("ABC", { categories: ["Project"] });
      expect(projOnly.kpis.total).toBe(2);
      expect(projOnly.kpis.totalTimeSpentSec).toBe(3600 + 900);
      // Assignee facet is dependent on the selected category -> both assignees
      // who worked on Project-category tickets appear.
      expect(projOnly.assigneeOptions.map((a) => a.label).sort()).toEqual(["Jane Doe", "John Smith"]);
      expect(projOnly.timeByAssignee.map((r) => r.timeSpentSec).sort((a, b) => a - b)).toEqual([900, 3600]);

      // Selecting only "Service / Support" narrows assignees to those who
      // worked on that category (John).
      const supportOnly = await agg.getProjectDetail("ABC", { categories: ["Service / Support"] });
      expect(supportOnly.kpis.total).toBe(1);
      expect(supportOnly.assigneeOptions.map((a) => a.label)).toEqual(["John Smith"]);

      const multi = await agg.getProjectDetail("ABC", { categories: ["Project", "Service / Support"] });
      expect(multi.kpis.total).toBe(3);
      expect(multi.assigneeOptions.map((a) => a.label).sort()).toEqual(["Jane Doe", "John Smith"]);
    } finally {
      await restoreIssues(original);
    }
  });

  it("scopes the project detail to the Project category by default (case-insensitive)", async () => {
    const original = await snapshotIssues();
    await db.collection("issues").deleteMany({});
    await db.collection("issues").insertMany([
      makeIssue({ id: "9601", key: "ABC-D1", category: "project", summary: "Lowercase proj", worklogs: [{ timeSpentSec: 3600, started: new Date("2026-08-06T00:00:00Z") }], assignee: { accountId: "u1", displayName: "Jane Doe", avatarUrl: null } }),
      makeIssue({ id: "9602", key: "ABC-D2", category: "Internal", summary: "Internal work", worklogs: [{ timeSpentSec: 1800, started: new Date("2026-08-06T00:00:00Z") }], assignee: { accountId: "u2", displayName: "John Smith", avatarUrl: null } }),
      makeIssue({ id: "9603", key: "ABC-D3", category: "PROJECT", summary: "Uppercase proj", worklogs: [{ timeSpentSec: 900, started: new Date("2026-08-06T00:00:00Z") }], assignee: { accountId: "u2", displayName: "John Smith", avatarUrl: null } }),
    ]);
    try {
      const defaultDetail = await agg.getProjectDetail("ABC");
      expect(defaultDetail.kpis.total).toBe(2);
      expect(defaultDetail.kpis.totalTimeSpentSec).toBe(3600 + 900);
      expect(defaultDetail.assigneeOptions.map((a) => a.label).sort()).toEqual(["Jane Doe", "John Smith"]);
      expect(defaultDetail.categories.map((c) => c.value).sort()).toEqual(["Internal", "PROJECT", "project"]);

      const internal = await agg.getProjectDetail("ABC", { categories: ["Internal"] });
      expect(internal.kpis.total).toBe(1);
      expect(internal.kpis.totalTimeSpentSec).toBe(1800);
      expect(internal.assigneeOptions.map((a) => a.label)).toEqual(["John Smith"]);
    } finally {
      await restoreIssues(original);
    }
  });

  it("filters project detail by assignees", async () => {
    const original = await snapshotIssues();
    await db.collection("issues").deleteMany({});
    await db.collection("issues").insertMany([
      makeIssue({ id: "9401", key: "ABC-A1", worklogs: [{ timeSpentSec: 3600, started: new Date("2026-08-06T00:00:00Z") }], assignee: { accountId: "u1", displayName: "Jane Doe", avatarUrl: null } }),
      makeIssue({ id: "9402", key: "ABC-A2", worklogs: [{ timeSpentSec: 1800, started: new Date("2026-08-06T00:00:00Z") }], assignee: { accountId: "u2", displayName: "John Smith", avatarUrl: null } }),
      makeIssue({ id: "9403", key: "ABC-A3", worklogs: [{ timeSpentSec: 900, started: new Date("2026-08-07T00:00:00Z") }], assignee: null }),
    ]);
    try {
      const jane = await agg.getProjectDetail("ABC", { assignees: ["u1"] });
      expect(jane.kpis.total).toBe(1);
      expect(jane.kpis.totalTimeSpentSec).toBe(3600);

      const multi = await agg.getProjectDetail("ABC", { assignees: ["u1", "__unassigned__"] });
      expect(multi.kpis.total).toBe(2);
      expect(multi.kpis.totalTimeSpentSec).toBe(3600 + 900);
      expect(multi.timeByAssignee.map((r) => r.displayName).sort()).toEqual(["Jane Doe", "Unassigned"]);
    } finally {
      await restoreIssues(original);
    }
  });
});

describe("getProjectHealth", () => {
  async function snapshotIssues() {
    return db.collection("issues").find({}).toArray();
  }

  async function restoreIssues(original) {
    await db.collection("issues").deleteMany({});
    await db.collection("issues").insertMany(original);
  }

  it("aggregates estimate vs actual per project, assignee-vs-client and hours brief", async () => {
    const result = await agg.getProjectHealth();

    // ABC: ABC-1 (2h) + ABC-2 (1h) + ABC-3 (0h) -> 10800s logged, 14400*3 estimated.
    const abc = result.estimateVsActual.find((r) => r.projectKey === "ABC");
    expect(abc.client).toBe("Alpha");
    expect(abc.tickets).toBe(3);
    expect(abc.originalEstimateSec).toBe(14400 * 3);
    expect(abc.timeSpentSec).toBe(7200 + 3600);

    const xyz = result.estimateVsActual.find((r) => r.projectKey === "XYZ");
    expect(xyz.tickets).toBe(2);
    expect(xyz.originalEstimateSec).toBe(14400 * 2);
    expect(xyz.timeSpentSec).toBe(10800 + 1800);

    expect(result.counts.tickets).toBe(5);
    expect(result.counts.originalEstimateSec).toBe(14400 * 5);
    expect(result.counts.timeSpentSec).toBe(7200 + 3600 + 10800 + 1800);

    // Assignee vs client: only non-zero hours.
    expect(result.assigneeByClient.find((r) => r.projectKey === "ABC" && r.assignee === "u1").timeSpentSec).toBe(7200);
    expect(result.assigneeByClient.find((r) => r.projectKey === "ABC" && r.assignee === "u2").timeSpentSec).toBe(3600);
    expect(result.assigneeByClient.find((r) => r.projectKey === "XYZ" && r.assignee === "u1").timeSpentSec).toBe(10800);
    // ABC-3 is unassigned with 0h -> dropped from the assignee-vs-client set.
    expect(result.assigneeByClient.find((r) => r.projectKey === "ABC" && r.assignee === null)).toBeUndefined();

    // Hours brief: only tickets with logged hours, sorted desc by hours.
    const keys = result.hoursBrief.map((r) => r.key);
    expect(keys).toEqual(["XYZ-1", "ABC-1", "ABC-2", "XYZ-2"]);
    expect(result.hoursBrief.find((r) => r.key === "ABC-1")).toMatchObject({
      client: "Alpha",
      summary: "Sample issue",
      originalEstimateSec: 14400,
      timeSpentSec: 7200,
    });

    // Month dropdown = union of each issue's created month and worklog months.
    // Computed from the fixture rather than hard-coded so the test does not
    // break when the relative fixture dates straddle a calendar-month boundary.
    const expectedMonths = new Set();
    for (const issue of ISSUES) {
      expectedMonths.add(monthKeyUtc(issue.created));
      for (const wl of issue.worklogs || []) expectedMonths.add(monthKeyUtc(wl.started));
    }
    expect(result.months.map((m) => m.value).sort()).toEqual([...expectedMonths].sort());
    expect(result.projects.map((p) => p.value).sort()).toEqual(["ABC", "XYZ"]);
    expect(result.filters).toEqual({ category: "Project", month: "", project: "" });
  });

  it("scopes to a single project when the project filter is set", async () => {
    const result = await agg.getProjectHealth({ project: "XYZ" });
    expect(result.estimateVsActual.map((r) => r.projectKey)).toEqual(["XYZ"]);
    expect(result.counts.tickets).toBe(2);
    expect(result.counts.timeSpentSec).toBe(10800 + 1800);
    // Dropdown options still list every client.
    expect(result.projects.map((p) => p.value).sort()).toEqual(["ABC", "XYZ"]);
  });

  it("scopes actual hours to the month while estimates come from the month cohort", async () => {
    const original = await snapshotIssues();
    await db.collection("issues").deleteMany({});
    await db.collection("issues").insertMany([
      makeIssue({ id: "8801", key: "ABC-M1", created: new Date("2026-08-05T00:00:00Z"), worklogs: [{ timeSpentSec: 3600, started: new Date("2026-08-06T00:00:00Z") }], assignee: { accountId: "u1", displayName: "Jane Doe", avatarUrl: null } }),
      makeIssue({ id: "8802", key: "ABC-M2", created: new Date("2026-07-05T00:00:00Z"), worklogs: [{ timeSpentSec: 1800, started: new Date("2026-08-07T00:00:00Z") }], assignee: { accountId: "u2", displayName: "John Smith", avatarUrl: null } }),
      makeIssue({ id: "8803", key: "ABC-M3", created: new Date("2026-07-05T00:00:00Z"), worklogs: [{ timeSpentSec: 900, started: new Date("2026-07-07T00:00:00Z") }], assignee: { accountId: "u1", displayName: "Jane Doe", avatarUrl: null } }),
      makeIssue({ id: "8804", key: "INT-M1", projectKey: "INT", projectName: "Internal", category: "Internal", created: new Date("2026-08-05T00:00:00Z"), worklogs: [{ timeSpentSec: 7200, started: new Date("2026-08-06T00:00:00Z") }] }),
    ]);
    try {
      const aug = await agg.getProjectHealth({ month: "2026-08" });
      // Cohort = created Aug (M1) OR worked Aug (M2). M3 and INT are excluded.
      expect(aug.counts.tickets).toBe(2);
      const abc = aug.estimateVsActual.find((r) => r.projectKey === "ABC");
      expect(abc.originalEstimateSec).toBe(14400 * 2);
      expect(abc.timeSpentSec).toBe(3600 + 1800);
      expect(aug.hoursBrief.map((r) => r.key).sort()).toEqual(["ABC-M1", "ABC-M2"]);
      expect(aug.assigneeByClient.find((r) => r.assignee === "u2").timeSpentSec).toBe(1800);

      // No month -> everything (Project category only).
      const all = await agg.getProjectHealth();
      expect(all.counts.tickets).toBe(3);
      expect(all.counts.timeSpentSec).toBe(3600 + 1800 + 900);
    } finally {
      await restoreIssues(original);
    }
  });
});

describe("getPerformanceReportRecords assignment history", () => {
  it("uses ownership at the report reference time and excludes dormant backlog", async () => {
    const now = Date.now();
    const start = new Date(now - 7 * 86400000);
    const end = new Date(now + 86400000);
    const span = (accountId, fromDaysAgo, toDaysAgo = null) => ({
      accountId,
      displayName: accountId === "u1" ? "Jane Doe" : "John Smith",
      from: new Date(now - fromDaysAgo * 86400000),
      to: toDaysAgo == null ? null : new Date(now - toDaysAgo * 86400000),
    });

    const original = await db.collection("issues").find({}).toArray();
    await db.collection("issues").deleteMany({});
    await db.collection("issues").insertMany([
      // Newly assigned to u1 during the period; no work logged.
      makeIssue({
        id: "9001",
        key: "PERF-1",
        created: new Date(now - 30 * 86400000),
        assigneeSpans: [span("u2", 30, 3), span("u1", 3)],
        worklogs: [],
        worklogCount: 0,
      }),
      // Held by u1 all along but dormant — should not appear.
      makeIssue({
        id: "9002",
        key: "PERF-2",
        created: new Date(now - 30 * 86400000),
        assigneeSpans: [span("u1", 30)],
        worklogs: [],
        worklogCount: 0,
      }),
      // Worked by u1 this period while assigned to u2.
      makeIssue({
        id: "9003",
        key: "PERF-3",
        created: new Date(now - 30 * 86400000),
        assignee: { accountId: "u2", displayName: "John Smith", avatarUrl: null, active: true },
        assigneeSpans: [span("u2", 30)],
        worklogs: [{ timeSpentSec: 3600, started: new Date(now - 86400000), authorAccountId: "u1" }],
      }),
      // Owned by u1 and worked by u2 — effort follows the end owner.
      makeIssue({
        id: "9004",
        key: "PERF-4",
        created: new Date(now - 30 * 86400000),
        assigneeSpans: [span("u1", 30)],
        worklogs: [{ timeSpentSec: 3600, started: new Date(now - 86400000), authorAccountId: "u2" }],
      }),
      // Held by u1 and resolved this period.
      makeIssue({
        id: "9005",
        key: "PERF-5",
        created: new Date(now - 30 * 86400000),
        resolutionDate: new Date(now - 86400000),
        status: "Done",
        statusCategory: "done",
        assigneeSpans: [span("u1", 30)],
        worklogs: [],
        worklogCount: 0,
      }),
    ]);

    try {
      const individual = await agg.getPerformanceReportRecords({
        start,
        end,
        assigneeId: "u1",
      });
      expect(individual.map((row) => row.key).sort()).toEqual(["PERF-1", "PERF-4", "PERF-5"]);

      const team = await agg.getPerformanceReportRecords({ start, end });
      expect(team.map((row) => row.key)).toEqual(
        expect.arrayContaining(["PERF-1", "PERF-3", "PERF-4", "PERF-5"])
      );
      expect(team.map((row) => row.key)).not.toContain("PERF-2");
    } finally {
      await db.collection("issues").deleteMany({});
      if (original.length) await db.collection("issues").insertMany(original);
    }
  });
});