"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Ticket,
  CircleDot,
  Sparkles,
  Activity,
  PauseCircle,
  Eye,
  MessageSquare,
  ShieldCheck,
  CheckCircle2,
  Ban,
  Filter,
  X,
} from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { useSyncCompleteEvent } from "@/components/dashboard/SyncBar";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { ChartCard } from "@/components/ui/ChartCard";
import { Card, CardHeader, CardBody } from "@/components/ui/Card";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { DonutChart } from "@/components/charts/DonutChart";
import { VerticalBars } from "@/components/charts/VerticalBars";
import { DataTable } from "@/components/ui/DataTable";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState, EmptyState } from "@/components/ui/Feedback";
import { formatSeconds } from "@/lib/format";
import {
  applyFilters,
  computeKpis,
  groupAgentHours,
  groupClientHours,
  buildTimeSpentRows,
  buildAssigneeSummary,
  KPI_BUCKETS,
} from "@/lib/ticketAnalytics.calc";

const KPI_ICONS = {
  toDo: CircleDot,
  newProspect: Sparkles,
  inProgress: Activity,
  onHold: PauseCircle,
  inReview: Eye,
  awaitingClient: MessageSquare,
  qaAssigned: ShieldCheck,
  completed: CheckCircle2,
  cancelled: Ban,
};

const PINK = "#F9A8D4";

const fmtHours = (h) => formatSeconds((Number(h) || 0) * 3600, { compact: true });

function mergeClientRows(rows, limit = 7) {
  if (rows.length <= limit) return rows;
  const top = rows.slice(0, limit);
  const rest = rows.slice(limit).reduce((s, r) => s + r.hours, 0);
  return [...top, { name: "Other", hours: rest, tickets: 0 }];
}

