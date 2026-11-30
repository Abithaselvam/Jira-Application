import { ProjectDetail } from "@/components/dashboard/projects/ProjectDetail";

export default async function ProjectDetailPage({ searchParams }) {
  const { assignee, month } = await searchParams;
  const toList = (v) =>
    (Array.isArray(v) ? v : v ? [v] : [])
      .flatMap((x) => x.split(","))
      .map((x) => x.trim())
      .filter(Boolean);
  return <ProjectDetail initialAssignees={toList(assignee)} initialMonth={month || ""} />;
}