import { subDays, startOfDay, format, parseISO } from "date-fns";
import { getCollection, COLLECTIONS } from "./db.js";

const DAY_MS = 86400000;

// Matches the "Project" category from Jira's custom Category field. Compared
// case-insensitively because the value casing varies between instances
// ("project" vs "Project").
const PROJECT_CATEGORY_MATCH = { $regex: "^project$", $options: "i" };

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Builds a case-insensitive equality condition for one category value.
function categoryMatch(value) {
  return { $regex: `^${escapeRegex(value)}$`, $options: "i" };
}

function dateString(date) {
  return format(date, "yyyy-MM-dd");
}

function monthRange(month) {
  if (!month) return null;
  const [y, m] = month.split("-").map(Number);
  if (!y || !m) return null;
  return {
    start: new Date(Date.UTC(y, m - 1, 1)),
    end: new Date(Date.UTC(y, m, 1)),
  };
}

function monthLabel(month) {
  if (!month) return month;
  const [y, m] = month.split("-");
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, 1));
  return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

// Builds a Mongo $match condition for an assignee filter. Values may include
// accountIds and the "__unassigned__" sentinel (matching issues with a null
// assignee). Returns null when no assignees are selected.
function assigneeMatch(assignees) {
  if (!assignees || assignees.length === 0) return null;
  const hasUnassigned = assignees.includes("__unassigned__");
  const ids = assignees.filter((a) => a !== "__unassigned__");
  const conds = [];
  if (ids.length) conds.push({ "assignee.accountId": { $in: ids } });
  if (hasUnassigned) conds.push({ assignee: null });
  if (conds.length === 0) return null;
  return conds.length === 1 ? conds[0] : { $or: conds };
}

// Months in which a ticket is part of the cohort: its created month plus every
// month where it has a worklog started. Used for the Month filter dropdown.
const MONTH_FACET_STAGES = [
  {
    $project: {
      createdMonth: {
        $dateToString: { format: "%Y-%m", date: "$created", timezone: "UTC" },
      },
      workMonths: {
        $map: {
          input: "$worklogs",
          as: "w",
          in: {
            $dateToString: { format: "%Y-%m", date: "$$w.started", timezone: "UTC" },
          },
        },
      },
    },
  },
  {
    $project: {
      months: { $setUnion: [["$createdMonth"], "$workMonths"] },
    },
  },
  { $unwind: "$months" },
  { $match: { months: { $ne: null } } },
  { $group: { _id: "$months", count: { $sum: 1 } } },
];

export function buildSeriesMap(rows, keyField) {
  const map = new Map();
  for (const row of rows) {
    map.set(String(row._id), row.count || 0);
  }
  return map;
}

export function fillDailySeries(days, createdRows, resolvedRows) {
  const createdMap = buildSeriesMap(createdRows);
  const resolvedMap = buildSeriesMap(resolvedRows);
  const start = startOfDay(subDays(new Date(), days - 1));
  const out = [];
  for (let i = 0; i < days; i++) {
    const day = new Date(start.getTime() + i * DAY_MS);
    const label = dateString(day);
    out.push({
      date: label,
      created: createdMap.get(label) || 0,
      resolved: resolvedMap.get(label) || 0,
    });
  }
  return out;
}

