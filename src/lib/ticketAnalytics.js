// Ticket analytics data source.
//
// Reads real Jira issue data from MongoDB (populated by the sync engine) and
// maps each issue to the normalized record shape consumed by the dashboard
// route, calc layer and UI. There is deliberately no mock fallback: if MongoDB
// is not configured, the API route returns a clean `notConfigured` error.
//
// Category comes from Jira's custom category field (see JIRA_CATEGORY_FIELD),
// synced to `issues.category`. When the field is blank the keyword-based
// `deriveCategory` fallback is used so every issue still has a category.

import { isMongoConfigured } from "./db.js";
import { getTicketAnalyticsRecords } from "./aggregations.js";

// Fallback vocabulary used only when Jira's category field is blank. The
// authoritative category set is whatever Jira returns (the filter facet is
// data-driven, so it reflects the real values automatically).
export const CATEGORIES = [
  "Service / Support",
  "Research / Analysis / Estimation",
  "Project",
  "Operational Activities",
  "Lights on / BAU",
  "Internal Requests",
  "Internal",
  "Digital / Marketing Requests",
  "CI / CD",
];

// Ordered, keyword-based derivation from available Jira fields. Returns one of
// CATEGORIES for every issue (defaults to "Project"). Tune here as needed.
export function deriveCategory(issue) {
  const type = String(issue?.type || "");
  const components = Array.isArray(issue?.components) ? issue.components.join(" ") : "";
  const labels = Array.isArray(issue?.labels) ? issue.labels.join(" ") : "";
  const summary = String(issue?.summary || "");
  const project = String(issue?.projectName || "");
  const hay = `${type} ${components} ${labels} ${summary} ${project}`.toLowerCase();

  if (/(^|\b)(ci\/cd|ci\b|cd\b|pipeline|jenkins|github action|gitlab ci|build automation|release)\b/.test(hay)) {
    return "CI / CD";
  }
  if (/(^|\b)(digital|marketing|seo|campaign|social|advertising|content)\b/.test(hay)) {
    return "Digital / Marketing Requests";
  }
  if (/(^|\b)(service|support|customer|incident|help desk|helpdesk|break ?fix)\b/.test(hay) || /bug|defect/i.test(type)) {
    return "Service / Support";
  }
  if (/(^|\b)(research|analysis|estimation|estimate|spik|spike|poc|proof of concept|feasib)\b/.test(hay)) {
    return "Research / Analysis / Estimation";
  }
  if (/(^|\b)(bau|lights on|lights-on|run the business|day to day|day-to-day|monitoring|maintenance)\b/.test(hay)) {
    return "Lights on / BAU";
  }
  if (/(^|\b)(operational|runbook|on-call|on call|remediation)\b/.test(hay)) {
    return "Operational Activities";
  }
  if (/(^|\b)(internal request|intake|request\b|approval|procurement)\b/.test(hay)) {
    return "Internal Requests";
  }
  if (/(^|\b)(internal|employee|hiring|onboarding)\b/.test(hay)) {
    return "Internal";
  }
  return "Project";
}

function monthOf(dateValue) {
  if (!dateValue) return "";
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// Hours are derived from worklogs (per-agent, per-period attribution). The
// issue-level timeSpentSec is a lifetime aggregate and cannot be split by
// agent or date, so it is deliberately not used for dashboard hours.
function worklogHours(worklogs) {
  return (worklogs || []).reduce((sum, w) => sum + (Number(w?.timeSpentSec) || 0), 0) / 3600;
}

export function mapIssueToRecord(issue) {
  const assignee = issue?.assignee || null;
  const worklogs = Array.isArray(issue?.worklogs) ? issue.worklogs : [];
  return {
    id: String(issue?.id ?? issue?.key ?? ""),
    key: issue?.key ?? "",
    summary: issue?.summary ?? "",
    type: issue?.type || "Unknown",
    assignee: assignee?.displayName || null,
    assigneeId: assignee?.accountId || null,
    assigneeAvatarUrl: assignee?.avatarUrl || null,
    assigneeSpans: Array.isArray(issue?.assigneeSpans) ? issue.assigneeSpans : [],
    statusHistory: Array.isArray(issue?.statusHistory) ? issue.statusHistory : [],
    project: issue?.projectName || null,
    projectKey: issue?.projectKey || null,
    client: issue?.projectName || issue?.projectKey || "Unknown",
    category: issue?.category || deriveCategory(issue),
    labels: Array.isArray(issue?.labels) ? issue.labels : [],
    components: Array.isArray(issue?.components) ? issue.components : [],
    status: issue?.status || "Unknown",
    statusCategory: issue?.statusCategory || null,
    month: monthOf(issue?.created),
    hours: worklogHours(worklogs),
    worklogs: worklogs.map((w) => ({
      timeSpentSec: Number(w?.timeSpentSec) || 0,
      started: w?.started ? new Date(w.started).toISOString() : null,
      author: w?.author || null,
      authorAccountId: w?.authorAccountId || null,
    })),
    worklogCount: Number(issue?.worklogCount) || worklogs.length,
    originalEstimateSec: Number(issue?.originalEstimateSec) || 0,
    createdAt: issue?.created ? new Date(issue.created).toISOString() : null,
    updatedAt: issue?.updated ? new Date(issue.updated).toISOString() : null,
    dueDate: issue?.dueDate ? new Date(issue.dueDate).toISOString() : null,
    resolutionDate: issue?.resolutionDate ? new Date(issue.resolutionDate).toISOString() : null,
  };
}

export async function getTicketAnalytics() {
  if (!isMongoConfigured()) {
    throw new Error("MongoDB is not configured. Add MONGODB_URI to your .env file.");
  }
  const issues = await getTicketAnalyticsRecords();
  return {
    records: issues.map(mapIssueToRecord),
    generatedAt: new Date().toISOString(),
    source: "mongo",
  };
}