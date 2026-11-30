"use client";

import { useEffect, useMemo, useState } from "react";
import { ClipboardList } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { PageHeader } from "@/components/ui/PageHeader";
import { Tabs } from "@/components/ui/Tabs";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/Feedback";
import { weekDateKeys } from "@/lib/performanceReports.calc";
import { IndividualReport } from "./IndividualReport";
import { TeamReport } from "./TeamReport";
import { EmailReportDialog } from "./EmailReportDialog";

export function PerformanceReports({
  initialTab = "individual",
  initialAssigneeId = "",
  initialPeriod = "",
  initialWeek = "",
  initialMonth = "",
  initialStart = "",
  initialEnd = "",
}) {
  const { data, loading, error, refetch } = useApi("/api/reports/options");
  const [tab, setTab] = useState(initialTab === "team" ? "team" : "individual");
  const [assigneeId, setAssigneeId] = useState(initialAssigneeId);
  const [period, setPeriod] = useState(() => ({
    mode:
      initialPeriod === "month" || initialPeriod === "custom" || initialPeriod === "week"
        ? initialPeriod
        : "week",
    week: initialWeek,
    month: initialMonth,
    start: initialStart,
    end: initialEnd,
  }));
  const [teamEmailOpen, setTeamEmailOpen] = useState(false);

  const activeAssigneeId = useMemo(() => {
    if (assigneeId) return assigneeId;
    if (!data) return "";
    const email = String(data.currentUser?.email || "").toLowerCase();
    const match = (data.assignees || []).find(
      (row) => row.emailAddress && row.emailAddress.toLowerCase() === email
    );
    return match?.value || data.assignees?.[0]?.value || "";
  }, [assigneeId, data]);

  const activeWeek = period.week || data?.defaultWeek || "";
  const activeMonth = period.month || data?.defaultMonth || "";
  const fallbackKeys = useMemo(() => weekDateKeys(activeWeek), [activeWeek]);

  const activePeriod = useMemo(() => {
    if (period.mode === "week") return { ...period, week: activeWeek };
    if (period.mode === "month") return { ...period, month: activeMonth };
    return {
      ...period,
      start: period.start || fallbackKeys.start,
      end: period.end || fallbackKeys.end,
    };
  }, [period, activeWeek, activeMonth, fallbackKeys.start, fallbackKeys.end]);

  const periodReady =
    period.mode === "week"
      ? Boolean(activeWeek)
      : period.mode === "month"
        ? Boolean(activeMonth)
        : Boolean(activePeriod.start && activePeriod.end);

  const shareUrl = useMemo(() => {
    const params = new URLSearchParams();
    params.set("tab", tab);
    if (tab === "individual") {
      if (activeAssigneeId) params.set("assigneeId", activeAssigneeId);
      params.set("period", period.mode);
      if (period.mode === "week" && activeWeek) params.set("week", activeWeek);
      if (period.mode === "month" && activeMonth) params.set("month", activeMonth);
      if (period.mode === "custom" && activePeriod.start && activePeriod.end) {
        params.set("start", activePeriod.start);
        params.set("end", activePeriod.end);
      }
    } else if (activeMonth) {
      params.set("month", activeMonth);
    }
    return `/reports?${params.toString()}`;
  }, [
    tab,
    activeAssigneeId,
    period.mode,
    activeWeek,
    activeMonth,
    activePeriod.start,
    activePeriod.end,
  ]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (tab === "individual" && (!activeAssigneeId || !periodReady)) return;
    if (tab === "team" && !activeMonth) return;
    window.history.replaceState(null, "", shareUrl);
  }, [shareUrl, tab, activeAssigneeId, activeMonth, periodReady]);

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Performance Reports"
          description="Weekly individual trackers and the monthly team dashboard"
        />
        <Skeleton className="h-10 w-80 rounded-xl" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-24 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    );
  }

  if (error || data?.error) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Performance Reports"
          description="Weekly individual trackers and the monthly team dashboard"
        />
        <div className="rounded-2xl border border-slate-200 bg-white">
          <ErrorState
            title="Could not load report options"
            description={error || data?.error}
            onRetry={refetch}
          />
        </div>
      </div>
    );
  }

  const tabs = [
    { key: "individual", label: "Individual Performance Tracker" },
    { key: "team", label: "Team Performance Dashboard" },
  ];

  return (
    <div className="space-y-5 fade-in-up">
      <div data-report-chrome>
        <PageHeader
          title={
            <span className="flex items-center gap-2">
              <ClipboardList className="size-6 text-[#2684FF]" />
              Performance Reports
            </span>
          }
          description={
            tab === "individual"
              ? "One weekly report per person — tasks, effort, delivery, categories and the qualitative assessment."
              : "Monthly team view — output, effort, delivery health and Jira category mix."
          }
          actions={
            <Tabs
              items={tabs}
              activeKey={tab}
              onChange={setTab}
              className="rounded-xl border border-slate-200 bg-white p-1 shadow-sm"
            />
          }
        />
      </div>

      {tab === "individual" ? (
        <IndividualReport
          assigneeId={activeAssigneeId}
          period={activePeriod}
          assignees={data.assignees || []}
          canManage={Boolean(data.canManage)}
          adminConfigured={data.adminConfigured !== false}
          emailConfigured={Boolean(data.emailConfigured)}
          reviewerName={data.currentUser?.name || ""}
          onAssigneeChange={setAssigneeId}
          onPeriodChange={setPeriod}
        />
      ) : (
        <TeamReport
          month={activeMonth}
          months={data.months || []}
          canManage={Boolean(data.canManage)}
          emailConfigured={Boolean(data.emailConfigured)}
          onMonthChange={(month) =>
            setPeriod((current) => ({ ...current, mode: "month", month }))
          }
          onEmail={() => setTeamEmailOpen(true)}
        />
      )}

      {teamEmailOpen ? (
        <EmailReportDialog
          open
          onClose={() => setTeamEmailOpen(false)}
          type="team"
          defaultTo={data.currentUser?.email || ""}
          month={activeMonth}
          title="Email team report"
          subtitle={`Monthly team performance · ${activeMonth}`}
        />
      ) : null}
    </div>
  );
}
