"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Clock,
  Download,
  Mail,
  PenLine,
  RefreshCw,
  Ticket,
} from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { useSyncStatus } from "@/hooks/useSyncStatus";
import { useSyncCompleteEvent } from "@/components/dashboard/SyncBar";
import { Card, CardHeader, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { StatCard } from "@/components/ui/StatCard";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState, EmptyState } from "@/components/ui/Feedback";
import { ChartCard } from "@/components/ui/ChartCard";
import { DonutChart } from "@/components/charts/DonutChart";
import { VerticalBars } from "@/components/charts/VerticalBars";
import { ReportDocument } from "./ReportDocument";
import { AssessmentForm } from "./AssessmentForm";
import { EmailReportDialog } from "./EmailReportDialog";
import { PeriodPicker } from "./PeriodPicker";
import { reportPeriodParams } from "@/lib/performanceReports.calc";
import { formatDate, formatNumber, formatRelative } from "@/lib/format";
import { cn } from "@/lib/cn";

const fmtHours = (value) => {
  const n = Number(value) || 0;
  if (!n) return "0h";
  return `${n.toFixed(n % 1 === 0 ? 0 : 1)}h`;
};

const fmtGap = (value) => {
  if (value == null || Number.isNaN(Number(value))) return "—";
  const n = Number(value);
  if (!n) return "0h";
  return `${n > 0 ? "+" : ""}${n.toFixed(n % 1 === 0 ? 0 : 1)}h`;
};

function onTimeHint(metrics) {
  if (!metrics.completedWithDue) return "No completed tickets with due dates";
  return `${metrics.onTime || 0} of ${metrics.completedWithDue} with due dates`;
}

