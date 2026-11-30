import { isMongoConfigured } from "@/lib/db";
import { requireAuth } from "@/lib/requireAuth";
import {
  ok,
  errorResponse,
  notConfigured,
  isDatabaseError,
  databaseUnavailable,
  logApiError,
} from "@/lib/api";
import {
  currentIsoWeekKey,
  isoWeekRange,
  monthRange,
  parseDateKey,
} from "@/lib/performanceReports.calc";
import { getIndividualReport, saveIndividualAssessment } from "@/lib/performanceReports";
import { canManageReports, isReportAdminConfigured } from "@/lib/reportAccess";
import { isMailConfigured } from "@/lib/mailer";

export const dynamic = "force-dynamic";

function meta(session) {
  return {
    canManage: canManageReports(session),
    adminConfigured: isReportAdminConfigured(),
    emailConfigured: isMailConfigured(),
  };
}

function parsePeriod({ week, month, start, end }) {
  const weekValue = String(week || "").trim();
  const monthValue = String(month || "").trim();
  const startValue = String(start || "").trim();
  const endValue = String(end || "").trim();

  if (weekValue) {
    if (!isoWeekRange(weekValue)) {
      return { error: "Week must use the YYYY-Www format." };
    }
    return { week: weekValue };
  }
  if (monthValue) {
    if (!monthRange(monthValue)) {
      return { error: "Month must use the YYYY-MM format." };
    }
    return { month: monthValue };
  }
  if (startValue || endValue) {
    if (!parseDateKey(startValue) || !parseDateKey(endValue)) {
      return { error: "Start and end dates must use the YYYY-MM-DD format." };
    }
    if (startValue > endValue) {
      return { error: "End date must be on or after the start date." };
    }
    return { start: startValue, end: endValue };
  }
  return { week: currentIsoWeekKey() };
}

export async function GET(request, { params }) {
  const session = await requireAuth();
  if (!session) return errorResponse("Unauthorized", 401);
  if (!isMongoConfigured()) return notConfigured("MongoDB");

  try {
    const { assigneeId } = await params;
    const { searchParams } = new URL(request.url);
    const period = parsePeriod({
      week: searchParams.get("week"),
      month: searchParams.get("month"),
      start: searchParams.get("start"),
      end: searchParams.get("end"),
    });
    if (period.error) return errorResponse(period.error, 400);

    const refresh =
      searchParams.get("refresh") === "1" && canManageReports(session);
    const report = await getIndividualReport({ assigneeId, ...period, refresh });
    if (!report) return errorResponse("Assignee not found.", 404);

    return ok({ ...report, ...meta(session) });
  } catch (error) {
    logApiError("GET /api/reports/individual", error);
    if (isDatabaseError(error)) return databaseUnavailable();
    return errorResponse(error?.message || "Failed to load performance report.", 500);
  }
}

export async function POST(request, { params }) {
  const session = await requireAuth();
  if (!session) return errorResponse("Unauthorized", 401);
  if (!isMongoConfigured()) return notConfigured("MongoDB");
  if (!canManageReports(session)) {
    return errorResponse("You do not have access to edit performance reports.", 403);
  }

  try {
    const { assigneeId } = await params;
    const body = await request.json().catch(() => ({}));
    const period = parsePeriod(body);
    if (period.error) return errorResponse(period.error, 400);

    let report;
    if (body?.action === "refresh") {
      report = await getIndividualReport({ assigneeId, ...period, refresh: true });
    } else {
      report = await saveIndividualAssessment({
        assigneeId,
        ...period,
        assessment: body?.assessment || {},
        reviewer: session.user,
      });
    }
    if (!report) return errorResponse("Assignee not found.", 404);

    return ok({ ...report, ...meta(session) });
  } catch (error) {
    logApiError("POST /api/reports/individual", error);
    if (isDatabaseError(error)) return databaseUnavailable();
    return errorResponse(error?.message || "Failed to save performance report.", 500);
  }
}
