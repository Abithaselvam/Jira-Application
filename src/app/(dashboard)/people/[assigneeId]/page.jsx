import { AssigneeProfile } from "@/components/dashboard/people/AssigneeProfile";

// Next hands this page the still-percent-encoded path segment (e.g.
// "712020%3A…" for the colon-bearing Jira accountIds), while the API route
// receives it decoded. Decode once here so the component's own
// encodeURIComponent round-trips to the id the database actually stores.
function decodeParam(value) {
  const raw = String(value || "");
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export default async function AssigneeProfilePage({ params, searchParams }) {
  const { assigneeId } = await params;
  const { month } = await searchParams;
  return (
    <AssigneeProfile assigneeId={decodeParam(assigneeId)} initialMonth={month || ""} />
  );
}
