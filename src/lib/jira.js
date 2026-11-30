import { buildAssigneeSpans } from "./performanceReports.calc.js";

export const JIRA_CONFIG = {
  get site() {
    return (process.env.JIRA_SITE || "").replace(/^https?:\/\//, "").replace(/\/+$/, "");
  },
  get email() {
    return process.env.JIRA_EMAIL || "";
  },
  get token() {
    return process.env.JIRA_API_TOKEN || "";
  },
  // Custom field that holds the ticket category (e.g. "Project", "Internal").
  // Override with JIRA_CATEGORY_FIELD if the field id differs in your instance.
  get categoryField() {
    return process.env.JIRA_CATEGORY_FIELD || "customfield_10235";
  },
};

export function isJiraConfigured() {
  return Boolean(JIRA_CONFIG.site && JIRA_CONFIG.email && JIRA_CONFIG.token);
}

function authHeader() {
  if (!isJiraConfigured()) {
    throw new Error("Jira is not configured. Set JIRA_SITE, JIRA_EMAIL and JIRA_API_TOKEN in .env");
  }
  const raw = `${JIRA_CONFIG.email}:${JIRA_CONFIG.token}`;
  return `Basic ${Buffer.from(raw).toString("base64")}`;
}

// Credential probe. Jira's search/project endpoints answer HTTP 200 with empty
// payloads when the token is invalid, so "0 results" is indistinguishable from
// "not authenticated" without a call that actually enforces auth. `/myself`
// returns 401 for bad credentials, letting the sync fail loudly instead of
// silently recording an empty (but "completed") run.
export async function verifyAuth() {
  return jiraFetch("/myself");
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const MAX_RETRIES = 5;

export async function jiraFetch(path, { params = {}, method = "GET", body } = {}) {
  const url = new URL(`https://${JIRA_CONFIG.site}/rest/api/3${path}`);
  for (const [key, value] of Object.entries(params)) {
    if (value != null && value !== "") url.searchParams.set(key, String(value));
  }

  const headers = {
    Authorization: authHeader(),
    Accept: "application/json",
    "Content-Type": "application/json",
  };

  let attempt = 0;
  for (;;) {
    attempt += 1;
    let res;
    try {
      res = await fetch(url, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
        cache: "no-store",
        signal: AbortSignal.timeout(60_000),
      });
    } catch (err) {
      if (attempt >= MAX_RETRIES) throw new Error(`Jira network error (${url.pathname}): ${err.message}`);
      await sleep(Math.min(1000 * 2 ** attempt, 30_000));
      continue;
    }

    if (res.status === 429 || res.status >= 500) {
      const retryAfter = Number(res.headers.get("retry-after") || 0) * 1000;
      if (attempt >= MAX_RETRIES) {
        throw new Error(`Jira ${res.status} on ${url.pathname} after ${MAX_RETRIES} attempts`);
      }
      await sleep(retryAfter || Math.min(1000 * 2 ** attempt, 30_000));
      continue;
    }

    if (!res.ok) {
      let detail = "";
      try {
        const parsed = await res.json();
        detail = parsed?.errorMessages?.join("; ") || parsed?.message || "";
      } catch {
        /* ignore body parse errors */
      }
      throw new Error(`Jira ${res.status} on ${url.pathname}: ${detail || res.statusText}`);
    }

    if (res.status === 204) return null;
    return res.json();
  }
}

export async function fetchProjectList() {
  const projects = [];
  let startAt = 0;
  const maxResults = 100;
  for (;;) {
    const data = await jiraFetch("/project/search", {
      params: { startAt, maxResults },
    });
    const values = data?.values || [];
    projects.push(...values);
    if (startAt + values.length >= (data?.total ?? startAt + values.length)) break;
    startAt += values.length;
  }
  return projects;
}

export async function fetchUserList() {
  const users = [];
  const seen = new Set();
  let startAt = 0;
  const maxResults = 100;
  for (;;) {
    const data = await jiraFetch("/users/search", {
      params: { startAt, maxResults, query: "." },
    });
    const values = Array.isArray(data) ? data : [];
    let added = 0;
    for (const user of values) {
      const id = user?.accountId;
      if (!id || seen.has(id)) continue;
      seen.add(id);
      users.push(user);
      added += 1;
    }
    if (values.length === 0 || values.length < maxResults || added === 0) break;
    startAt += values.length;
    if (startAt >= 10_000) break;
  }
  return users;
}

export const ISSUE_FIELDS = [
  "summary",
  "status",
  "assignee",
  "reporter",
  "priority",
  "issuetype",
  "created",
  "updated",
  "resolutiondate",
  "duedate",
  "timetracking",
  "labels",
  "components",
  "project",
  "worklog",
];

function optionValue(value) {
  if (value == null) return null;
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "object") return value.value || value.name || null;
  return null;
}

