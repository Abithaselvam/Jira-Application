"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, ExternalLink, Ticket } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { useSyncCompleteEvent } from "@/components/dashboard/SyncBar";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState, EmptyState } from "@/components/ui/Feedback";
import { Pagination } from "@/components/ui/Pagination";
import { Avatar } from "@/components/ui/Avatar";
import { StatusBadge, Pill } from "@/components/ui/Badge";
import { formatSeconds, formatDateTime } from "@/lib/format";
import { colorForPriority } from "@/lib/constants";

function SkeletonRows() {
  return (
    <div className="space-y-0">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 border-b border-slate-100 px-5 py-3.5">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-5 w-20" />
          <Skeleton className="h-5 w-24" />
          <Skeleton className="size-7 rounded-full" />
          <Skeleton className="h-4 w-14" />
        </div>
      ))}
    </div>
  );
}

export function ProjectTickets({ projectKey, month = "" }) {
  const [page, setPage] = useState(1);
  const params = new URLSearchParams({ project: projectKey, category: "Project", page: String(page), pageSize: "20" });
  if (month) params.set("month", month);
  const apiPath = `/api/tickets?${params.toString()}`;
  const { data, loading, error, refetch } = useApi(apiPath);
  useSyncCompleteEvent(refetch);

  const monthLabel = month
    ? new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric" })
    : null;
  const jiraBaseUrl = data?.jiraBaseUrl || "";

  return (
    <div className="space-y-6 fade-in-up">
      <Link
        href={`/projects/${projectKey}${month ? `?month=${month}` : ""}`}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900"
      >
        <ArrowLeft className="size-4" /> Back to project
      </Link>

      <PageHeader
        title="Tickets"
        description={
          monthLabel
            ? `Project ${projectKey} · ${monthLabel} · ${data?.pagination?.total ?? 0} tickets`
            : `Project ${projectKey} · ${data?.pagination?.total ?? 0} tickets`
        }
      />

      <Card>
        {loading ? (
          <SkeletonRows />
        ) : error || data?.error ? (
          <div className="p-4">
            <ErrorState title="Could not load tickets" description={error || data?.error} onRetry={refetch} />
          </div>
        ) : data?.items?.length === 0 ? (
          <EmptyState title="No tickets this month" description="There are no tickets matching this project and month." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/60 text-left">
                    <th className="px-4 py-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">Key</th>
                    <th className="px-4 py-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">Summary</th>
                    <th className="px-4 py-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">Status</th>
                    <th className="px-4 py-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">Priority</th>
                    <th className="px-4 py-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">Assignee</th>
                    <th className="px-4 py-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">Time Spent</th>
                    <th className="px-4 py-3 text-xs font-semibold tracking-wide text-slate-500 uppercase">Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((ticket) => (
                    <tr key={ticket.key} className="border-b border-slate-50 transition-colors hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        {jiraBaseUrl ? (
                          <a
                            href={`${jiraBaseUrl}/browse/${ticket.key}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#2684FF] hover:underline"
                          >
                            {ticket.key} <ExternalLink className="size-3" />
                          </a>
                        ) : (
                          <span className="font-mono text-xs font-semibold text-slate-700">{ticket.key}</span>
                        )}
                      </td>
                      <td className="max-w-[280px] px-4 py-3">
                        <p className="truncate font-medium text-slate-900" title={ticket.summary}>
                          {ticket.summary}
                        </p>
                        <div className="mt-1 flex items-center gap-1.5">
                          {ticket.typeIconUrl ? (
                            <Image
                              src={ticket.typeIconUrl}
                              alt={ticket.type}
                              width={14}
                              height={14}
                              unoptimized
                              className="size-3.5"
                            />
                          ) : null}
                          <span className="text-xs text-slate-400">{ticket.type}</span>
                          {ticket.worklogCount > 0 ? (
                            <Pill>
                              <Ticket className="mr-0.5 inline size-3" />
                              {ticket.worklogCount} logs
                            </Pill>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge name={ticket.status} category={ticket.statusCategory} />
                      </td>
                      <td className="px-4 py-3">
                        {ticket.priority ? (
                          <span
                            className="inline-flex items-center gap-1.5 text-xs font-medium"
                            style={{ color: colorForPriority(ticket.priority) }}
                          >
                            <span
                              className="size-1.5 rounded-full"
                              style={{ backgroundColor: colorForPriority(ticket.priority) }}
                            />
                            {ticket.priority}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {ticket.assignee ? (
                          <div className="flex items-center gap-2">
                            <Avatar src={ticket.assignee.avatarUrl} name={ticket.assignee.displayName} size="sm" />
                            <span className="max-w-[140px] truncate text-slate-700">{ticket.assignee.displayName}</span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Unassigned</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-700 whitespace-nowrap">
                        {ticket.timeSpentSec > 0 ? (
                          formatSeconds(ticket.timeSpentSec)
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                        {ticket.updated ? formatDateTime(ticket.updated) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="border-t border-slate-100 px-4 py-3">
              <Pagination
                page={data.pagination.page}
                totalPages={data.pagination.totalPages}
                total={data.pagination.total}
                pageSize={data.pagination.pageSize}
                onPageChange={setPage}
              />
            </div>
          </>
        )}
      </Card>
    </div>
  );
}