export async function getOverviewStats() {
  const issues = await getCollection(COLLECTIONS.issues);
  const projects = await getCollection(COLLECTIONS.projects);
  const users = await getCollection(COLLECTIONS.users);

  const sevenDaysAgo = subDays(new Date(), 7);
  const start30 = startOfDay(subDays(new Date(), 29));

  const [faceted] = await issues
    .aggregate([
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                total: { $sum: 1 },
                open: { $sum: { $cond: [{ $ne: ["$statusCategory", "done"] }, 1, 0] } },
                done: { $sum: { $cond: [{ $eq: ["$statusCategory", "done"] }, 1, 0] } },
                inProgress: {
                  $sum: { $cond: [{ $eq: ["$statusCategory", "indeterminate"] }, 1, 0] },
                },
                totalTimeSpentSec: { $sum: { $ifNull: ["$timeSpentSec", 0] } },
                avgTimeSpentSec: { $avg: { $ifNull: ["$timeSpentSec", 0] } },
                unassigned: { $sum: { $cond: [{ $eq: ["$assignee", null] }, 1, 0] } },
              },
            },
          ],
          resolution: [
            { $match: { created: { $ne: null }, resolutionDate: { $ne: null } } },
            {
              $group: {
                _id: null,
                avgResolutionDays: {
                  $avg: { $divide: [{ $subtract: ["$resolutionDate", "$created"] }, DAY_MS] },
                },
              },
            },
          ],
          created7d: [
            { $match: { created: { $gte: sevenDaysAgo } } },
            { $count: "n" },
          ],
          resolved7d: [
            { $match: { resolutionDate: { $gte: sevenDaysAgo } } },
            { $count: "n" },
          ],
          statusCategoryDistribution: [
            {
              $group: {
                _id: "$statusCategory",
                count: { $sum: 1 },
              },
            },
            { $sort: { count: -1 } },
          ],
          statusDistribution: [
            {
              $group: {
                _id: "$status",
                count: { $sum: 1 },
              },
            },
            { $sort: { count: -1 } },
          ],
          priorityDistribution: [
            {
              $group: {
                _id: { $ifNull: ["$priority", "None"] },
                count: { $sum: 1 },
              },
            },
            { $sort: { count: -1 } },
          ],
          typeDistribution: [
            {
              $group: {
                _id: "$type",
                count: { $sum: 1 },
              },
            },
            { $sort: { count: -1 } },
          ],
          createdSeries: [
            { $match: { created: { $gte: start30 } } },
            {
              $group: {
                _id: { $dateToString: { format: "%Y-%m-%d", date: "$created", timezone: "UTC" } },
                count: { $sum: 1 },
              },
            },
          ],
          resolvedSeries: [
            { $match: { resolutionDate: { $gte: start30 } } },
            {
              $group: {
                _id: {
                  $dateToString: { format: "%Y-%m-%d", date: "$resolutionDate", timezone: "UTC" },
                },
                count: { $sum: 1 },
              },
            },
          ],
          topProjects: [
            {
              $group: {
                _id: { $ifNull: ["$projectKey", "Unknown"] },
                name: { $first: "$projectName" },
                total: { $sum: 1 },
                open: {
                  $sum: { $cond: [{ $ne: ["$statusCategory", "done"] }, 1, 0] },
                },
                timeSpentSec: { $sum: { $ifNull: ["$timeSpentSec", 0] } },
              },
            },
            { $sort: { total: -1 } },
            { $limit: 10 },
          ],
          topAssignees: [
            { $match: { "assignee.accountId": { $ne: null } } },
            {
              $group: {
                _id: "$assignee.accountId",
                displayName: { $first: "$assignee.displayName" },
                avatarUrl: { $first: "$assignee.avatarUrl" },
                open: {
                  $sum: { $cond: [{ $ne: ["$statusCategory", "done"] }, 1, 0] },
                },
                total: { $sum: 1 },
                timeSpentSec: { $sum: { $ifNull: ["$timeSpentSec", 0] } },
              },
            },
            { $sort: { open: -1, total: -1 } },
            { $limit: 10 },
          ],
        },
      },
    ])
    .toArray();

  const totals = faceted.totals?.[0] || {};
  const resolution = faceted.resolution?.[0];

  const [projectCount, userCount] = await Promise.all([
    projects.countDocuments(),
    users.countDocuments(),
  ]);

  const total = totals.total || 0;

  return {
    kpis: {
      projects: projectCount,
      users: userCount,
      tickets: total,
      open: totals.open || 0,
      done: totals.done || 0,
      inProgress: totals.inProgress || 0,
      unassigned: totals.unassigned || 0,
      totalTimeSpentSec: totals.totalTimeSpentSec || 0,
      avgTimeSpentSec: totals.avgTimeSpentSec || 0,
      avgResolutionDays: resolution?.avgResolutionDays ?? null,
      created7d: faceted.created7d?.[0]?.n || 0,
      resolved7d: faceted.resolved7d?.[0]?.n || 0,
      completionRate: total ? Math.round((totals.done / total) * 1000) / 10 : 0,
    },
    timeSeries: fillDailySeries(30, faceted.createdSeries || [], faceted.resolvedSeries || []),
    statusCategoryDistribution: (faceted.statusCategoryDistribution || []).map((row) => ({
      name: row._id,
      count: row.count,
    })),
    statusDistribution: (faceted.statusDistribution || []).map((row) => ({
      name: row._id,
      count: row.count,
    })),
    priorityDistribution: (faceted.priorityDistribution || []).map((row) => ({
      name: row._id,
      count: row.count,
    })),
    typeDistribution: (faceted.typeDistribution || []).map((row) => ({
      name: row._id,
      count: row.count,
    })),
    topProjects: (faceted.topProjects || []).map((row) => ({
      key: row._id,
      name: row.name || row._id,
      total: row.total,
      open: row.open,
      timeSpentSec: row.timeSpentSec,
    })),
    topAssignees: (faceted.topAssignees || []).map((row) => ({
      accountId: row._id,
      displayName: row.displayName || "Unknown",
      avatarUrl: row.avatarUrl,
      total: row.total,
      open: row.open,
      timeSpentSec: row.timeSpentSec,
    })),
  };
}