export function TicketAnalyticsDashboard() {
  const router = useRouter();
  const { data, loading, error, refetch } = useApi("/api/ticket-analytics");
  useSyncCompleteEvent(refetch);

  const [filters, setFilters] = useState({
    month: "",
    assignee: "",
    project: "",
    category: "",
    status: "",
  });

  const records = useMemo(() => data?.records || [], [data]);
  const facets = data?.facets || null;

  const filtered = useMemo(() => applyFilters(records, filters), [records, filters]);
  const kpis = useMemo(() => computeKpis(filtered), [filtered]);
  const agentRows = useMemo(() => groupAgentHours(filtered), [filtered]);
  const client = useMemo(() => groupClientHours(filtered), [filtered]);
  const timeSpentRows = useMemo(() => buildTimeSpentRows(filtered), [filtered]);
  const assigneeRows = useMemo(() => buildAssigneeSummary(filtered), [filtered]);

  const agentChartData = useMemo(
    () =>
      agentRows.map((r) => ({ name: r.assignee, assigneeId: r.assigneeId, hours: r.hours, tickets: r.tickets })),
    [agentRows]
  );
  const agentChartHeight = Math.max(280, agentChartData.length * 34 + 24);
  const clientDonutData = useMemo(() => mergeClientRows(client.rows, 7), [client]);

  // Bar click → that assignee's profile page for the currently selected month.
  const openAssigneeProfile = (entry) => {
    const id = entry?.assigneeId;
    if (!id) return;
    const month = filters.month ? `?month=${encodeURIComponent(filters.month)}` : "";
    router.push(`/people/${encodeURIComponent(id)}${month}`);
  };

  const hasFilters = Object.values(filters).some(Boolean);

  const setFilter = (key, value) => setFilters((prev) => ({ ...prev, [key]: value }));
  const clearFilters = () =>
    setFilters({ month: "", assignee: "", project: "", category: "", status: "" });

  if (loading) return <DashboardLoading />;
  if (error || data?.error) {
    return (
      <div className="space-y-6">
        <PageHeader title="Overview" description="Ticket, assignee, client and time-logged analytics" />
        <Card>
          <CardBody>
            <ErrorState
              title="Could not load analytics"
              description={error || data?.error || "Please try again."}
              onRetry={refetch}
            />
          </CardBody>
        </Card>
      </div>
    );
  }

  const monthOptions = (facets?.months || []).map((m) => ({ value: m.value, label: m.label, count: m.count }));
  const assigneeOptions = (facets?.assignees || []).map((a) => ({ value: a.value, label: a.label, count: a.count }));
  const projectOptions = (facets?.projects || []).map((p) => ({ value: p.value, label: p.label, count: p.count }));
  const categoryOptions = (facets?.categories || []).map((c) => ({ value: c.value, label: c.label, count: c.count }));
  const statusOptions = (facets?.statuses || []).map((s) => ({ value: s.value, label: s.label, count: s.count }));

  return (
    <div className="space-y-6 fade-in-up">
      <PageHeader
        title="Overview"
        description="Ticket, assignee, client and time-logged analytics"
        actions={
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-slate-700">{kpis.total}</span> tickets
            <span className="text-slate-300">·</span>
            <span className="font-semibold text-slate-700">{fmtHours(kpis.totalHours)}</span> logged
          </div>
        }
      />

      {/* 1. Top Filters */}
      <Card>
        <CardBody className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="flex items-center gap-2 text-slate-400 lg:pb-2">
            <Filter className="size-4" />
            <span className="text-xs font-medium uppercase tracking-wide">Filters</span>
          </div>
          <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <Select label="Month" options={monthOptions} value={filters.month} onChange={(v) => setFilter("month", v)} placeholder="All months" />
            <Select label="Assignee" options={assigneeOptions} value={filters.assignee} onChange={(v) => setFilter("assignee", v)} placeholder="All assignees" />
            <Select label="Project Name" options={projectOptions} value={filters.project} onChange={(v) => setFilter("project", v)} placeholder="All projects" />
            <Select label="Category" options={categoryOptions} value={filters.category} onChange={(v) => setFilter("category", v)} placeholder="All categories" />
            <Select label="Status" options={statusOptions} value={filters.status} onChange={(v) => setFilter("status", v)} placeholder="All statuses" />
          </div>
          {hasFilters ? (
            <Button variant="secondary" size="sm" onClick={clearFilters} icon={<X className="size-3.5" />}>
              Clear
            </Button>
          ) : null}
        </CardBody>
      </Card>

      {filtered.length === 0 && records.length > 0 ? (
        <Card>
          <CardBody>
            <EmptyState
              title="No tickets match your filters"
              description="Try adjusting or clearing the filters above."
              actionLabel="Clear filters"
              onAction={clearFilters}
            />
          </CardBody>
        </Card>
      ) : null}

      {/* 2. KPI cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
        <StatCard
          compact
          label="Total Tickets"
          value={kpis.total}
          icon={<Ticket className="size-4" />}
          iconClass="bg-[#2684FF]/10 text-[#2684FF]"
          subtitle={`${fmtHours(kpis.totalHours)} logged`}
        />
        {KPI_BUCKETS.map((b) => {
          const Icon = KPI_ICONS[b.key] || CircleDot;
          return (
            <StatCard
              key={b.key}
              compact
              label={b.label}
              value={kpis.buckets[b.key] || 0}
              icon={<Icon className="size-4" />}
              iconClass="bg-slate-100 text-slate-500"
            />
          );
        })}
      </div>

      {/* 3. Charts: Agent + Client/Project */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ChartCard
          title="Time Logged by Agent"
          subtitle="Total hours per assignee"
          isEmpty={agentChartData.length === 0}
          className="lg:col-span-2"
          bodyClassName="!pb-2"
        >
          <div className="max-h-[560px] overflow-y-auto">
            <VerticalBars
              data={agentChartData}
              dataKey="hours"
              nameKey="name"
              horizontal
              height={agentChartHeight}
              colors={agentChartData.map(() => PINK)}
              valueFormatter={fmtHours}
              valueTickFormatter={fmtHours}
              labelFormatter={(name) => (name.length > 18 ? `${name.slice(0, 17)}…` : name)}
              categoryWidth={120}
              unit="Hours"
              dataLabelFormatter={fmtHours}
              onBarClick={openAssigneeProfile}
            />
          </div>
        </ChartCard>

        <ChartCard
          title="Time Spent on Client"
          subtitle="Total logged hours by project / client"
          isEmpty={client.rows.length === 0}
          className="lg:col-span-1"
        >
          <DonutChart
            data={clientDonutData}
            valueKey="hours"
            valueFormatter={fmtHours}
            centerLabel="Total hours"
            centerValue={client.total}
            height={300}
          />
        </ChartCard>
      </div>

      {/* 4/5. Tables */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Time Spent on Client Table" subtitle="Hours grouped by assignee and category" />
          <CardBody className="!pt-0">
            <DataTable
              data={timeSpentRows}
              accent="green"
              pageSize={8}
              emptyTitle="No time entries"
              emptyDescription="Adjust the filters to see logged hours by assignee and category."
              getRowKey={(r) => `${r.assignee}-${r.category}`}
              columns={[
                { key: "assignee", label: "Assignee", sortable: true },
                { key: "category", label: "Category", sortable: true },
                {
                  key: "hours",
                  label: "Hours",
                  sortable: true,
                  align: "right",
                  render: (r) => <span className="font-semibold text-emerald-700">{fmtHours(r.hours)}</span>,
                },
                { key: "tickets", label: "Tickets", sortable: true, align: "right" },
              ]}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Assignee Summary" subtitle="Per-ticket logged hours by assignee and project" />
          <CardBody className="!pt-0">
            <DataTable
              data={assigneeRows}
              accent="pink"
              pageSize={10}
              emptyTitle="No tickets"
              emptyDescription="Adjust the filters to see the assignee summary."
              getRowKey={(r) => r.key}
              columns={[
                {
                  key: "key",
                  label: "Ticket Key",
                  sortable: true,
                  render: (r) => <span className="font-mono text-xs font-semibold text-pink-700">{r.key}</span>,
                },
                { key: "assignee", label: "Assignee", sortable: true },
                { key: "project", label: "Project Name", sortable: true },
                {
                  key: "hours",
                  label: "Hours",
                  sortable: true,
                  align: "right",
                  render: (r) => <span className="font-semibold text-pink-700">{fmtHours(r.hours)}</span>,
                },
              ]}
            />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function DashboardLoading() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-14 w-full rounded-2xl" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
        {Array.from({ length: 10 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Skeleton className="h-80 rounded-2xl lg:col-span-2" />
        <Skeleton className="h-80 rounded-2xl" />
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Skeleton className="h-72 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    </div>
  );
}
