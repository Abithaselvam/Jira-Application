import { describe, it, expect } from "vitest";
import {
  ASSESSMENT_FIELDS,
  COMPETENCIES,
  averageRating,
  buildAssigneeSpans,
  buildIndividualSummary,
  buildTeamSummary,
  classifyReportGroup,
  currentIsoWeekKey,
  currentMonthKey,
  hasAssessment,
  isCompletedStatus,
  isoWeekKey,
  isoWeekRange,
  listIsoWeeks,
  listMonths,
  monthKey,
  monthRange,
  normalizeAssessment,
  overallRatingValue,
  parseDateKey,
  reportPeriodParams,
  resolveReportPeriod,
  shortWeekLabel,
  summarizeRecords,
  weekLabel,
} from "@/lib/performanceReports.calc";

const HOUR = 3600;

function ticket(overrides = {}) {
  return {
    key: "ABC-1",
    summary: "Sample work",
    type: "Task",
    category: "Project",
    status: "To Do",
    statusCategory: "new",
    assignee: "Jane Doe",
    assigneeId: "u1",
    assigneeSpans: [],
    statusHistory: [],
    project: "Alpha",
    projectKey: "ABC",
    created: null,
    updated: null,
    dueDate: null,
    resolutionDate: null,
    originalEstimateSec: 0,
    labels: [],
    components: [],
    worklogs: [],
    ...overrides,
  };
}

const WEEK = "2026-W48";
const START = new Date("2026-11-23T00:00:00.000Z");
const END = new Date("2026-11-30T00:00:00.000Z");
const NOW = new Date("2026-11-27T12:00:00.000Z");

const U1_TICKETS = [
  ticket({
    key: "ABC-1",
    summary: "Deliver onboarding flow",
    created: "2026-11-23T09:00:00.000Z",
    updated: "2026-11-25T12:00:00.000Z",
    dueDate: "2026-11-25T00:00:00.000Z",
    resolutionDate: "2026-11-25T10:00:00.000Z",
    status: "Done",
    statusCategory: "done",
    originalEstimateSec: 4 * HOUR,
    worklogs: [
      { timeSpentSec: 4 * HOUR, started: "2026-11-24T10:00:00.000Z" },
      { timeSpentSec: 2 * HOUR, started: "2026-11-20T10:00:00.000Z" },
    ],
  }),
  ticket({
    key: "ABC-2",
    summary: "Investigate customer escalation",
    type: "Bug",
    category: "Service / Support",
    created: "2026-11-02T09:00:00.000Z",
    dueDate: "2026-11-24T00:00:00.000Z",
    resolutionDate: "2026-11-26T09:00:00.000Z",
    status: "Done",
    statusCategory: "done",
    originalEstimateSec: 2 * HOUR,
    worklogs: [{ timeSpentSec: 3 * HOUR, started: "2026-11-25T10:00:00.000Z" }],
  }),
  ticket({
    key: "ABC-3",
    summary: "Prepare internal runbook",
    category: "Internal",
    created: "2026-11-24T09:00:00.000Z",
    dueDate: "2026-11-10T00:00:00.000Z",
    status: "In Progress",
    statusCategory: "indeterminate",
  }),
  ticket({
    key: "ABC-4",
    summary: "Old ticket outside the week",
    created: "2026-11-20T09:00:00.000Z",
    worklogs: [{ timeSpentSec: HOUR, started: "2026-11-20T10:00:00.000Z" }],
  }),
  ticket({
    key: "XYZ-5",
    summary: "Spike on scheduling API",
    category: "Research / Analysis / Estimation",
    project: "Omega",
    projectKey: "XYZ",
    created: "2026-11-25T08:00:00.000Z",
    status: "In Progress",
    statusCategory: "indeterminate",
    worklogs: [{ timeSpentSec: HOUR, started: "2026-11-26T10:00:00.000Z" }],
  }),
];

const U2_TICKET = ticket({
  key: "ABC-9",
  summary: "Support handover",
  category: "Service / Support",
  assignee: "John Smith",
  assigneeId: "u2",
  created: "2026-11-24T09:00:00.000Z",
  dueDate: "2026-11-27T00:00:00.000Z",
  resolutionDate: "2026-11-27T09:00:00.000Z",
  status: "Done",
  statusCategory: "done",
  originalEstimateSec: 2 * HOUR,
  worklogs: [{ timeSpentSec: 2 * HOUR, started: "2026-11-26T10:00:00.000Z" }],
});

