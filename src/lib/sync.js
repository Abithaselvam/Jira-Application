import { getCollection, isMongoConfigured, COLLECTIONS } from "./db.js";
import {
  isJiraConfigured,
  fetchProjectList,
  fetchUserList,
  streamIssues,
  buildFullJql,
  buildIncrementalJql,
  mapJiraIssue,
  mapJiraProject,
  mapJiraUser,
  fetchFullWorklogs,
  fetchFullChangelog,
  changelogIsTruncated,
  verifyAuth,
  JIRA_CONFIG,
} from "./jira.js";

let running = false;

export function isSyncRunning() {
  return running;
}

export async function getSyncState(syncType = "all") {
  if (!isMongoConfigured()) return null;
  const col = await getCollection(COLLECTIONS.syncState);
  return col.findOne({ syncType });
}

export async function recordSync(syncType, { status, counts = {}, error = null }) {
  if (!isMongoConfigured()) return;
  const col = await getCollection(COLLECTIONS.syncState);
  await col.updateOne(
    { syncType },
    {
      $set: {
        status,
        counts,
        error,
        lastRunAt: new Date(),
      },
    },
    { upsert: true }
  );
}

async function syncProjects() {
  const projects = await fetchProjectList();
  const mapped = projects.map(mapJiraProject);
  const col = await getCollection(COLLECTIONS.projects);
  const ops = mapped.map((p) => ({
    updateOne: {
      filter: { key: p.key },
      update: { $set: p },
      upsert: true,
    },
  }));
  if (ops.length) await col.bulkWrite(ops, { ordered: false });
  return mapped.length;
}

async function syncUsers() {
  const users = await fetchUserList();
  const mapped = users.map(mapJiraUser);
  const col = await getCollection(COLLECTIONS.users);
  const ops = mapped.map((u) => ({
    updateOne: {
      filter: { accountId: u.accountId },
      update: { $set: u },
      upsert: true,
    },
  }));
  if (ops.length) await col.bulkWrite(ops, { ordered: false });
  return mapped.length;
}

async function syncIssues({ incremental = false, since: sinceOverride = null } = {}) {
  const col = await getCollection(COLLECTIONS.issues);
  const projectKeys = await getProjectKeys();

  let jql;
  let since = null;
  if (incremental) {
    // Prefer the explicit watermark captured before this run started; fall back
    // to the newest issue updated by the previous run, then its run time. Never
    // read lastRunAt written by this run's own "running" state, which would make
    // the query look for updates after "now" and fetch nothing.
    let watermark = sinceOverride;
    if (!watermark) {
      const state = await getSyncState("issues");
      watermark = state?.counts?.lastUpdated || state?.lastRunAt || null;
    }
    if (watermark) {
      since = watermark;
      jql = buildIncrementalJql(since, projectKeys);
    } else {
      jql = buildFullJql(projectKeys);
    }
  } else {
    jql = buildFullJql(projectKeys);
  }

  let fetched = 0;
  let upserted = 0;
  let total = 0;
  let maxUpdated = since;

  for await (const { issues } of streamIssues({ jql })) {
    if (issues.length === 0) break;
    const mapped = [];
    for (const raw of issues) {
      const histories = changelogIsTruncated(raw)
        ? await fetchFullChangelog(raw.key)
        : undefined;
      const issue = mapJiraIssue(raw, { changelogHistories: histories });
      if (issue.worklogCount > (issue.worklogs || []).length) {
        issue.worklogs = await fetchFullWorklogs(issue.key);
        issue.worklogCount = issue.worklogs.length;
      }
      mapped.push(issue);
    }
    const ops = mapped.map((issue) => ({
      updateOne: {
        filter: { key: issue.key },
        update: { $set: issue },
        upsert: true,
      },
    }));
    await col.bulkWrite(ops, { ordered: false });
    fetched += issues.length;
    upserted += ops.length;

    for (const issue of mapped) {
      if (issue.updated && (!maxUpdated || issue.updated > maxUpdated)) {
        maxUpdated = issue.updated;
      }
    }
  }

  total = fetched;
  return {
    fetched,
    total,
    lastUpdated: maxUpdated,
    // Incremental runs only refresh changed issues; a completed full sync is
    // the signal that every existing issue has assignment spans.
    assignmentHistory: !incremental,
  };
}

