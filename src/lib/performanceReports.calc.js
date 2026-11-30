// Pure performance-report calculations.
//
// Everything in this module is framework- and database-agnostic so the weekly
// individual report and the monthly team dashboard always derive their numbers
// from the same rules. Dates are handled in UTC because Jira's due dates are
// date-only values stored at UTC midnight, and the rest of the dashboard also
// buckets months in UTC.

const DAY_MS = 86400000;
const HOUR_MS = 3600000;

// Bump when report metric definitions change so saved page-1 snapshots can be
// rebuilt without losing the assessment that is attached to them.
export const METRICS_VERSION = 2;

export const REPORT_GROUPS = [
  { key: "project", label: "Project Development" },
  { key: "service", label: "Service & Support" },
  { key: "learning", label: "Learning & Research" },
  { key: "meetings", label: "Meetings" },
  { key: "other", label: "Other Activities" },
];

export const COMPETENCIES = [
  {
    key: "roleKnowledge",
    label: "Role / technical knowledge",
    what: "Demonstrates the knowledge and practical skills required for the role.",
  },
  {
    key: "quality",
    label: "Quality & accuracy",
    what: "Produces accurate work and follows agreed quality standards.",
  },
  {
    key: "planning",
    label: "Planning & time management",
    what: "Prioritises work and manages deadlines effectively.",
  },
  {
    key: "problemSolving",
    label: "Problem-solving & initiative",
    what: "Investigates issues, proposes solutions and seeks help appropriately.",
  },
  {
    key: "ownership",
    label: "Ownership & accountability",
    what: "Follows work through, communicates risks and takes responsibility.",
  },
  {
    key: "communication",
    label: "Communication & collaboration",
    what: "Shares clear updates and works effectively with colleagues and stakeholders.",
  },
  {
    key: "learning",
    label: "Learning & adaptability",
    what: "Applies feedback and adapts to new tools, processes or requirements.",
  },
];

export const ASSESSMENT_FIELDS = [
  { key: "strengths", label: "Weekly strengths / key wins" },
  { key: "improvements", label: "Improvement areas" },
  { key: "blockers", label: "Blockers / dependencies / priority changes" },
  { key: "actions", label: "Actions agreed for next week" },
];

const MEETING_RE =
  /\b(meeting|meetings|standup|stand-up|huddle|catch[- ]?up|sync|sync[- ]?up|discussion|workshop|retro|retrospective|1:1|one[- ]on[- ]one)\b/i;

function toDate(value) {
  if (value == null || value === "") return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function utcDayKey(value) {
  const date = toDate(value);
  return date ? date.toISOString().slice(0, 10) : "";
}

function startOfUtcDay(value) {
  const date = toDate(value);
  if (!date) return null;
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function parseDateKey(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ""));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

function daysBetweenUtc(laterKey, earlierKey) {
  const later = new Date(`${laterKey}T00:00:00.000Z`);
  const earlier = new Date(`${earlierKey}T00:00:00.000Z`);
  if (Number.isNaN(later.getTime()) || Number.isNaN(earlier.getTime())) return 0;
  return Math.round((later - earlier) / DAY_MS);
}

export function isoWeekKey(value) {
  const date = toDate(value);
  if (!date) return "";
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d - yearStart) / DAY_MS + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

export function currentIsoWeekKey(now = new Date()) {
  return isoWeekKey(now);
}

export function parseIsoWeekKey(weekKey) {
  const match = /^(\d{4})-W(\d{2})$/.exec(String(weekKey || ""));
  if (!match) return null;
  const year = Number(match[1]);
  const week = Number(match[2]);
  if (week < 1 || week > 53) return null;
  return { year, week };
}

export function isoWeekRange(weekKey) {
  const parsed = parseIsoWeekKey(weekKey);
  if (!parsed) return null;
  const jan4 = new Date(Date.UTC(parsed.year, 0, 4));
  const jan4Day = jan4.getUTCDay() || 7;
  const monday = new Date(
    Date.UTC(parsed.year, 0, 4 - (jan4Day - 1) + (parsed.week - 1) * 7)
  );
  const end = new Date(monday.getTime() + 7 * DAY_MS);
  return { start: monday, end };
}

export function weekDateKeys(weekKey) {
  const range = isoWeekRange(weekKey);
  if (!range) return { start: "", end: "" };
  return {
    start: utcDayKey(range.start),
    end: utcDayKey(new Date(range.end.getTime() - DAY_MS)),
  };
}

export function weekLabel(weekKey) {
  const range = isoWeekRange(weekKey);
  if (!range) return weekKey || "";
  const start = range.start;
  const endInclusive = new Date(range.end.getTime() - DAY_MS);
  const dayMonth = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
  });
  const startText = dayMonth.format(start);
  const endText = dayMonth.format(endInclusive);
  const year = endInclusive.getUTCFullYear();
  return `${startText} – ${endText} ${year} · ${weekKey}`;
}