export async function getProjectsList({ month = "" } = {}) {
  const projects = await getCollection(COLLECTIONS.projects);
  const issues = await getCollection(COLLECTIONS.issues);

  const range = month ? monthRange(month) : null;
  // The Projects board is scoped to the "Project" category. When a month is
  // selected, a ticket belongs to it if it was created that month OR had a
  // worklog started that month (tickets carried over from previous months
  // still being worked are included).
  const cohort = {
    category: PROJECT_CATEGORY_MATCH,
    ...(range
      ? {
          $or: [
            { created: { $gte: range.start, $lt: range.end } },
            { "worklogs.started": { $gte: range.start, $lt: range.end } },
          ],
        }
      : {}),
  };

  const [projectRows, [faceted], [monthsFaceted]] = await Promise.all([
    projects.find({}).sort({ key: 1 }).toArray(),
    issues
      .aggregate([
        { $match: cohort },
        {
          $facet: {
            counts: [
              {
                $group: {
                  _id: { $ifNull: ["$projectKey", "Unknown"] },
                  total: { $sum: 1 },
                  open: { $sum: { $cond: [{ $ne: ["$statusCategory", "done"] }, 1, 0] } },
                  done: { $sum: { $cond: [{ $eq: ["$statusCategory", "done"] }, 1, 0] } },
                  inProgress: {
                    $sum: { $cond: [{ $eq: ["$statusCategory", "indeterminate"] }, 1, 0] },
                  },
                  lastUpdated: { $max: "$updated" },
                  createdMin: { $min: "$created" },
                },
              },
              { $sort: { total: -1 } },
            ],
            hours: [
              { $unwind: "$worklogs" },
              ...(range
                ? [{ $match: { "worklogs.started": { $gte: range.start, $lt: range.end } } }]
                : []),
              {
                $group: {
                  _id: { $ifNull: ["$projectKey", "Unknown"] },
                  timeSpentSec: { $sum: { $ifNull: ["$worklogs.timeSpentSec", 0] } },
                },
              },
            ],
          },
        },
      ])
      .toArray(),
    issues
      .aggregate([
        { $match: { category: PROJECT_CATEGORY_MATCH } },
        {
          $facet: {
            // Count of distinct projects with at least one Project-category
            // ticket created OR worked in each month. Used for the Month
            // filter dropdown label so it reflects the number of projects
            // worked that month rather than the total ticket count.
            projectMonths: [
              {
                $project: {
                  projectKey: 1,
                  createdMonth: {
                    $dateToString: { format: "%Y-%m", date: "$created", timezone: "UTC" },
                  },
                  workMonths: {
                    $map: {
                      input: "$worklogs",
                      as: "w",
                      in: {
                        $dateToString: { format: "%Y-%m", date: "$$w.started", timezone: "UTC" },
                      },
                    },
                  },
                },
              },
              {
                $project: {
                  projectKey: 1,
                  months: { $setUnion: [["$createdMonth"], "$workMonths"] },
                },
              },
              { $unwind: "$months" },
              { $match: { months: { $ne: null }, projectKey: { $ne: null } } },
              { $group: { _id: { month: "$months", projectKey: "$projectKey" } } },
              {
                $group: {
                  _id: "$_id.month",
                  count: { $sum: 1 },
                },
              },
            ],
          },
        },
      ])
      .toArray(),
  ]);

  const aggMap = new Map((faceted.counts || []).map((row) => [row._id, row]));
  const hoursMap = new Map((faceted.hours || []).map((row) => [row._id, row.timeSpentSec || 0]));

  const rows = projectRows.map((p) => {
    const agg = aggMap.get(p.key) || {};
    const timeSpentSec = hoursMap.get(p.key) || 0;
    return {
      key: p.key,
      name: p.name,
      projectTypeKey: p.projectTypeKey,
      avatarUrl: p.avatarUrl,
      lead: p.lead,
      description: p.description,
      syncedAt: p.syncedAt,
      total: agg.total || 0,
      open: agg.open || 0,
      done: agg.done || 0,
      inProgress: agg.inProgress || 0,
      timeSpentSec,
      lastUpdated: agg.lastUpdated || null,
      createdMin: agg.createdMin || null,
      completionRate:
        (agg.total || 0) > 0 ? Math.round((agg.done / agg.total) * 1000) / 10 : 0,
    };
  });

  // When a month is selected, only surface projects that have at least one
  // Project-category ticket in the month cohort (created OR worked that month).
  // Ticket counts use the same created-OR-worked cohort, so a project with zero
  // tickets in that month is hidden from the board.
  const visibleRows = month ? rows.filter((r) => (r.total || 0) > 0) : rows;
  const counts = { total: 0, open: 0, done: 0 };
  for (const r of visibleRows) {
    counts.total += r.total || 0;
    counts.open += r.open || 0;
    counts.done += r.done || 0;
  }

  const months = (monthsFaceted.projectMonths || [])
    .map((row) => ({ value: row._id, label: monthLabel(row._id), count: row.count }))
    .sort((a, b) => a.value.localeCompare(b.value));

  return { projects: visibleRows, counts, months, filters: { category: "Project", month } };
}