async function getProjectKeys() {
  const col = await getCollection(COLLECTIONS.projects);
  const docs = await col.find({}, { projection: { key: 1 } }).limit(500).toArray();
  return docs.map((d) => d.key);
}

export async function runSync({ incremental = false, types = ["projects", "users", "issues"] } = {}) {
  if (running) {
    return { status: "already_running", message: "A sync is already in progress." };
  }
  if (!isMongoConfigured()) {
    throw new Error("MONGODB_URI is not configured. Add it to your .env file.");
  }
  if (!isJiraConfigured()) {
    throw new Error(
      "Jira is not configured. Set JIRA_SITE, JIRA_EMAIL and JIRA_API_TOKEN in your .env file."
    );
  }

  running = true;
  const counts = {};
  const started = new Date();

  try {
    // Fail fast on invalid credentials. Jira's search endpoints answer HTTP 200
    // with empty payloads for bad tokens, so an explicit /myself probe is the
    // only way to tell "no data" apart from "not authenticated".
    await verifyAuth();

    if (types.includes("projects")) {
      await recordSync("projects", { status: "running" });
      counts.projects = await syncProjects();
      await recordSync("projects", { status: "completed", counts: { count: counts.projects } });
    }
    if (types.includes("users")) {
      await recordSync("users", { status: "running" });
      try {
        counts.users = await syncUsers();
        await recordSync("users", { status: "completed", counts: { count: counts.users } });
      } catch (error) {
        counts.users = 0;
        await recordSync("users", { status: "error", error: error.message, counts: { count: 0 } });
        console.error("[jira-sync] users sync failed; continuing with issues", error.message);
      }
    }
    if (types.includes("issues")) {
      // Capture the previous watermark before marking this run "running", since
      // recordSync stamps lastRunAt and would otherwise overwrite it.
      const previousIssues = await getSyncState("issues");
      const since = previousIssues?.counts?.lastUpdated || previousIssues?.lastRunAt || null;
      await recordSync("issues", { status: "running" });
      const result = await syncIssues({ incremental, since });
      counts.issues = result.fetched;
      counts.total = result.total;
      counts.incremental = Boolean(incremental);
      // A full sync that returns nothing while issues already exist in the
      // database means Jira answered with an empty result (bad credentials,
      // changed permissions, wrong site). Report it as an error rather than a
      // silent "completed" so the dashboard never goes stale unnoticed.
      if (!incremental && result.fetched === 0) {
        const existing = await getCollection(COLLECTIONS.issues).countDocuments();
        if (existing > 0) {
          const message = `Full sync fetched 0 issues but ${existing} already exist — Jira returned an empty result (check JIRA_API_TOKEN / JIRA_EMAIL / JIRA_SITE).`;
          await recordSync("issues", {
            status: "error",
            error: message,
            counts: { count: 0, total: 0, incremental: false, lastUpdated: null },
          });
          throw new Error(message);
        }
      }
      await recordSync("issues", {
        status: "completed",
        counts: {
          count: result.fetched,
          total: result.total,
          incremental: Boolean(incremental),
          lastUpdated: result.lastUpdated || null,
          assignmentHistory:
            Boolean(result.assignmentHistory) ||
            Boolean(previousIssues?.counts?.assignmentHistory),
        },
      });
    }
    return {
      status: "completed",
      started,
      finished: new Date(),
      counts,
      incremental: Boolean(incremental),
    };
  } catch (error) {
    await recordSync("all", { status: "error", error: error.message });
    throw error;
  } finally {
    running = false;
  }
}