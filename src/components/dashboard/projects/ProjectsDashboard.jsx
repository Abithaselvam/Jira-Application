"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { FolderKanban, ArrowUpRight, Clock, CheckCircle2, CircleDot, Filter, X } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { useSyncCompleteEvent } from "@/components/dashboard/SyncBar";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card, CardBody } from "@/components/ui/Card";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState, EmptyState } from "@/components/ui/Feedback";
import { formatNumber, formatSeconds } from "@/lib/format";
import { colorFromPalette } from "@/lib/constants";

function ProjectCardLoading() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-3">
            <Skeleton className="size-10 rounded-xl" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-3 w-16" />
            </div>
          </div>
          <Skeleton className="mt-4 h-2 w-full" />
          <div className="mt-3 flex gap-4">
            <Skeleton className="h-3.5 w-16" />
            <Skeleton className="h-3.5 w-16" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ProjectsDashboard() {
  const [month, setMonth] = useState("");
  const apiPath = useMemo(() => (month ? `/api/projects?month=${month}` : "/api/projects"), [month]);
  const { data, loading, error, refetch } = useApi(apiPath);
  useSyncCompleteEvent(refetch);

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Projects" description="Every project in your Jira workspace" />
        <ProjectCardLoading />
      </div>
    );
  }

  if (error || data?.error) {
    return (
      <div className="space-y-6">
        <PageHeader title="Projects" description="Every project in your Jira workspace" />
        <div className="rounded-2xl border border-slate-200 bg-white">
          <ErrorState title="Could not load projects" description={error || data?.error} onRetry={refetch} />
        </div>
      </div>
    );
  }

  const projects = data.projects || [];
  const months = data.months || [];
  const monthOptions = months.map((m) => ({ value: m.value, label: m.label, count: m.count }));

  return (
    <div className="space-y-6 fade-in-up">
      <PageHeader
        title="Projects"
        description={`${data.counts?.total ? formatNumber(data.counts.total) : 0} tickets across ${
          projects.length
        } projects`}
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
              value={month}
              onChange={(v) => setMonth(v)}
              placeholder="All months"
            />
          </div>
          {month ? (
            <Button variant="secondary" size="sm" onClick={() => setMonth("")} icon={<X className="size-3.5" />}>
              Clear
            </Button>
          ) : null}
        </CardBody>
      </Card>

      {projects.length === 0 ? (
        <Card>
          <EmptyState
            title="No projects yet"
            description="Run a sync to pull your projects and tickets from Jira."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => {
            const accent = colorFromPalette(project.key);
            return (
              <Link
                key={project.key}
                href={month ? `/projects/${project.key}?month=${month}` : `/projects/${project.key}`}
                className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-lg"
              >
                <div className="flex items-center gap-3">
                  {project.avatarUrl ? (
                    <Image
                      src={project.avatarUrl}
                      alt={project.name}
                      width={40}
                      height={40}
                      unoptimized
                      className="size-10 rounded-xl object-cover ring-1 ring-slate-200"
                    />
                  ) : (
                    <span
                      className="flex size-10 items-center justify-center rounded-xl text-lg font-bold text-white"
                      style={{ backgroundColor: accent }}
                    >
                      {project.key.charAt(0)}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">{project.name}</p>
                    <p className="text-xs font-medium text-slate-400">{project.key}</p>
                  </div>
                  <ArrowUpRight className="size-4 text-slate-300 transition-colors group-hover:text-slate-500" />
                </div>

                <div className="mt-4">
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="text-slate-500">Completion</span>
                    <span className="font-semibold text-slate-700">{project.completionRate}%</span>
                  </div>
                  <ProgressBar value={project.completionRate} size="sm" />
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-sm">
                  <div className="flex items-center gap-1.5 text-slate-600">
                    <CircleDot className="size-4 text-amber-500" />
                    <span className="font-medium">{formatNumber(project.open)}</span>
                    <span className="text-xs text-slate-400">open</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-600">
                    <CheckCircle2 className="size-4 text-emerald-500" />
                    <span className="font-medium">{formatNumber(project.done)}</span>
                    <span className="text-xs text-slate-400">done</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-600">
                    <Clock className="size-4 text-indigo-400" />
                    <span className="font-medium text-xs">{formatSeconds(project.timeSpentSec, { compact: true })}</span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}