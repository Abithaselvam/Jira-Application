import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  mapJiraIssue,
  mapJiraProject,
  mapJiraUser,
  parseJiraDate,
  buildFullJql,
  buildIncrementalJql,
  isJiraConfigured,
} from "@/lib/jira";

describe("mapJiraIssue", () => {
  const rawIssue = {
    id: "10001",
    key: "ABC-123",
    fields: {
      summary: "Build the dashboard",
      status: { name: "In Progress", statusCategory: { key: "indeterminate" } },
      assignee: {
        accountId: "u-1",
        displayName: "Jane Doe",
        avatarUrls: { "48x48": "https://example.com/jane.png" },
        active: true,
      },
      reporter: { accountId: "u-2", displayName: "John Smith", avatarUrls: {} },
      priority: { name: "High" },
      issuetype: { name: "Story", iconUrl: "https://example.com/story.png" },
      created: "2024-01-01T10:00:00.000+0000",
      updated: "2024-01-05T10:00:00.000+0000",
      resolutiondate: null,
      timetracking: {
        timeSpentSeconds: 14400,
        originalEstimateSeconds: 28800,
        remainingEstimateSeconds: 14400,
      },
      labels: ["ui", "backend"],
      components: [{ name: "Web" }],
      project: { id: "100", key: "ABC", name: "Alpha" },
      worklog: {
        total: 2,
        worklogs: [
          {
            id: "wl-1",
            author: { accountId: "u-1", displayName: "Jane Doe" },
            comment: "Did some work",
            timeSpentSeconds: 7200,
            started: "2024-01-02T09:00:00.000+0000",
            created: "2024-01-02T09:00:00.000+0000",
          },
        ],
      },
    },
  };

  it("maps core fields correctly", () => {
    const issue = mapJiraIssue(rawIssue);
    expect(issue.key).toBe("ABC-123");
    expect(issue.id).toBe("10001");
    expect(issue.summary).toBe("Build the dashboard");
    expect(issue.status).toBe("In Progress");
    expect(issue.statusCategory).toBe("indeterminate");
    expect(issue.priority).toBe("High");
    expect(issue.type).toBe("Story");
    expect(issue.typeIconUrl).toBe("https://example.com/story.png");
    expect(issue.projectKey).toBe("ABC");
    expect(issue.projectName).toBe("Alpha");
  });

  it("maps assignee, labels and components", () => {
    const issue = mapJiraIssue(rawIssue);
    expect(issue.assignee).toMatchObject({
      accountId: "u-1",
      displayName: "Jane Doe",
      avatarUrl: "https://example.com/jane.png",
    });
    expect(issue.labels).toEqual(["ui", "backend"]);
    expect(issue.components).toEqual(["Web"]);
  });

  it("maps timetracking and worklog", () => {
    const issue = mapJiraIssue(rawIssue);
    expect(issue.timeSpentSec).toBe(14400);
    expect(issue.originalEstimateSec).toBe(28800);
    expect(issue.remainingEstimateSec).toBe(14400);
    expect(issue.worklogCount).toBe(2);
    expect(issue.worklogs).toHaveLength(1);
    expect(issue.worklogs[0]).toMatchObject({
      author: "Jane Doe",
      timeSpentSec: 7200,
    });
  });

  it("maps the Jira category custom field", () => {
    const issue = mapJiraIssue({
      ...rawIssue,
      fields: { ...rawIssue.fields, customfield_10235: { value: "Internal" } },
    });
    expect(issue.category).toBe("Internal");
  });

  it("returns null category when the field is blank", () => {
    const issue = mapJiraIssue({
      ...rawIssue,
      fields: { ...rawIssue.fields, customfield_10235: null },
    });
    expect(issue.category).toBeNull();
  });

  it("reads the category field id from JIRA_CATEGORY_FIELD", () => {
    const original = process.env.JIRA_CATEGORY_FIELD;
    process.env.JIRA_CATEGORY_FIELD = "customfield_99999";
    try {
      const issue = mapJiraIssue({
        ...rawIssue,
        fields: { ...rawIssue.fields, customfield_99999: { value: "Project" } },
      });
      expect(issue.category).toBe("Project");
    } finally {
      if (original === undefined) delete process.env.JIRA_CATEGORY_FIELD;
      else process.env.JIRA_CATEGORY_FIELD = original;
    }
  });

  it("parses dates into Date instances", () => {
    const issue = mapJiraIssue(rawIssue);
    expect(issue.created).toBeInstanceOf(Date);
    expect(issue.updated).toBeInstanceOf(Date);
    expect(issue.resolutionDate).toBeNull();
  });

  it("handles missing assignee", () => {
    const unassigned = mapJiraIssue({ ...rawIssue, fields: { ...rawIssue.fields, assignee: null } });
    expect(unassigned.assignee).toBeNull();
  });

  it("handles empty issue payloads", () => {
    const empty = mapJiraIssue({ id: "1", key: "X-1", fields: {} });
    expect(empty.summary).toBe("");
    expect(empty.status).toBe("Unknown");
    expect(empty.type).toBe("Unknown");
    expect(empty.assignee).toBeNull();
    expect(empty.timeSpentSec).toBe(0);
    expect(empty.worklogs).toEqual([]);
    expect(empty.category).toBeNull();
    expect(empty.assigneeSpans).toEqual([]);
    expect(empty.statusHistory).toEqual([]);
  });

  it("maps assignee changelog entries into ownership spans", () => {
    const issue = mapJiraIssue({
      ...rawIssue,
      changelog: {
        total: 1,
        histories: [
          {
            created: "2024-01-03T10:00:00.000+0000",
            items: [
              {
                field: "assignee",
                fieldId: "assignee",
                from: "u-2",
                fromString: "John Smith",
                to: "u-1",
                toString: "Jane Doe",
              },
              {
                field: "status",
                fieldId: "status",
                from: "1",
                fromString: "To Do",
                to: "2",
                toString: "Completed",
              },
            ],
          },
        ],
      },
    });

    expect(
      issue.assigneeSpans.map((span) => [
        span.accountId,
        span.from.toISOString(),
        span.to?.toISOString() || null,
      ])
    ).toEqual([
      ["u-2", "2024-01-01T10:00:00.000Z", "2024-01-03T10:00:00.000Z"],
      ["u-1", "2024-01-03T10:00:00.000Z", null],
    ]);
    expect(issue.statusHistory).toHaveLength(1);
    expect(issue.statusHistory[0]).toMatchObject({
      fromString: "To Do",
      toString: "Completed",
    });
  });
});

