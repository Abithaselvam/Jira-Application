import { isMongoConfigured } from "@/lib/db";
import { isAllowedEmail } from "@/lib/email";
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
  currentMonthKey,
  isoWeekRange,
  monthRange,
  parseDateKey,
} from "@/lib/performanceReports.calc";
import { getIndividualReport, getTeamReport } from "@/lib/performanceReports";
import { canManageReports } from "@/lib/reportAccess";
import { isMailConfigured, sendReportMail } from "@/lib/mailer";
import { buildReportEmail } from "@/lib/reportEmail";

export const dynamic = "force-dynamic";

function splitRecipients(value) {
  const list = Array.isArray(value) ? value : String(value || "").split(/[,;\n]+/);
  return list.map((email) => email.trim()).filter(Boolean);
}

function validateRecipients(recipients) {
  const unique = [...new Set(recipients.map((email) => email.toLowerCase()))];
  if (unique.length > 10) return { error: "Add at most 10 recipients." };
  const invalid = unique.filter((email) => !isAllowedEmail(email));
  if (invalid.length) {
    return { error: `These addresses are outside the allowed company domains: ${invalid.join(", ")}` };
  }
  return { recipients: unique };
}

function parseIndividualPeriod(body = {}) {
  const week = String(body?.week || "").trim();
  const month = String(body?.month || "").trim();
  const start = String(body?.start || "").trim();
  const end = String(body?.end || "").trim();

  if (week) {
    if (!isoWeekRange(week)) return { error: "Week must use the YYYY-Www format." };
    return { week };
  }
  if (month) {
    if (!monthRange(month)) return { error: "Month must use the YYYY-MM format." };
    return { month };
  }
  if (start || end) {
    if (!parseDateKey(start) || !parseDateKey(end)) {
      return { error: "Start and end dates must use the YYYY-MM-DD format." };
    }
    if (start > end) return { error: "End date must be on or after the start date." };
    return { start, end };
  }
  return { week: currentIsoWeekKey() };
}

export async function POST(request) {
  const session = await requireAuth();
  if (!session) return errorResponse("Unauthorized", 401);
  if (!isMongoConfigured()) return notConfigured("MongoDB");
  if (!canManageReports(session)) {
    return errorResponse("You do not have access to send performance reports.", 403);
  }
  if (!isMailConfigured()) {
    return errorResponse(
      "SMTP is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and SMTP_FROM.",
      503
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const type = body?.type === "team" ? "team" : "individual";

    let report;
    let defaultTo = session.user?.email || "";
    if (type === "team") {
      const rawMonth = body?.month || "";
      if (rawMonth && !monthRange(rawMonth)) {
        return errorResponse("Month must use the YYYY-MM format.", 400);
      }
      report = await getTeamReport({ month: rawMonth || currentMonthKey() });
    } else {
      const assigneeId = String(body?.assigneeId || "").trim();
      if (!assigneeId) return errorResponse("Choose an assignee.", 400);
      const period = parseIndividualPeriod(body);
      if (period.error) return errorResponse(period.error, 400);
      report = await getIndividualReport({ assigneeId, ...period });
      if (!report) return errorResponse("Assignee not found.", 404);
      defaultTo = report.assignee?.emailAddress || defaultTo;
    }

    const to = splitRecipients(body?.to);
    const cc = splitRecipients(body?.cc);
    const toValidation = validateRecipients(to.length ? to : [defaultTo].filter(Boolean));
    if (toValidation.error) return errorResponse(toValidation.error, 400);
    const ccValidation = validateRecipients(cc);
    if (ccValidation.error) return errorResponse(ccValidation.error, 400);

    const recipients = toValidation.recipients || [];
    if (!recipients.length) {
      return errorResponse("Add at least one recipient email address.", 400);
    }

    const appUrl =
      String(process.env.APP_URL || "").replace(/\/+$/, "") || new URL(request.url).origin;
    const email = buildReportEmail({
      type,
      report,
      appUrl,
      message: String(body?.message || "").trim().slice(0, 1000),
    });

    await sendReportMail({
      to: recipients,
      cc: ccValidation.recipients || [],
      subject: email.subject,
      text: email.text,
      html: email.html,
      replyTo: session.user?.email || undefined,
    });

    return ok({
      sent: true,
      to: recipients,
      cc: ccValidation.recipients || [],
      subject: email.subject,
    });
  } catch (error) {
    logApiError("POST /api/reports/email", error);
    if (isDatabaseError(error)) return databaseUnavailable();
    return errorResponse(error?.message || "Failed to send report email.", 502);
  }
}