export async function getProjectDetail(key, { month = "", categories = [], assignees = [] } = {}) {
  const projects = await getCollection(COLLECTIONS.projects);
  const issues = await getCollection(COLLECTIONS.issues);

  const project = await projects.findOne({ key });
  if (!project) return null;

  const cats = categories.filter(Boolean);
  const asg = assignees.filter(Boolean);
  const range = month ? monthRange(month) : null;
  const monthCohort = range
    ? {
        $or: [
          { created: { $gte: range.start, $lt: range.end } },
          { "worklogs.started": { $gte: range.start, $lt: range.end } },
        ],
      }
    : null;

  // The project detail board is scoped to the "Project" category by default.
  // Explicit categories passed via the API are matched case-insensitively too.
  const categoryConds = cats.length
    ? { $or: cats.map((c) => ({ category: categoryMatch(c) })) }
    : { category: PROJECT_CATEGORY_MATCH };

  // Base scope: all tickets for the project within the selected month. The
  // assignee filter is deliberately applied per-facet below so the assignee
  // dropdown keeps showing all assignees who worked within the
  // (category-filtered) set.
  const base = {
    projectKey: key,
    ...(monthCohort ? monthCohort : {}),
  };
  const cohort = { ...base, ...categoryConds };
  const assigneeCond = assigneeMatch(asg);

  const [[faceted], [filteredFacets], [monthsFaceted]] = await Promise.all([
    issues
      .aggregate([
        { $match: cohort },
        {
          $facet: {
            totals: [
              ...(assigneeCond ? [{ $match: assigneeCond }] : []),
              {
                $group: {
                  _id: null,
                  total: { $sum: 1 },
                  open: { $sum: { $cond: [{ $ne: ["$statusCategory", "done"] }, 1, 0] } },
                  done: { $sum: { $cond: [{ $eq: ["$statusCategory", "done"] }, 1, 0] } },
                  inProgress: {
                    $sum: { $cond: [{ $eq: ["$statusCategory", "indeterminate"] }, 1, 0] },
                  },
                  unassigned: { $sum: { $cond: [{ $eq: ["$assignee", null] }, 1, 0] } },
                  lastUpdated: { $max: "$updated" },
                },
              },
            ],
            resolution: [
              ...(assigneeCond ? [{ $match: assigneeCond }] : []),
              { $match: { created: { $ne: null }, resolutionDate: { $ne: null } } },
              {
                $group: {
                  _id: null,
                  avgResolutionDays: {
                    $avg: { $divide: [{ $subtract: ["$resolutionDate", "$created"] }, DAY_MS] },
                  },
                },
              },
            ],
            statusCategoryDistribution: [
              ...(assigneeCond ? [{ $match: assigneeCond }] : []),
              { $group: { _id: "$statusCategory", count: { $sum: 1 } } },
              { $sort: { count: -1 } },
            ],
            statusDistribution: [
              ...(assigneeCond ? [{ $match: assigneeCond }] : []),
              { $group: { _id: "$status", count: { $sum: 1 } } },
              { $sort: { count: -1 } },
            ],
            priorityDistribution: [
              ...(assigneeCond ? [{ $match: assigneeCond }] : []),
              {
                $group: { _id: { $ifNull: ["$priority", "None"] }, count: { $sum: 1 } },
              },
              { $sort: { count: -1 } },
            ],
            typeDistribution: [
              ...(assigneeCond ? [{ $match: assigneeCond }] : []),
              { $group: { _id: "$type", count: { $sum: 1 } } },
              { $sort: { count: -1 } },
            ],
            assigneeDistribution: [
              ...(assigneeCond ? [{ $match: assigneeCond }] : []),
              {
                $group: {
                  _id: { $ifNull: ["$assignee.accountId", "__unassigned__"] },
                  displayName: { $first: "$assignee.displayName" },
                  avatarUrl: { $first: "$assignee.avatarUrl" },
                  open: { $sum: { $cond: [{ $ne: ["$statusCategory", "done"] }, 1, 0] } },
                  total: { $sum: 1 },
                },
              },
              { $sort: { open: -1, total: -1 } },
            ],
            hours: [
              ...(assigneeCond ? [{ $match: assigneeCond }] : []),
              { $unwind: "$worklogs" },
              ...(range
                ? [{ $match: { "worklogs.started": { $gte: range.start, $lt: range.end } } }]
                : []),
              {
                $group: {
                  _id: { $ifNull: ["$assignee.accountId", "__unassigned__"] },
                  displayName: { $first: "$assignee.displayName" },
                  avatarUrl: { $first: "$assignee.avatarUrl" },
                  timeSpentSec: { $sum: { $ifNull: ["$worklogs.timeSpentSec", 0] } },
                },
              },
            ],
          },
        },
      ])
      .toArray(),
    issues
      .aggregate([
        { $match: base },
        {
          $facet: {
            categoryFacet: [
              { $group: { _id: "$category", count: { $sum: 1 } } },
              { $sort: { count: -1 } },
            ],
            assigneeFacet: [
              { $match: categoryConds },
              {
                $group: {
                  _id: { $ifNull: ["$assignee.accountId", "__unassigned__"] },
                  displayName: { $first: "$assignee.displayName" },
                  avatarUrl: { $first: "$assignee.avatarUrl" },
                  total: { $sum: 1 },
                  open: { $sum: { $cond: [{ $ne: ["$statusCategory", "done"] }, 1, 0] } },
                },
              },
              { $sort: { total: -1 } },
            ],
          },
        },
      ])
      .toArray(),
    issues
      .aggregate([
        { $match: { projectKey: key } },
        { $facet: { months: MONTH_FACET_STAGES } },
      ])
      .toArray(),
  ]);

  const totals = faceted.totals?.[0] || {};
  const total = totals.total || 0;
  const hoursMap = new Map(
    (faceted.hours || []).map((row) => [row._id, { ...row, timeSpentSec: row.timeSpentSec || 0 }])
  );
  const totalTimeSpentSec = (faceted.hours || []).reduce((s, row) => s + (row.timeSpentSec || 0), 0);
  const months = (monthsFaceted.months || [])
    .map((row) => ({ value: row._id, label: monthLabel(row._id), count: row.count }))
    .sort((a, b) => a.value.localeCompare(b.value));

  const categoryFacet = (filteredFacets.categoryFacet || []).map((row) => ({
    value: row._id,
    label: row._id,
    count: row.count,
  }));
  const assigneeOptions = (filteredFacets.assigneeFacet || []).map((row) => ({
    value: row._id === "__unassigned__" ? "__unassigned__" : row._id,
    label: row.displayName || "Unassigned",
    accountId: row._id === "__unassigned__" ? null : row._id,
    avatarUrl: row.avatarUrl,
    count: row.total,
  }));

  return {
    project,
    kpis: {
      total,
      open: totals.open || 0,
      done: totals.done || 0,
      inProgress: totals.inProgress || 0,
      unassigned: totals.unassigned || 0,
      totalTimeSpentSec,
      avgResolutionDays: faceted.resolution?.[0]?.avgResolutionDays ?? null,
      lastUpdated: totals.lastUpdated || null,
      completionRate: total ? Math.round((totals.done / total) * 1000) / 10 : 0,
    },
    statusCategoryDistribution: (faceted.statusCategoryDistribution || []).map((row) => ({
      name: row._id,
      count: row.count,
    })),
    statusDistribution: (faceted.statusDistribution || []).map((row) => ({
      name: row._id,
      count: row.count,
    })),
    priorityDistribution: (faceted.priorityDistribution || []).map((row) => ({
      name: row._id,
      count: row.count,
    })),
    typeDistribution: (faceted.typeDistribution || []).map((row) => ({
      name: row._id,
      count: row.count,
    })),
    assigneeDistribution: (faceted.assigneeDistribution || []).map((row) => ({
      accountId: row._id === "__unassigned__" ? null : row._id,
      displayName: row.displayName || "Unassigned",
      avatarUrl: row.avatarUrl,
      open: row.open,
      total: row.total,
      timeSpentSec: hoursMap.get(row._id)?.timeSpentSec || 0,
    })),
    timeByAssignee: (faceted.hours || []).map((row) => ({
      accountId: row._id === "__unassigned__" ? null : row._id,
      displayName: row.displayName || "Unassigned",
      avatarUrl: row.avatarUrl,
      timeSpentSec: row.timeSpentSec || 0,
    })),
    categories: categoryFacet,
    assigneeOptions,
    months,
    filters: { category: "Project", month },
  };
}