describe("mapJiraProject", () => {
  it("maps project data", () => {
    const project = mapJiraProject({
      id: "100",
      key: "ABC",
      name: "Alpha",
      projectTypeKey: "software",
      style: "next-gen",
      avatarUrls: { "48x48": "https://example.com/avatar.png" },
      description: "A test project",
      lead: { accountId: "u-1", displayName: "Jane Doe", avatarUrls: {} },
    });
    expect(project.key).toBe("ABC");
    expect(project.name).toBe("Alpha");
    expect(project.avatarUrl).toBe("https://example.com/avatar.png");
    expect(project.lead.displayName).toBe("Jane Doe");
    expect(project.syncedAt).toBeInstanceOf(Date);
  });

  it("handles missing lead", () => {
    const project = mapJiraProject({ id: "1", key: "X", name: "X" });
    expect(project.lead).toBeNull();
  });
});

describe("mapJiraUser", () => {
  it("maps user data", () => {
    const user = mapJiraUser({
      accountId: "u-1",
      accountType: "atlassian",
      displayName: "Jane Doe",
      emailAddress: "jane@example.com",
      active: true,
      avatarUrls: { "48x48": "https://example.com/jane.png" },
      timeZone: "Europe/London",
    });
    expect(user.accountId).toBe("u-1");
    expect(user.emailAddress).toBe("jane@example.com");
    expect(user.active).toBe(true);
    expect(user.avatarUrl).toBe("https://example.com/jane.png");
    expect(user.timeZone).toBe("Europe/London");
    expect(user.syncedAt).toBeInstanceOf(Date);
  });
});

describe("parseJiraDate", () => {
  it("parses Jira timestamps", () => {
    const date = parseJiraDate("2024-01-01T10:00:00.000+0000");
    expect(date).toBeInstanceOf(Date);
  });

  it("parses epoch seconds used by some Jira pagination payloads", () => {
    expect(parseJiraDate(1492070429).toISOString()).toBe("2017-04-13T08:00:29.000Z");
  });

  it("returns null for missing or invalid values", () => {
    expect(parseJiraDate(null)).toBeNull();
    expect(parseJiraDate("garbage")).toBeNull();
  });
});

describe("JQL builders", () => {
  it("builds a full sync JQL", () => {
    expect(buildFullJql(["ABC", "XYZ"])).toContain('project in ("ABC","XYZ")');
    expect(buildFullJql(["ABC", "XYZ"])).toContain("ORDER BY updated DESC");
  });

  it("builds a bounded full JQL without projects", () => {
    const jql = buildFullJql([]);
    expect(jql).toContain('created >= "2000-01-01"');
    expect(jql).toContain("ORDER BY updated DESC");
  });

  it("builds an incremental sync JQL with a timestamp", () => {
    const since = new Date("2024-01-01T10:00:00Z");
    const jql = buildIncrementalJql(since, ["ABC"]);
    expect(jql).toContain('updated >= "2024-01-01 10:00:00 +0000"');
    expect(jql).toContain('project in ("ABC")');
    expect(jql).toContain(" AND ");
  });
});

describe("isJiraConfigured", () => {
  const original = { site: process.env.JIRA_SITE, email: process.env.JIRA_EMAIL, token: process.env.JIRA_API_TOKEN };

  beforeEach(() => {
    process.env.JIRA_SITE = "test.atlassian.net";
    process.env.JIRA_EMAIL = "test@example.com";
    process.env.JIRA_API_TOKEN = "token";
  });

  afterEach(() => {
    process.env.JIRA_SITE = original.site;
    process.env.JIRA_EMAIL = original.email;
    process.env.JIRA_API_TOKEN = original.token;
  });

  it("returns true when all vars are set", () => {
    expect(isJiraConfigured()).toBe(true);
  });

  it("returns false when any var is missing", () => {
    process.env.JIRA_API_TOKEN = "";
    expect(isJiraConfigured()).toBe(false);
  });
});