export function shortWeekLabel(weekKey) {
  const range = isoWeekRange(weekKey);
  if (!range) return weekKey || "";
  const endInclusive = new Date(range.end.getTime() - DAY_MS);
  const join = range.start.getUTCMonth() === endInclusive.getUTCMonth() ? "–" : " – ";
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
  });
  return `${fmt.format(range.start)}${join}${fmt.format(endInclusive)}`;
}

export function listIsoWeeks(count = 26, from = new Date()) {
  const currentStart = isoWeekRange(currentIsoWeekKey(from))?.start;
  if (!currentStart) return [];
  return Array.from({ length: count }, (_, index) => {
    const start = new Date(currentStart.getTime() - index * 7 * DAY_MS);
    const value = isoWeekKey(start);
    return { value, label: weekLabel(value) };
  });
}

export function monthKey(value) {
  const date = toDate(value);
  if (!date) return "";
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function currentMonthKey(now = new Date()) {
  return monthKey(now);
}

export function parseMonthKey(value) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(value || ""));
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]) };
}

export function monthRange(value) {
  const parsed = parseMonthKey(value);
  if (!parsed) return null;
  const start = new Date(Date.UTC(parsed.year, parsed.month - 1, 1));
  const end = new Date(Date.UTC(parsed.year, parsed.month, 1));
  return { start, end };
}

export function monthLabel(value) {
  const parsed = parseMonthKey(value);
  if (!parsed) return value || "";
  return new Date(Date.UTC(parsed.year, parsed.month - 1, 1)).toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function listMonths(count = 24, from = new Date()) {
  const year = from.getUTCFullYear();
  const month = from.getUTCMonth();
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(year, month - index, 1));
    const value = monthKey(date);
    return { value, label: monthLabel(value) };
  });
}

export function customPeriodLabel(startValue, endValue) {
  const start = toDate(startValue);
  const end = toDate(endValue);
  if (!start || !end) return "";
  const endInclusive = new Date(end.getTime() - DAY_MS);
  const dayMonth = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
  });
  const full = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  if (start.getUTCFullYear() === endInclusive.getUTCFullYear()) {
    return `${dayMonth.format(start)} – ${full.format(endInclusive)}`;
  }
  return `${full.format(start)} – ${full.format(endInclusive)}`;
}

export function resolveReportPeriod({ week, month, start, end, now = new Date() } = {}) {
  if (week) {
    const range = isoWeekRange(week);
    if (!range) return null;
    return {
      type: "week",
      key: week,
      label: weekLabel(week),
      shortLabel: shortWeekLabel(week),
      start: range.start.toISOString(),
      end: range.end.toISOString(),
      startKey: utcDayKey(range.start),
      endKey: utcDayKey(new Date(range.end.getTime() - DAY_MS)),
    };
  }

  if (month) {
    const range = monthRange(month);
    if (!range) return null;
    return {
      type: "month",
      key: month,
      label: monthLabel(month),
      shortLabel: monthLabel(month),
      start: range.start.toISOString(),
      end: range.end.toISOString(),
      startKey: utcDayKey(range.start),
      endKey: utcDayKey(new Date(range.end.getTime() - DAY_MS)),
    };
  }

  if (start || end) {
    const startDate = parseDateKey(start);
    const endDate = parseDateKey(end);
    if (!startDate || !endDate || startDate > endDate) return null;
    const endExclusive = new Date(endDate.getTime() + DAY_MS);
    return {
      type: "custom",
      key: `${utcDayKey(startDate)}_${utcDayKey(endDate)}`,
      label: customPeriodLabel(startDate, endExclusive),
      shortLabel: customPeriodLabel(startDate, endExclusive),
      start: startDate.toISOString(),
      end: endExclusive.toISOString(),
      startKey: utcDayKey(startDate),
      endKey: utcDayKey(endDate),
    };
  }

  const currentWeek = currentIsoWeekKey(now);
  const range = isoWeekRange(currentWeek);
  if (!range) return null;
  return {
    type: "week",
    key: currentWeek,
    label: weekLabel(currentWeek),
    shortLabel: shortWeekLabel(currentWeek),
    start: range.start.toISOString(),
    end: range.end.toISOString(),
    startKey: utcDayKey(range.start),
    endKey: utcDayKey(new Date(range.end.getTime() - DAY_MS)),
  };
}

