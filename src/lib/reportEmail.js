import {
  COMPETENCIES,
  ASSESSMENT_FIELDS,
  hasAssessment,
  overallRatingValue,
} from "./performanceReports.calc.js";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function hours(value) {
  const n = Number(value) || 0;
  if (!n) return "0h";
  return `${n.toFixed(n % 1 === 0 ? 0 : 1)}h`;
}

function signedHours(value) {
  if (value == null || Number.isNaN(Number(value))) return "—";
  const n = Number(value);
  if (!n) return "0h";
  return `${n > 0 ? "+" : ""}${n.toFixed(n % 1 === 0 ? 0 : 1)}h`;
}

function pct(value) {
  return value == null ? "—" : `${Number(value).toFixed(0)}%`;
}

function rating(value) {
  return value == null ? "—" : `${value} / 5`;
}

function categoryRows(rows = []) {
  if (!rows.length) return `<p style="margin:0;color:#667085;font-size:13px;">No category activity in this period.</p>`;
  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:13px;">
      <thead>
        <tr>
          <th align="left" style="padding:8px 6px;border-bottom:1px solid #e4e7ec;color:#667085;font-weight:600;">Category</th>
          <th align="right" style="padding:8px 6px;border-bottom:1px solid #e4e7ec;color:#667085;font-weight:600;">Tickets</th>
          <th align="right" style="padding:8px 6px;border-bottom:1px solid #e4e7ec;color:#667085;font-weight:600;">Hours</th>
        </tr>
      </thead>
      <tbody>
        ${rows
          .map(
            (row) => `
          <tr>
            <td style="padding:7px 6px;border-bottom:1px solid #f2f4f7;color:#344054;">${escapeHtml(row.label)}</td>
            <td align="right" style="padding:7px 6px;border-bottom:1px solid #f2f4f7;color:#344054;">${row.tickets}</td>
            <td align="right" style="padding:7px 6px;border-bottom:1px solid #f2f4f7;color:#101828;font-weight:600;">${hours(row.hours)}</td>
          </tr>`
          )
          .join("")}
      </tbody>
    </table>`;
}

function metricGrid(items) {
  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;border-spacing:8px 8px;font-size:13px;">
      <tr>
        ${items
          .slice(0, 4)
          .map(
            (item) => `<td width="25%" style="background:#f8fafc;border:1px solid #eaecf0;border-radius:10px;padding:12px;">
              <div style="color:#667085;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;">${escapeHtml(item.label)}</div>
              <div style="color:#101828;font-size:20px;font-weight:700;margin-top:4px;">${escapeHtml(item.value)}</div>
              ${item.hint ? `<div style="color:#98a2b3;font-size:11px;margin-top:2px;">${escapeHtml(item.hint)}</div>` : ""}
            </td>`
          )
          .join("")}
      </tr>
      ${
        items.length > 4
          ? `<tr>
        ${items
          .slice(4, 8)
          .map(
            (item) => `<td width="25%" style="background:#f8fafc;border:1px solid #eaecf0;border-radius:10px;padding:12px;">
              <div style="color:#667085;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;">${escapeHtml(item.label)}</div>
              <div style="color:#101828;font-size:20px;font-weight:700;margin-top:4px;">${escapeHtml(item.value)}</div>
              ${item.hint ? `<div style="color:#98a2b3;font-size:11px;margin-top:2px;">${escapeHtml(item.hint)}</div>` : ""}
            </td>`
          )
          .join("")}
      </tr>`
          : ""
      }
    </table>`;
}

