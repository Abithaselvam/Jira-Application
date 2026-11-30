import { ProjectTickets } from "@/components/dashboard/projects/ProjectTickets";

export default async function ProjectTicketsPage({ params, searchParams }) {
  const { key } = await params;
  const sp = await searchParams;
  return <ProjectTickets projectKey={String(key).toUpperCase()} month={typeof sp.month === "string" ? sp.month : ""} />;
}