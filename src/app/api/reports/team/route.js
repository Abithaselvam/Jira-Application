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
import { currentMonthKey, monthRange } from "@/lib/performanceReports.calc";
import { getTeamReport } from "@/lib/performanceReports";
import { canManageReports, isReportAdminConfigured } from "@/lib/reportAccess";
import { isMailConfigured } from "@/lib/mailer";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const session = await requireAuth();
  if (!session) return errorResponse("Unauthorized", 401);
  if (!isMongoConfigured()) return notConfigured("MongoDB");

  try {
    const { searchParams } = new URL(request.url);
    const raw = searchParams.get("month") || "";
    if (raw && !monthRange(raw)) {
      return errorResponse("Month must use the YYYY-MM format.", 400);
    }
    const month = raw || currentMonthKey();
    const report = await getTeamReport({ month });

    return ok({
      ...report,
      canManage: canManageReports(session),
      adminConfigured: isReportAdminConfigured(),
      emailConfigured: isMailConfigured(),
    });
  } catch (error) {
    logApiError("GET /api/reports/team", error);
    if (isDatabaseError(error)) return databaseUnavailable();
    return errorResponse(error?.message || "Failed to load team performance report.", 500);
  }
}
