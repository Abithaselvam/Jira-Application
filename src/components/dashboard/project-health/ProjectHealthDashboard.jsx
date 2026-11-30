"use client";

import { useMemo, useState } from "react";
import { Filter, X, HeartPulse } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { useSyncCompleteEvent } from "@/components/dashboard/SyncBar";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardHeader, CardBody } from "@/components/ui/Card";
import { ChartCard } from "@/components/ui/ChartCard";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { DataTable } from "@/components/ui/DataTable";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState, EmptyState } from "@/components/ui/Feedback";
import { GroupedBars } from "@/components/charts/GroupedBars";
import { StackedBars } from "@/components/charts/StackedBars";
import { formatNumber, formatSeconds } from "@/lib/format";
import { colorFromPalette } from "@/lib/constants";

const fmtHours = (sec) => formatSeconds(Number(sec) || 0, { compact: true });
const fmtHoursTick = (sec) => {
  const s = Number(sec) || 0;
  if (s >= 3600) return `${(s / 3600).toFixed(1)}h`;
  if (s >= 60) return `${Math.round(s / 60)}m`;
  return `${Math.round(s)}s`;
};
const shortName = (name, max = 18) =>
  name && name.length > max ? `${name.slice(0, max - 1)}…` : name;

export function ProjectHealthDashboard() {
  const [filters, setFilters] = useState({ month: "", project: "" });

  const apiPath = useMemo(() => {
    const params = new URLSearchParams();
    if (filters.month) params.set("month", filters.month);
    if (filters.project) params.set("project", filters.project);
    const qs = params.toString();
    return qs ? `/api/project-health?${qs}` : "/api/project-health";
  }, [filters.month, filters.project]);

  const { data, loading, error, refetch } = useApi(apiPath);
  useSyncCompleteEvent(refetch);

  const estimateVsActual = useMemo(() => data?.estimateVsActual || [], [data]);
  const assigneeByClient = useMemo(() => data?.assigneeByClient || [], [data]);
  const hoursBrief = useMemo(() => data?.hoursBrief || [], [data]);
  const counts = useMemo(() => data?.counts || {}, [data]);

  const setFilter = (key, value) => setFilters((prev) => ({ ...prev, [key]: value }));
  const hasFilters = Boolean(filters.month || filters.project);
  const clearFilters = () => setFilters({ month: "", project: "" });

  const estimateChartData = useMemo(
    () =>
      estimateVsActual
        .slice(0, 12)
        .map((r) => ({ name: r.client, "Original Estimate": r.originalEstimateSec, Logged: r.timeSpentSec })),
    [estimateVsActual]
  );

  // Stacked "client by assignee" data: one bar per client, segmented by the top
  // assignees; any residual hours roll into "Others".
  const topAssignees = useMemo(() => {
    const totals = new Map();
    for (const r of assigneeByClient) {
      const key = r.assignee || "__unassigned__";
      totals.set(key, (totals.get(key) || 0) + r.timeSpentSec);
    }
    return [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([key]) => key);
  }, [assigneeByClient]);

  const stackData = useMemo(() => stackDataFor(assigneeByClient, topAssignees), [assigneeByClient, topAssignees]);

  const stackSeries = useMemo(() => {
    const nameOf = (key) => {
      const row = assigneeByClient.find((r) => (r.assignee || "__unassigned__") === key);
      return row?.displayName || "Unassigned";
    };
    const series = topAssignees.map((key) => ({
      key,
      name: shortName(nameOf(key), 16),
      color: colorFromPalette(key),
    }));
    if (stackData.some((r) => r.Others > 0)) {
      series.push({ key: "Others", name: "Others", color: "#CBD5E1" });
    }
    return series;
  }, [topAssignees, assigneeByClient, stackData]);

  const monthOptions = (data?.months || []).map((m) => ({ value: m.value, label: m.label, count: m.count }));
  const projectOptions = (data?.projects || []).map((p) => ({ value: p.value, label: p.label, count: p.count }));

  if (loading) return <DashboardLoading />;

  if (error || data?.error) {
    return (
      <div className="space-y-6">
        <PageHeader title="Project Health" description="Estimate vs actual and time allocation across clients" />
        <Card>
          <CardBody>
            <ErrorState title="Could not load project health" description={error || data?.error} onRetry={refetch} />
          </CardBody>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 fade-in-up">
      <PageHeader
        title="Project Health"
        description={`${formatNumber(counts.tickets)} tickets · ${fmtHours(counts.originalEstimateSec)} estimated · ${fmtHours(counts.timeSpentSec)} logged`}
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
            <HeartPulse className="size-3.5" />
            Category: Project
          </span>
        }
      />

      <Card>
        <CardBody className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="flex items-center gap-2 text-slate-400 lg:pb-2">
            <Filter className="size-4" />
            <span className="text-xs font-medium uppercase tracking-wide">Filters</span>
          </div>
          <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <Select
              label="Month"
              options={monthOptions}
              value={filters.month}
              onChange={(v) => setFilter("month", v)}
              placeholder="All months"
            />
            <Select
              label="Client / Project"
              options={projectOptions}
              value={filters.project}
              onChange={(v) => setFilter("project", v)}
              placeholder="All clients"
            />
          </div>
          {hasFilters ? (
            <Button variant="secondary" size="sm" onClick={clearFilters} icon={<X className="size-3.5" />}>
              Clear
            </Button>
          ) : null}
        </CardBody>
      </Card>

      {estimateVsActual.length === 0 ? (
        <Card>
          <CardBody>
            <EmptyState
              title="No project tickets in this period"
              description="Adjust the month or client filter, or run a sync to pull more data."
              actionLabel="Clear filters"
              onAction={clearFilters}
            />
          </CardBody>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard
          title="Original Estimate vs Actual Logged"
          subtitle="Per client / project, for the selected period"
          isEmpty={estimateChartData.length === 0}
        >
          <GroupedBars
            data={estimateChartData}
            series={[
              { key: "Original Estimate", name: "Original Estimate", color: "#2684FF" },
              { key: "Logged", name: "Logged", color: "#8777D9" },
            ]}
            nameKey="name"
            height={280}
            valueFormatter={fmtHours}
            valueTickFormatter={fmtHoursTick}
            labelFormatter={shortName}
            unit="Hours"
          />
        </ChartCard>

        <ChartCard
          title="Assignee vs Client Time Spent"
          subtitle="Logged hours per client, broken down by assignee"
          isEmpty={stackData.length === 0}
        >
          <StackedBars
            data={stackData}
            series={stackSeries}
            nameKey="name"
            height={280}
            valueFormatter={fmtHours}
            valueTickFormatter={fmtHoursTick}
            labelFormatter={shortName}
            unit="Hours"
          />
        </ChartCard>
      </div>

      <Card>
        <CardHeader title="Hours Brief" subtitle="Client, estimate and logged time per ticket" />
        <CardBody className="!pt-0">
          <DataTable
            data={hoursBrief}
            accent="green"
            pageSize={10}
            emptyTitle="No time entries"
            emptyDescription="Adjust the filters to see logged hours per ticket."
            getRowKey={(r) => r.key}
            columns={[
              { key: "client", label: "Client", sortable: true },
              {
                key: "summary",
                label: "Summary",
                sortable: true,
                render: (r) => (
                  <span className="block max-w-[320px] truncate" title={r.summary}>
                    {r.summary}
                  </span>
                ),
              },
              {
                key: "originalEstimateSec",
                label: "OG Est",
                sortable: true,
                align: "right",
                render: (r) => <span className="text-slate-500">{fmtHours(r.originalEstimateSec)}</span>,
              },
              {
                key: "timeSpentSec",
                label: "Time Spent",
                sortable: true,
                align: "right",
                render: (r) => <span className="font-semibold text-emerald-700">{fmtHours(r.timeSpentSec)}</span>,
              },
              {
                key: "key",
                label: "Issue Key",
                sortable: true,
                render: (r) => <span className="font-mono text-xs font-semibold text-[#2684FF]">{r.key}</span>,
              },
            ]}
          />
        </CardBody>
      </Card>
    </div>
  );
}

function stackDataFor(assigneeByClient, topAssignees) {
  const topSet = new Set(topAssignees);
  const totalsByClient = new Map();
  for (const r of assigneeByClient) {
    totalsByClient.set(r.client, (totalsByClient.get(r.client) || 0) + r.timeSpentSec);
  }
  const data = [];
  for (const [client, total] of totalsByClient) {
    const row = { name: client };
    let topSum = 0;
    for (const r of assigneeByClient) {
      if (r.client !== client) continue;
      const key = r.assignee || "__unassigned__";
      if (topSet.has(key)) {
        row[key] = (row[key] || 0) + r.timeSpentSec;
        topSum += r.timeSpentSec;
      }
    }
    const others = total - topSum;
    if (others > 0) row.Others = others;
    data.push(row);
  }
  return data.sort((a, b) => totalsByClient.get(b.name) - totalsByClient.get(a.name)).slice(0, 12);
}

function DashboardLoading() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-14 w-full rounded-2xl" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Skeleton className="h-80 rounded-2xl" />
        <Skeleton className="h-80 rounded-2xl" />
      </div>
      <Skeleton className="h-72 rounded-2xl" />
    </div>
  );
}