function assessmentHtml(assessment) {
  if (!assessment || !hasAssessment(assessment)) {
    return `<p style="margin:0;color:#667085;font-size:13px;">The qualitative assessment for this period has not been completed yet.</p>`;
  }
  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:13px;">
      <thead>
        <tr>
          <th align="left" style="padding:8px 6px;border-bottom:1px solid #e4e7ec;color:#667085;font-weight:600;">Competency</th>
          <th align="center" style="padding:8px 6px;border-bottom:1px solid #e4e7ec;color:#667085;font-weight:600;width:70px;">Rating</th>
          <th align="left" style="padding:8px 6px;border-bottom:1px solid #e4e7ec;color:#667085;font-weight:600;">Comments / evidence</th>
        </tr>
      </thead>
      <tbody>
        ${COMPETENCIES.map((competency) => {
          const entry = assessment.ratings?.[competency.key] || {};
          return `<tr>
            <td style="padding:8px 6px;border-bottom:1px solid #f2f4f7;color:#344054;font-weight:600;">${escapeHtml(
              competency.label
            )}</td>
            <td align="center" style="padding:8px 6px;border-bottom:1px solid #f2f4f7;color:#101828;">${rating(
              entry.rating
            )}</td>
            <td style="padding:8px 6px;border-bottom:1px solid #f2f4f7;color:#475467;">${escapeHtml(
              entry.comments || "—"
            )}</td>
          </tr>`;
        }).join("")}
      </tbody>
    </table>
    <div style="margin-top:18px;">
      ${ASSESSMENT_FIELDS.map(
        (field) => `
        <div style="margin:0 0 12px;">
          <div style="color:#667085;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;">${escapeHtml(
            field.label
          )}</div>
          <div style="color:#344054;font-size:13px;line-height:1.6;margin-top:4px;white-space:pre-wrap;">${escapeHtml(
            assessment[field.key] || "—"
          )}</div>
        </div>`
      ).join("")}
    </div>
    <p style="margin:12px 0 0;color:#667085;font-size:12px;">
      Overall rating: <strong style="color:#101828;">${rating(overallRatingValue(assessment))}</strong>
      ${assessment.reviewerName ? ` · Reviewed by ${escapeHtml(assessment.reviewerName)}` : ""}
    </p>`;
}

function shell({ title, preheader, body, appUrl, link, message }) {
  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#f6f7f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f7f9;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:680px;background:#ffffff;border:1px solid #e4e7ec;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="background:linear-gradient(135deg,#2684FF,#8777D9);padding:22px 26px;">
                <div style="color:#ffffff;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;">Jira Analytics · Performance Reports</div>
                <div style="color:#ffffff;font-size:22px;font-weight:700;margin-top:6px;">${escapeHtml(title)}</div>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 26px;">
                ${
                  message
                    ? `<div style="background:#eff8ff;border:1px solid #b2ddff;border-radius:10px;padding:12px 14px;color:#175cd3;font-size:13px;line-height:1.6;margin-bottom:18px;">${escapeHtml(
                        message
                      )}</div>`
                    : ""
                }
                ${body}
                ${
                  link
                    ? `<div style="margin-top:24px;">
                        <a href="${escapeHtml(link)}" style="display:inline-block;background:#2684FF;color:#ffffff;text-decoration:none;font-size:13px;font-weight:600;padding:11px 18px;border-radius:8px;">Open report in Jira Analytics</a>
                      </div>`
                    : ""
                }
              </td>
            </tr>
            <tr>
              <td style="border-top:1px solid #e4e7ec;padding:14px 26px;color:#98a2b3;font-size:11px;">
                Generated from synced Jira data${appUrl ? ` · ${escapeHtml(appUrl)}` : ""}. Confidential — internal use only.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function individualTitle(period) {
  if (period?.type === "month") return "Monthly Performance Report";
  if (period?.type === "custom") return "Performance Report";
  return "Weekly Performance Report";
}

function individualText(report, link) {
  const { assignee, period, week, metrics, rawCategories = [], assessment } = report;
  const activePeriod = period || week;
  const lines = [
    `${individualTitle(activePeriod)} — ${assignee?.displayName || "Team member"}`,
    activePeriod?.label || activePeriod?.key || "",
    "",
    `Assigned: ${metrics.assigned}${metrics.newAssigned ? ` (${metrics.newAssigned} newly assigned)` : ""}`,
    `Completed: ${metrics.completed}`,
    `Effort: ${hours(metrics.effortHours)}`,
    `On time: ${metrics.onTime}`,
    `Delayed: ${metrics.delayed}`,
    `Overdue: ${metrics.overdue}`,
    `Delivery rate: ${pct(metrics.deliveryRate)}`,
    "",
    "Categories:",
    ...rawCategories.map((row) => `- ${row.label}: ${row.tickets} tickets, ${hours(row.hours)}`),
  ];
  if (assessment && hasAssessment(assessment)) {
    lines.push("", "Qualitative assessment:");
    for (const competency of COMPETENCIES) {
      const entry = assessment.ratings?.[competency.key] || {};
      lines.push(`- ${competency.label}: ${rating(entry.rating)} ${entry.comments || ""}`.trim());
    }
    for (const field of ASSESSMENT_FIELDS) {
      if (assessment[field.key]) lines.push("", `${field.label}:`, assessment[field.key]);
    }
  } else {
    lines.push("", "Qualitative assessment not completed yet.");
  }
  if (link) lines.push("", `Open report: ${link}`);
  return lines.join("\n");
}

export function buildIndividualEmail({ report, appUrl, message }) {
  const { assignee, period, week, metrics, rawCategories = [], groups = [], assessment } = report;
  const activePeriod = period || week;
  const params = new URLSearchParams({ tab: "individual" });
  if (assignee?.assigneeId) params.set("assigneeId", assignee.assigneeId);
  if (activePeriod?.type === "month") {
    params.set("month", activePeriod.key || "");
  } else if (activePeriod?.type === "custom") {
    params.set("start", String(activePeriod.startKey || activePeriod.start || "").slice(0, 10));
    params.set("end", String(activePeriod.endKey || activePeriod.end || "").slice(0, 10));
  } else if (activePeriod?.key) {
    params.set("week", activePeriod.key);
  }
  const link = appUrl ? `${appUrl}/reports?${params.toString()}` : "";
  const title = `${individualTitle(activePeriod)} — ${assignee?.displayName || "Team member"}`;
  const subject = `${title} — ${activePeriod?.shortLabel || activePeriod?.key || ""}`;
  const preheader = `${activePeriod?.label || ""} · ${metrics.completed} completed · ${hours(
    metrics.effortHours
  )} logged · ${pct(metrics.deliveryRate)} on-time`;

  const body = `
    <p style="margin:0 0 16px;color:#475467;font-size:14px;line-height:1.6;">
      Hello ${escapeHtml(assignee?.displayName || "team")}, here is your performance summary for
      <strong style="color:#101828;">${escapeHtml(activePeriod?.label || activePeriod?.key || "")}</strong>.
    </p>
    ${metricGrid([
      {
        label: "Assigned",
        value: String(metrics.assigned),
        hint: metrics.newAssigned
          ? `${metrics.newAssigned} newly assigned`
          : report.periodEnded
            ? "Owned at period end"
            : "Owned now",
      },
      { label: "Completed", value: String(metrics.completed), hint: "Resolved this period" },
      { label: "Effort logged", value: hours(metrics.effortHours), hint: `${metrics.worklogCount} worklogs` },
      {
        label: "On-time rate",
        value: pct(metrics.deliveryRate),
        hint: metrics.completedWithDue
          ? `${metrics.onTime} of ${metrics.completedWithDue} with due dates`
          : "No due dates",
      },
      { label: "Overdue", value: String(metrics.overdue), hint: "Open past due" },
      {
        label: "Estimate on completed",
        value: hours(metrics.completedEstimateHours),
        hint: metrics.completed
          ? `${metrics.estimatedCompleted || 0} of ${metrics.completed} estimated`
          : "No completed tickets",
      },
      { label: "Actual on completed", value: hours(metrics.completedActualHours), hint: "Lifetime logged time" },
      {
        label: "Estimate gap",
        value: metrics.completedEstimateHours > 0 ? signedHours(metrics.estimateVarianceHours) : "—",
        hint:
          metrics.completedEstimateHours > 0
            ? pct(metrics.estimateVariancePct)
            : "No estimates",
      },
    ])}
    <h2 style="margin:24px 0 10px;color:#101828;font-size:15px;">Jira category breakdown</h2>
    ${categoryRows(rawCategories)}
    <h2 style="margin:24px 0 10px;color:#101828;font-size:15px;">Management summary</h2>
    ${categoryRows(groups)}
    <h2 style="margin:24px 0 10px;color:#101828;font-size:15px;">Qualitative skills assessment</h2>
    ${assessmentHtml(assessment)}
  `;

  return {
    subject,
    html: shell({ title, preheader, body, appUrl, link, message }),
    text: individualText(report, link),
  };
}

function teamText(report, link) {
  const lines = [
    `Team Performance Report — ${report.month?.label || report.month?.key || ""}`,
    "",
    `Members: ${report.totals?.members || 0}`,
    `Assigned: ${report.totals?.assigned || 0}`,
    `Completed: ${report.totals?.completed || 0}`,
    `Effort: ${hours(report.totals?.effortHours)}`,
    `On time: ${report.totals?.onTime || 0}`,
    `Delayed: ${report.totals?.delayed || 0}`,
    `Delivery rate: ${pct(report.totals?.deliveryRate)}`,
    "",
    "Members:",
    ...(report.members || []).map(
      (member) =>
        `- ${member.assignee}: ${member.completed} completed, ${hours(member.effortHours)}, ${pct(
          member.deliveryRate
        )} on time`
    ),
  ];
  if (link) lines.push("", `Open report: ${link}`);
  return lines.join("\n");
}

export function buildTeamEmail({ report, appUrl, message }) {
  const link = appUrl
    ? `${appUrl}/reports?tab=team&month=${encodeURIComponent(report.month?.key || "")}`
    : "";
  const title = `Team Performance Report — ${report.month?.label || report.month?.key || ""}`;
  const subject = title;
  const preheader = `${report.totals?.members || 0} active members · ${report.totals?.completed || 0} completed · ${hours(
    report.totals?.effortHours
  )} logged`;

  const memberRows = (report.members || [])
    .map(
      (member) => `<tr>
        <td style="padding:8px 6px;border-bottom:1px solid #f2f4f7;color:#344054;font-weight:600;">${escapeHtml(
          member.assignee
        )}</td>
        <td align="right" style="padding:8px 6px;border-bottom:1px solid #f2f4f7;color:#344054;">${member.assigned}</td>
        <td align="right" style="padding:8px 6px;border-bottom:1px solid #f2f4f7;color:#344054;">${member.completed}</td>
        <td align="right" style="padding:8px 6px;border-bottom:1px solid #f2f4f7;color:#344054;">${pct(
          member.deliveryRate
        )}</td>
        <td align="right" style="padding:8px 6px;border-bottom:1px solid #f2f4f7;color:#101828;font-weight:600;">${hours(
          member.effortHours
        )}</td>
      </tr>`
    )
    .join("");

  const body = `
    <p style="margin:0 0 16px;color:#475467;font-size:14px;line-height:1.6;">
      Monthly performance overview for <strong style="color:#101828;">${escapeHtml(
        report.month?.label || report.month?.key || ""
      )}</strong>.
    </p>
    ${metricGrid([
      { label: "Active members", value: String(report.totals?.members || 0), hint: "With activity" },
      {
        label: "Assigned",
        value: String(report.totals?.assigned || 0),
        hint: report.totals?.newAssigned
          ? `${report.totals.newAssigned} newly assigned`
          : report.periodEnded
            ? "Owned at month end"
            : "Owned now",
      },
      { label: "Completed", value: String(report.totals?.completed || 0), hint: "Resolved this month" },
      { label: "Effort logged", value: hours(report.totals?.effortHours), hint: `${report.totals?.worklogCount || 0} worklogs` },
      { label: "On time", value: String(report.totals?.onTime || 0), hint: "Completed with due date" },
      { label: "Delayed", value: String(report.totals?.delayed || 0), hint: `Avg ${report.totals?.avgDelayDays ? Number(report.totals.avgDelayDays).toFixed(1) : 0}d` },
      { label: "Delivery rate", value: pct(report.totals?.deliveryRate), hint: "On-time share" },
      { label: "Overdue", value: String(report.totals?.overdue || 0), hint: "Open past due" },
    ])}
    <h2 style="margin:24px 0 10px;color:#101828;font-size:15px;">Team members</h2>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:13px;">
      <thead>
        <tr>
          <th align="left" style="padding:8px 6px;border-bottom:1px solid #e4e7ec;color:#667085;font-weight:600;">Member</th>
          <th align="right" style="padding:8px 6px;border-bottom:1px solid #e4e7ec;color:#667085;font-weight:600;">Assigned</th>
          <th align="right" style="padding:8px 6px;border-bottom:1px solid #e4e7ec;color:#667085;font-weight:600;">Completed</th>
          <th align="right" style="padding:8px 6px;border-bottom:1px solid #e4e7ec;color:#667085;font-weight:600;">On time</th>
          <th align="right" style="padding:8px 6px;border-bottom:1px solid #e4e7ec;color:#667085;font-weight:600;">Effort</th>
        </tr>
      </thead>
      <tbody>${memberRows || `<tr><td colspan="5" style="padding:10px 6px;color:#667085;">No member activity in this month.</td></tr>`}</tbody>
    </table>
    <h2 style="margin:24px 0 10px;color:#101828;font-size:15px;">Jira category breakdown</h2>
    ${categoryRows(report.rawCategories)}
  `;

  return {
    subject,
    html: shell({ title, preheader, body, appUrl, link, message }),
    text: teamText(report, link),
  };
}

export function buildReportEmail({ type, report, appUrl, message }) {
  return type === "team"
    ? buildTeamEmail({ report, appUrl, message })
    : buildIndividualEmail({ report, appUrl, message });
}