export async function getProjectHealth({ month = "", project = "" } = {}) {
  const issues = await getCollection(COLLECTIONS.issues);

  const range = month ? monthRange(month) : null;
  const monthCohort = range
    ? {
        $or: [
          { created: { $gte: range.start, $lt: range.end } },
          { "worklogs.started": { $gte: range.start, $lt: range.end } },
        ],
      }
    : null;

  // The client/project filter options and the month facet stay scoped to the
  // "Project" category but NOT to the selected project, so the dropdowns keep
  // showing everything relevant to the chosen month.
  const scope = {
    category: PROJECT_CATEGORY_MATCH,
    ...(monthCohort ? monthCohort : {}),
  };
  const cohort = {
    ...scope,
    ...(project ? { projectKey: project } : {}),
  };

  const [facetedRows, projectRows, monthsFacetedRows] = await Promise.all([
    issues
      .aggregate([
        { $match: cohort },
        {
          $facet: {
            estimates: [
              {
                $group: {
                  _id: "$projectKey",
                  client: { $first: "$projectName" },
                  tickets: { $sum: 1 },
                  originalEstimateSec: { $sum: { $ifNull: ["$originalEstimateSec", 0] } },
                },
              },
            ],
            loggedHours: [
              { $unwind: "$worklogs" },
              ...(range
                ? [{ $match: { "worklogs.started": { $gte: range.start, $lt: range.end } } }]
                : []),
              {
                $group: {
                  _id: "$projectKey",
                  timeSpentSec: { $sum: { $ifNull: ["$worklogs.timeSpentSec", 0] } },
                },
              },
            ],
            assigneeByClient: [
              { $unwind: "$worklogs" },
              ...(range
                ? [{ $match: { "worklogs.started": { $gte: range.start, $lt: range.end } } }]
                : []),
              {
                $group: {
                  _id: {
                    projectKey: "$projectKey",
                    assignee: { $ifNull: ["$assignee.accountId", "__unassigned__"] },
                  },
                  client: { $first: "$projectName" },
                  displayName: { $first: { $ifNull: ["$assignee.displayName", "Unassigned"] } },
                  avatarUrl: { $first: "$assignee.avatarUrl" },
                  timeSpentSec: { $sum: { $ifNull: ["$worklogs.timeSpentSec", 0] } },
                },
              },
            ],
            hoursBrief: [
              {
                $project: {
                  key: 1,
                  summary: 1,
                  projectName: 1,
                  projectKey: 1,
                  originalEstimateSec: 1,
                  wl: {
                    $map: {
                      input: "$worklogs",
                      as: "w",
                      in: { started: "$$w.started", timeSpentSec: "$$w.timeSpentSec" },
                    },
                  },
                },
              },
              { $unwind: { path: "$wl", preserveNullAndEmptyArrays: true } },
              ...(range
                ? [{ $match: { "wl.started": { $gte: range.start, $lt: range.end } } }]
                : []),
              {
                $group: {
                  _id: "$key",
                  summary: { $first: "$summary" },
                  client: { $first: "$projectName" },
                  projectKey: { $first: "$projectKey" },
                  originalEstimateSec: { $first: "$originalEstimateSec" },
                  timeSpentSec: { $sum: { $ifNull: ["$wl.timeSpentSec", 0] } },
                },
              },
              { $sort: { timeSpentSec: -1 } },
              { $limit: 500 },
            ],
          },
        },
      ])
      .toArray(),
    issues
      .aggregate([
        { $match: scope },
        {
          $group: {
            _id: "$projectKey",
            name: { $first: "$projectName" },
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
      ])
      .toArray(),
    issues
      .aggregate([
        { $match: { category: PROJECT_CATEGORY_MATCH } },
        { $facet: { months: MONTH_FACET_STAGES } },
      ])
      .toArray(),
  ]);

  const [faceted] = facetedRows;
  const [monthsFaceted] = monthsFacetedRows;

  const estMap = new Map((faceted.estimates || []).map((r) => [String(r._id), r]));
  const loggedMap = new Map(
    (faceted.loggedHours || []).map((r) => [String(r._id), r.timeSpentSec || 0])
  );
  const projectKeys = new Set([...estMap.keys(), ...loggedMap.keys()]);

  const estimateVsActual = [...projectKeys]
    .map((k) => ({
      projectKey: k === "null" ? null : k,
      client: estMap.get(k)?.client || k || "Unknown",
      tickets: estMap.get(k)?.tickets || 0,
      originalEstimateSec: estMap.get(k)?.originalEstimateSec || 0,
      timeSpentSec: loggedMap.get(k) || 0,
    }))
    .sort((a, b) => b.timeSpentSec - a.timeSpentSec);

  const assigneeByClient = (faceted.assigneeByClient || [])
    .map((r) => ({
      projectKey: r._id?.projectKey ?? null,
      client: r.client || r._id?.projectKey || "Unknown",
      assignee: r._id?.assignee === "__unassigned__" ? null : r._id?.assignee,
      displayName: r.displayName || "Unassigned",
      avatarUrl: r.avatarUrl,
      timeSpentSec: r.timeSpentSec || 0,
    }))
    .filter((r) => r.timeSpentSec > 0)
    .sort((a, b) => b.timeSpentSec - a.timeSpentSec);

  const hoursBrief = (faceted.hoursBrief || [])
    .map((r) => ({
      key: r._id,
      summary: r.summary || "",
      client: r.client || r.projectKey || "Unknown",
      projectKey: r.projectKey ?? null,
      originalEstimateSec: r.originalEstimateSec || 0,
      timeSpentSec: r.timeSpentSec || 0,
    }))
    .filter((r) => r.timeSpentSec > 0);

  const months = (monthsFaceted.months || [])
    .map((row) => ({ value: row._id, label: monthLabel(row._id), count: row.count }))
    .sort((a, b) => a.value.localeCompare(b.value));

  const projects = (projectRows || []).map((r) => ({
    value: String(r._id),
    label: r.name || String(r._id) || "Unknown",
    count: r.count,
  }));

  return {
    counts: {
      tickets: estimateVsActual.reduce((s, r) => s + r.tickets, 0),
      originalEstimateSec: estimateVsActual.reduce((s, r) => s + r.originalEstimateSec, 0),
      timeSpentSec: estimateVsActual.reduce((s, r) => s + r.timeSpentSec, 0),
      projects: projects.length,
    },
    estimateVsActual,
    assigneeByClient,
    hoursBrief,
    months,
    projects,
    filters: { category: "Project", month, project },
  };
}

export async function getTickets({
  page = 1,
  pageSize = 25,
  search = "",
  status = "",
  assignee = "",
  priority = "",
  project = "",
  type = "",
  category = "",
  month = "",
  sortBy = "updated",
  sortDir = "desc",
} = {}) {
  const issues = await getCollection(COLLECTIONS.issues);
  const filter = {};

  if (status) filter.status = status;
  if (project) filter.projectKey = project;
  if (priority) filter.priority = priority;
  if (type) filter.type = type;
  if (category) filter.category = categoryMatch(category);
  if (month) {
    const range = monthRange(month);
    if (range) {
      filter.$and = [
        {
          $or: [
            { created: { $gte: range.start, $lt: range.end } },
            { "worklogs.started": { $gte: range.start, $lt: range.end } },
          ],
        },
      ];
    }
  }
  if (assignee) {
    if (assignee === "__unassigned__") {
      filter.assignee = null;
    } else {
      filter["assignee.accountId"] = assignee;
    }
  }
  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ summary: regex }, { key: regex }, { "assignee.displayName": regex }];
  }

  const sortable = new Set(["key", "created", "updated", "resolutionDate", "timeSpentSec", "priority"]);
  const sortField = sortable.has(sortBy) ? sortBy : "updated";
  const sortDirVal = sortDir === "asc" ? 1 : -1;

  const skip = Math.max(0, (Number(page) || 1) - 1) * pageSize;
  const [total, items] = await Promise.all([
    issues.countDocuments(filter),
    issues
      .find(filter, { sort: { [sortField]: sortDirVal } })
      .skip(skip)
      .limit(pageSize)
      .toArray(),
  ]);

  const normalizedItems = items.map((issue) => ({
    ...issue,
    worklogs: issue.worklogs || [],
  }));

  return {
    items: normalizedItems,
    pagination: {
      page: Number(page) || 1,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };
}

