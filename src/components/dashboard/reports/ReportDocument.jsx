import { Avatar } from "@/components/ui/Avatar";
import { cn } from "@/lib/cn";
import {
  ASSESSMENT_FIELDS,
  COMPETENCIES,
  averageRating,
  hasAssessment,
  overallRatingValue,
} from "@/lib/performanceReports.calc";

function formatHours(value) {
  const n = Number(value) || 0;
  if (!n) return "0h";
  return `${n.toFixed(n % 1 === 0 ? 0 : 1)}h`;
}

function formatSignedHours(value) {
  if (value == null || Number.isNaN(Number(value))) return "—";
  const n = Number(value);
  if (!n) return "0h";
  return `${n > 0 ? "+" : ""}${n.toFixed(n % 1 === 0 ? 0 : 1)}h`;
}

function formatPct(value) {
  return value == null ? "—" : `${Number(value).toFixed(0)}%`;
}

function reportTitle(period) {
  if (period?.type === "month") return "Monthly Performance Report";
  if (period?.type === "custom") return "Performance Report";
  return "Weekly Performance Report";
}

function formatDateOnly(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function formatShortDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
  }).format(date);
}

const DELIVERY = {
  on_time: { label: "On time", className: "bg-emerald-50 text-emerald-700 ring-emerald-600/20" },
  delayed: { label: "Delayed", className: "bg-red-50 text-red-700 ring-red-600/20" },
  overdue: { label: "Overdue", className: "bg-amber-50 text-amber-700 ring-amber-600/20" },
  no_due_date: { label: "No due date", className: "bg-slate-100 text-slate-600 ring-slate-500/20" },
  in_progress: { label: "In progress", className: "bg-blue-50 text-blue-700 ring-blue-600/20" },
};

function DeliveryBadge({ status, delayDays = 0 }) {
  const item = DELIVERY[status] || DELIVERY.in_progress;
  const suffix = (status === "delayed" || status === "overdue") && delayDays ? ` ${delayDays}d` : "";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset whitespace-nowrap",
        item.className
      )}
    >
      {item.label}
      {suffix}
    </span>
  );
}

function RatingPips({ value }) {
  if (value == null) {
    return <span className="text-xs text-slate-400">Not rated</span>;
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="flex gap-0.5" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((step) => (
          <span
            key={step}
            className={cn(
              "h-1.5 w-3 rounded-full",
              step <= value ? "bg-[#2684FF]" : "bg-slate-200"
            )}
          />
        ))}
      </span>
      <span className="text-xs font-semibold text-slate-700">{value}/5</span>
    </span>
  );
}

function ReportMetric({ label, value, hint, tone = "text-slate-900" }) {
  return (
    <div className="report-break-avoid rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-500">{label}</p>
      <p className={cn("mt-1 text-xl font-bold leading-none tracking-tight tabular-nums", tone)}>
        {value}
      </p>
      {hint ? <p className="mt-1 text-[10px] text-slate-400">{hint}</p> : null}
    </div>
  );
}

function SectionTitle({ children, meta }) {
  return (
    <div className="mb-2 flex items-end justify-between gap-3">
      <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">{children}</h3>
      {meta ? <span className="text-[10px] text-slate-400">{meta}</span> : null}
    </div>
  );
}

