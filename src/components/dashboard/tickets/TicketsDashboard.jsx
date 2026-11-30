"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Search, Download, ExternalLink, ArrowUpDown, Ticket } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { useSyncCompleteEvent } from "@/components/dashboard/SyncBar";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState, EmptyState } from "@/components/ui/Feedback";
import { Pagination } from "@/components/ui/Pagination";
import { Avatar } from "@/components/ui/Avatar";
import { StatusBadge, Pill } from "@/components/ui/Badge";
import { formatSeconds, formatDateTime, formatNumber, toCsv } from "@/lib/format";
import { colorForPriority } from "@/lib/constants";
import { cn } from "@/lib/cn";

const DEFAULT_FILTERS = {
  search: "",
  status: "",
  assignee: "",
  priority: "",
  project: "",
  type: "",
  category: "",
  month: "",
};

function buildQuery(filters, page, sortBy, sortDir) {
  const params = new URLSearchParams();
  params.set("page", String(page));
  params.set("pageSize", "20");
  params.set("facets", "1");
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  params.set("sortBy", sortBy);
  params.set("sortDir", sortDir);
  return `/api/tickets?${params.toString()}`;
}

function TicketsTableSkeleton() {
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[720px] space-y-0">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 border-b border-slate-100 px-5 py-3.5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="h-5 w-20" />
            <Skeleton className="h-5 w-24" />
            <Skeleton className="size-7 rounded-full" />
            <Skeleton className="h-4 w-14" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function TicketsDashboard({ initialFilters = {} }) {
  const [filters, setFilters] = useState({ ...DEFAULT_FILTERS, ...initialFilters });
  const [debouncedFilters, setDebouncedFilters] = useState(filters);
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState("updated");
  const [sortDir, setSortDir] = useState("desc");
  const [exporting, setExporting] = useState(false);
  const searchTimer = useRef(null);

  const query = buildQuery(debouncedFilters, page, sortBy, sortDir);
  const { data, loading, error, refetch } = useApi(query);
  useSyncCompleteEvent(refetch);

  useEffect(() => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      setDebouncedFilters(filters);
      setPage(1);
    }, 300);
    return () => clearTimeout(searchTimer.current);
  }, [filters]);

  const setFilter = useCallback((key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }, []);

  const toggleSort = useCallback((key) => {
    setSortBy(key);
    setSortDir((prevDir) => (sortBy === key ? (prevDir === "desc" ? "asc" : "desc") : "desc"));
  }, [sortBy]);

  const facets = data?.facets || null;

  const exportCsv = useCallback(async () => {
    setExporting(true);
    try {
      const rows = [];
      let pageNum = 1;
      for (;;) {
        const params = new URLSearchParams();
        params.set("page", String(pageNum));
        params.set("pageSize", "100");
        for (const [key, value] of Object.entries(debouncedFilters)) {
          if (value) params.set(key, value);
        }
        const res = await fetch(`/api/tickets?${params.toString()}`, { cache: "no-store" });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || "Export failed");
        for (const item of body.items) {
          rows.push({
            key: item.key,
            summary: item.summary,
            type: item.type,
            status: item.status,
            priority: item.priority || "",
            project: item.projectKey,
            assignee: item.assignee?.displayName || "Unassigned",
            "time spent": formatSeconds(item.timeSpentSec),
            "worklog count": item.worklogCount || 0,
            created: item.created ? new Date(item.created).toISOString() : "",
            updated: item.updated ? new Date(item.updated).toISOString() : "",
          });
        }
        if (pageNum >= body.pagination.totalPages) break;
        pageNum += 1;
      }
      const csv = toCsv(rows);
      const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `jira-tickets-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("CSV export failed:", err);
    } finally {
      setExporting(false);
    }
  }, [debouncedFilters]);

  const jiraBaseUrl = data?.jiraBaseUrl || "";

  return (
    <div className="space-y-6 fade-in-up">
      <PageHeader
        title="Tickets"
        description="Search, filter and analyze every issue in your workspace"
        actions={
          <Button variant="secondary" size="md" onClick={exportCsv} loading={exporting} icon={<Download className="size-4" />}>
            Export CSV
          </Button>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => setFilter("search", e.target.value)}
              placeholder="Search by summary, key or assignee…"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-9 text-sm text-slate-700 shadow-sm transition-colors placeholder:text-slate-400 focus:border-[#2684FF] focus:outline-none focus:ring-2 focus:ring-[#2684FF]/20"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex">
            <Select
              value={filters.status}
              onChange={(v) => setFilter("status", v)}
              options={(facets?.statuses || []).map((s) => ({ value: s.name, label: s.name, count: s.count }))}
              placeholder="All statuses"
              className="min-w-[140px]"
            />
            <Select
              value={filters.priority}
              onChange={(v) => setFilter("priority", v)}
              options={(facets?.priorities || []).map((p) => ({ value: p.name, label: p.name, count: p.count }))}
              placeholder="All priorities"
              className="min-w-[140px]"
            />
            <Select
              value={filters.project}
              onChange={(v) => setFilter("project", v)}
              options={(facets?.projects || []).map((p) => ({ value: p.key, label: p.name, count: p.count }))}
              placeholder="All projects"
              className="min-w-[150px]"
            />
            <Select
              value={filters.assignee}
              onChange={(v) => setFilter("assignee", v)}
              options={(facets?.assignees || []).map((a) => ({ value: a.accountId || "__unassigned__", label: a.displayName, count: a.count }))}
              placeholder="All assignees"
              className="min-w-[150px]"
            />
            <Select
              value={filters.type}
              onChange={(v) => setFilter("type", v)}
              options={(facets?.types || []).map((t) => ({ value: t.name, label: t.name, count: t.count }))}
              placeholder="All types"
              className="min-w-[130px]"
            />
            <Select
              value={filters.category}
              onChange={(v) => setFilter("category", v)}
              options={(facets?.categories || []).map((c) => ({ value: c.name, label: c.name, count: c.count }))}
              placeholder="All categories"
              className="min-w-[140px]"
            />
          </div>
        </div>

        {loading ? (
          <TicketsTableSkeleton />
        ) : error || data?.error ? (
          <div className="p-4">
            <ErrorState title="Could not load tickets" description={error || data?.error} onRetry={refetch} />
          </div>
        ) : data?.items?.length === 0 ? (
          <EmptyState
            title="No tickets match your filters"
            description="Try adjusting the search or clearing some filters."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/60 text-left">
                    <Th sortable onSort={() => toggleSort("key")} active={sortBy === "key"} dir={sortDir}>
                      Key
                    </Th>
                    <Th>Summary</Th>
                    <Th>Status</Th>
                    <Th>Priority</Th>
                    <Th>Assignee</Th>
                    <Th sortable onSort={() => toggleSort("timeSpentSec")} active={sortBy === "timeSpentSec"} dir={sortDir}>
                      Time Spent
                    </Th>
                    <Th sortable onSort={() => toggleSort("updated")} active={sortBy === "updated"} dir={sortDir}>
                      Updated
                    </Th>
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
                            <span className="size-1.5 rounded-full" style={{ backgroundColor: colorForPriority(ticket.priority) }} />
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
                        {ticket.timeSpentSec > 0 ? formatSeconds(ticket.timeSpentSec) : <span className="text-slate-300">—</span>}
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

function Th({ children, sortable, onSort, active, dir, className }) {
  return (
    <th className={cn("px-4 py-3 text-xs font-semibold tracking-wide text-slate-500 uppercase", className)}>
      {sortable ? (
        <button
          type="button"
          onClick={onSort}
          className="inline-flex items-center gap-1 transition-colors hover:text-slate-900"
        >
          {children}
          <ArrowUpDown className={cn("size-3.5", active && "text-[#2684FF]")} />
          {active ? <span className="text-[#2684FF]">{dir === "desc" ? "↓" : "↑"}</span> : null}
        </button>
      ) : (
        children
      )}
    </th>
  );
}