export async function getTicketFacets({ month = "" } = {}) {
  const issues = await getCollection(COLLECTIONS.issues);
  const range = month ? monthRange(month) : null;
  const monthMatch = range
    ? {
        $or: [
          { created: { $gte: range.start, $lt: range.end } },
          { "worklogs.started": { $gte: range.start, $lt: range.end } },
        ],
      }
    : null;
  const [faceted] = await issues
    .aggregate([
      ...(monthMatch ? [{ $match: monthMatch }] : []),
      {
        $facet: {
          statuses: [{ $group: { _id: "$status", count: { $sum: 1 } } }, { $sort: { count: -1 } }],
          priorities: [
            { $group: { _id: { $ifNull: ["$priority", "None"] }, count: { $sum: 1 } } },
            { $sort: { count: -1 } },
          ],
          projects: [
            { $group: { _id: "$projectKey", name: { $first: "$projectName" }, count: { $sum: 1 } } },
            { $sort: { count: -1 } },
          ],
          types: [{ $group: { _id: "$type", count: { $sum: 1 } } }, { $sort: { count: -1 } }],
          categories: [{ $group: { _id: "$category", count: { $sum: 1 } } }, { $sort: { count: -1 } }],
          assignees: [
            {
              $group: {
                _id: { $ifNull: ["$assignee.accountId", "__unassigned__"] },
                displayName: { $first: "$assignee.displayName" },
                avatarUrl: { $first: "$assignee.avatarUrl" },
                count: { $sum: 1 },
              },
            },
            { $sort: { count: -1 } },
          ],
        },
      },
    ])
    .toArray();

  return {
    statuses: (faceted.statuses || []).map((row) => ({ name: row._id, count: row.count })),
    priorities: (faceted.priorities || []).map((row) => ({ name: row._id, count: row.count })),
    projects: (faceted.projects || []).map((row) => ({
      key: row._id,
      name: row.name || row._id,
      count: row.count,
    })),
    types: (faceted.types || []).map((row) => ({ name: row._id, count: row.count })),
    categories: (faceted.categories || [])
      .filter((row) => row._id != null)
      .map((row) => ({ name: row._id, count: row.count })),
    assignees: (faceted.assignees || []).map((row) => ({
      accountId: row._id === "__unassigned__" ? null : row._id,
      displayName: row.displayName || "Unassigned",
      avatarUrl: row.avatarUrl,
      count: row.count,
    })),
  };
}