// Returns the API/query parameters for either a client-side period descriptor
// ({ mode, week, month, start, end }) or a resolved report period returned by
// the API ({ type, key, start, end }).
export function reportPeriodParams(period) {
  if (!period) return {};
  const mode = period.mode || period.type;
  if (mode === "month") {
    return { month: period.month || period.key || "" };
  }
  if (mode === "custom") {
    return {
      start: String(period.startKey || period.start || "").slice(0, 10),
      end: String(period.endKey || period.end || "").slice(0, 10),
    };
  }
  return { week: period.week || period.key || "" };
}

export function inRange(value, start, end) {
  const date = toDate(value);
  if (!date || !start || !end) return false;
  return date >= start && date < end;
}

export function classifyReportGroup(record) {
  const category = String(record?.category || "").trim();
  const labels = Array.isArray(record?.labels) ? record.labels.join(" ") : "";
  const components = Array.isArray(record?.components) ? record.components.join(" ") : "";
  const summary = String(record?.summary || "");
  const hay = `${labels} ${components} ${summary}`;

  // Explicit Jira categories win, so a project ticket whose summary mentions a
  // "sync" is not reclassified as a meeting.
  if (/meeting/i.test(category)) return "meetings";
  if (/^research\s*\/\s*analysis\s*\/\s*estimation$/i.test(category)) return "learning";
  if (/^project$/i.test(category)) return "project";
  if (/^service\s*\/?\s*support$/i.test(category)) return "service";
  if (/\b(learning|training|upskill|research|course|certification)\b/i.test(labels)) {
    return "learning";
  }
  if (MEETING_RE.test(hay)) return "meetings";
  if (/\b(learning|training|upskill|research|course|certification)\b/i.test(hay)) {
    return "learning";
  }
  return "other";
}

export function reportGroupLabel(key) {
  return REPORT_GROUPS.find((group) => group.key === key)?.label || "Other Activities";
}

function worklogHours(worklogs) {
  return (worklogs || []).reduce((sum, log) => sum + (Number(log?.timeSpentSec) || 0), 0) / 3600;
}

function worklogsFor(record, start, end) {
  return (Array.isArray(record?.worklogs) ? record.worklogs : []).filter((log) =>
    inRange(log?.started, start, end)
  );
}

export function recordAssigneeSpans(record) {
  return Array.isArray(record?.assigneeSpans) ? record.assigneeSpans : [];
}

export function spanOverlapsPeriod(span, start, end) {
  const from = toDate(span?.from);
  const to = toDate(span?.to);
  const periodStart = toDate(start);
  const periodEnd = toDate(end);
  if (!from || !periodStart || !periodEnd) return false;
  if (from >= periodEnd) return false;
  return !to || to > periodStart;
}

export function spanStartsInPeriod(span, start, end) {
  const from = toDate(span?.from);
  const periodStart = toDate(start);
  const periodEnd = toDate(end);
  if (!from || !periodStart || !periodEnd) return false;
  return from >= periodStart && from < periodEnd;
}

export function heldAt(record, assigneeId, at) {
  const time = toDate(at);
  if (!assigneeId || !time) return false;
  const spans = recordAssigneeSpans(record).filter((span) => span?.accountId === assigneeId);
  if (!spans.length) return record?.assigneeId === assigneeId;
  return spans.some((span) => {
    const from = toDate(span.from);
    const to = toDate(span.to);
    return Boolean(from && from <= time && (!to || to > time));
  });
}

export function heldDuring(record, assigneeId, start, end) {
  if (!assigneeId) return true;
  const spans = recordAssigneeSpans(record);
  if (!spans.length) return record?.assigneeId === assigneeId;
  return spans.some((span) => span?.accountId === assigneeId && spanOverlapsPeriod(span, start, end));
}

export function newlyAssignedInPeriod(record, assigneeId, start, end) {
  return recordAssigneeSpans(record).some(
    (span) =>
      (!assigneeId || span?.accountId === assigneeId) && spanStartsInPeriod(span, start, end)
  );
}

