import { getTickets, getTicketFacets } from "@/lib/aggregations";
import { isMongoConfigured } from "@/lib/db";
import { requireAuth } from "@/lib/requireAuth";
import { ok, notConfigured, errorResponse } from "@/lib/api";
import { parseParams } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(request) {
  if (!(await requireAuth())) return errorResponse("Unauthorized", 401);
  if (!isMongoConfigured()) return notConfigured("MongoDB");
  try {
    const params = await parseParams(request, [
      "page",
      "pageSize",
      "search",
      "status",
      "assignee",
      "priority",
      "project",
      "type",
      "category",
      "month",
      "sortBy",
      "sortDir",
      "facets",
    ]);
    const pageSize = Math.min(Math.max(Number(params.pageSize) || 25, 1), 100);
    const page = Math.max(Number(params.page) || 1, 1);

    const [result, facets] = await Promise.all([
      getTickets({
        page,
        pageSize,
        search: params.search,
        status: params.status,
        assignee: params.assignee,
        priority: params.priority,
        project: params.project,
        type: params.type,
        category: params.category,
        month: params.month,
        sortBy: params.sortBy,
        sortDir: params.sortDir,
      }),
      params.facets === "1" ? getTicketFacets({ month: params.month }) : Promise.resolve(null),
    ]);

    return ok({
      ...result,
      facets,
      jiraBaseUrl: `https://${(process.env.JIRA_SITE || "").replace(/^https?:\/\//, "").replace(/\/+$/, "")}`,
    });
  } catch (error) {
    return errorResponse(error.message, 500);
  }
}