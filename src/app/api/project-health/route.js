import { getProjectHealth } from "@/lib/aggregations";
import { isMongoConfigured } from "@/lib/db";
import { requireAuth } from "@/lib/requireAuth";
import { ok, notConfigured, errorResponse } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(request) {
  if (!(await requireAuth())) return errorResponse("Unauthorized", 401);
  if (!isMongoConfigured()) return notConfigured("MongoDB");
  try {
    const month = request.nextUrl.searchParams.get("month") || "";
    const project = request.nextUrl.searchParams.get("project") || "";
    const data = await getProjectHealth({ month, project });
    return ok(data);
  } catch (error) {
    return errorResponse(error.message, 500);
  }
}