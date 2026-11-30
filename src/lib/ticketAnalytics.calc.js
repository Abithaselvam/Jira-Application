// Pure, framework-agnostic analytics calculations for the Ticket Analytics dashboard.
// No React, no I/O — everything here is unit-testable and derives from a single
// filtered record set so every section of the dashboard stays in sync.

export const KPI_BUCKETS = [
  { key: "toDo", label: "To Do" },
  { key: "newProspect", label: "New Prospect" },
  { key: "inProgress", label: "In Progress" },
  { key: "onHold", label: "Onhold" },
  { key: "inReview", label: "In Review" },
  { key: "awaitingClient", label: "Awaiting Client Feedback" },
  { key: "qaAssigned", label: "QA Assigned" },
  { key: "completed", label: "Completed" },
  { key: "cancelled", label: "Cancelled" },
];

export const UNASSIGNED = "__unassigned__";

export function monthKey(dateValue) {
  if (!dateValue) return "";
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// Hours attributable to a record within the selected period. When no month is
// selected every worklog counts; otherwise only worklogs started in that month.
export function scopedWorklogHours(record, month = "") {
  const worklogs = Array.isArray(record?.worklogs) ? record.worklogs : [];
  const scoped = month
    ? worklogs.filter((w) => monthKey(w?.started) === month)
    : worklogs;
  return scoped.reduce((sum, w) => sum + (Number(w?.timeSpentSec) || 0), 0) / 3600;
}

// Maps an arbitrary status string to one of the KPI buckets (mutually
// exclusive and exhaustive for every status seen in the live data). Returns
// null when the status cannot be classified.
export function normalizeStatusBucket(status) {
  if (!status) return "toDo";
  const s = String(status).toLowerCase();
  if (/new prospect/.test(s)) return "newProspect";
  if (/(^|\b)(in review|inreview|review|reviewing)\b/.test(s)) return "inReview";
  if (/(^|\b)(to do|todo|backlog|new|open|ready|quoted|estimated|not ?started|approved)\b/.test(s)) return "toDo";
  if (/(^|\b)(in progress|inprogress|wip|development|implementing|planning)\b/.test(s)) return "inProgress";
  if (/(^|\b)(on ?hold|onhold|blocked|paused)\b/.test(s)) return "onHold";
  if (/awaiting client|pending client|project info/.test(s)) return "awaitingClient";
  if (/(^|\b)(qa assigned|qa|verifying|testing)\b/.test(s)) return "qaAssigned";
  if (/cancel|closed lost|abandoned|won'?t fix|wont ?fix/.test(s)) return "cancelled";
  if (/(^|\b)(done|completed|complete|closed|resolved|shipped)\b/.test(s)) return "completed";
  return null;
}

export function applyFilters(records, filters = {}) {
  const { month = "", assignee = "", project = "", category = "", status = "" } = filters || {};
  return (records || [])
    .map((r) => ({ ...r, hours: scopedWorklogHours(r, month) }))
    .filter((r) => {
      if (month && !(r.worklogs || []).some((w) => monthKey(w?.started) === month)) return false;
      if (project && r.projectKey !== project) return false;
      if (category && r.category !== category) return false;
      if (status && r.status !== status) return false;
      if (assignee) {
        const isUnassigned = r.assignee == null;
        if (assignee === UNASSIGNED && !isUnassigned) return false;
        if (assignee !== UNASSIGNED && (isUnassigned || r.assigneeId !== assignee)) return false;
      }
      return true;
    });
}

export function computeKpis(records) {
  const counts = Object.fromEntries(KPI_BUCKETS.map((b) => [b.key, 0]));
  let totalHours = 0;
  for (const r of records || []) {
    const bucket = normalizeStatusBucket(r.status);
    if (bucket && counts[bucket] != null) counts[bucket] += 1;
    totalHours += Number(r.hours) || 0;
  }
  return { total: (records || []).length, totalHours, buckets: counts };
}

export function groupAgentHours(records) {
  const map = new Map();
  for (const r of records || []) {
    const id = r.assigneeId || UNASSIGNED;
    const name = r.assignee || "Unassigned";
    if (!map.has(id)) map.set(id, { assignee: name, assigneeId: id, hours: 0, tickets: 0 });
    const entry = map.get(id);
    entry.hours += Number(r.hours) || 0;
    entry.tickets += 1;
  }
  return Array.from(map.values()).sort((a, b) => b.hours - a.hours);
}

export function groupClientHours(records) {
  const map = new Map();
  for (const r of records || []) {
    const name = r.client || r.project || "Unknown";
    if (!map.has(name)) map.set(name, { name, hours: 0, tickets: 0 });
    const entry = map.get(name);
    entry.hours += Number(r.hours) || 0;
    entry.tickets += 1;
  }
  const total = Array.from(map.values()).reduce((s, e) => s + e.hours, 0);
  const rows = Array.from(map.values())
    .sort((a, b) => b.hours - a.hours)
    .map((row) => ({ ...row, pct: total > 0 ? (row.hours / total) * 100 : 0 }));
  return { rows, total };
}

export function buildTimeSpentRows(records) {
  const map = new Map();
  for (const r of records || []) {
    const key = `${r.assigneeId || UNASSIGNED}::${r.category}`;
    if (!map.has(key)) {
      map.set(key, {
        assignee: r.assignee || "Unassigned",
        category: r.category || "Uncategorized",
        hours: 0,
        tickets: 0,
      });
    }
    const entry = map.get(key);
    entry.hours += Number(r.hours) || 0;
    entry.tickets += 1;
  }
  return Array.from(map.values()).sort((a, b) => b.hours - a.hours);
}

export function buildAssigneeSummary(records) {
  return (records || [])
    .map((r) => ({
      key: r.key,
      summary: r.summary,
      assignee: r.assignee || "Unassigned",
      assigneeId: r.assigneeId || UNASSIGNED,
      project: r.project || "—",
      projectKey: r.projectKey,
      hours: Number(r.hours) || 0,
    }))
    .sort((a, b) => b.hours - a.hours);
}

// Worklogs attributable to a record within the selected month, newest first.
// With no month selected every worklog is returned (same rule as
// scopedWorklogHours / applyFilters) so the profile always agrees with the
// Overview chart numbers.
export function scopedWorklogs(record, month = "") {
  const worklogs = Array.isArray(record?.worklogs) ? record.worklogs : [];
  const scoped = month
    ? worklogs.filter((w) => monthKey(w?.started) === month)
    : worklogs.slice();
  return scoped
    .filter((w) => w?.started)
    .sort((a, b) => String(b.started).localeCompare(String(a.started)));
}

// Per-assignee profile for a month: the tickets they worked on, month-scoped
// hours per ticket, when each ticket was last updated, and the worklog
// entries behind those hours. Pure — the API route just persists the result.
export function buildAssigneeProfile(records, assigneeId, month = "") {
  const scoped = applyFilters(records, { month, assignee: assigneeId });

  const tickets = scoped
    .map((r) => {
      const logs = scopedWorklogs(r, month);
      return {
        key: r.key,
        summary: r.summary,
        project: r.project || "—",
        projectKey: r.projectKey,
        status: r.status,
        statusCategory: r.statusCategory,
        category: r.category,
        hours: Number(r.hours) || 0,
        updatedAt: r.updatedAt || null,
        lastWorklogAt: logs[0]?.started || null,
        worklogCountInMonth: logs.length,
        worklogs: logs.map((w) => ({
          started: w.started,
          timeSpentSec: Number(w?.timeSpentSec) || 0,
          author: w.author || null,
          authorAccountId: w.authorAccountId || null,
        })),
      };
    })
    .sort((a, b) => b.hours - a.hours || String(a.key).localeCompare(String(b.key)));

  const buckets = Object.fromEntries(KPI_BUCKETS.map((b) => [b.key, 0]));
  let totalHours = 0;
  const projects = new Set();
  let lastActivity = null;
  for (const t of tickets) {
    totalHours += t.hours;
    if (t.projectKey) projects.add(t.projectKey);
    const bucket = normalizeStatusBucket(t.status);
    if (bucket && buckets[bucket] != null) buckets[bucket] += 1;
    if (t.updatedAt && (!lastActivity || String(t.updatedAt) > String(lastActivity))) {
      lastActivity = t.updatedAt;
    }
  }

  return {
    month,
    tickets,
    kpis: {
      tickets: tickets.length,
      totalHours,
      projects: projects.size,
      lastActivity,
      buckets,
      worklogs: tickets.reduce((sum, t) => sum + t.worklogCountInMonth, 0),
    },
  };
}

export function getFacets(records) {
  const byMonth = new Map();
  const byAssignee = new Map();
  const byProject = new Map();
  const byCategory = new Map();
  const byStatus = new Map();

  for (const r of records || []) {
    const workMonths = new Set(
      (r.worklogs || []).map((w) => monthKey(w?.started)).filter(Boolean)
    );
    for (const m of workMonths) byMonth.set(m, (byMonth.get(m) || 0) + 1);
    const assigneeId = r.assigneeId || UNASSIGNED;
    byAssignee.set(assigneeId, {
      value: assigneeId,
      label: assigneeId === UNASSIGNED ? "Unassigned" : r.assignee || "Unassigned",
      count: (byAssignee.get(assigneeId)?.count || 0) + 1,
    });
    if (r.projectKey) {
      byProject.set(r.projectKey, {
        value: r.projectKey,
        label: r.project || r.projectKey,
        count: (byProject.get(r.projectKey)?.count || 0) + 1,
      });
    }
    if (r.category) {
      byCategory.set(r.category, (byCategory.get(r.category) || 0) + 1);
    }
    if (r.status) byStatus.set(r.status, (byStatus.get(r.status) || 0) + 1);
  }

  const months = Array.from(byMonth.entries())
    .map(([value, count]) => ({ value, label: monthLabel(value), count }))
    .sort((a, b) => a.value.localeCompare(b.value));

  const assignees = Array.from(byAssignee.values()).sort((a, b) =>
    a.label.localeCompare(b.label)
  );
  const projects = Array.from(byProject.values()).sort((a, b) => a.label.localeCompare(b.label));
  const categories = Array.from(byCategory.entries())
    .map(([value, count]) => ({ value, label: value, count }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const statuses = Array.from(byStatus.entries())
    .map(([value, count]) => ({ value, label: value, count }))
    .sort((a, b) => a.label.localeCompare(b.label));

  return { months, assignees, projects, categories, statuses };
}

export function monthLabel(month) {
  if (!month) return month;
  const [y, m] = month.split("-");
  const date = new Date(Number(y), Number(m) - 1, 1);
  return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

// Cross-check the dashboard's numbers against the underlying record set.
// Returns a pass/fail report for every required reconciliation; callers must
// investigate the aggregation/filtering logic when a check fails rather than
// adjust the displayed numbers.
export function reconcile(records, month = "") {
  const kpis = computeKpis(records);
  const agentRows = groupAgentHours(records);
  const client = groupClientHours(records);

  const statusSum = KPI_BUCKETS.reduce((sum, b) => sum + (kpis.buckets[b.key] || 0), 0);
  const agentHours = agentRows.reduce((sum, r) => sum + r.hours, 0);
  const clientHours = client.total;
  const worklogHours = (records || []).reduce(
    (sum, r) => sum + scopedWorklogHours(r, month),
    0
  );
  const worklogCount = (records || []).reduce((sum, r) => sum + (r.worklogs?.length || 0), 0);
  const declaredWorklogCount = (records || []).reduce(
    (sum, r) => sum + (Number(r.worklogCount) || 0),
    0
  );
  const unclassified = [...new Set((records || []).map((r) => r.status).filter((s) => !normalizeStatusBucket(s)))];

  const diff = (a, b) => Math.round((a - b) * 1000) / 1000;

  return {
    totalTickets: kpis.total,
    statusSum,
    statusDiff: diff(kpis.total, statusSum),
    statusReconciles: kpis.total === statusSum,
    unclassified,
    totalHours: kpis.totalHours,
    agentHours,
    clientHours,
    worklogHours,
    totalVsAgentDiff: diff(kpis.totalHours, agentHours),
    totalVsClientDiff: diff(kpis.totalHours, clientHours),
    agentVsClientDiff: diff(agentHours, clientHours),
    hoursVsWorklogsDiff: diff(kpis.totalHours, worklogHours),
    hoursReconcile:
      Math.abs(kpis.totalHours - agentHours) < 0.01 &&
      Math.abs(kpis.totalHours - clientHours) < 0.01 &&
      Math.abs(agentHours - clientHours) < 0.01 &&
      Math.abs(kpis.totalHours - worklogHours) < 0.01,
    worklogCount,
    declaredWorklogCount,
    missingWorklogs: Math.max(0, declaredWorklogCount - worklogCount),
    truncated: worklogCount < declaredWorklogCount,
    buckets: { ...kpis.buckets },
    byAgent: agentRows,
    byClient: client.rows,
  };
}
