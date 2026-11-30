import { getCollection, COLLECTIONS, isMongoConfigured } from "./db.js";
import { getPerformanceReportRecords } from "./aggregations.js";
import { mapIssueToRecord } from "./ticketAnalytics.js";
import {
  METRICS_VERSION,
  buildIndividualSummary,
  buildTeamSummary,
  currentIsoWeekKey,
  currentMonthKey,
  isoWeekRange,
  listIsoWeeks,
  listMonths,
  monthKey,
  monthLabel,
  monthRange,
  normalizeAssessment,
  reportReferenceAt,
  resolveReportPeriod,
  weekLabel,
} from "./performanceReports.calc.js";

const INDIVIDUAL_TYPE = "individual_weekly";

function jiraBaseUrl() {
  const site = String(process.env.JIRA_SITE || "")
    .replace(/^https?:\/\//, "")
    .replace(/\/+$/, "");
  return site ? `https://${site}` : "";
}

function snapshotOf(summary) {
  return {
    metrics: { ...summary.metrics, metricsVersion: METRICS_VERSION },
    tickets: summary.tickets,
    rawCategories: summary.rawCategories,
    groups: summary.groups,
    issueTypes: summary.issueTypes,
  };
}

async function assignmentHistoryIsBackfilled() {
  const state = await getCollection(COLLECTIONS.syncState);
  const issuesState = await state.findOne({ syncType: "issues" });
  return Boolean(issuesState?.counts?.assignmentHistory);
}

async function loadUsers() {
  const users = await getCollection(COLLECTIONS.users);
  return users
    .find(
      {},
      {
        projection: {
          accountId: 1,
          displayName: 1,
          emailAddress: 1,
          avatarUrl: 1,
          active: 1,
        },
      }
    )
    .sort({ displayName: 1 })
    .toArray();
}

async function loadIssueAssignees() {
  const issues = await getCollection(COLLECTIONS.issues);
  return issues
    .aggregate([
      { $match: { "assignee.accountId": { $nin: [null, ""] } } },
      {
        $group: {
          _id: "$assignee.accountId",
          displayName: { $first: "$assignee.displayName" },
          avatarUrl: { $first: "$assignee.avatarUrl" },
        },
      },
      { $sort: { displayName: 1 } },
    ])
    .toArray();
}

async function getAssigneeDirectory() {
  const [userRows, issueRows] = await Promise.all([loadUsers(), loadIssueAssignees()]);

  const map = new Map();
  for (const row of issueRows) {
    if (!row?._id) continue;
    map.set(row._id, {
      value: row._id,
      label: row.displayName || "Unknown",
      emailAddress: null,
      avatarUrl: row.avatarUrl || null,
      active: null,
    });
  }
  for (const user of userRows) {
    if (!user?.accountId) continue;
    const existing = map.get(user.accountId) || {};
    map.set(user.accountId, {
      value: user.accountId,
      label: user.displayName || existing.label || "Unknown",
      emailAddress: user.emailAddress || existing.emailAddress || null,
      avatarUrl: user.avatarUrl || existing.avatarUrl || null,
      active: user.active ?? existing.active ?? null,
    });
  }

  return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
}

function profileFor(assigneeId, userRows, records) {
  const user = userRows.find((row) => row.accountId === assigneeId);
  const record = records.find((row) => row.assigneeId === assigneeId);
  if (!user && !record) return null;
  return {
    assigneeId,
    displayName: user?.displayName || record?.assignee || "Unknown",
    emailAddress: user?.emailAddress || null,
    avatarUrl: user?.avatarUrl || record?.assigneeAvatarUrl || null,
    active: user?.active ?? null,
  };
}

async function loadIndividualRecords(assigneeId, period, now = new Date()) {
  if (!period?.start || !period?.end) throw new Error("Invalid report period");
  const start = new Date(period.start);
  const end = new Date(period.end);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start >= end) {
    throw new Error("Invalid report period");
  }
  const referenceAt = reportReferenceAt(period, now);
  const issues = await getPerformanceReportRecords({
    start,
    end,
    assigneeId,
    referenceAt,
  });
  return { range: { start, end }, records: issues.map(mapIssueToRecord) };
}

function shapeReport({ profile, live, saved, assignmentHistoryReady = false }) {
  // Page 1 is always derived from the current synced issue data. The saved
  // document is only the qualitative assessment (page 2), not a frozen copy of
  // the metrics, so cards and ticket activity cannot go stale.
  const page = snapshotOf(live);
  const period = live.period || live.week;
  return {
    assignee: profile,
    period,
    week: period,
    metrics: page.metrics,
    tickets: page.tickets,
    rawCategories: page.rawCategories,
    groups: page.groups,
    issueTypes: page.issueTypes,
    assessment: saved?.assessment || null,
    savedAt: saved?.updatedAt || null,
    isSaved: Boolean(saved),
    assignmentHistoryReady,
    referenceAt: live.referenceAt || null,
    periodEnded: Boolean(live.periodEnded),
    jiraBaseUrl: jiraBaseUrl(),
  };
}

