"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Ticket, Clock } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { useSyncCompleteEvent } from "@/components/dashboard/SyncBar";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { ChartCard } from "@/components/ui/ChartCard";
import { Card } from "@/components/ui/Card";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/Feedback";
import { DonutChart } from "@/components/charts/DonutChart";
import { VerticalBars } from "@/components/charts/VerticalBars";
import { BarList } from "@/components/charts/BarList";
import { formatNumber, formatSeconds, formatDurationDays } from "@/lib/format";
import { colorForPriority, colorForIssueType, colorForStatus } from "@/lib/constants";

const PINK = "#F9A8D4";

const fmtHours = (s) => formatSeconds(Number(s) || 0, { compact: true });

export function ProjectDetail({ initialAssignees = [], initialMonth = "" }) {
  const { key } = useParams();
  const projectKey = String(key).toUpperCase();
  const router = useRouter();
  const [assignees, setAssignees] = useState(initialAssignees);
  const [month, setMonth] = useState(initialMonth);

  const qs = new URLSearchParams();
  if (assignees.length) qs.set("assignee", assignees.join(","));
  if (month) qs.set("month", month);
  const q = qs.toString();

  const apiPath = `/api/projects/${encodeURIComponent(projectKey)}${q ? `?${q}` : ""}`;
  const { data, loading, error, refetch } = useApi(apiPath);
  useSyncCompleteEvent(refetch);

  const handleAssigneeChange = (value) => {
    setAssignees(value);
    const params = new URLSearchParams();
    if (value.length) params.set("assignee", value.join(","));
    if (month) params.set("month", month);
    const qstr = params.toString();
    router.replace(`/projects/${projectKey}${qstr ? `?${qstr}` : ""}`);
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-40" />
        <div className="flex items-center gap-4">
          <Skeleton className="size-14 rounded-2xl" />
          <div className="space-y-2">
            <Skeleton className="h-6 w-56" />
            <Skeleton className="h-4 w-32" />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  if (error || data?.error || !data?.project) {
    return (
      <div className="space-y-6">
        <Link href="/projects" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900">
          <ArrowLeft className="size-4" /> Back to projects
        </Link>
        <div className="rounded-2xl border border-slate-200 bg-white">
          <ErrorState
            title="Project not found"
            description={error || data?.error || `We couldn't find project ${projectKey}.`}
            onRetry={refetch}
          />
        </div>
      </div>
    );
  }

  const {
    project,
    kpis,
    statusCategoryDistribution,
    statusDistribution = [],
    priorityDistribution,
    typeDistribution,
    assigneeDistribution,
    timeByAssignee,
    assigneeOptions,
  } = data;
  const timeByAssigneeChart = timeByAssignee
    .slice()
    .sort((a, b) => b.timeSpentSec - a.timeSpentSec)
    .slice(0, 10)
    .map((r) => ({ name: r.displayName, hours: r.timeSpentSec }));
  const timeBarColors = Array.from({ length: timeByAssigneeChart.length }, () => PINK);

  return (
    <div className="space-y-6 fade-in-up">
      <Link
        href="/projects"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900"
      >
        <ArrowLeft className="size-4" /> Back to projects
      </Link>

      <PageHeader
        title={`${project.name}`}
        description={
          <span className="flex items-center gap-2">
            <span className="rounded-md bg-slate-200 px-1.5 py-0.5 font-mono text-xs text-slate-600">
              {project.key}
            </span>
            {project.lead?.displayName ? <>Lead: {project.lead.displayName}</> : null}
          </span>
        }
        actions={
          <Link
            href={`/projects/${project.key}/tickets${month ? `?month=${month}` : ""}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            View tickets <ArrowUpRight className="size-4" />
          </Link>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 p-5 lg:flex-row lg:items-end">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <MultiSelect
              label="Assignee"
              options={assigneeOptions}
              value={assignees}
              onChange={handleAssigneeChange}
              placeholder="All assignees"
              avatarKey="avatarUrl"
            />
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link href={`/projects/${project.key}/tickets${month ? `?month=${month}` : ""}`} className="group">
          <StatCard
            label="Total Tickets"
            value={formatNumber(kpis.total)}
            icon={<Ticket className="size-5" />}
            subtitle={`${formatNumber(kpis.open)} open`}
            className="transition-shadow group-hover:shadow-md"
          />
        </Link>
        {statusDistribution.map((row) => (
          <StatCard
            key={row.name}
            label={row.name}
            value={formatNumber(row.count)}
            icon={<span className="size-2.5 rounded-full" style={{ backgroundColor: colorForStatus(row.name) }} />}
            iconClass="bg-slate-50"
            subtitle={
              kpis.total
                ? `${Math.round((row.count / kpis.total) * 1000) / 10}% of tickets`
                : undefined
            }
          />
        ))}
        <StatCard
          label="Time Logged"
          value={formatSeconds(kpis.totalTimeSpentSec, { compact: true })}
          icon={<Clock className="size-5" />}
          iconClass="bg-indigo-50 text-indigo-600"
          subtitle={`Avg ${formatDurationDays(kpis.avgResolutionDays, { compact: true })} to resolve`}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ChartCard
          title="Time Logged by Assignee"
          subtitle="Total hours per team member"
          loading={loading}
          isEmpty={timeByAssignee.length === 0}
          className="lg:col-span-2"
          bodyClassName="!pb-2"
        >
          <div className="h-full min-h-[280px]">
            <VerticalBars
              data={timeByAssigneeChart}
              dataKey="hours"
              nameKey="name"
              horizontal
              height="100%"
              colors={timeBarColors}
              valueFormatter={fmtHours}
              valueTickFormatter={fmtHours}
              labelFormatter={(name) => (name.length > 18 ? `${name.slice(0, 17)}…` : name)}
              categoryWidth={120}
              unit="Hours"
              dataLabelFormatter={fmtHours}
            />
          </div>
        </ChartCard>
        <ChartCard title="Status" subtitle="Distribution" loading={loading} isEmpty={statusCategoryDistribution.length === 0}>
          <DonutChart data={statusCategoryDistribution} height={280} centerValue={kpis.total} centerLabel="Tickets" />
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ChartCard title="Priority" subtitle="By ticket priority" loading={loading} isEmpty={priorityDistribution.length === 0}>
          <VerticalBars data={priorityDistribution} dataKey="count" nameKey="name" colors={priorityDistribution.map((r) => colorForPriority(r.name))} height={260} />
        </ChartCard>
        <ChartCard title="Issue Types" subtitle="Distribution" loading={loading} isEmpty={typeDistribution.length === 0}>
          <VerticalBars data={typeDistribution} dataKey="count" nameKey="name" colors={typeDistribution.map((r) => colorForIssueType(r.name))} height={260} />
        </ChartCard>
        <ChartCard title="Assignees" subtitle="Workload by team member" loading={loading} isEmpty={assigneeDistribution.length === 0}>
          <BarList
            data={assigneeDistribution}
            nameKey="displayName"
            valueKey="open"
            avatarKey="avatarUrl"
            valueFormatter={(value) => `${formatNumber(value)} open`}
          />
        </ChartCard>
      </div>
    </div>
  );
}
