import { PerformanceReports } from "@/components/dashboard/reports/PerformanceReports";

export const metadata = { title: "Performance Reports · Jira Analytics" };

export default async function ReportsPage({ searchParams }) {
  const params = await searchParams;
  const first = (value) => (Array.isArray(value) ? value[0] : value) || "";

  return (
    <PerformanceReports
      initialTab={first(params.tab)}
      initialAssigneeId={first(params.assigneeId)}
      initialPeriod={first(params.period)}
      initialWeek={first(params.week)}
      initialMonth={first(params.month)}
      initialStart={first(params.start)}
      initialEnd={first(params.end)}
    />
  );
}