function truncateLabel(value, max = 22) {
  const text = String(value || "");
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export function IndividualReport({
  assigneeId,
  period,
  assignees = [],
  canManage = false,
  adminConfigured = true,
  emailConfigured = false,
  reviewerName = "",
  onAssigneeChange,
  onPeriodChange,
}) {
  const [editing, setEditing] = useState(false);
  const [emailing, setEmailing] = useState(false);
  const syncStatus = useSyncStatus(15000);

  const requestParams = reportPeriodParams(period);
  const hasPeriod =
    period?.mode === "week"
      ? Boolean(requestParams.week)
      : period?.mode === "month"
        ? Boolean(requestParams.month)
        : Boolean(requestParams.start && requestParams.end);
  const query = new URLSearchParams(requestParams).toString();
  const path =
    assigneeId && hasPeriod
      ? `/api/reports/individual/${encodeURIComponent(assigneeId)}${query ? `?${query}` : ""}`
      : null;
  const { data, loading, error, refetch } = useApi(path || "/api/reports/options");
  useSyncCompleteEvent(refetch);

  function handleAssigneeChange(value) {
    onAssigneeChange?.(value);
  }

  function handlePeriodChange(value) {
    onPeriodChange?.(value);
  }

  if (!assigneeId) {
    return (
      <Card>
        <EmptyState
          icon={<Ticket className="size-6" />}
          title="Choose a team member"
          description="Pick an assignee above to build their performance report."
        />
      </Card>
    );
  }

  if (!hasPeriod) {
    return (
      <Card>
        <EmptyState
          icon={<Ticket className="size-6" />}
          title="Choose a report period"
          description="Select a week, month or custom date range to build the report."
        />
      </Card>
    );
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-24 rounded-2xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
        <Skeleton className="h-[520px] rounded-2xl" />
      </div>
    );
  }

  if (error || data?.error) {
    return (
      <Card>
        <ErrorState
          title="Could not load the performance report"
          description={error || data?.error}
          onRetry={refetch}
        />
      </Card>
    );
  }

  const report = data;
  const metrics = report.metrics || {};
  const rawCategoryRows = (report.rawCategories || []).filter((row) => row.hours > 0).slice(0, 8);

  const categoryChart = rawCategoryRows.map((row) => ({
    name: row.label,
    shortName: truncateLabel(row.label),
    count: Number(row.hours.toFixed(2)),
  }));
  const categoryShareChart = rawCategoryRows.map((row) => ({
    name: row.label,
    count: Number(row.hours.toFixed(2)),
  }));

  return (
    <div className="space-y-5">
      <div
        data-report-chrome
        className="rounded-2xl border border-slate-200 bg-white px-4 py-3"
      >
        <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:flex xl:flex-1 xl:items-end">
            <Select
              label="Team member"
              className="w-full xl:max-w-[260px]"
              options={assignees}
              value={assigneeId}
              onChange={handleAssigneeChange}
              placeholder="Select a team member"
            />
            <PeriodPicker className="min-w-0 flex-1" value={period} onChange={handlePeriodChange} />
          </div>
          <div className="flex flex-wrap items-center gap-2 xl:justify-end">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => window.print()}
              icon={<Download className="size-3.5" />}
            >
              Download PDF
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setEmailing(true)}
              disabled={!canManage || !emailConfigured}
              title={
                !canManage
                  ? "Only report admins can email reports."
                  : !emailConfigured
                    ? "SMTP is not configured."
                    : undefined
              }
              icon={<Mail className="size-3.5" />}
            >
              Email
            </Button>
            <Button
              size="sm"
              onClick={() => setEditing(true)}
              disabled={!canManage}
              title={!canManage ? "Only report admins can edit assessments." : undefined}
              icon={<PenLine className="size-3.5" />}
            >
              {report.isSaved ? "Edit assessment" : "Add assessment"}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={refetch}
              icon={<RefreshCw className="size-3.5" />}
              title="Reload the latest synced report data"
            >
              Reload
            </Button>
          </div>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-slate-500">
            <Clock className="size-3 text-[#2684FF]" />
            Live from synced Jira data
          </span>
          <span className="text-slate-400">
            {syncStatus.running
              ? "Syncing now…"
              : syncStatus.lastRunAt
                ? `Synced ${formatRelative(syncStatus.lastRunAt)}`
                : "Awaiting first sync"}
          </span>
          {report.isSaved ? (
            <span className="inline-flex items-center gap-1.5 text-slate-500">
              <CheckCircle2 className="size-3 text-emerald-600" />
              Assessment saved {formatDate(report.savedAt)}
            </span>
          ) : null}
          {!report.assignmentHistoryReady ? (
            <span className="text-slate-400">
              Assignment history is still syncing — run a full sync for exact assignee dates.
            </span>
          ) : null}
          {!adminConfigured ? (
            <span className="text-amber-700">
              REPORT_ADMIN_EMAILS is empty, so assessments and email sending are disabled.
            </span>
          ) : !canManage ? (
            <span className="text-slate-400">View access · assessments are limited to report admins.</span>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <StatCard
          compact
          label="Assigned"
          value={formatNumber(metrics.assigned)}
          subtitle={
            metrics.newAssigned > 0
              ? `${formatNumber(metrics.newAssigned)} newly assigned this period`
              : report.periodEnded
                ? "Owned at period end"
                : "Owned now"
          }
        />
        <StatCard
          compact
          label="Completed"
          value={formatNumber(metrics.completed)}
          subtitle="Resolved this period"
        />
        <StatCard
          compact
          label="Effort logged"
          value={fmtHours(metrics.effortHours)}
          subtitle={`${formatNumber(metrics.worklogCount)} worklogs on owned tickets`}
        />
        <StatCard
          compact
          label="On-time rate"
          value={metrics.deliveryRate == null ? "—" : `${Math.round(metrics.deliveryRate)}%`}
          subtitle={onTimeHint(metrics)}
        />
        <StatCard
          compact
          label="Overdue"
          value={formatNumber(metrics.overdue)}
          subtitle={metrics.overdue > 0 ? "Open past due" : "Nothing past due"}
        />
        <StatCard
          compact
          label="Estimate gap"
          value={fmtGap(metrics.estimateVarianceHours)}
          subtitle={
            metrics.completedEstimateHours > 0
              ? `${Math.round(metrics.estimateVariancePct)}% vs estimate`
              : metrics.completed
                ? "No estimates on completed tasks"
                : "No completed tickets"
          }
        />
      </div>

      <div data-report-chrome className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard
          title="Jira category mix"
          subtitle="Hours logged this period by raw Jira category"
          isEmpty={categoryChart.length === 0}
          emptyTitle="No hours logged"
          emptyDescription="No worklogs were recorded for this period."
        >
          <VerticalBars
            data={categoryChart}
            dataKey="count"
            nameKey="shortName"
            color="#2684FF"
            height={236}
            horizontal
            categoryWidth={148}
            valueFormatter={(value) => fmtHours(value)}
            valueTickFormatter={(value) => `${value}h`}
            dataLabelFormatter={(value) => fmtHours(value)}
          />
        </ChartCard>

        <ChartCard
          title="Category share"
          subtitle="Share of logged hours by raw Jira category"
          isEmpty={categoryShareChart.length === 0}
          emptyTitle="No hours logged"
          emptyDescription="No worklogs were recorded for this period."
        >
          <DonutChart
            data={categoryShareChart}
            height={236}
            centerLabel="hours logged"
            valueKey="count"
            valueFormatter={(value) => fmtHours(value)}
          />
        </ChartCard>
      </div>

      <div data-report-chrome>
        <Card>
          <CardHeader
            title="Delivery signals"
            subtitle="How this period's completed and open work landed against due dates"
          />
          <CardBody>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                {
                  label: "On time",
                  value: metrics.onTime || 0,
                  hint: "Completed by due date",
                  tone: "border-slate-200 bg-white text-slate-700",
                },
                {
                  label: "Delayed",
                  value: metrics.delayed || 0,
                  hint:
                    metrics.avgDelayDays != null
                      ? `Avg ${metrics.avgDelayDays.toFixed(1)} days late`
                      : "Completed after due date",
                  tone: "border-slate-200 bg-white text-slate-700",
                },
                {
                  label: "Overdue",
                  value: metrics.overdue || 0,
                  hint: "Still open past due",
                  tone: "border-slate-200 bg-white text-slate-700",
                },
                {
                  label: "No due date",
                  value: metrics.noDueDate || 0,
                  hint: "Completed without a due date",
                  tone: "border-slate-200 bg-white text-slate-700",
                },
              ].map((item) => (
                <div key={item.label} className={cn("rounded-xl border px-3 py-2.5", item.tone)}>
                  <p className="text-[10px] font-semibold uppercase tracking-wide opacity-80">{item.label}</p>
                  <p className="mt-0.5 text-2xl font-bold leading-none">{item.value}</p>
                  <p className="mt-1 text-[10px] opacity-70">{item.hint}</p>
                </div>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
              <div className="rounded-lg bg-slate-50 px-3 py-2">
                <span className="text-slate-500">Estimate on completed</span>
                <p className="mt-0.5 font-bold tabular-nums text-slate-900">
                  {fmtHours(metrics.completedEstimateHours)}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 px-3 py-2">
                <span className="text-slate-500">Actual on completed</span>
                <p className="mt-0.5 font-bold tabular-nums text-slate-900">
                  {fmtHours(metrics.completedActualHours)}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 px-3 py-2">
                <span className="text-slate-500">Tickets touched</span>
                <p className="mt-0.5 font-bold tabular-nums text-slate-900">
                  {formatNumber(metrics.activeTickets)} · {formatNumber(metrics.projects)} projects
                </p>
              </div>
            </div>
            <p className="mt-3 text-[10px] leading-relaxed text-slate-400">
              Ownership reflects Jira assignment at the end of the period, or now while it is open.
              Assigned counts tickets owned at that time. Effort is all time logged on those tickets
              during the period; actual on completed is their lifetime logged time.
            </p>
          </CardBody>
        </Card>
      </div>

      <div className="flex items-center justify-between gap-3 pt-1">
        <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-slate-500">
          Report document
        </h2>
        <span className="text-[11px] text-slate-400">Page 1 metrics · Page 2 assessment</span>
      </div>

      <ReportDocument report={report} />

      {editing ? (
        <AssessmentForm
          open
          onClose={() => setEditing(false)}
          report={report}
          reviewerName={reviewerName}
          onSaved={() => {
            setEditing(false);
            refetch();
          }}
        />
      ) : null}

      {emailing ? (
        <EmailReportDialog
          open
          onClose={() => setEmailing(false)}
          type="individual"
          defaultTo={report.assignee?.emailAddress || ""}
          assigneeId={assigneeId}
          period={report.period}
          title={
            report.period?.type === "month"
              ? "Email monthly report"
              : report.period?.type === "custom"
                ? "Email performance report"
                : "Email weekly report"
          }
          subtitle={`${report.assignee?.displayName || "Team member"} · ${report.period?.label || ""}`}
        />
      ) : null}
    </div>
  );
}