export async function* streamIssues({ jql, maxResults = 100 } = {}) {
  const fields = [...ISSUE_FIELDS, JIRA_CONFIG.categoryField].join(",");
  let nextPageToken = "";
  for (;;) {
    const data = await jiraFetch("/search/jql", {
      params: {
        jql,
        fields,
        // `changelog` gives us assignee changes in the same page request. The
        // report engine turns those events into ownership spans.
        expand: "worklog,changelog",
        maxResults,
        nextPageToken,
      },
    });
    const issues = data?.issues || [];
    yield { issues, isLast: data?.isLast ?? issues.length === 0 };
    if (data?.isLast || issues.length === 0) break;
    nextPageToken = data?.nextPageToken || "";
    if (!nextPageToken) break;
    await sleep(60);
  }
}

// Jira's /search/jql endpoint rejects unbounded JQL ("Unbounded JQL queries
// are not allowed here"). When no project keys are available we still need a
// search restriction, so fall back to a wide (but bounded) creation-date floor
// instead of a bare ORDER BY.
const FULL_JQL_FLOOR = 'created >= "2000-01-01"';

export function buildFullJql(projectKeys) {
  const order = "ORDER BY updated DESC";
  if (projectKeys && projectKeys.length) {
    return `project in (${projectKeys.map((k) => `"${k}"`).join(",")}) ${order}`;
  }
  return `${FULL_JQL_FLOOR} ${order}`;
}

export function buildIncrementalJql(since, projectKeys) {
  const iso = since instanceof Date ? since : new Date(since);
  // Emit an explicit UTC offset. Jira interprets a bare timestamp in the
  // account/site timezone, which shifts the window and can skip recent updates
  // (or re-fetch stale ones) when the site timezone is not UTC.
  const stamp = iso.toISOString().replace(/T/, " ").replace(/\.\d+Z$/, " +0000");
  const parts = [`updated >= "${stamp}"`, "ORDER BY updated DESC"];
  if (projectKeys && projectKeys.length) {
    parts.unshift(`project in (${projectKeys.map((k) => `"${k}"`).join(",")})`, "AND");
  }
  return parts.join(" ");
}