function CategoryTable({ rows, empty = "No activity in this period." }) {
  const totalHours = rows.reduce((sum, row) => sum + (Number(row.hours) || 0), 0);
  if (!rows.length) {
    return <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-xs text-slate-500">{empty}</p>;
  }
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200">
      <table className="w-full text-left text-xs">
        <thead className="bg-slate-50 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-3 py-2 font-semibold">Category</th>
            <th className="px-3 py-2 text-right font-semibold">Tickets</th>
            <th className="px-3 py-2 text-right font-semibold">Worklogs</th>
            <th className="px-3 py-2 text-right font-semibold">Hours</th>
            <th className="px-3 py-2 text-right font-semibold">Share</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => (
            <tr key={row.label}>
              <td className="px-3 py-1.5 font-medium text-slate-700">{row.label}</td>
              <td className="px-3 py-1.5 text-right tabular-nums text-slate-600">{row.tickets}</td>
              <td className="px-3 py-1.5 text-right tabular-nums text-slate-600">{row.worklogs ?? "—"}</td>
              <td className="px-3 py-1.5 text-right font-semibold tabular-nums text-slate-900">
                {formatHours(row.hours)}
              </td>
              <td className="px-3 py-1.5 text-right tabular-nums text-slate-500">
                {totalHours > 0 ? `${Math.round((row.hours / totalHours) * 100)}%` : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TicketTable({ report }) {
  const { tickets = [], jiraBaseUrl } = report;
  if (!tickets.length) {
    return (
      <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-xs text-slate-500">
        No tickets were assigned, worked on or completed in this period.
      </p>
    );
  }
  return (
    <div className="report-scroll overflow-x-auto rounded-lg border border-slate-200">
      <table className="report-table w-full min-w-[980px] border-collapse text-left text-[11px]">
        <thead className="bg-slate-50 text-[9px] font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-2.5 py-2">Ticket</th>
            <th className="px-2.5 py-2">Summary</th>
            <th className="px-2.5 py-2">Type</th>
            <th className="px-2.5 py-2">Jira category</th>
            <th className="px-2.5 py-2">Status</th>
            <th className="px-2.5 py-2 text-right">Estimate</th>
            <th className="px-2.5 py-2 text-right">Total</th>
            <th className="px-2.5 py-2 text-right">This period</th>
            <th className="px-2.5 py-2">Due</th>
            <th className="px-2.5 py-2">Completed</th>
            <th className="px-2.5 py-2">Delivery</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {tickets.map((ticket) => (
            <tr key={ticket.key} className="align-top">
              <td className="px-2.5 py-2 font-mono text-[10px] font-semibold text-[#0052CC]">
                {jiraBaseUrl ? (
                  <a
                    href={`${jiraBaseUrl}/browse/${ticket.key}`}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:underline"
                  >
                    {ticket.key}
                  </a>
                ) : (
                  ticket.key
                )}
              </td>
              <td className="max-w-[220px] px-2.5 py-2">
                <span className="line-clamp-2 text-slate-700" title={ticket.summary}>
                  {ticket.summary || "—"}
                </span>
              </td>
              <td className="px-2.5 py-2 text-slate-600">{ticket.type}</td>
              <td className="max-w-[120px] px-2.5 py-2">
                <span className="line-clamp-2 text-slate-600" title={ticket.category}>
                  {ticket.category}
                </span>
              </td>
              <td className="px-2.5 py-2 text-slate-600">{ticket.status}</td>
              <td className="px-2.5 py-2 text-right tabular-nums text-slate-600">
                {ticket.estimateHours ? formatHours(ticket.estimateHours) : "—"}
              </td>
              <td className="px-2.5 py-2 text-right font-semibold tabular-nums text-slate-900">
                {ticket.totalActualHours ? formatHours(ticket.totalActualHours) : "—"}
              </td>
              <td className="px-2.5 py-2 text-right tabular-nums text-slate-600">
                {ticket.periodActualHours ? formatHours(ticket.periodActualHours) : "—"}
              </td>
              <td className="px-2.5 py-2 whitespace-nowrap text-slate-600">
                {ticket.dueDate ? formatShortDate(ticket.dueDate) : "—"}
              </td>
              <td className="px-2.5 py-2 whitespace-nowrap tabular-nums text-slate-600">
                {ticket.completionDate ? formatShortDate(ticket.completionDate) : "—"}
              </td>
              <td className="px-2.5 py-2">
                <DeliveryBadge status={ticket.delivery} delayDays={ticket.delayDays} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PageHeader({ report, page }) {
  const { assignee, period, week } = report;
  const activePeriod = period || week;
  return (
    <div className="report-break-avoid flex flex-col gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <Avatar src={assignee?.avatarUrl} name={assignee?.displayName} size="lg" />
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold tracking-tight text-slate-900">{assignee?.displayName}</h2>
            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              Page {page} of 2
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            {assignee?.emailAddress || "No email on file"} · {activePeriod?.label}
          </p>
        </div>
      </div>
      <div className="text-left sm:text-right">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#2684FF]">Jira Analytics</p>
        <p className="text-sm font-semibold text-slate-900">{reportTitle(activePeriod)}</p>
        <p className="text-[10px] text-slate-400">Generated {formatDateOnly(new Date())}</p>
      </div>
    </div>
  );
}

export function ReportDocument({ report }) {
  const { metrics, rawCategories = [], issueTypes = [], assessment, savedAt } = report;
  const rated = hasAssessment(assessment);
  const avg = averageRating(assessment);
  const overall = overallRatingValue(assessment);
  const hasEstimate = Number(metrics.completedEstimateHours) > 0;

  return (
    <div className="space-y-6 print:space-y-0">
      {/* Page 1 */}
      <section className="report-page rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <PageHeader report={report} page={1} />

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <ReportMetric
            label="Tasks assigned"
            value={metrics.assigned}
            hint={
              metrics.newAssigned > 0
                ? `${metrics.newAssigned} newly assigned`
                : "Worked or completed this period"
            }
          />
          <ReportMetric
            label="Tasks completed"
            value={metrics.completed}
            hint="Resolved this period"
          />
          <ReportMetric
            label="Effort logged"
            value={formatHours(metrics.effortHours)}
            hint={`${metrics.worklogCount} worklogs on owned tickets`}
          />
          <ReportMetric
            label="On-time rate"
            value={formatPct(metrics.deliveryRate)}
            hint={
              metrics.completedWithDue
                ? `${metrics.onTime} of ${metrics.completedWithDue} with due dates`
                : "No completed tickets with due dates"
            }
          />
          <ReportMetric
            label="Estimate on completed"
            value={formatHours(metrics.completedEstimateHours)}
            hint={
              metrics.completed
                ? `${metrics.estimatedCompleted || 0} of ${metrics.completed} estimated`
                : "No completed tickets"
            }
          />
          <ReportMetric
            label="Actual on completed"
            value={formatHours(metrics.completedActualHours)}
            hint="Lifetime logged time"
          />
          <ReportMetric
            label="Estimate gap"
            value={hasEstimate ? formatSignedHours(metrics.estimateVarianceHours) : "—"}
            hint={hasEstimate ? formatPct(metrics.estimateVariancePct) : "No estimates"}
            tone={
              !hasEstimate
                ? "text-slate-900"
                : metrics.estimateVarianceHours > 0
                  ? "text-red-600"
                  : metrics.estimateVarianceHours < 0
                    ? "text-emerald-600"
                    : "text-slate-900"
            }
          />
          <ReportMetric
            label="Overdue"
            value={metrics.overdue}
            hint="Open past due"
            tone={metrics.overdue > 0 ? "text-amber-600" : "text-slate-900"}
          />
        </div>

        <div className="mt-4">
          <SectionTitle meta={`${rawCategories.length} categories`}>Jira category breakdown</SectionTitle>
          <CategoryTable rows={rawCategories} />
          <div className="mt-3">
            <SectionTitle>Issue types</SectionTitle>
            <div className="flex flex-wrap gap-1.5">
              {issueTypes.length ? (
                issueTypes.map((row) => (
                  <span
                    key={row.label}
                    className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-1 text-[10px] font-medium text-slate-600"
                  >
                    {row.label}
                    <span className="font-bold text-slate-900">{row.tickets}</span>
                  </span>
                ))
              ) : (
                <span className="text-xs text-slate-400">No issue types in this period.</span>
              )}
            </div>
          </div>
        </div>

        <div className="mt-4">
          <SectionTitle
            meta={`${report.tickets.length} tickets owned ${report.periodEnded ? "at period end" : "now"}`}
          >
            Ticket activity
          </SectionTitle>
          <TicketTable report={report} />
        </div>

        <p className="mt-3 text-[10px] leading-relaxed text-slate-400">
          Ownership reflects Jira assignment at the end of the report period, or now while the period is
          open. Assigned counts tickets owned at that time. Effort is all time logged on those tickets
          during the period. Delivery is measured against Jira due dates; tickets without a due date are
          excluded from the on-time rate.
        </p>
      </section>

      {/* Page 2 */}
      <section className="report-page rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <PageHeader report={report} page={2} />

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-[0.12em] text-slate-700">
              Qualitative Skills Assessment
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Ratings: 1 = needs significant improvement · 3 = meets expectations · 5 = outstanding
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Average</span>
            <span className="text-lg font-bold text-slate-900">{avg == null ? "—" : avg.toFixed(1)}</span>
          </div>
        </div>

        {!rated ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center">
            <p className="text-sm font-semibold text-slate-800">Assessment pending</p>
            <p className="mt-1 text-xs text-slate-500">
              A reviewer has not completed the qualitative assessment for this period yet.
            </p>
            {savedAt ? (
              <p className="mt-2 text-[10px] text-slate-400">Last saved {formatDateOnly(savedAt)}</p>
            ) : null}
          </div>
        ) : null}

        <div className="mt-4 overflow-hidden rounded-lg border border-slate-200">
          <table className="w-full table-fixed border-collapse text-left text-xs">
            <thead className="bg-slate-50 text-[9px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="w-[18%] px-2.5 py-2">Competency</th>
                <th className="w-[27%] px-2.5 py-2">What to assess</th>
                <th className="w-[13%] px-2.5 py-2">Rating (1–5)</th>
                <th className="w-[42%] px-2.5 py-2">Comments / evidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {COMPETENCIES.map((competency) => {
                const entry = assessment?.ratings?.[competency.key] || {};
                return (
                  <tr key={competency.key} className="align-top">
                    <td className="px-2.5 py-2 font-semibold text-slate-800">{competency.label}</td>
                    <td className="px-2.5 py-2 leading-relaxed text-slate-500">{competency.what}</td>
                    <td className="px-2.5 py-2">
                      <RatingPips value={entry.rating} />
                    </td>
                    <td className="px-2.5 py-2 leading-relaxed text-slate-600">
                      {entry.comments ? <span className="whitespace-pre-wrap">{entry.comments}</span> : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {ASSESSMENT_FIELDS.map((field) => (
            <div key={field.key} className="report-break-avoid rounded-lg border border-slate-200 bg-slate-50/50 p-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-500">{field.label}</p>
              <p className="mt-1 min-h-[42px] whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                {assessment?.[field.key] || "—"}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-col gap-2 border-t border-slate-200 pt-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>
            Reviewer: <strong className="text-slate-800">{assessment?.reviewerName || "Pending"}</strong>
          </span>
          <span>
            Overall rating: <strong className="text-slate-800">{overall ?? "—"} / 5</strong>
            {savedAt ? ` · Saved ${formatDateOnly(savedAt)}` : ""}
          </span>
        </div>
      </section>
    </div>
  );
}
