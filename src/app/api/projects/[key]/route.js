import { getProjectDetail } from "@/lib/aggregations";
import { isMongoConfigured } from "@/lib/db";
import { requireAuth } from "@/lib/requireAuth";
import { ok, notConfigured, errorResponse } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(request, ctx) {
  const { key } = await ctx.params;
  if (!(await requireAuth())) return errorResponse("Unauthorized", 401);
  if (!isMongoConfigured()) return notConfigured("MongoDB");
  try {
    const month = request.nextUrl.searchParams.get("month") || "";
    const categories = (request.nextUrl.searchParams.get("category") || "").split(",").filter(Boolean);
    const assignees = (request.nextUrl.searchParams.get("assignee") || "").split(",").filter(Boolean);
    const data = await getProjectDetail(String(key).toUpperCase(), { month, categories, assignees });
    if (!data) return errorResponse("Project not found", 404);
    return ok(data);
  } catch (error) {
    return errorResponse(error.message, 500);
  }
}