export async function getIndividualReport({
  assigneeId,
  week,
  month,
  start,
  end,
  refresh = false,
}) {
  const period = resolveReportPeriod({ week, month, start, end });
  if (!period) throw new Error("Invalid report period");
  const now = new Date();

  const [{ records }, userRows] = await Promise.all([
    loadIndividualRecords(assigneeId, period, now),
    loadUsers(),
  ]);
  const live = buildIndividualSummary(records, assigneeId, period, { now });
  const profile = profileFor(assigneeId, userRows, records);
  if (!profile) return null;

  const collection = await getCollection(COLLECTIONS.performanceReports);
  const assignmentHistoryReady = await assignmentHistoryIsBackfilled();
  let saved = await collection.findOne({
    type: INDIVIDUAL_TYPE,
    assigneeId,
    periodKey: period.key,
  });

  if (saved && refresh) {
    const now = new Date();
    await collection.updateOne(
      { _id: saved._id },
      { $set: { metrics: snapshotOf(live), updatedAt: now } }
    );
    saved = { ...saved, metrics: snapshotOf(live), updatedAt: now };
  }

  return shapeReport({ profile, live, saved, assignmentHistoryReady });
}

export async function saveIndividualAssessment({
  assigneeId,
  week,
  month,
  start,
  end,
  assessment,
  reviewer,
}) {
  const period = resolveReportPeriod({ week, month, start, end });
  if (!period) throw new Error("Invalid report period");
  const now = new Date();

  const { records } = await loadIndividualRecords(assigneeId, period, now);
  const live = buildIndividualSummary(records, assigneeId, period, { now });
  const userRows = await loadUsers();
  const profile = profileFor(assigneeId, userRows, records);
  if (!profile) return null;

  const normalized = normalizeAssessment({
    ...assessment,
    reviewerName: assessment?.reviewerName || reviewer?.name || reviewer?.email || "",
  });
  const collection = await getCollection(COLLECTIONS.performanceReports);
  const existing = await collection.findOne({
    type: INDIVIDUAL_TYPE,
    assigneeId,
    periodKey: period.key,
  });

  if (!existing) {
    await collection.insertOne({
      type: INDIVIDUAL_TYPE,
      assigneeId,
      assigneeName: profile.displayName,
      assigneeEmail: profile.emailAddress,
      periodType: period.type,
      periodKey: period.key,
      periodStart: live.period.start,
      periodEnd: live.period.end,
      metrics: snapshotOf(live),
      assessment: normalized,
      createdAt: now,
      updatedAt: now,
    });
  } else {
    const update = {
      $set: {
        assigneeName: profile.displayName,
        assigneeEmail: profile.emailAddress,
        periodType: period.type,
        periodStart: live.period.start,
        periodEnd: live.period.end,
        assessment: normalized,
        updatedAt: now,
      },
    };
    // Repair reports written before page-1 snapshots existed, and rebuild
    // snapshots saved under older metric definitions.
    if (!existing.metrics || existing.metrics.metricsVersion !== METRICS_VERSION) {
      update.$set.metrics = snapshotOf(live);
    }
    await collection.updateOne({ _id: existing._id }, update);
  }

  const saved = await collection.findOne({
    type: INDIVIDUAL_TYPE,
    assigneeId,
    periodKey: period.key,
  });
  return shapeReport({ profile, live, saved });
}

export async function getTeamReport({ month }) {
  const safeMonth = monthRange(month) ? month : currentMonthKey();
  const range = monthRange(safeMonth);
  const [issues, userRows] = await Promise.all([
    getPerformanceReportRecords({ start: range.start, end: range.end }),
    loadUsers(),
  ]);
  const records = issues.map(mapIssueToRecord);
  const summary = buildTeamSummary(records, safeMonth, { users: userRows });
  return { ...summary, jiraBaseUrl: jiraBaseUrl() };
}

export async function getReportOptions() {
  if (!isMongoConfigured()) {
    return {
      weeks: listIsoWeeks(26),
      months: listMonths(24),
      assignees: [],
      defaultWeek: currentIsoWeekKey(),
      defaultMonth: currentMonthKey(),
    };
  }

  const reportsCollection = await getCollection(COLLECTIONS.performanceReports);
  const [savedPeriods, assignees] = await Promise.all([
    reportsCollection
      .find({ type: INDIVIDUAL_TYPE }, { projection: { periodKey: 1, periodType: 1 } })
      .toArray(),
    getAssigneeDirectory(),
  ]);

  const weeks = listIsoWeeks(26);
  const months = listMonths(24);
  const weekValues = new Set(weeks.map((row) => row.value));
  const monthValues = new Set(months.map((row) => row.value));

  for (const row of savedPeriods) {
    if (!row?.periodKey || weekValues.has(row.periodKey)) continue;
    if (!isoWeekRange(row.periodKey)) continue;
    weekValues.add(row.periodKey);
    weeks.push({ value: row.periodKey, label: weekLabel(row.periodKey) });
  }
  weeks.sort((a, b) => b.value.localeCompare(a.value));

  // Saved periods also imply a month worth showing in the team selector.
  for (const row of savedPeriods) {
    if (!row?.periodKey) continue;
    const monthValue =
      row.periodType === "month" && monthRange(row.periodKey)
        ? row.periodKey
        : monthKey(isoWeekRange(row.periodKey)?.start);
    if (!monthValue || !monthRange(monthValue) || monthValues.has(monthValue)) continue;
    monthValues.add(monthValue);
    months.push({ value: monthValue, label: monthLabel(monthValue) });
  }
  months.sort((a, b) => b.value.localeCompare(a.value));

  return {
    weeks,
    months,
    assignees,
    defaultWeek: currentIsoWeekKey(),
    defaultMonth: currentMonthKey(),
  };
}

export async function getSavedIndividualReport({ assigneeId, periodKey, week }) {
  const key = periodKey || week;
  if (!key) return null;
  const collection = await getCollection(COLLECTIONS.performanceReports);
  return collection.findOne({
    type: INDIVIDUAL_TYPE,
    assigneeId,
    periodKey: key,
  });
}

export { INDIVIDUAL_TYPE };