export function assigneeAt(record, at) {
  const time = toDate(at);
  const spans = recordAssigneeSpans(record);
  if (!spans.length) return record?.assigneeId || null;
  if (!time) return null;
  const span = spans.find((candidate) => {
    const from = toDate(candidate.from);
    const to = toDate(candidate.to);
    return Boolean(from && from <= time && (!to || to > time));
  });
  return span?.accountId || null;
}

export function ownedAt(record, assigneeId, at) {
  if (!assigneeId) return true;
  return assigneeAt(record, at) === assigneeId;
}

// Reports use the owner at the end of a finished period, but the current owner
// while the period is still running. This is what makes a mid-week
// reassignment move a ticket from the old owner to the new owner immediately,
// without rewriting reports for weeks that have already closed.
export function reportReferenceAt(period, now = new Date()) {
  const end = toDate(period?.end);
  const current = toDate(now) || new Date();
  if (!end) return current;
  if (current < end) return current;
  return new Date(end.getTime() - 1);
}

// Turns Jira assignee changelog events into a compact set of ownership windows.
// The first event's `from` value is the owner before that change, so a ticket
// created assigned to someone still gets a correct initial span.
export function buildAssigneeSpans(record, events = []) {
  const created = toDate(record?.created);
  const current = record?.assignee || null;
  const sorted = (Array.isArray(events) ? events : [])
    .map((event) => ({
      at: toDate(event?.at ?? event?.created),
      fromAccountId: event?.fromAccountId || null,
      toAccountId: event?.toAccountId || null,
      fromName: event?.fromName || null,
      toName: event?.toName || null,
    }))
    .filter((event) => event.at)
    .sort((a, b) => a.at - b.at);

  if (!sorted.length) {
    if (!current?.accountId || !created) return [];
    return [
      {
        accountId: current.accountId,
        displayName: current.displayName || null,
        from: created,
        to: null,
      },
    ];
  }

  const spans = [];
  const pushSpan = (accountId, displayName, from, to) => {
    if (!accountId || !from) return;
    if (to && to <= from) return;
    const last = spans[spans.length - 1];
    if (last && last.accountId === accountId && (!last.to || last.to.getTime() === from.getTime())) {
      last.to = to;
      if (displayName) last.displayName = displayName;
      return;
    }
    spans.push({ accountId, displayName: displayName || null, from, to });
  };

  let cursor = created || sorted[0].at;
  let ownerId = sorted[0].fromAccountId;
  let ownerName = sorted[0].fromName;

  for (const event of sorted) {
    if (event.at > cursor) pushSpan(ownerId, ownerName, cursor, event.at);
    cursor = event.at;
    ownerId = event.toAccountId;
    ownerName = event.toName;
  }
  if (ownerId) pushSpan(ownerId, ownerName, cursor, null);

  // The current assignee is authoritative for the open span's display name.
  if (current?.accountId) {
    const last = spans[spans.length - 1];
    if (last && last.accountId === current.accountId && !last.to) {
      last.displayName = current.displayName || last.displayName;
    }
  }
  return spans;
}

function deliveryOf(record, { dueDate, resolutionDate, done, now }) {
  if (done) {
    if (!dueDate) return { status: "no_due_date", delayDays: 0 };
    const dueKey = utcDayKey(dueDate);
    const resolvedKey = utcDayKey(resolutionDate);
    if (resolvedKey <= dueKey) return { status: "on_time", delayDays: 0 };
    return { status: "delayed", delayDays: daysBetweenUtc(resolvedKey, dueKey) };
  }
  if (!dueDate) return { status: "in_progress", delayDays: 0 };
  const dueKey = utcDayKey(dueDate);
  const asOfKey = utcDayKey(now);
  if (dueKey < asOfKey) {
    return { status: "overdue", delayDays: daysBetweenUtc(asOfKey, dueKey) };
  }
  return { status: "in_progress", delayDays: 0 };
}

const COMPLETED_STATUS_RE = /^(completed|complete|done|closed|resolved)$/i;

export function isCompletedStatus(status) {
  return COMPLETED_STATUS_RE.test(String(status || "").trim());
}

function lastCompletedStatusAt(record) {
  let latest = null;
  for (const event of Array.isArray(record?.statusHistory) ? record.statusHistory : []) {
    if (!isCompletedStatus(event?.toString ?? event?.to)) continue;
    const at = toDate(event?.at);
    if (at && (!latest || at > latest)) latest = at;
  }
  return latest;
}

