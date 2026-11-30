import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient } from "mongodb";

let mongod;
let client;
let db;
let sync;

function jiraResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function makeJiraIssue(key, overrides = {}) {
  const project = key.startsWith("XYZ") ? { id: "2", key: "XYZ", name: "Omega" } : { id: "1", key: "ABC", name: "Alpha" };
  return {
    id: key.replace(/\D/g, ""),
    key,
    fields: {
      summary: `Issue ${key}`,
      status: { name: overrides.status || "To Do", statusCategory: { key: overrides.category || "new" } },
      assignee: overrides.assignee || {
        accountId: "u1",
        displayName: "Jane Doe",
        avatarUrls: { "48x48": "https://example.com/jane.png" },
        active: true,
      },
      reporter: null,
      priority: { name: "Medium" },
      issuetype: { name: "Task", iconUrl: null },
      created: overrides.created || "2024-01-01T10:00:00.000+0000",
      updated: overrides.updated || "2024-01-02T10:00:00.000+0000",
      resolutiondate: overrides.resolutiondate || null,
      timetracking: { timeSpentSeconds: overrides.timeSpentSec || 0 },
      labels: [],
      components: [],
      project,
      customfield_10235: overrides.category ? { value: overrides.category } : null,
      worklog: overrides.worklog || { total: 0, worklogs: [] },
    },
  };
}

function mockJiraApi({ issueCount = 5, category } = {}) {
  const allIssues = [];
  for (let i = 1; i <= issueCount; i++) {
    allIssues.push(makeJiraIssue(i % 2 === 0 ? `XYZ-${i}` : `ABC-${i}`, { category }));
  }

  return vi.fn(async (input) => {
    const url = new URL(String(input));
    const path = url.pathname;

    if (path.endsWith("/myself")) {
      return jiraResponse({ accountId: "u1", displayName: "Jane Doe", emailAddress: "jane@example.com" });
    }

    if (path.endsWith("/project/search")) {
      return jiraResponse({
        values: [
          { id: "1", key: "ABC", name: "Alpha", projectTypeKey: "software", avatarUrls: {}, lead: null },
          { id: "2", key: "XYZ", name: "Omega", projectTypeKey: "software", avatarUrls: {}, lead: null },
        ],
        total: 2,
      });
    }

    if (path.endsWith("/users/search")) {
      return jiraResponse([
        { accountId: "u1", accountType: "atlassian", displayName: "Jane Doe", emailAddress: "jane@example.com", active: true, avatarUrls: {} },
      ]);
    }

    if (path.endsWith("/search/jql")) {
      const maxResults = Number(url.searchParams.get("maxResults") || 100);
      const token = url.searchParams.get("nextPageToken") || "";
      const start = token ? Number(Buffer.from(token, "base64").toString()) || 0 : 0;
      const page = allIssues.slice(start, start + maxResults);
      const nextStart = start + page.length;
      const isLast = nextStart >= allIssues.length;
      return jiraResponse({
        issues: page,
        isLast,
        ...(isLast ? {} : { nextPageToken: Buffer.from(String(nextStart)).toString("base64") }),
      });
    }

    return jiraResponse({ errorMessages: ["not found"] }, 404);
  });
}

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  process.env.MONGODB_URI = uri;
  process.env.MONGODB_DB = "test-sync";
  process.env.JIRA_SITE = "test.atlassian.net";
  process.env.JIRA_EMAIL = "sync@example.com";
  process.env.JIRA_API_TOKEN = "test-token";

  client = new MongoClient(uri);
  await client.connect();
  db = client.db("test-sync");

  sync = await import("@/lib/sync");
});

afterAll(async () => {
  await client.close();
  await mongod.stop();
  delete process.env.MONGODB_URI;
  delete process.env.MONGODB_DB;
  delete process.env.JIRA_SITE;
  delete process.env.JIRA_EMAIL;
  delete process.env.JIRA_API_TOKEN;
});