const RECORDS = [...U1_TICKETS, U2_TICKET];

describe("ISO week and month helpers", () => {
  it("computes ISO week keys in UTC", () => {
    expect(isoWeekKey("2026-01-05T00:00:00.000Z")).toBe("2026-W02");
    expect(isoWeekKey("2026-11-23T00:00:00.000Z")).toBe(WEEK);
    expect(currentIsoWeekKey(new Date("2026-11-23T12:00:00.000Z"))).toBe(WEEK);
  });

  it("returns the Monday-to-Monday range for a week", () => {
    const range = isoWeekRange(WEEK);
    expect(range.start.toISOString()).toBe(START.toISOString());
    expect(range.end.toISOString()).toBe(END.toISOString());
    expect(isoWeekRange("not-a-week")).toBeNull();
  });

  it("formats week labels and lists weeks newest first", () => {
    expect(weekLabel(WEEK)).toContain("23 Nov");
    expect(weekLabel(WEEK)).toContain(WEEK);
    expect(shortWeekLabel(WEEK)).toContain("23 Nov");
    expect(shortWeekLabel(WEEK)).not.toContain("2026");

    const weeks = listIsoWeeks(3, new Date("2026-11-23T12:00:00.000Z"));
    expect(weeks.map((row) => row.value)).toEqual(["2026-W48", "2026-W47", "2026-W46"]);
  });

  it("handles month keys and ranges", () => {
    expect(monthKey("2026-11-23T00:00:00.000Z")).toBe("2026-11");
    expect(currentMonthKey(new Date("2026-11-23T12:00:00.000Z"))).toBe("2026-11");
    expect(monthRange("2026-11").start.toISOString()).toBe("2026-11-01T00:00:00.000Z");
    expect(monthRange("2026-11").end.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(monthRange("2026-13")).toBeNull();
    expect(listMonths(2, new Date("2026-01-15T00:00:00.000Z")).map((m) => m.value)).toEqual([
      "2026-01",
      "2025-12",
    ]);
  });
});

describe("classifyReportGroup", () => {
  it("maps raw Jira categories to the five report buckets", () => {
    expect(classifyReportGroup({ category: "Project" })).toBe("project");
    expect(classifyReportGroup({ category: "Service / Support" })).toBe("service");
    expect(classifyReportGroup({ category: "Research / Analysis / Estimation" })).toBe("learning");
    expect(classifyReportGroup({ category: "CI / CD" })).toBe("other");
    expect(classifyReportGroup({ category: "Meetings" })).toBe("meetings");
  });

  it("detects meetings and learning from labels or summaries", () => {
    expect(classifyReportGroup({ category: "Internal", summary: "Weekly standup" })).toBe("meetings");
    expect(classifyReportGroup({ category: "Internal", labels: ["training"] })).toBe("learning");
    expect(classifyReportGroup({ category: "Project", summary: "Daily sync" })).toBe("project");
  });
});

describe("summarizeRecords", () => {
  // summarizeRecords expects records already scoped to the period; ABC-4 is
  // deliberately outside the week and only used to prove the scoping helpers.
  const inWeek = U1_TICKETS.filter((row) => row.key !== "ABC-4");
  const summary = summarizeRecords(inWeek, { start: START, end: END, now: NOW });
  const metrics = summary.metrics;

  it("counts assignment, completion and worklog activity for the period", () => {
    expect(metrics.activeTickets).toBe(4);
    expect(metrics.assigned).toBe(4);
    expect(metrics.newAssigned).toBe(0);
    expect(metrics.completed).toBe(2);
    expect(metrics.workedTickets).toBe(3);
    expect(metrics.worklogCount).toBe(3);
    expect(metrics.effortHours).toBe(8);
    expect(metrics.projects).toBe(2);
  });

  it("scores on-time, delayed and overdue delivery", () => {
    expect(metrics.onTime).toBe(1);
    expect(metrics.delayed).toBe(1);
    expect(metrics.completedWithDue).toBe(2);
    expect(metrics.deliveryRate).toBe(50);
    expect(metrics.avgDelayDays).toBe(2);
    expect(metrics.overdue).toBe(1);
    expect(metrics.inProgress).toBe(1);
    expect(metrics.noDueDate).toBe(0);
  });

  it("separates period effort from lifetime effort and compares estimates", () => {
    expect(metrics.estimateHours).toBe(6);
    expect(metrics.completedEstimateHours).toBe(6);
    expect(metrics.completedActualHours).toBe(9);
    expect(metrics.estimateVarianceHours).toBe(3);
    expect(metrics.estimateVariancePct).toBe(50);

    const first = summary.tickets.find((row) => row.key === "ABC-1");
    expect(first.periodActualHours).toBe(4);
    expect(first.totalActualHours).toBe(6);
    expect(first.delivery).toBe("on_time");
  });

  it("groups raw categories, report buckets and issue types", () => {
    expect(summary.rawCategories.map((row) => row.label)).toEqual([
      "Project",
      "Service / Support",
      "Research / Analysis / Estimation",
      "Internal",
    ]);
    const project = summary.groups.find((row) => row.key === "project");
    expect(project).toMatchObject({ tickets: 1, hours: 4 });
    const service = summary.groups.find((row) => row.key === "service");
    expect(service).toMatchObject({ tickets: 1, hours: 3 });
    const learning = summary.groups.find((row) => row.key === "learning");
    expect(learning.hours).toBe(1);
    expect(summary.issueTypes.find((row) => row.label === "Bug").tickets).toBe(1);
  });

  it("sorts the worst delivery signals first", () => {
    const keys = summary.tickets.map((row) => row.key);
    expect(keys.slice(0, 2)).toEqual(["ABC-2", "ABC-3"]);
  });
});

describe("buildIndividualSummary", () => {
  it("scopes to one assignee and one week", () => {
    const summary = buildIndividualSummary(RECORDS, "u1", WEEK, { now: NOW });
    expect(summary.assigneeId).toBe("u1");
    expect(summary.week.key).toBe(WEEK);
    expect(summary.metrics.completed).toBe(2);
    expect(summary.metrics.effortHours).toBe(8);
    expect(summary.tickets.some((row) => row.key === "ABC-9")).toBe(false);
  });

  it("rejects an invalid week key", () => {
    expect(() => buildIndividualSummary(RECORDS, "u1", "week 48", { now: NOW })).toThrow();
  });
});

describe("assignment history", () => {
  it("builds ownership spans from assignee changelog events", () => {
    const spans = buildAssigneeSpans(
      {
        created: "2026-11-01T09:00:00.000Z",
        assignee: { accountId: "u3", displayName: "Sam" },
      },
      [
        {
          at: "2026-11-10T09:00:00.000Z",
          fromAccountId: "u2",
          fromName: "John",
          toAccountId: "u1",
          toName: "Jane",
        },
        {
          at: "2026-11-24T09:00:00.000Z",
          fromAccountId: "u1",
          fromName: "Jane",
          toAccountId: "u3",
          toName: "Sam",
        },
      ]
    );

    expect(
      spans.map((span) => [
        span.accountId,
        span.from.toISOString(),
        span.to ? span.to.toISOString() : null,
      ])
    ).toEqual([
      ["u2", "2026-11-01T09:00:00.000Z", "2026-11-10T09:00:00.000Z"],
      ["u1", "2026-11-10T09:00:00.000Z", "2026-11-24T09:00:00.000Z"],
      ["u3", "2026-11-24T09:00:00.000Z", null],
    ]);
  });

  it("counts a ticket assigned during the period even when it was created earlier", () => {
    const assignedThisWeek = ticket({
      key: "OLD-1",
      summary: "Legacy ticket assigned this week",
      created: "2026-10-01T09:00:00.000Z",
      assigneeSpans: [
        {
          accountId: "u2",
          displayName: "John Smith",
          from: "2026-10-01T09:00:00.000Z",
          to: "2026-11-24T09:00:00.000Z",
        },
        {
          accountId: "u1",
          displayName: "Jane Doe",
          from: "2026-11-24T09:00:00.000Z",
          to: null,
        },
      ],
      assignee: "Jane Doe",
      assigneeId: "u1",
    });

    const summary = buildIndividualSummary([assignedThisWeek], "u1", WEEK, { now: NOW });
    expect(summary.metrics.assigned).toBe(1);
    expect(summary.metrics.newAssigned).toBe(1);
    expect(summary.metrics.completed).toBe(0);
  });

  it("attributes period effort to the ticket owner, including time logged by others", () => {
    const shared = ticket({
      key: "ABC-10",
      status: "Done",
      statusCategory: "done",
      created: "2026-11-23T09:00:00.000Z",
      resolutionDate: "2026-11-26T09:00:00.000Z",
      worklogs: [
        { timeSpentSec: 2 * HOUR, started: "2026-11-24T10:00:00.000Z", authorAccountId: "u1" },
        { timeSpentSec: 3 * HOUR, started: "2026-11-25T10:00:00.000Z", authorAccountId: "u2" },
      ],
    });

    const summary = buildIndividualSummary([shared], "u1", WEEK, { now: NOW });
    expect(summary.metrics.effortHours).toBe(5);
    expect(summary.metrics.worklogCount).toBe(2);
    expect(summary.tickets[0].totalActualHours).toBe(5);
  });

  it("moves a reassigned ticket and its effort to the new owner", () => {
    const handedOver = ticket({
      key: "ABC-11",
      status: "Done",
      statusCategory: "done",
      created: "2026-11-23T09:00:00.000Z",
      resolutionDate: "2026-11-26T09:00:00.000Z",
      assignee: "John Smith",
      assigneeId: "u2",
      worklogs: [
        { timeSpentSec: 2 * HOUR, started: "2026-11-24T10:00:00.000Z", authorAccountId: "u1" },
      ],
      assigneeSpans: [
        {
          accountId: "u1",
          displayName: "Jane Doe",
          from: "2026-11-23T09:00:00.000Z",
          to: "2026-11-24T09:00:00.000Z",
        },
        {
          accountId: "u2",
          displayName: "John Smith",
          from: "2026-11-24T09:00:00.000Z",
          to: null,
        },
      ],
    });

    const previousOwner = buildIndividualSummary([handedOver], "u1", WEEK, { now: NOW });
    expect(previousOwner.tickets).toHaveLength(0);
    expect(previousOwner.metrics.completed).toBe(0);
    expect(previousOwner.metrics.effortHours).toBe(0);

    const currentOwner = buildIndividualSummary([handedOver], "u2", WEEK, { now: NOW });
    expect(currentOwner.tickets).toHaveLength(1);
    expect(currentOwner.metrics.assigned).toBe(1);
    expect(currentOwner.metrics.completed).toBe(1);
    expect(currentOwner.metrics.effortHours).toBe(2);
  });

  it("keeps a past week with the owner at the end of that week", () => {
    const reassignedLater = ticket({
      key: "ABC-12",
      created: "2026-11-23T09:00:00.000Z",
      assignee: "John Smith",
      assigneeId: "u2",
      assigneeSpans: [
        {
          accountId: "u1",
          displayName: "Jane Doe",
          from: "2026-11-23T09:00:00.000Z",
          to: "2026-12-01T09:00:00.000Z",
        },
        {
          accountId: "u2",
          displayName: "John Smith",
          from: "2026-12-01T09:00:00.000Z",
          to: null,
        },
      ],
    });

    const later = new Date("2026-12-05T12:00:00.000Z");
    const previousOwner = buildIndividualSummary([reassignedLater], "u1", WEEK, { now: later });
    expect(previousOwner.tickets.map((row) => row.key)).toEqual(["ABC-12"]);
    expect(previousOwner.metrics.assigned).toBe(1);

    const currentOwner = buildIndividualSummary([reassignedLater], "u2", WEEK, { now: later });
    expect(currentOwner.tickets).toHaveLength(0);
  });

  it("leaves estimate variance empty when no completed ticket was estimated", () => {
    const unestimated = ticket({
      key: "ABC-12",
      status: "Done",
      statusCategory: "done",
      created: "2026-11-23T09:00:00.000Z",
      resolutionDate: "2026-11-26T09:00:00.000Z",
      originalEstimateSec: 0,
      worklogs: [{ timeSpentSec: 3 * HOUR, started: "2026-11-25T10:00:00.000Z" }],
    });

    const summary = summarizeRecords([unestimated], { start: START, end: END, now: NOW });
    expect(summary.metrics.estimateVarianceHours).toBeNull();
    expect(summary.metrics.estimateVariancePct).toBeNull();
    expect(summary.metrics.unestimatedCompleted).toBe(1);
  });
});

describe("buildTeamSummary", () => {
  const team = buildTeamSummary(RECORDS, "2026-11", {
    now: NOW,
    users: [{ accountId: "u2", displayName: "John Smith", emailAddress: "john@example.com" }],
  });

  it("aggregates team totals and per-member rows", () => {
    expect(team.month.key).toBe("2026-11");
    expect(team.totals.members).toBe(2);
    expect(team.totals.completed).toBe(3);
    expect(team.totals.effortHours).toBe(13);
    expect(team.totals.overdue).toBe(1);

    expect(team.members).toHaveLength(2);
    expect(team.members[0].assigneeId).toBe("u1");
    expect(team.members[0].assignee).toBe("Jane Doe");
    expect(team.members[0].effortHours).toBe(11);
    expect(team.members[0].topGroup.key).toBe("project");

    const john = team.members.find((row) => row.assigneeId === "u2");
    expect(john.assignee).toBe("John Smith");
    expect(john.emailAddress).toBe("john@example.com");
    expect(john.completed).toBe(1);
  });

  it("breaks the month into intersecting ISO weeks", () => {
    expect(team.weekly.length).toBeGreaterThan(0);
    expect(team.weekly.reduce((sum, row) => sum + row.completed, 0)).toBe(3);
    const week48 = team.weekly.find((row) => row.key === WEEK);
    expect(week48).toBeDefined();
    expect(week48.completed).toBe(3);
  });

  it("rejects an invalid month key", () => {
    expect(() => buildTeamSummary(RECORDS, "2026-99", { now: NOW })).toThrow();
  });
});

describe("report period resolution", () => {
  it("resolves week, month and custom periods", () => {
    const week = resolveReportPeriod({ week: WEEK });
    expect(week.type).toBe("week");
    expect(week.key).toBe(WEEK);
    expect(week.start).toBe(START.toISOString());
    expect(week.end).toBe(END.toISOString());

    const month = resolveReportPeriod({ month: "2026-11" });
    expect(month.type).toBe("month");
    expect(month.key).toBe("2026-11");
    expect(month.start).toBe("2026-11-01T00:00:00.000Z");
    expect(month.end).toBe("2026-12-01T00:00:00.000Z");

    const custom = resolveReportPeriod({ start: "2026-11-10", end: "2026-11-20" });
    expect(custom.type).toBe("custom");
    expect(custom.key).toBe("2026-11-10_2026-11-20");
    expect(custom.start).toBe("2026-11-10T00:00:00.000Z");
    expect(custom.end).toBe("2026-11-21T00:00:00.000Z");
  });

  it("defaults to the current week and rejects invalid periods", () => {
    expect(resolveReportPeriod({}).key).toBe(currentIsoWeekKey());
    expect(resolveReportPeriod({ week: "nope" })).toBeNull();
    expect(resolveReportPeriod({ month: "2026-13" })).toBeNull();
    expect(resolveReportPeriod({ start: "2026-11-20", end: "2026-11-10" })).toBeNull();
    expect(resolveReportPeriod({ start: "2026-11-10" })).toBeNull();
    expect(parseDateKey("2026-02-30")).toBeNull();
  });

  it("derives request params from client and API period shapes", () => {
    expect(reportPeriodParams({ mode: "week", week: WEEK })).toEqual({ week: WEEK });
    expect(reportPeriodParams({ mode: "month", month: "2026-11" })).toEqual({ month: "2026-11" });
    expect(
      reportPeriodParams({ mode: "custom", start: "2026-11-10", end: "2026-11-20" })
    ).toEqual({ start: "2026-11-10", end: "2026-11-20" });
    expect(
      reportPeriodParams({ type: "month", key: "2026-11" })
    ).toEqual({ month: "2026-11" });
  });
});

describe("completed status mapping", () => {
  const base = { start: START, end: END, now: NOW };

  it("recognises completed, done, closed and resolved status names", () => {
    for (const status of ["Completed", "Complete", "Done", "Closed", "Resolved"]) {
      expect(isCompletedStatus(status)).toBe(true);
    }
    expect(isCompletedStatus("In Review")).toBe(false);
    expect(isCompletedStatus("In Progress")).toBe(false);
    expect(isCompletedStatus("To Do")).toBe(false);
    expect(isCompletedStatus("")).toBe(false);
  });

  it("counts completed statuses as completed even without a resolution date", () => {
    for (const status of ["Completed", "Done", "Closed"]) {
      const record = ticket({
        key: `S-${status}`,
        status,
        statusCategory: "indeterminate",
        resolutionDate: null,
        updated: "2026-11-25T10:00:00.000Z",
        dueDate: "2026-11-24T00:00:00.000Z",
      });
      const summary = summarizeRecords([record], base);
      expect(summary.metrics.completed).toBe(1);
      expect(summary.tickets[0].completed).toBe(true);
      expect(summary.tickets[0].completionDate).toBe("2026-11-25T10:00:00.000Z");
    }
  });

  it("keeps In Review tickets open and scores them against the due date", () => {
    const record = ticket({
      key: "S-REVIEW",
      status: "In Review",
      statusCategory: "indeterminate",
      resolutionDate: null,
      updated: "2026-11-25T10:00:00.000Z",
      dueDate: "2026-11-24T00:00:00.000Z",
    });
    const summary = summarizeRecords([record], base);
    expect(summary.metrics.completed).toBe(0);
    expect(summary.tickets[0].completed).toBe(false);
    expect(summary.tickets[0].delivery).toBe("overdue");
  });

  it("uses the changelog completion transition when resolution date is missing", () => {
    const record = ticket({
      key: "S-HISTORY",
      status: "Completed",
      statusCategory: "indeterminate",
      resolutionDate: null,
      updated: "2026-11-26T10:00:00.000Z",
      statusHistory: [
        { at: "2026-11-24T10:00:00.000Z", fromString: "In Progress", toString: "Completed" },
      ],
    });
    const summary = summarizeRecords([record], base);
    expect(summary.metrics.completed).toBe(1);
    expect(summary.tickets[0].completionDate).toBe("2026-11-24T10:00:00.000Z");
  });

  it("keeps in-progress statuses open", () => {
    const record = ticket({
      key: "S-PROG",
      status: "In Progress",
      statusCategory: "indeterminate",
      updated: "2026-11-25T10:00:00.000Z",
    });
    const summary = summarizeRecords([record], base);
    expect(summary.metrics.completed).toBe(0);
    expect(summary.tickets[0].completed).toBe(false);
  });
});

describe("assessment normalization", () => {
  it("exposes the exact seven competencies and four narrative fields", () => {
    expect(COMPETENCIES).toHaveLength(7);
    expect(ASSESSMENT_FIELDS.map((field) => field.key)).toEqual([
      "strengths",
      "improvements",
      "blockers",
      "actions",
    ]);
  });

  it("trims text, clamps ratings and computes an average", () => {
    const normalized = normalizeAssessment({
      reviewerName: "  Manager  ",
      ratings: {
        roleKnowledge: { rating: 4, comments: " Solid " },
        quality: { rating: 9 },
        planning: { rating: 2 },
      },
      strengths: "  Shipped on time  ",
      overallRating: 5,
    });

    expect(normalized.reviewerName).toBe("Manager");
    expect(normalized.ratings.roleKnowledge).toEqual({ rating: 4, comments: "Solid" });
    expect(normalized.ratings.quality.rating).toBeNull();
    expect(normalized.strengths).toBe("Shipped on time");
    expect(normalized.overallRating).toBe(5);
    expect(averageRating(normalized)).toBe(3);
    expect(hasAssessment(normalized)).toBe(true);
  });

  it("treats an empty assessment as pending", () => {
    expect(hasAssessment(normalizeAssessment({}))).toBe(false);
    expect(averageRating(null)).toBeNull();
  });

  it("derives an overall rating when competencies are rated but no overall was chosen", () => {
    const normalized = normalizeAssessment({
      ratings: {
        roleKnowledge: { rating: 5 },
        quality: { rating: 4 },
        planning: { rating: 3 },
      },
    });
    expect(normalized.overallRating).toBe(4);
    expect(overallRatingValue(normalized)).toBe(4);

    const explicit = normalizeAssessment({
      ratings: { roleKnowledge: { rating: 5 }, quality: { rating: 4 } },
      overallRating: 2,
    });
    expect(explicit.overallRating).toBe(2);
  });
});