export function summarizeTicket(
  record,
  { start, end, now = new Date(), assigneeId = null, referenceAt = null } = {}
) {
  const created = toDate(record?.created);
  const updated = toDate(record?.updated);
  const resolutionDate = toDate(record?.resolutionDate);
  const dueDate = toDate(record?.dueDate);
  const allWorklogs = Array.isArray(record?.worklogs) ? record.worklogs : [];
  // Effort follows the ticket owner at the report reference time, not the
  // individual worklog author. A ticket reassigned to another developer takes
  // its period hours with it.
  const periodWorklogs = worklogsFor(record, start, end);
  const statusCategory = String(record?.statusCategory || "").toLowerCase();
  const statusCompleted = isCompletedStatus(record?.status);
  const done = Boolean(statusCategory === "done" || statusCompleted || resolutionDate);
  const completionDate = resolutionDate
    ? resolutionDate
    : done
      ? lastCompletedStatusAt(record) || updated
      : null;
  const asOf = end ? new Date(Math.min(now.getTime(), toDate(end).getTime() - 1)) : now;
  const ownershipAt = toDate(referenceAt) || asOf;
  const delivery = deliveryOf(record, {
    dueDate,
    resolutionDate: completionDate,
    done,
    now: asOf,
  });
  const estimateHours = (Number(record?.originalEstimateSec) || 0) / 3600;
  const totalActualHours = worklogHours(allWorklogs);
  const periodActualHours = worklogHours(periodWorklogs);
  const createdInPeriod = inRange(created, start, end);
  const completedInPeriod = inRange(completionDate, start, end);
  const ownedAtReference = ownedAt(record, assigneeId, ownershipAt);
  const newlyAssigned = newlyAssignedInPeriod(record, assigneeId, start, end);
  const completedForAssignee = assigneeId
    ? completedInPeriod && ownedAtReference
    : completedInPeriod;
  const assignedInPeriod = assigneeId
    ? ownedAtReference &&
      (newlyAssigned ||
        createdInPeriod ||
        completedInPeriod ||
        periodWorklogs.length > 0)
    : true;

  return {
    key: String(record?.key || ""),
    summary: record?.summary || "",
    type: record?.type || "Unknown",
    category: String(record?.category || "").trim() || "Uncategorised",
    reportGroup: classifyReportGroup(record),
    reportGroupLabel: reportGroupLabel(classifyReportGroup(record)),
    status: record?.status || "Unknown",
    statusCategory: record?.statusCategory || null,
    project: record?.project || record?.projectName || null,
    projectKey: record?.projectKey || null,
    assignee: record?.assignee || "Unassigned",
    assigneeId: record?.assigneeId || null,
    created: created ? created.toISOString() : null,
    updated: updated ? updated.toISOString() : null,
    dueDate: dueDate ? utcDayKey(dueDate) : null,
    resolutionDate: resolutionDate ? resolutionDate.toISOString() : null,
    completionDate: completionDate ? completionDate.toISOString() : null,
    estimateHours,
    totalActualHours,
    periodActualHours,
    periodWorklogCount: periodWorklogs.length,
    createdInPeriod,
    completedInPeriod,
    completedForAssignee,
    completed: done,
    workedInPeriod: periodWorklogs.length > 0,
    ownedAtReference,
    newlyAssigned,
    assignedInPeriod,
    delivery: delivery.status,
    delayDays: delivery.delayDays,
    jiraUrl: record?.jiraUrl || null,
  };
}

function groupRawCategories(tickets) {
  const map = new Map();
  for (const ticket of tickets) {
    const label = ticket.category || "Uncategorised";
    if (!map.has(label)) {
      map.set(label, { label, tickets: 0, hours: 0, worklogs: 0 });
    }
    const row = map.get(label);
    row.tickets += 1;
    row.hours += ticket.periodActualHours;
    row.worklogs += ticket.periodWorklogCount;
  }
  return Array.from(map.values()).sort((a, b) => b.hours - a.hours || b.tickets - a.tickets);
}

function groupReportGroups(tickets) {
  const map = new Map(REPORT_GROUPS.map((group) => [group.key, { ...group, tickets: 0, hours: 0 }]));
  for (const ticket of tickets) {
    const row = map.get(ticket.reportGroup) || map.get("other");
    row.tickets += 1;
    row.hours += ticket.periodActualHours;
  }
  return Array.from(map.values());
}

