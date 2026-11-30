"use client";

import { Download, Mail } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { useSyncStatus } from "@/hooks/useSyncStatus";
import { useSyncCompleteEvent } from "@/components/dashboard/SyncBar";
import { Card, CardHeader, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { StatCard } from "@/components/ui/StatCard";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/Feedback";
import { ChartCard } from "@/components/ui/ChartCard";
import { DataTable } from "@/components/ui/DataTable";
import { Avatar } from "@/components/ui/Avatar";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { DonutChart } from "@/components/charts/DonutChart";
import { GroupedBars } from "@/components/charts/GroupedBars";
import { VerticalBars } from "@/components/charts/VerticalBars";
import { formatDate, formatNumber, formatRelative } from "@/lib/format";
import { cn } from "@/lib/cn";

const fmtHours = (value) => {
  const n = Number(value) || 0;
  if (!n) return "0h";
  return `${n.toFixed(n % 1 === 0 ? 0 : 1)}h`;
};

const fmtPct = (value) => (value == null ? "—" : `${Math.round(value)}%`);

const DELIVERY_TONE = (rate) => {
  if (rate == null) return "text-slate-400";
  if (rate >= 85) return "text-emerald-600";
  if (rate >= 65) return "text-amber-600";
  return "text-red-600";
};

export function TeamReport({
  month,
  months = [],
  canManage = false,
  emailConfigured = false,
  onMonthChange,
  onEmail,
}) {
  const path = `/api/reports/team${month ? `?month=${encodeURIComponent(month)}` : ""}`;
  const { data, loading, error, refetch } = useApi(path);
  const syncStatus = useSyncStatus(15000);
  useSyncCompleteEvent(refetch);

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
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    );
  }

  if (error || data?.error) {
    return (
      <Card>
        <ErrorState
          title="Could not load the team dashboard"
          description={error || data?.error}
          onRetry={refetch}
        />
      </Card>
    );
  }

  const totals = data.totals || {};
  const categories = (data.rawCategories || []).filter((row) => row.hours > 0).slice(0, 10);
  const categoryChart = categories.map((row) => ({
    name: row.label,
    count: Number(row.hours.toFixed(2)),
  }));
  const weekly = (data.weekly || []).map((row) => ({
    ...row,
    label: row.label,
    effort: Number((row.effortHours || 0).toFixed(2)),
  }));

  const memberColumns = [
    {
      key: "assignee",
      label: "Member",
      sortable: true,
      render: (row) => (
        <span className="flex items-center gap-2.5">
          <Avatar src={row.avatarUrl} name={row.assignee} size="sm" />
          <span className="min-w-0">
            <span className="block truncate font-semibold text-slate-800">{row.assignee}</span>
            <span className="block truncate text-[11px] text-slate-400">
              {row.topCategory ? row.topCategory.label : "No category activity"}
            </span>
          </span>
        </span>
      ),
    },
    {
      key: "assigned",
      label: "Assigned",
      align: "right",
      sortable: true,
    },
    {
      key: "completed",
      label: "Completed",
      align: "right",
      sortable: true,
    },
    {
      key: "deliveryRate",
      label: "On time",
      align: "right",
      sortable: true,
      render: (row) => (
        <span className={cn("font-semibold", DELIVERY_TONE(row.deliveryRate))}>
          {fmtPct(row.deliveryRate)}
        </span>
      ),
    },
    {
      key: "overdue",
      label: "Overdue",
      align: "right",
      sortable: true,
      render: (row) => (
        <span className={row.overdue > 0 ? "font-semibold text-amber-600" : "text-slate-400"}>
          {row.overdue}
        </span>
      ),
    },
    {
      key: "effortHours",
      label: "Effort",
      align: "right",
      sortable: true,
      render: (row) => <span className="font-semibold text-slate-900">{fmtHours(row.effortHours)}</span>,
    },
    {
      key: "estimateGap",
      label: "Est. gap",
      align: "right",
      sortable: true,
      sortValue: (row) => row.estimateVarianceHours || 0,
      render: (row) => {
        const gap = Number(row.estimateVarianceHours) || 0;
        if (!row.completedEstimateHours) return <span className="text-slate-300">—</span>;
        return (
          <span
            className={cn(
              "font-semibold",
              gap > 0 ? "text-red-600" : gap < 0 ? "text-emerald-600" : "text-slate-700"
            )}
          >
            {gap > 0 ? "+" : ""}
            {fmtHours(gap)}
          </span>
        );
      },
    },
  ];

  return (
    <div className="space-y-5">
      <div data-report-chrome className="rounded-2xl border border-slate-200 bg-white px-4 py-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="w-full sm:max-w-xs">
            <Select
              label="Month"
              options={months}
              value={month}
              onChange={onMonthChange}
              placeholder="Select a month"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => window.print()}
              icon={<Download className="size-3.5" />}
            >
              Download PDF
            </Button>
            <Button
              size="sm"
              onClick={onEmail}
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
              Email report
            </Button>
          </div>
        </div>
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400">
          <span>Live monthly view · {data.month?.label}</span>
          <span className="text-slate-300">·</span>
          <span>
            {syncStatus.running
              ? "Syncing now…"
              : syncStatus.lastRunAt
                ? `Synced ${formatRelative(syncStatus.lastRunAt)}`
                : "Awaiting first sync"}
          </span>
          <span className="text-slate-300">·</span>
          <span>Generated {formatDate(new Date())}</span>
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <StatCard
          compact
          label="Active members"
          value={formatNumber(totals.members)}
          subtitle="With activity this month"
        />
        <StatCard
          compact
          label="Assigned"
          value={formatNumber(totals.assigned)}
          subtitle={
            totals.newAssigned > 0
              ? `${formatNumber(totals.newAssigned)} newly assigned this month`
              : data.periodEnded
                ? "Owned at month end"
                : "Owned now"
          }
        />
        <StatCard
          compact
          label="Completed"
          value={formatNumber(totals.completed)}
          subtitle="Resolved this month"
        />
        <StatCard
          compact
          label="Effort logged"
          value={fmtHours(totals.effortHours)}
          subtitle={`${formatNumber(totals.worklogCount)} worklogs on owned tickets`}
        />
        <StatCard
          compact
          label="On-time rate"
          value={fmtPct(totals.deliveryRate)}
          subtitle={
            totals.completedWithDue
              ? `${totals.onTime || 0} of ${totals.completedWithDue} with due dates`
              : "No completed tickets with due dates"
          }
        />
        <StatCard
          compact
          label="Overdue"
          value={formatNumber(totals.overdue)}
          subtitle={totals.overdue > 0 ? "Open past due" : "Nothing past due"}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ChartCard
          className="lg:col-span-2"
          title="Weekly delivery"
          subtitle="Active vs completed tickets per week inside the month"
          isEmpty={weekly.length === 0}
          emptyTitle="No weekly activity"
        >
          <GroupedBars
            data={weekly}
            nameKey="label"
            series={[
              { key: "assigned", name: "Assigned", color: "#2684FF" },
              { key: "completed", name: "Completed", color: "#36B37E" },
            ]}
            height={246}
            valueFormatter={formatNumber}
            unit="tickets"
          />
          <div className="mt-4 border-t border-slate-100 pt-3">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              Hours logged by week
            </p>
            <VerticalBars
              data={weekly}
              dataKey="effort"
              nameKey="label"
              color="#8777D9"
              height={150}
              valueFormatter={(value) => fmtHours(value)}
              valueTickFormatter={(value) => `${value}h`}
            />
          </div>
        </ChartCard>

        <ChartCard
          title="Category share"
          subtitle="Share of monthly hours by raw Jira category"
          isEmpty={categoryChart.length === 0}
          emptyTitle="No hours logged"
        >
          <DonutChart
            data={categoryChart}
            height={228}
            centerLabel="hours logged"
            valueKey="count"
            valueFormatter={(value) => fmtHours(value)}
          />
        </ChartCard>
      </div>

      <Card>
        <CardHeader
          title="Jira category breakdown"
          subtitle="Raw Jira categories, ranked by hours logged this month"
          action={
            <span className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
              {categories.length} categories
            </span>
          }
        />
        <CardBody className="pt-0">
          {categories.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-xs text-slate-500">
              No category activity in this month.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                <thead className="bg-slate-50 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Jira category</th>
                    <th className="px-3 py-2 text-right">Tickets</th>
                    <th className="px-3 py-2 text-right">Worklogs</th>
                    <th className="px-3 py-2 text-right">Hours</th>
                    <th className="w-[32%] px-3 py-2">Share of effort</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {categories.map((row) => {
                    const share =
                      totals.effortHours > 0 ? (row.hours / totals.effortHours) * 100 : 0;
                    return (
                      <tr key={row.label}>
                        <td className="px-3 py-2 font-medium text-slate-700">{row.label}</td>
                        <td className="px-3 py-2 text-right text-slate-600">{row.tickets}</td>
                        <td className="px-3 py-2 text-right text-slate-600">{row.worklogs ?? "—"}</td>
                        <td className="px-3 py-2 text-right font-semibold text-slate-900">
                          {fmtHours(row.hours)}
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            <ProgressBar value={share} size="sm" className="flex-1" />
                            <span className="w-9 text-right text-[10px] text-slate-400">
                              {Math.round(share)}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-1.5">
            {(data.issueTypes || []).map((row) => (
              <span
                key={row.label}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-1 text-[10px] font-medium text-slate-600"
              >
                {row.label}
                <span className="font-bold text-slate-900">{row.tickets}</span>
              </span>
            ))}
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Team members"
          subtitle="Monthly output, delivery and effort — sortable"
          action={
            <span className="text-[11px] text-slate-400">
              {formatNumber(data.members?.length || 0)} people
            </span>
          }
        />
        <CardBody className="pt-0">
          <DataTable
            data={data.members || []}
            columns={memberColumns}
            pageSize={12}
            getRowKey={(row) => row.assigneeId}
            emptyTitle="No member activity"
            emptyDescription="Nobody logged work or completed tickets in this month."
          />
        </CardBody>
      </Card>

      <p className="text-[10px] leading-relaxed text-slate-400">
        Members own tickets as of month end, or now while the month is open. Assigned counts tickets owned
        by that member at that time; effort is all time logged on those tickets during the month. On-time
        rate excludes completed tickets without a Jira due date. Estimate gap is blank when none of the
        completed tickets were estimated.
      </p>
    </div>
  );
}