export function parseJiraDate(value) {
  if (!value) return null;
  // Some Jira pagination payloads return epoch seconds; most return ISO text.
  const date =
    typeof value === "number" && value > 0 && value < 1e12
      ? new Date(value * 1000)
      : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function adfText(node) {
  if (node == null) return "";
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(adfText).join(" ");
  if (typeof node === "object") {
    if (node.type === "text" && typeof node.text === "string") return node.text;
    const content = Array.isArray(node.content) ? node.content.map(adfText).join(" ") : "";
    return content;
  }
  return "";
}

export function mapWorklog(wl) {
  return {
    id: wl?.id,
    author: wl?.author?.displayName || "Unknown",
    authorAccountId: wl?.author?.accountId || null,
    comment: adfText(wl?.comment).slice(0, 280),
    timeSpentSec: Number(wl?.timeSpentSeconds) || 0,
    started: parseJiraDate(wl?.started),
    created: parseJiraDate(wl?.created),
  };
}

export function mapAssigneeEvents(histories) {
  const events = [];
  for (const history of Array.isArray(histories) ? histories : []) {
    const at = parseJiraDate(history?.created);
    if (!at) continue;
    for (const item of Array.isArray(history?.items) ? history.items : []) {
      if (item?.field !== "assignee" && item?.fieldId !== "assignee") continue;
      events.push({
        at,
        fromAccountId: item.from || null,
        toAccountId: item.to || null,
        fromName: item.fromString || null,
        toName: item.toString || null,
      });
    }
  }
  return events.sort((a, b) => a.at - b.at);
}

export function mapStatusEvents(histories) {
  const events = [];
  for (const history of Array.isArray(histories) ? histories : []) {
    const at = parseJiraDate(history?.created);
    if (!at) continue;
    for (const item of Array.isArray(history?.items) ? history.items : []) {
      if (item?.field !== "status" && item?.fieldId !== "status") continue;
      events.push({
        at,
        from: item.from || null,
        to: item.to || null,
        fromString: item.fromString || null,
        toString: item.toString || null,
      });
    }
  }
  return events.sort((a, b) => a.at - b.at);
}

export function changelogIsTruncated(issue) {
  const changelog = issue?.changelog;
  if (!changelog) return false;
  const total = Number(changelog.total);
  const loaded = Array.isArray(changelog.histories) ? changelog.histories.length : 0;
  return Number.isFinite(total) && total > loaded;
}

// Search results can cap changelog history. Fetch the complete changelog for
// issues that hit the cap so ownership spans are not missing their earliest
// assignment.
export async function fetchFullChangelog(issueKey) {
  const histories = [];
  let startAt = 0;
  const maxResults = 100;
  for (;;) {
    const data = await jiraFetch(`/issue/${encodeURIComponent(issueKey)}/changelog`, {
      params: { startAt, maxResults },
    });
    const values = Array.isArray(data?.values) ? data.values : [];
    histories.push(...values);
    const total = Number(data?.total);
    if (data?.isLast || values.length === 0) break;
    if (Number.isFinite(total) && startAt + values.length >= total) break;
    startAt += values.length;
  }
  return histories;
}

// Jira's /search/jql `expand=worklog` only returns up to 20 worklogs per issue,
// while fields.worklog.total holds the true count. This fetches the complete,
// paginated worklog list for an issue so aggregated hours are authoritative.
export async function fetchFullWorklogs(issueKey) {
  const worklogs = [];
  let startAt = 0;
  const maxResults = 100;
  for (;;) {
    const data = await jiraFetch(`/issue/${encodeURIComponent(issueKey)}/worklog`, {
      params: { startAt, maxResults },
    });
    const items = Array.isArray(data?.worklogs) ? data.worklogs : [];
    worklogs.push(...items.map(mapWorklog));
    if (startAt + items.length >= (data?.total ?? startAt + items.length)) break;
    if (items.length === 0) break;
    startAt += items.length;
  }
  return worklogs;
}

export function mapJiraIssue(issue, { changelogHistories } = {}) {
  const fields = issue?.fields || {};
  const assignee = fields.assignee || null;
  const reporter = fields.reporter || null;
  const project = fields.project || {};
  const timetracking = fields.timetracking || {};
  const worklogField = fields.worklog || {};
  const worklogs = Array.isArray(worklogField)
    ? worklogField
    : Array.isArray(worklogField.worklogs)
      ? worklogField.worklogs
      : [];
  const histories = changelogHistories || issue?.changelog?.histories || [];

  const mapped = {
    id: String(issue.id),
    key: issue.key,
    projectKey: project.key || null,
    projectName: project.name || null,
    summary: fields.summary || "",
    type: fields.issuetype?.name || "Unknown",
    typeIconUrl: fields.issuetype?.iconUrl || null,
    status: fields.status?.name || "Unknown",
    statusCategory: fields.status?.statusCategory?.key || "new",
    priority: fields.priority?.name || null,
    assignee: assignee
      ? {
          accountId: assignee.accountId,
          displayName: assignee.displayName || "Unassigned",
          avatarUrl: assignee.avatarUrls?.["48x48"] || null,
          active: assignee.active ?? true,
        }
      : null,
    reporter: reporter
      ? {
          accountId: reporter.accountId,
          displayName: reporter.displayName || "Unknown",
          avatarUrl: reporter.avatarUrls?.["48x48"] || null,
        }
      : null,
    created: parseJiraDate(fields.created),
    updated: parseJiraDate(fields.updated),
    resolutionDate: parseJiraDate(fields.resolutiondate),
    dueDate: parseJiraDate(fields.duedate),
    labels: Array.isArray(fields.labels) ? fields.labels : [],
    components: Array.isArray(fields.components)
      ? fields.components.map((c) => c.name).filter(Boolean)
      : [],
    timeSpentSec: Number(timetracking.timeSpentSeconds) || 0,
    originalEstimateSec: Number(timetracking.originalEstimateSeconds) || 0,
    remainingEstimateSec: Number(timetracking.remainingEstimateSeconds) || 0,
    category: optionValue(fields[JIRA_CONFIG.categoryField]),
    worklogCount: Number(worklogField.total) || worklogs.length,
    worklogs: worklogs.map(mapWorklog),
  };

  mapped.assigneeSpans = buildAssigneeSpans(mapped, mapAssigneeEvents(histories));
  mapped.statusHistory = mapStatusEvents(histories);
  return mapped;
}

export function mapJiraProject(p) {
  const lead = p.lead || null;
  return {
    id: String(p.id),
    key: p.key,
    name: p.name,
    projectTypeKey: p.projectTypeKey || "software",
    style: p.style || "classic",
    avatarUrl: p.avatarUrls?.["48x48"] || null,
    description: (p.description || "").slice(0, 400),
    lead: lead
      ? {
          accountId: lead.accountId,
          displayName: lead.displayName || "Unknown",
          avatarUrl: lead.avatarUrls?.["48x48"] || null,
        }
      : null,
    url: p.url || null,
    syncedAt: new Date(),
  };
}

export function mapJiraUser(u) {
  return {
    accountId: u.accountId,
    accountType: u.accountType || "atlassian",
    displayName: u.displayName || "Unknown",
    emailAddress: u.emailAddress || null,
    active: u.active ?? true,
    avatarUrl: u.avatarUrls?.["48x48"] || null,
    timeZone: u.timeZone || null,
    locale: u.locale || null,
    lastActive: u.lastActive ? parseJiraDate(u.lastActive) : null,
    syncedAt: new Date(),
  };
}