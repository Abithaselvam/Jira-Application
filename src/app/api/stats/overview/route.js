import { getOverviewStats } from "@/lib/aggregations";
import { isMongoConfigured } from "@/lib/db";
import { requireAuth } from "@/lib/requireAuth";
import { ok, notConfigured, errorResponse } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await requireAuth())) return errorResponse("Unauthorized", 401);
  if (!isMongoConfigured()) return notConfigured("MongoDB");
  try {
    const data = await getOverviewStats();
    return ok(data);
  } catch (error) {
    return errorResponse(error.message, 500, { setupIncomplete: true });
  }
}