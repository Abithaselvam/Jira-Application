import { NextResponse } from "next/server";

export function ok(data, init = {}) {
  return NextResponse.json(data, init);
}

export function errorResponse(message, status = 500, extra = {}) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

export function notConfigured(kind) {
  return errorResponse(
    `${kind} is not configured. Add the required environment variables (see .env.example).`,
    503,
    { code: "NOT_CONFIGURED" }
  );
}

export function isDatabaseError(error) {
  const name = String(error?.name || "");
  const message = String(error?.message || "");
  return (
    /Mongo(ServerSelection|Network|Timeout|Topology|NotConnected)/i.test(name) ||
    /MongoServerSelectionError|MongoNetworkError|MongoTopologyClosedError|ECONNREFUSED|ETIMEDOUT|ENOTFOUND/i.test(
      message
    ) ||
    /server selection timed out|cannot connect|connection.*(closed|failed|timed out)/i.test(message)
  );
}

export function databaseUnavailable() {
  return errorResponse(
    "The database is temporarily unavailable. Please retry in a moment.",
    503,
    { code: "DATABASE_UNAVAILABLE" }
  );
}

export function logApiError(context, error) {
  console.error(`[api] ${context}:`, error?.name || "Error", error?.message || String(error));
}

export async function parseParams(request, allowed = []) {
  const { searchParams } = new URL(request.url);
  const out = {};
  for (const key of allowed) {
    out[key] = searchParams.get(key) || "";
  }
  return out;
}