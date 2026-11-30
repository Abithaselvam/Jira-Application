import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient } from "mongodb";

let mongod;
let client;
let db;
let reminders;

const TIMEZONE = "Asia/Kolkata";

function dateKeyFor(offsetDays = 0) {
  const { dateKey } = reminders.getDueTodayRange({ date: new Date(), timeZone: TIMEZONE });
  const base = new Date(`${dateKey}T00:00:00.000Z`);
  return new Date(base.getTime() + offsetDays * 24 * 60 * 60 * 1000);
}

let TODAY;
let YESTERDAY;
let TOMORROW;

// A day with no fixtures, used to exercise the empty-report path.
const EMPTY_DATE = () => dateKeyFor(10);

function makeIssue({ key, statusCategory = "indeterminate", priority = "Medium", dueDate, assignee = "Jane Doe", projectName = "Alpha" }) {
  return {
    key,
    projectKey: "ABC",
    projectName,
    summary: `Issue ${key}`,
    type: "Task",
    status: statusCategory === "done" ? "Done" : "In Progress",
    statusCategory,
    priority,
    assignee: { accountId: "u1", displayName: assignee, avatarUrl: null, active: true },
    reporter: null,
    created: new Date(),
    updated: new Date(),
    resolutionDate: statusCategory === "done" ? new Date() : null,
    dueDate,
    labels: [],
    components: [],
    timeSpentSec: 0,
    worklogCount: 0,
    worklogs: [],
  };
}

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  process.env.MONGODB_URI = uri;
  process.env.MONGODB_DB = "test-reminders";
  process.env.GOOGLE_CHAT_WEBHOOK_URL = "https://chat.example.test/webhook";

  client = new MongoClient(uri);
  await client.connect();
  db = client.db("test-reminders");

  reminders = await import("@/lib/reminders");

  TODAY = dateKeyFor(0);
  YESTERDAY = dateKeyFor(-1);
  TOMORROW = dateKeyFor(1);

  await db.collection("issues").insertMany([
    makeIssue({ key: "ABC-1", priority: "Low", dueDate: TODAY, assignee: "Jane Doe" }),
    makeIssue({ key: "ABC-2", priority: "Highest", dueDate: TODAY, assignee: "John Smith", projectName: "Omega" }),
    makeIssue({ key: "ABC-3", statusCategory: "done", dueDate: TODAY }),
    makeIssue({ key: "ABC-4", dueDate: TOMORROW }),
    makeIssue({ key: "ABC-5", dueDate: YESTERDAY }),
    makeIssue({ key: "ABC-6" }),
  ]);
});

afterAll(async () => {
  await client.close();
  await mongod.stop();
  delete process.env.MONGODB_URI;
  delete process.env.MONGODB_DB;
  delete process.env.GOOGLE_CHAT_WEBHOOK_URL;
});

describe("getDueTodayTickets", () => {
  it("returns only not-done tickets due today, priority-ordered", async () => {
    const { tickets, dateKey } = await reminders.getDueTodayTickets({ timeZone: TIMEZONE });
    expect(dateKey).toBe(TODAY.toISOString().slice(0, 10));
    expect(tickets.map((t) => t.key)).toEqual(["ABC-2", "ABC-1"]);
    expect(tickets[0]).toMatchObject({
      key: "ABC-2",
      assignee: "John Smith",
      projectName: "Omega",
      priority: "Highest",
      status: "In Progress",
      statusCategory: "indeterminate",
    });
    expect(tickets[0].dueDate).toBeInstanceOf(Date);
  });

  it("respects the requested date", async () => {
    const { tickets } = await reminders.getDueTodayTickets({ date: TOMORROW, timeZone: TIMEZONE });
    expect(tickets.map((t) => t.key)).toEqual(["ABC-4"]);
  });
});

describe("sendDueTodayReminder", () => {
  it("previews without posting", async () => {
    const calls = [];
    const result = await reminders.sendDueTodayReminder({
      preview: true,
      timeZone: TIMEZONE,
      fetchImpl: async (...args) => {
        calls.push(args);
        return { ok: true, json: async () => ({}) };
      },
    });
    expect(calls).toHaveLength(0);
    expect(result.sent).toBe(0);
    expect(result.count).toBe(2);
    expect(result.preview).toBe(true);
  });

  it("posts a card to the webhook when there are due tickets", async () => {
    const calls = [];
    const result = await reminders.sendDueTodayReminder({
      timeZone: TIMEZONE,
      fetchImpl: async (url, init) => {
        calls.push({ url, body: JSON.parse(init.body) });
        return { ok: true, json: async () => ({ name: "spaces/x/messages/y" }) };
      },
    });
    expect(result.sent).toBe(1);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://chat.example.test/webhook");
    expect(calls[0].body.cardsV2[0].cardId).toBe("due-today");
  });

  it("stays silent on empty days unless REMINDER_SEND_EMPTY is set", async () => {
    const calls = [];
    const fetchImpl = async (...args) => {
      calls.push(args);
      return { ok: true, json: async () => ({}) };
    };

    const silent = await reminders.sendDueTodayReminder({
      date: EMPTY_DATE(),
      timeZone: TIMEZONE,
      fetchImpl,
    });
    expect(silent.count).toBe(0);
    expect(silent.sent).toBe(0);
    expect(calls).toHaveLength(0);

    const allClear = await reminders.sendDueTodayReminder({
      date: EMPTY_DATE(),
      timeZone: TIMEZONE,
      sendEmpty: true,
      fetchImpl,
    });
    expect(allClear.sent).toBe(1);
    expect(calls).toHaveLength(1);
    expect(calls[0][1].body).toBeTruthy();
  });
});