function groupIssueTypes(tickets) {
  const map = new Map();
  for (const ticket of tickets) {
    const label = ticket.type || "Unknown";
    if (!map.has(label)) map.set(label, { label, tickets: 0, hours: 0 });
    const row = map.get(label);
    row.tickets += 1;
    row.hours += ticket.periodActualHours;
  }
  return Array.from(map.values()).sort((a, b) => b.tickets - a.tickets || b.hours - a.hours);
}

const DELIVERY_RANK = { delayed: 0, overdue: 0, on_time: 1, no_due_date: 2, in_progress: 3 };

export function summarizeRecords(
  records,
  { start, end, now = new Date(), assigneeId = null, referenceAt = null } = {}
) {
  const tickets = (records || [])
    .map((record) => summarizeTicket(record, { start, end, now, assigneeId, referenceAt }))
    .sort(
      (a, b) =>
        (DELIVERY_RANK[a.delivery] ?? 4) - (DELIVERY_RANK[b.delivery] ?? 4) ||
        b.periodActualHours - a.periodActualHours ||
        String(a.key).localeCompare(String(b.key))
    );

  const completedTickets = tickets.filter((ticket) => ticket.completedForAssignee);
  const completedWithDue = completedTickets.filter((ticket) => ticket.dueDate);
  const onTime = completedWithDue.filter((ticket) => ticket.delivery === "on_time").length;
  const delayed = completedWithDue.filter((ticket) => ticket.delivery === "delayed").length;
  const noDueDate = completedTickets.filter((ticket) => ticket.delivery === "no_due_date").length;
  const overdue = tickets.filter((ticket) => ticket.delivery === "overdue").length;
  const delayedDays = completedWithDue
    .filter((ticket) => ticket.delivery === "delayed")
    .map((ticket) => ticket.delayDays);

  const completedEstimateHours = completedTickets.reduce((sum, t) => sum + t.estimateHours, 0);
  const completedActualHours = completedTickets.reduce((sum, t) => sum + t.totalActualHours, 0);
  const estimateHours = tickets.reduce((sum, t) => sum + t.estimateHours, 0);
  const effortHours = tickets.reduce((sum, t) => sum + t.periodActualHours, 0);
  const worklogCount = tickets.reduce((sum, t) => sum + t.periodWorklogCount, 0);
  const hasEstimate = completedEstimateHours > 0;

  return {
    tickets,
    metrics: {
      activeTickets: tickets.length,
      assigned: tickets.length,
      newAssigned: tickets.filter((ticket) => ticket.newlyAssigned).length,
      completed: completedTickets.length,
      workedTickets: tickets.filter((ticket) => ticket.workedInPeriod).length,
      worklogCount,
      effortHours,
      estimateHours,
      completedEstimateHours,
      completedActualHours,
      estimateVarianceHours: hasEstimate ? completedActualHours - completedEstimateHours : null,
      estimateVariancePct: hasEstimate
        ? ((completedActualHours - completedEstimateHours) / completedEstimateHours) * 100
        : null,
      estimatedCompleted: completedTickets.filter((ticket) => ticket.estimateHours > 0).length,
      unestimatedCompleted: completedTickets.filter((ticket) => !ticket.estimateHours).length,
      onTime,
      delayed,
      noDueDate,
      overdue,
      inProgress: tickets.filter(
        (ticket) => !ticket.completedForAssignee && ticket.delivery === "in_progress"
      ).length,
      completedWithDue: completedWithDue.length,
      deliveryRate: onTime + delayed > 0 ? (onTime / (onTime + delayed)) * 100 : null,
      avgDelayDays:
        delayedDays.length > 0
          ? delayedDays.reduce((sum, days) => sum + days, 0) / delayedDays.length
          : null,
      projects: new Set(tickets.map((ticket) => ticket.projectKey).filter(Boolean)).size,
    },
    rawCategories: groupRawCategories(tickets),
    groups: groupReportGroups(tickets),
    issueTypes: groupIssueTypes(tickets),
  };
}

function scopeRecords(records, start, end, assigneeId = null, referenceAt = null) {
  const ownershipAt = toDate(referenceAt) || new Date();
  return (records || []).filter((record) => {
    const spans = recordAssigneeSpans(record);

    if (assigneeId) {
      // Only tickets owned at the reference time belong to this person.
      // Historical assignments are used for "newly assigned", not for scope.
      if (!ownedAt(record, assigneeId, ownershipAt)) return false;
      const worked = worklogsFor(record, start, end).length > 0;
      return (
        newlyAssignedInPeriod(record, assigneeId, start, end) ||
        inRange(record?.created, start, end) ||
        inRange(record?.resolutionDate, start, end) ||
        worked
      );
    }

    if (inRange(record?.created, start, end)) return true;
    if (inRange(record?.resolutionDate, start, end)) return true;
    if (
      (Array.isArray(record?.worklogs) ? record.worklogs : []).some((log) =>
        inRange(log?.started, start, end)
      )
    ) {
      return true;
    }
    return spans.some((span) => spanStartsInPeriod(span, start, end));
  });
}