describe("sync engine", () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = mockJiraApi({ issueCount: 5 });
    global.fetch = fetchMock;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete global.fetch;
  });

  it("syncs projects, users and issues from Jira into Mongo", async () => {
    const result = await sync.runSync({ incremental: false });

    expect(result.status).toBe("completed");
    expect(result.counts.projects).toBe(2);
    expect(result.counts.users).toBe(1);
    expect(result.counts.issues).toBe(5);

    const projectCount = await db.collection("projects").countDocuments();
    const userCount = await db.collection("users").countDocuments();
    const issueCount = await db.collection("issues").countDocuments();
    expect(projectCount).toBe(2);
    expect(userCount).toBe(1);
    expect(issueCount).toBe(5);
  });

  it("stores denormalized issue data", async () => {
    await sync.runSync({ incremental: false });
    const issue = await db.collection("issues").findOne({ key: "ABC-1" });
    expect(issue.summary).toBe("Issue ABC-1");
    expect(issue.projectKey).toBe("ABC");
    expect(issue.assignee.displayName).toBe("Jane Doe");
    expect(issue.statusCategory).toBe("new");
    expect(issue.updated).toBeInstanceOf(Date);
  });

  it("records sync state for incremental syncs", async () => {
    await sync.runSync({ incremental: false });
    const state = await db.collection("sync_state").findOne({ syncType: "issues" });
    expect(state.status).toBe("completed");
    expect(state.counts.count).toBe(5);
  });

  it("stores the Jira category field on issues", async () => {
    fetchMock = mockJiraApi({ issueCount: 2, category: "Internal" });
    global.fetch = fetchMock;
    await sync.runSync({ incremental: false });
    const issue = await db.collection("issues").findOne({ key: "ABC-1" });
    expect(issue.category).toBe("Internal");
  });

  it("prevents concurrent syncs", async () => {
    const first = sync.runSync({ incremental: false });
    const second = sync.runSync({ incremental: false });
    const [r1, r2] = await Promise.allSettled([first, second]);
    const statuses = [r1, r2].map((r) =>
      r.status === "fulfilled" ? r.value.status : r.reason?.message
    );
    expect(statuses).toContain("already_running");
  });

  it("is idempotent — re-running does not duplicate documents", async () => {
    await sync.runSync({ incremental: false });
    await sync.runSync({ incremental: false });
    expect(await db.collection("issues").countDocuments()).toBe(5);
  });

  it("backfills truncated worklogs when an issue has more than 20", async () => {
    const fullWorklogs = Array.from({ length: 25 }, (_, i) => ({
      id: `w${i}`,
      author: { accountId: "u1", displayName: "Jane Doe" },
      comment: null,
      timeSpentSeconds: 3600,
      started: "2024-01-01T09:00:00.000+0000",
      created: "2024-01-01T10:00:00.000+0000",
    }));
    const issue = makeJiraIssue("ABC-99", {
      worklog: { total: 25, worklogs: fullWorklogs.slice(0, 20) },
    });
    const fetchMock = vi.fn(async (input) => {
      const url = new URL(String(input));
      const path = url.pathname;
      if (path.endsWith("/myself")) {
        return jiraResponse({ accountId: "u1", displayName: "Jane Doe", emailAddress: "jane@example.com" });
      }
      if (path.endsWith("/project/search")) {
        return jiraResponse({
          values: [
            { id: "1", key: "ABC", name: "Alpha", projectTypeKey: "software", avatarUrls: {}, lead: null },
          ],
          total: 1,
        });
      }
      if (path.endsWith("/users/search")) return jiraResponse([]);
      if (path.endsWith("/search/jql")) {
        return jiraResponse({ issues: [issue], isLast: true });
      }
      if (/\/issue\/[^/]+\/worklog$/.test(path)) {
        const startAt = Number(url.searchParams.get("startAt") || 0);
        const page = fullWorklogs.slice(startAt, startAt + 100);
        return jiraResponse({ startAt, maxResults: 100, total: fullWorklogs.length, worklogs: page });
      }
      return jiraResponse({ errorMessages: ["not found"] }, 404);
    });
    global.fetch = fetchMock;

    await sync.runSync({ incremental: false });

    const stored = await db.collection("issues").findOne({ key: "ABC-99" });
    expect(stored.worklogCount).toBe(25);
    expect(stored.worklogs).toHaveLength(25);
  });

  it("throws a helpful error when Jira is not configured", async () => {
    const original = process.env.JIRA_API_TOKEN;
    process.env.JIRA_API_TOKEN = "";
    await expect(sync.runSync({ incremental: false })).rejects.toThrow(/Jira is not configured/);
    process.env.JIRA_API_TOKEN = original;
  });
});