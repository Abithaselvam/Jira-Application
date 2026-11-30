import cron from "node-cron";
import { runSync, getSyncState, isSyncRunning } from "./sync.js";
import { isMongoConfigured, ensureIndexes, getCollection } from "./db.js";
import { isJiraConfigured } from "./jira.js";
import { runDueTodayReminder, getReminderCron, getReminderTimezone } from "./reminders.js";
import { isGoogleChatConfigured } from "./googleChat.js";

let started = false;

function logger(message, extra = {}) {
  console.log(`[jira-sync] ${new Date().toISOString()} ${message}`, extra);
}

async function runSafeSync(incremental = true) {
  if (isSyncRunning()) {
    logger("skipping sync: already running");
    return;
  }
  try {
    const result = await runSync({ incremental });
    logger("sync completed", { counts: result.counts, incremental: result.incremental });
  } catch (error) {
    logger("sync failed", { error: error.message });
  }
}

export async function startScheduler() {
  if (started) return;
  started = true;

  await ensureIndexes();

  if (!isMongoConfigured()) {
    logger("MongoDB not configured; scheduler idle");
    return;
  }

  // The due-date reminder only reads cached issues and posts to a webhook, so it
  // is registered independently of the Jira sync schedule below.
  startReminderScheduler();

  if (!isJiraConfigured()) {
    logger("Jira not configured; scheduler idle");
    return;
  }

  const schedule = process.env.SYNC_CRON || "*/30 * * * *";
  if (cron.validate(schedule)) {
    cron.schedule(schedule, () => {
      runSafeSync(true);
    });
    logger(`scheduled incremental sync: "${schedule}"`);
  } else {
    logger(`invalid SYNC_CRON "${schedule}"; no schedule registered`);
  }

  if (process.env.AUTO_SYNC_ON_BOOT !== "false") {
    try {
      const state = await getSyncState("issues");
      const issuesEmpty = !(await countIssues());
      if (issuesEmpty) {
        logger("no issues in database; running initial full sync");
        runSafeSync(false);
      } else if (state?.lastRunAt) {
        logger(`incremental sync since ${state.lastRunAt.toISOString()}`);
        runSafeSync(true);
      }
    } catch (error) {
      logger("boot sync check failed", { error: error.message });
    }
  }
}

function startReminderScheduler() {
  if (!isGoogleChatConfigured()) {
    logger("Google Chat webhook not configured; reminder schedule idle");
    return;
  }
  const schedule = getReminderCron();
  const timezone = getReminderTimezone();
  if (!cron.validate(schedule)) {
    logger(`invalid REMINDER_CRON "${schedule}"; no reminder schedule registered`);
    return;
  }
  cron.schedule(schedule, () => {
    runDueTodayReminder({ logger });
  }, { timezone });
  logger(`scheduled due-today reminder: "${schedule}" (${timezone})`);
}

async function countIssues() {
  if (!isMongoConfigured()) return 0;
  const col = await getCollection("issues");
  return col.countDocuments({}, { maxTimeMS: 5000 });
}