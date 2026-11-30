const WEBHOOK_TIMEOUT_MS = 15_000;

export function getGoogleChatWebhookUrl() {
  return process.env.GOOGLE_CHAT_WEBHOOK_URL || "";
}

export function isGoogleChatConfigured() {
  return Boolean(getGoogleChatWebhookUrl());
}

// Posts a payload to the Google Chat incoming webhook. Chat answers a webhook
// POST with the created message object (or an empty body), and returns a non-2xx
// status with a JSON error body when the webhook URL is invalid or revoked.
export async function sendGoogleChat(
  payload,
  { webhookUrl = getGoogleChatWebhookUrl(), fetchImpl = fetch } = {}
) {
  if (!webhookUrl) {
    throw new Error("GOOGLE_CHAT_WEBHOOK_URL is not configured. Add it to your .env file.");
  }

  const res = await fetchImpl(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=UTF-8" },
    body: JSON.stringify(payload),
    cache: "no-store",
    signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
  });

  if (!res.ok) {
    let detail = "";
    try {
      detail = (await res.text()).slice(0, 300);
    } catch {
      /* ignore body read errors */
    }
    throw new Error(`Google Chat webhook responded ${res.status}: ${detail || res.statusText}`);
  }

  try {
    return await res.json();
  } catch {
    return null;
  }
}
