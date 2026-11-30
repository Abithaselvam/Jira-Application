"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  ChevronDown,
  Clock,
  FolderKanban,
  Ticket,
} from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { useSyncCompleteEvent } from "@/components/dashboard/SyncBar";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import { Card, CardHeader, CardBody } from "@/components/ui/Card";
import { Select } from "@/components/ui/Select";
import { Avatar } from "@/components/ui/Avatar";
import { StatusBadge } from "@/components/ui/Badge";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState, EmptyState } from "@/components/ui/Feedback";
import { formatNumber, formatSeconds, formatRelative, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";

const fmtHours = (h) => formatSeconds((Number(h) || 0) * 3600, { compact: true });

// Kept identical between the real table and its skeleton so the layout does
// not jump when data lands on narrow screens.
const TABLE_MIN = "min-w-[760px]";

export function AssigneeProfile({ assigneeId, initialMonth = "" }) {
  const router = useRouter();
  const [month, setMonth] = useState(initialMonth);
  const [expandedKey, setExpandedKey] = useState(null);

  const path = `/api/people/${encodeURIComponent(assigneeId)}${
    month ? `?month=${encodeURIComponent(month)}` : ""
  }`;
  const { data, loading, error, refetch } = useApi(path);
  useSyncCompleteEvent(refetch);

  const handleMonthChange = (value) => {
    setMonth(value);
    setExpandedKey(null);
    const qs = value ? `?month=${encodeURIComponent(value)}` : "";
    router.replace(`/people/${encodeURIComponent(assigneeId)}${qs}`);
  };

  const backLink = (
    <Link
      href="/"
      className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900"
    >
      <ArrowLeft className="size-4" /> Back to overview
    </Link>
  );

  if (loading) {
    return (
      <div className="space-y-6">
        {backLink}
        <div className="flex items-center gap-4">
          <Skeleton className="size-14 rounded-full" />
          <div className="space-y-2">
            <Skeleton className="h-6 w-56" />
            <Skeleton className="h-4 w-40" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <Card>
          <CardBody>
            <div className={`overflow-x-auto ${TABLE_MIN}`}>
              <div className="space-y-3 py-1">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-9 w-full" />
                ))}
              </div>
            </div>
          </CardBody>
        </Card>
      </div>
    );
  }

  if (error || data?.error) {
    const notFound = /not found/i.test(String(error || data?.error));
    return (
      <div className="space-y-6">
        {backLink}
        <div className="rounded-2xl border border-slate-200 bg-white">
          <ErrorState
            title={notFound ? "Assignee not found" : "Could not load profile"}
            description={
              error ||
              data?.error ||
              "We couldn't find activity for this assignee."
            }
            onRetry={notFound ? undefined : refetch}
          />
        </div>
      </div>
    );
  }

  const { profile, kpis, tickets, months = [], monthLabel } = data;
  const jiraBaseUrl = data.jiraBaseUrl || "";
  const canLinkToJira = Boolean(jiraBaseUrl);
  const monthOptions = (months || []).map((m) => ({
    value: m.value,
    label: m.label,
    count: m.count,
  }));
  const periodLabel = monthLabel || "All time";

  return (
    <div className="space-y-6 fade-in-up">
      {backLink}

      <PageHeader
        title={
          <span className="flex items-center gap-3">
            <Avatar src={profile.avatarUrl} name={profile.displayName} size="lg" className="shrink-0" />
            <span className="truncate">{profile.displayName}</span>
            {profile.unassigned ? (
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-500">
                No assignee
              </span>
            ) : null}
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {profile.emailAddress ? <span className="truncate">{profile.emailAddress}</span> : null}
            {profile.timeZone ? <span>· {profile.timeZone}</span> : null}
            <span className="text-slate-400">· {periodLabel}</span>
          </span>
        }
        actions={
          <div className="w-full sm:w-56">
            <Select
              label="Month"
              options={monthOptions}
              value={month}
              onChange={handleMonthChange}
              placeholder="All months"
            />
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          compact
          label="Tickets Worked"
          value={formatNumber(kpis.tickets)}
          icon={<Ticket className="size-4" />}
          iconClass="bg-[#2684FF]/10 text-[#2684FF]"
          subtitle={`${formatNumber(kpis.worklogs)} worklog${kpis.worklogs === 1 ? "" : "s"}`}
        />
        <StatCard
          compact
          label="Hours Logged"
          value={fmtHours(kpis.totalHours)}
          icon={<Clock className="size-4" />}
          iconClass="bg-emerald-50 text-emerald-600"
          subtitle={periodLabel}
        />
        <StatCard
          compact
          label="Projects Touched"
          value={formatNumber(kpis.projects)}
          icon={<FolderKanban className="size-4" />}
          iconClass="bg-amber-50 text-amber-600"
          subtitle="Distinct projects"
        />
        <StatCard
          compact
          label="Last Updated"
          value={formatRelative(kpis.lastActivity)}
          icon={<Activity className="size-4" />}
          iconClass="bg-indigo-50 text-indigo-600"
          subtitle="Most recent ticket update"
        />
      </div>

      <Card>
        <CardHeader
          title="Tickets"
          subtitle={
            month
              ? `Hours logged in ${monthLabel} · click a row for the worklog entries`
              : "Hours logged all time · click a row for the worklog entries"
          }
        />
        <CardBody className="!pt-0">
          {tickets.length === 0 ? (
            <EmptyState
              title={month ? `No work logged in ${monthLabel}` : "No tickets yet"}
              description={
                month
                  ? "This assignee has no worklogs in the selected month. Try another month or show all months."
                  : "No tickets are assigned to this person yet."
              }
              actionLabel={month ? "Show all months" : undefined}
              onAction={month ? () => handleMonthChange("") : undefined}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className={`w-full text-left text-sm ${TABLE_MIN}`}>
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 uppercase tracking-wide">
                    <th className="pb-2 pr-3 font-medium">Ticket</th>
                    <th className="pb-2 pr-3 font-medium">Summary</th>
                    <th className="pb-2 pr-3 font-medium">Project</th>
                    <th className="pb-2 pr-3 font-medium">Status</th>
                    <th className="pb-2 pr-3 text-right font-medium">Hours</th>
                    <th className="pb-2 pr-3 font-medium">Last Worklog</th>
                    <th className="pb-2 pr-3 font-medium">Last Updated</th>
                    <th className="pb-2 w-8" />
                  </tr>
                </thead>
                <tbody>
                  {tickets.map((t) => {
                    const open = expandedKey === t.key;
                    return (
                      <Fragment key={t.key}>
                        <tr
                          data-testid="assignee-ticket-row"
                          onClick={() => setExpandedKey(open ? null : t.key)}
                          className={cn(
                            "border-b border-slate-100 cursor-pointer transition-colors hover:bg-slate-50",
                            open && "bg-slate-50"
                          )}
                        >
                          <td className="py-2.5 pr-3 whitespace-nowrap">
                            {canLinkToJira ? (
                              <a
                                href={`${jiraBaseUrl}/browse/${t.key}`}
                                target="_blank"
                                rel="noreferrer"
                                data-testid="jira-link"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-pink-700 hover:underline"
                              >
                                {t.key}
                                <ArrowUpRight className="size-3" />
                              </a>
                            ) : (
                              <span className="font-mono text-xs font-semibold text-pink-700">
                                {t.key}
                              </span>
                            )}
                          </td>
                          <td className="max-w-[280px] py-2.5 pr-3">
                            <span className="block truncate text-slate-700" title={t.summary}>
                              {t.summary || "—"}
                            </span>
                          </td>
                          <td className="max-w-[160px] py-2.5 pr-3">
                            <span className="block truncate text-slate-600" title={t.project}>
                              {t.project}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3">
                            <StatusBadge name={t.status} category={t.statusCategory} />
                          </td>
                          <td className="py-2.5 pr-3 text-right whitespace-nowrap">
                            <span className="font-semibold text-slate-900">{fmtHours(t.hours)}</span>
                          </td>
                          <td className="py-2.5 pr-3 text-xs whitespace-nowrap text-slate-500">
                            {t.lastWorklogAt ? (
                              <span title={formatDateTime(t.lastWorklogAt)}>
                                {formatDateTime(t.lastWorklogAt)}
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="py-2.5 pr-3 text-xs whitespace-nowrap text-slate-500">
                            {t.updatedAt ? (
                              <span title={formatDateTime(t.updatedAt)}>
                                {formatRelative(t.updatedAt)}
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              aria-expanded={open}
                              aria-label={open ? "Hide worklogs" : "Show worklogs"}
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedKey(open ? null : t.key);
                              }}
                              className="inline-flex size-6 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                            >
                              <ChevronDown
                                className={cn("size-4 transition-transform", open && "rotate-180")}
                              />
                            </button>
                          </td>
                        </tr>
                        {open ? (
                          <tr data-testid="assignee-worklog-row">
                            <td colSpan={8} className="border-b border-slate-100 bg-slate-50/70 px-3 py-3">
                              <div className="rounded-xl border border-slate-200 bg-white p-3">
                                <p className="mb-2 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                                  Worklog entries{month ? ` · ${monthLabel}` : ""} ·{" "}
                                  {t.worklogCountInMonth}
                                </p>
                                {t.worklogs.length === 0 ? (
                                  <p className="text-sm text-slate-500">
                                    No dated worklog entries on this ticket.
                                  </p>
                                ) : (
                                  <ul className="divide-y divide-slate-100">
                                    {t.worklogs.map((w, i) => (
                                      <li
                                        key={`${t.key}-wl-${i}`}
                                        className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-sm"
                                      >
                                        <span className="text-slate-600">
                                          {formatDateTime(w.started)}
                                        </span>
                                        <span className="truncate text-slate-500">
                                          {w.author || "Unknown"}
                                        </span>
                                        <span className="font-semibold text-slate-900">
                                          {formatSeconds(w.timeSpentSec, { compact: true })}
                                        </span>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