export function buildIndividualSummary(records, assigneeId, periodInput, { now = new Date() } = {}) {
  const period =
    typeof periodInput === "string"
      ? resolveReportPeriod({ week: periodInput, now })
      : periodInput;
  if (!period?.start || !period?.end) {
    throw new Error(`Invalid report period: ${periodInput?.key || periodInput}`);
  }

  const start = new Date(period.start);
  const end = new Date(period.end);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start >= end) {
    throw new Error(`Invalid report period: ${periodInput?.key || periodInput}`);
  }

  const normalizedPeriod = {
    type: period.type || "custom",
    key:
      period.key ||
      `${utcDayKey(start)}_${utcDayKey(new Date(end.getTime() - DAY_MS))}`,
    label: period.label || customPeriodLabel(start, end),
    shortLabel: period.shortLabel || period.label || customPeriodLabel(start, end),
    start: start.toISOString(),
    end: end.toISOString(),
    startKey: period.startKey || utcDayKey(start),
    endKey: period.endKey || utcDayKey(new Date(end.getTime() - DAY_MS)),
  };

  const referenceAt = reportReferenceAt(normalizedPeriod, now);
  const periodEnded = end.getTime() <= now.getTime();
  const scoped = scopeRecords(records, start, end, assigneeId, referenceAt);
  const summary = summarizeRecords(scoped, { start, end, now, assigneeId, referenceAt });

  return {
    assigneeId,
    period: normalizedPeriod,
    // Backwards-compatible alias for callers that still read `report.week`.
    week: normalizedPeriod,
    referenceAt: referenceAt.toISOString(),
    periodEnded,
    ...summary,
  };
}

function topGroup(groups) {
  return [...(groups || [])].sort((a, b) => b.hours - a.hours || b.tickets - a.tickets)[0] || null;
}

function topCategory(categories) {
  return categories?.[0] || null;
}

export function weeksInMonth(value) {
  const range = monthRange(value);
  if (!range) return [];
  const startKey = isoWeekKey(range.start);
  const endKey = isoWeekKey(new Date(range.end.getTime() - DAY_MS));
  const weeks = [];
  let cursor = isoWeekRange(startKey)?.start;
  const last = isoWeekRange(endKey)?.start;
  if (!cursor || !last) return weeks;
  while (cursor <= last) {
    const key = isoWeekKey(cursor);
    const weekRange = isoWeekRange(key);
    const intersectStart = weekRange.start > range.start ? weekRange.start : range.start;
    const intersectEnd = weekRange.end < range.end ? weekRange.end : range.end;
    if (intersectStart < intersectEnd) {
      weeks.push({
        key,
        label: `W${key.slice(-2)}`,
        rangeLabel: shortWeekLabel(key),
        start: intersectStart.toISOString(),
        end: intersectEnd.toISOString(),
      });
    }
    cursor = new Date(cursor.getTime() + 7 * DAY_MS);
  }
  return weeks;
}

