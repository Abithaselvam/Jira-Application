import { sendDueTodayReminder, getReminderTimezone } from "@/lib/reminders";
import { isMongoConfigured } from "@/lib/db";
import { isGoogleChatConfigured } from "@/lib/googleChat";
import { requireAuth } from "@/lib/requireAuth";
import { ok, notConfigured, errorResponse } from "@/lib/api";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request) {
  if (!(await requireAuth())) return errorResponse("Unauthorized", 401);
  if (!isMongoConfigured()) return notConfigured("MongoDB");

  const url = new URL(request.url);
  const preview = url.searchParams.get("preview") === "1";

  let body = {};
  try {
    body = await request.json();
  } catch {
    /* no body or invalid JSON -> defaults */
  }

  const timeZone = body.timezone || getReminderTimezone();
  const date = body.date ? new Date(body.date) : new Date();

  if (!preview && !isGoogleChatConfigured()) return notConfigured("Google Chat webhook");

  try {
    const result = await sendDueTodayReminder({ preview, date, timeZone });
    return ok({
      dateKey: result.dateKey,
      timeZone: result.timeZone,
      count: result.count,
      sent: result.sent,
      preview,
      tickets: result.tickets,
      // Preview responses include the rendered Chat payloads so the card can be
      // inspected (or reused by a future dialog) without posting to the space.
      ...(preview ? { messages: result.messages } : {}),
    });
  } catch (error) {
    return errorResponse(error.message, 500);
  }
}
