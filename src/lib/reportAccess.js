// Write access for performance reports.
//
// The report tab is visible to every signed-in company user, but assessments
// and report emails are restricted to the explicit allowlist so a report can
// only be signed off by a manager/reviewer.

export function getReportAdminEmails() {
  return String(process.env.REPORT_ADMIN_EMAILS || "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function isReportAdminConfigured() {
  return getReportAdminEmails().length > 0;
}

export function canManageReports(session) {
  const email = String(session?.user?.email || "").trim().toLowerCase();
  if (!email) return false;
  return getReportAdminEmails().includes(email);
}