export async function getUsersList() {
  const users = await getCollection(COLLECTIONS.users);
  const issues = await getCollection(COLLECTIONS.issues);

  const [userRows, aggRows] = await Promise.all([
    users.find({}).sort({ displayName: 1 }).toArray(),
    issues
      .aggregate([
        {
          $group: {
            _id: "$assignee.accountId",
            displayName: { $first: "$assignee.displayName" },
            avatarUrl: { $first: "$assignee.avatarUrl" },
            open: { $sum: { $cond: [{ $ne: ["$statusCategory", "done"] }, 1, 0] } },
            done: { $sum: { $cond: [{ $eq: ["$statusCategory", "done"] }, 1, 0] } },
            inProgress: {
              $sum: { $cond: [{ $eq: ["$statusCategory", "indeterminate"] }, 1, 0] } },
            total: { $sum: 1 },
            timeSpentSec: { $sum: { $ifNull: ["$timeSpentSec", 0] } },
            lastActivity: { $max: "$updated" },
          },
        },
      ])
      .toArray(),
  ]);

  const aggMap = new Map(aggRows.map((row) => [row._id, row]));

  const rows = userRows.map((u) => {
    const agg = aggMap.get(u.accountId) || {};
    const total = agg.total || 0;
    return {
      accountId: u.accountId,
      displayName: u.displayName,
      emailAddress: u.emailAddress,
      active: u.active,
      avatarUrl: u.avatarUrl,
      timeZone: u.timeZone,
      total,
      open: agg.open || 0,
      done: agg.done || 0,
      inProgress: agg.inProgress || 0,
      timeSpentSec: agg.timeSpentSec || 0,
      lastActivity: agg.lastActivity || null,
      completionRate: total ? Math.round((agg.done / total) * 1000) / 10 : 0,
    };
  });

  const unassigned = aggMap.get(null) || {};
  const totals = rows.reduce(
    (acc, row) => {
      acc.total += row.total;
      acc.open += row.open;
      acc.done += row.done;
      acc.timeSpentSec += row.timeSpentSec;
      return acc;
    },
    { total: 0, open: 0, done: 0, timeSpentSec: 0 }
  );

  return { users: rows, totals, unassigned: { ...unassigned, displayName: "Unassigned" } };
}