export function buildTeamSummary(records, monthKeyValue, { now = new Date(), users = [] } = {}) {
  const range = monthRange(monthKeyValue);
  if (!range) throw new Error(`Invalid month: ${monthKeyValue}`);

  const referenceAt = reportReferenceAt({ end: range.end }, now);
  const scoped = scopeRecords(records, range.start, range.end);
  const overall = summarizeRecords(scoped, {
    start: range.start,
    end: range.end,
    now,
    referenceAt,
  });

  const userMap = new Map((users || []).map((user) => [user.accountId, user]));
  const byAssignee = new Map();
  for (const record of scoped) {
    const id = assigneeAt(record, referenceAt) || record.assigneeId || "__unassigned__";
    if (!byAssignee.has(id)) byAssignee.set(id, []);
    byAssignee.get(id).push(record);
  }

  const members = Array.from(byAssignee.entries())
    .map(([assigneeId, memberRecords]) => {
      const summaryId = assigneeId === "__unassigned__" ? null : assigneeId;
      const summary = summarizeRecords(memberRecords, {
        start: range.start,
        end: range.end,
        now,
        assigneeId: summaryId,
        referenceAt,
      });
      const user = userMap.get(assigneeId);
      const first = memberRecords[0];
      const spanName = memberRecords
        .flatMap((record) => recordAssigneeSpans(record))
        .find((span) => span?.accountId === assigneeId)?.displayName;
      return {
        assigneeId,
        assignee:
          user?.displayName ||
          spanName ||
          (assigneeId === "__unassigned__" ? "Unassigned" : first?.assignee) ||
          "Unassigned",
        emailAddress: user?.emailAddress || null,
        avatarUrl: user?.avatarUrl || first?.avatarUrl || null,
        ...summary.metrics,
        topGroup: topGroup(summary.groups),
        topCategory: topCategory(summary.rawCategories),
      };
    })
    .filter(
      (member) =>
        member.assigned > 0 ||
        member.completed > 0 ||
        member.effortHours > 0 ||
        member.overdue > 0
    )
    .sort(
      (a, b) =>
        b.effortHours - a.effortHours ||
        b.completed - a.completed ||
        String(a.assignee).localeCompare(String(b.assignee))
    );

  const weekly = weeksInMonth(monthKeyValue).map((week) => {
    const start = new Date(week.start);
    const end = new Date(week.end);
    const summary = summarizeRecords(scopeRecords(scoped, start, end), {
      start,
      end,
      now,
      referenceAt: reportReferenceAt({ end }, now),
    });
    return {
      ...week,
      assigned: summary.metrics.assigned,
      completed: summary.metrics.completed,
      onTime: summary.metrics.onTime,
      delayed: summary.metrics.delayed,
      effortHours: summary.metrics.effortHours,
    };
  });

  const activeMembers = members.filter(
    (member) => member.effortHours > 0 || member.completed > 0 || member.assigned > 0
  );

  return {
    month: {
      key: monthKeyValue,
      label: monthLabel(monthKeyValue),
      start: range.start.toISOString(),
      end: range.end.toISOString(),
    },
    referenceAt: referenceAt.toISOString(),
    periodEnded: range.end.getTime() <= now.getTime(),
    totals: {
      members: activeMembers.length,
      ...overall.metrics,
    },
    members,
    weekly,
    rawCategories: overall.rawCategories,
    groups: overall.groups,
    issueTypes: overall.issueTypes,
    tickets: overall.tickets,
  };
}

function cleanText(value, max = 4000) {
  return String(value ?? "")
    .replace(/\r\n/g, "\n")
    .trim()
    .slice(0, max);
}

function cleanRating(value) {
  if (value == null || value === "") return null;
  const rating = Number(value);
  return Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : null;
}

export function normalizeAssessment(input = {}) {
  const ratings = {};
  for (const competency of COMPETENCIES) {
    const entry = input?.ratings?.[competency.key] || {};
    ratings[competency.key] = {
      rating: cleanRating(entry.rating),
      comments: cleanText(entry.comments, 4000),
    };
  }

  const explicitOverall = cleanRating(input?.overallRating);
  const average = averageRating({ ratings });

  return {
    reviewerName: cleanText(input?.reviewerName, 120),
    ratings,
    strengths: cleanText(input?.strengths, 6000),
    improvements: cleanText(input?.improvements, 6000),
    blockers: cleanText(input?.blockers, 6000),
    actions: cleanText(input?.actions, 6000),
    // When the reviewer rates competencies but leaves the overall field blank,
    // derive a whole-number overall rating instead of silently saving null.
    overallRating:
      explicitOverall ?? (average == null ? null : Math.round(average)),
  };
}

export function overallRatingValue(assessment) {
  const explicit = cleanRating(assessment?.overallRating);
  if (explicit != null) return explicit;
  const average = averageRating(assessment);
  return average == null ? null : Math.round(average);
}

export function hasAssessment(assessment) {
  if (!assessment) return false;
  if (assessment.reviewerName || assessment.strengths || assessment.improvements) return true;
  if (assessment.blockers || assessment.actions || assessment.overallRating) return true;
  return Object.values(assessment.ratings || {}).some(
    (entry) => entry?.rating != null || entry?.comments
  );
}

export function averageRating(assessment) {
  const values = Object.values(assessment?.ratings || {})
    .map((entry) => Number(entry?.rating))
    .filter((rating) => Number.isInteger(rating) && rating >= 1 && rating <= 5);
  if (!values.length) return null;
  return values.reduce((sum, rating) => sum + rating, 0) / values.length;
}
