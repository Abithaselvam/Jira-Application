import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";

let mongod;
let dbModule;
let reports;
let db;

const WEEK = "2026-W48";
const USER = {
  accountId: "u1",
  displayName: "Jane Doe",
  emailAddress: "jane@example.com",
  active: true,
  syncedAt: new Date(),
};

const LIVE_ISSUE = {
  id: "7001",
  key: "ABC-7001",
  projectKey: "ABC",
  projectName: "Alpha",
  summary: "Completed after the assessment was saved",
  type: "Task",
  status: "Completed",
  statusCategory: "done",
  priority: "Medium",
  assignee: { accountId: "u1", displayName: "Jane Doe", avatarUrl: null, active: true },
  reporter: null,
  created: new Date("2026-11-23T09:00:00.000Z"),
  updated: new Date("2026-11-26T09:00:00.000Z"),
  resolutionDate: new Date("2026-11-25T10:00:00.000Z"),
  dueDate: new Date("2026-11-26T00:00:00.000Z"),
  labels: [],
  components: [],
  category: "Project",
  timeSpentSec: 7200,
  originalEstimateSec: 7200,
  remainingEstimateSec: 0,
  worklogCount: 1,
  worklogs: [
    {
      timeSpentSec: 7200,
      started: new Date("2026-11-24T10:00:00.000Z"),
      authorAccountId: "u1",
    },
  ],
  assigneeSpans: [
    {
      accountId: "u1",
      displayName: "Jane Doe",
      from: new Date("2026-11-23T09:00:00.000Z"),
      to: null,
    },
  ],
  statusHistory: [
    {
      at: new Date("2026-11-25T10:00:00.000Z"),
      fromString: "In Progress",
      toString: "Completed",
    },
  ],
};

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri();
  process.env.MONGODB_DB = "test-performance-reports";

  dbModule = await import("@/lib/db");
  reports = await import("@/lib/performanceReports");
  db = await dbModule.getDb();
});

afterAll(async () => {
  const client = await dbModule.getMongoClient();
  await client.close();
  await mongod.stop();
  delete process.env.MONGODB_URI;
  delete process.env.MONGODB_DB;
});

describe("getIndividualReport", () => {
  it("returns live page-1 data while keeping the saved assessment", async () => {
    await db.collection("users").insertOne(USER);
    await db.collection("issues").insertOne(LIVE_ISSUE);
    await db.collection("performance_reports").insertOne({
      type: "individual_weekly",
      assigneeId: "u1",
      assigneeName: "Jane Doe",
      periodType: "week",
      periodKey: WEEK,
      metrics: {
        assigned: 0,
        completed: 0,
        effortHours: 0,
        worklogCount: 0,
        tickets: [],
        rawCategories: [],
        groups: [],
        issueTypes: [],
      },
      assessment: {
        reviewerName: "Manager",
        ratings: {},
        strengths: "Saved assessment text",
      },
      createdAt: new Date("2026-11-27T09:00:00.000Z"),
      updatedAt: new Date("2026-11-27T09:00:00.000Z"),
    });

    const report = await reports.getIndividualReport({ assigneeId: "u1", week: WEEK });

    expect(report.isSaved).toBe(true);
    expect(report.assessment.strengths).toBe("Saved assessment text");
    expect(report.metrics.completed).toBe(1);
    expect(report.metrics.assigned).toBe(1);
    expect(report.metrics.effortHours).toBe(2);
    expect(report.tickets.map((ticket) => ticket.key)).toEqual(["ABC-7001"]);
    expect(report.tickets[0].completionDate).toBe("2026-11-25T10:00:00.000Z");
  });
});
