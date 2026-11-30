import { after } from "next/server";
import { runSync, isSyncRunning } from "@/lib/sync";
import { isMongoConfigured } from "@/lib/db";
import { isJiraConfigured } from "@/lib/jira";
import { requireAuth } from "@/lib/requireAuth";
import { ok, notConfigured, errorResponse } from "@/lib/api";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request) {
  if (!(await requireAuth())) return errorResponse("Unauthorized", 401);
  if (!isMongoConfigured()) return notConfigured("MongoDB");
  if (!isJiraConfigured()) return notConfigured("Jira");

  if (isSyncRunning()) {
    return ok({ status: "already_running", message: "A sync is already in progress." }, { status: 409 });
  }

  let body = { incremental: true, types: ["projects", "users", "issues"] };
  try {
    body = { ...body, ...(await request.json()) };
  } catch {
    /* no body or invalid JSON -> defaults */
  }

  const incremental = body.incremental !== false;
  const types = Array.isArray(body.types) ? body.types : ["projects", "users", "issues"];

  after(() =>
    runSync({ incremental, types }).catch((error) => {
      console.error("[jira-sync] background sync failed", error);
    })
  );

  return ok(
    { status: "started", incremental, types, startedAt: new Date().toISOString() },
    { status: 202 }
  );
}