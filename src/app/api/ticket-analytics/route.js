import { NextResponse } from "next/server";
import { getTicketAnalytics } from "@/lib/ticketAnalytics";
import { getFacets } from "@/lib/ticketAnalytics.calc";
import { isMongoConfigured } from "@/lib/db";
import { requireAuth } from "@/lib/requireAuth";
import { notConfigured, errorResponse } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await requireAuth())) return errorResponse("Unauthorized", 401);
  if (!isMongoConfigured()) return notConfigured("MongoDB");
  try {
    const { records, generatedAt, source } = await getTicketAnalytics();
    return NextResponse.json({
      records,
      facets: getFacets(records),
      generatedAt,
      source,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err?.message || "Failed to load ticket analytics." },
      { status: 500 }
    );
  }
}