export async function getRecentTickets(projectKey = null, limit = 8) {
  const issues = await getCollection(COLLECTIONS.issues);
  const filter = projectKey ? { projectKey } : {};
  return issues.find(filter, { sort: { updated: -1 } }).limit(limit).toArray();
}

export async function getTicketAnalyticsRecords() {
  const issues = await getCollection(COLLECTIONS.issues);
  return issues
    .find(
      {},
      {
        projection: {
          key: 1,
          summary: 1,
          status: 1,
          statusCategory: 1,
          projectKey: 1,
          projectName: 1,
          assignee: 1,
          components: 1,
          labels: 1,
          type: 1,
          timeSpentSec: 1,
          created: 1,
          updated: 1,
          category: 1,
          worklogs: 1,
          worklogCount: 1,
        },
      }
    )
    .toArray();
}

// Issues that belong to a report period: created, resolved or worked in the
// range. When assigneeId is provided the query is scoped to that person, which
// keeps weekly report loads small.
export async function getPerformanceReportRecords({
  start,
  end,
  assigneeId,
  referenceAt,
} = {}) {
  const issues = await getCollection(COLLECTIONS.issues);
  const filter = {};

  if (start && end) {
    if (assigneeId) {
      // Ownership is resolved at the report reference time: now while the
      // period is open, or the last moment of a closed period. A ticket
      // reassigned to someone else therefore leaves the old owner's report.
      const now = new Date();
      const endDate = new Date(end);
      const reference = referenceAt
        ? new Date(referenceAt)
        : new Date(Math.min(now.getTime(), endDate.getTime() - 1));
      filter.$and = [
        {
          $or: [
            {
              assigneeSpans: {
                $elemMatch: { accountId: assigneeId, from: { $lt: reference }, to: null },
              },
            },
            {
              assigneeSpans: {
                $elemMatch: {
                  accountId: assigneeId,
                  from: { $lt: reference },
                  to: { $gt: reference },
                },
              },
            },
            // Compatibility for issues synced before assignment history existed.
            { assigneeSpans: { $size: 0 }, "assignee.accountId": assigneeId },
            { assigneeSpans: { $exists: false }, "assignee.accountId": assigneeId },
          ],
        },
        {
          $or: [
            { created: { $gte: start, $lt: end } },
            { resolutionDate: { $gte: start, $lt: end } },
            { "worklogs.started": { $gte: start, $lt: end } },
            {
              assigneeSpans: {
                $elemMatch: {
                  accountId: assigneeId,
                  from: { $gte: start, $lt: end },
                },
              },
            },
          ],
        },
      ];
    } else {
      filter.$or = [
        { created: { $gte: start, $lt: end } },
        { resolutionDate: { $gte: start, $lt: end } },
        { "worklogs.started": { $gte: start, $lt: end } },
        { "assigneeSpans.from": { $gte: start, $lt: end } },
      ];
    }
  } else if (assigneeId) {
    filter["assignee.accountId"] = assigneeId;
  }

  return issues
    .find(filter, {
      projection: {
        key: 1,
        summary: 1,
        type: 1,
        status: 1,
        statusCategory: 1,
        projectKey: 1,
        projectName: 1,
        assignee: 1,
        assigneeSpans: 1,
        statusHistory: 1,
        components: 1,
        labels: 1,
        created: 1,
        updated: 1,
        resolutionDate: 1,
        dueDate: 1,
        originalEstimateSec: 1,
        timeSpentSec: 1,
        category: 1,
        worklogs: 1,
        worklogCount: 1,
      },
    })
    .toArray();
}

export function isoToDate(value) {
  if (!value) return null;
  try {
    return parseISO(value);
  } catch {
    return null;
  }
}