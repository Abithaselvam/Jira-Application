import { getSyncState, isSyncRunning } from "@/lib/sync";
import { isMongoConfigured } from "@/lib/db";
import { isJiraConfigured } from "@/lib/jira";
import { isGoogleChatConfigured } from "@/lib/googleChat";
import { requireAuth } from "@/lib/requireAuth";
import {
  ok,
  notConfigured,
  errorResponse,
  isDatabaseError,
  logApiError,
} from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  const configured = {
    mongo: isMongoConfigured(),
    jira: isJiraConfigured(),
    chat: isGoogleChatConfigured(),
  };
  if (!configured.mongo || !configured.jira) {
    return ok({
      configured,
      running: false,
      counts: null,
      lastRunAt: null,
      state: {},
    });
  }
  try {
    if (!(await requireAuth())) return errorResponse("Unauthorized", 401);
    const [issues, projects, users] = await Promise.all([
      getSyncState("issues"),
      getSyncState("projects"),
      getSyncState("users"),
    ]);
    return ok({
      configured,
      running: isSyncRunning(),
      lastRunAt: issues?.lastRunAt || null,
      status: issues?.status || "idle",
      error: issues?.status === "error" ? issues?.error : null,
      state: { issues, projects, users },
      counts: {
        issues: issues?.counts?.count ?? 0,
        total: issues?.counts?.total ?? 0,
        projects: projects?.counts?.count ?? 0,
        users: users?.counts?.count ?? 0,
      },
    });
  } catch (error) {
    logApiError("GET /api/sync/status", error);
    const databaseDown = isDatabaseError(error);
    return ok(
      {
        configured,
        running: false,
        counts: null,
        lastRunAt: null,
        state: {},
        error: databaseDown
          ? "The database is temporarily unavailable. Please retry in a moment."
          : error.message,
      },
      { status: databaseDown ? 503 : 500 }
    );
  }
}