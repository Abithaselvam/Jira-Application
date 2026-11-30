import { getTicketAnalytics } from "@/lib/ticketAnalytics";
import {
  buildAssigneeProfile,
  getFacets,
  monthLabel,
  UNASSIGNED,
} from "@/lib/ticketAnalytics.calc";
import { getCollection, COLLECTIONS, isMongoConfigured } from "@/lib/db";
import { requireAuth } from "@/lib/requireAuth";
import { notConfigured, errorResponse, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

function jiraBaseUrl() {
  const site = (process.env.JIRA_SITE || "")
    .replace(/^https?:\/\//, "")
    .replace(/\/+$/, "");
  return site ? `https://${site}` : "";
}

// Profile for one assignee, scoped to a month: their tickets, month-scoped
// hours per ticket, last issue update and the underlying worklog entries.
// Hours/filters reuse the exact calc functions the Overview chart uses, so
// the numbers always agree with the bar that linked here.
export async function GET(request, { params }) {
  if (!(await requireAuth())) return errorResponse("Unauthorized", 401);
  if (!isMongoConfigured()) return notConfigured("MongoDB");

  try {
    const { assigneeId } = await params;
    const id = String(assigneeId || "").trim();
    if (!id) return errorResponse("Assignee not found", 404);

    const { searchParams } = new URL(request.url);
    const monthRaw = searchParams.get("month") || "";
    const month = MONTH_RE.test(monthRaw) ? monthRaw : "";

    const { records, generatedAt, source } = await getTicketAnalytics();
    const { tickets, kpis } = buildAssigneeProfile(records, id, month);

    let profile = null;
    if (id === UNASSIGNED) {
      profile = {
        assigneeId: UNASSIGNED,
        displayName: "Unassigned",
        avatarUrl: null,
        emailAddress: null,
        timeZone: null,
        active: null,
        unassigned: true,
      };
    } else {
      const users = await getCollection(COLLECTIONS.users);
      const user = await users.findOne({ accountId: id });
      const fallback = records.find((r) => r.assigneeId === id) || null;
      if (user || fallback) {
        profile = {
          assigneeId: id,
          displayName: user?.displayName || fallback?.assignee || "Unknown",
          avatarUrl: user?.avatarUrl || null,
          emailAddress: user?.emailAddress || null,
          timeZone: user?.timeZone || null,
          active: user?.active ?? null,
          unassigned: false,
        };
      }
    }
    if (!profile) return errorResponse("Assignee not found", 404);

    return ok({
      profile,
      month,
      monthLabel: month ? monthLabel(month) : "",
      months: getFacets(records).months,
      kpis,
      tickets,
      jiraBaseUrl: jiraBaseUrl(),
      generatedAt,
      source,
    });
  } catch (err) {
    return errorResponse(err?.message || "Failed to load assignee profile.", 500);
  }
}
