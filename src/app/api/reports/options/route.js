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
import { getReportOptions } from "@/lib/performanceReports";
import {
  canManageReports,
  isReportAdminConfigured,
} from "@/lib/reportAccess";
import { isMailConfigured } from "@/lib/mailer";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await requireAuth();
  if (!session) return errorResponse("Unauthorized", 401);
  if (!isMongoConfigured()) return notConfigured("MongoDB");

  try {
    const options = await getReportOptions();
    return ok({
      ...options,
      canManage: canManageReports(session),
      adminConfigured: isReportAdminConfigured(),
      emailConfigured: isMailConfigured(),
      currentUser: {
        name: session.user?.name || "",
        email: session.user?.email || "",
      },
    });
  } catch (error) {
    logApiError("GET /api/reports/options", error);
    if (isDatabaseError(error)) return databaseUnavailable();
    return errorResponse(error?.message || "Failed to load report options.", 500);
  }
}
