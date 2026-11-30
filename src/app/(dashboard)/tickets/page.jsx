import { TicketsDashboard } from "@/components/dashboard/tickets/TicketsDashboard";

export const metadata = { title: "Tickets · Jira Analytics" };

export const dynamic = "force-dynamic";

export default async function TicketsPage({ searchParams }) {
  const params = await searchParams;
  const initialFilters = {
    project: typeof params.project === "string" ? params.project : "",
    category: typeof params.category === "string" ? params.category : "",
    month: typeof params.month === "string" ? params.month : "",
  };
  return <TicketsDashboard initialFilters={initialFilters} />;
}