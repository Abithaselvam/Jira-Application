"use client";

import { Users, CircleDot, CheckCircle2, Clock, Mail } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { useSyncCompleteEvent } from "@/components/dashboard/SyncBar";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { StatCard } from "@/components/ui/StatCard";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState, EmptyState } from "@/components/ui/Feedback";
import { Avatar } from "@/components/ui/Avatar";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { formatNumber, formatSeconds, formatRelative, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";

export function PeopleDashboard() {
  const { data, loading, error, refetch } = useApi("/api/users");
  useSyncCompleteEvent(refetch);

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="People" description="Team roster and workload" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 9 }).map((_, i) => (
            <Skeleton key={i} className="h-44 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  if (error || data?.error) {
    return (
      <div className="space-y-6">
        <PageHeader title="People" description="Team roster and workload" />
        <div className="rounded-2xl border border-slate-200 bg-white">
          <ErrorState title="Could not load team" description={error || data?.error} onRetry={refetch} />
        </div>
      </div>
    );
  }

  const users = data.users || [];
  const totals = data.totals || {};

  return (
    <div className="space-y-6 fade-in-up">
      <PageHeader
        title="People"
        description={`${users.length} team members · ${formatNumber(totals.open)} open tickets`}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Team Members" value={formatNumber(users.length)} icon={<Users className="size-5" />} subtitle="Active roster" />
        <StatCard label="Open Tickets" value={formatNumber(totals.open)} icon={<CircleDot className="size-5" />} iconClass="bg-amber-50 text-amber-600" subtitle="Across the team" />
        <StatCard label="Completed" value={formatNumber(totals.done)} icon={<CheckCircle2 className="size-5" />} iconClass="bg-emerald-50 text-emerald-600" subtitle="All time" />
        <StatCard label="Time Logged" value={formatSeconds(totals.timeSpentSec, { compact: true })} icon={<Clock className="size-5" />} iconClass="bg-indigo-50 text-indigo-600" subtitle="Team total" />
      </div>

      {users.length === 0 ? (
        <Card>
          <EmptyState
            title="No team data yet"
            description="Run a sync to pull your users from Jira."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {users.map((user) => (
            <Card key={user.accountId} className="p-5 transition-shadow hover:shadow-md">
              <div className="flex items-center gap-3">
                <Avatar src={user.avatarUrl} name={user.displayName} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900">{user.displayName}</p>
                  {user.emailAddress ? (
                    <p className="flex items-center gap-1 truncate text-xs text-slate-500">
                      <Mail className="size-3 shrink-0" />
                      <span className="truncate">{user.emailAddress}</span>
                    </p>
                  ) : null}
                  {user.timeZone ? (
                    <p className="mt-0.5 text-xs text-slate-400">{user.timeZone}</p>
                  ) : null}
                </div>
                {user.active === false ? (
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 uppercase">
                    Inactive
                  </span>
                ) : null}
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <Metric label="Open" value={formatNumber(user.open)} className="text-amber-600" />
                <Metric label="Active" value={formatNumber(user.inProgress)} className="text-[#2684FF]" />
                <Metric label="Done" value={formatNumber(user.done)} className="text-emerald-600" />
              </div>

              <div className="mt-4">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="text-slate-500">Completion</span>
                  <span className="font-semibold text-slate-700">{user.completionRate}%</span>
                </div>
                <ProgressBar value={user.completionRate} size="sm" />
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span>{formatSeconds(user.timeSpentSec, { compact: true })} logged</span>
                {user.lastActivity ? <span>Active {formatRelative(user.lastActivity)}</span> : null}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function Metric({ label, value, className }) {
  return (
    <div className="rounded-xl bg-slate-50 px-2 py-2.5">
      <p className={cn("text-base font-bold", className)}>{value}</p>
      <p className="text-[11px] font-medium text-slate-400">{label}</p>
    </div>
  );
}