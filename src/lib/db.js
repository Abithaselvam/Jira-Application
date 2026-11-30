import { MongoClient } from "mongodb";

const COLLECTIONS = {
  projects: "projects",
  users: "users",
  issues: "issues",
  syncState: "sync_state",
  performanceReports: "performance_reports",
};

let clientPromise = null;

export function isMongoConfigured() {
  return Boolean(process.env.MONGODB_URI);
}

export function getMongoClient() {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is not configured. Add it to your .env file.");
  }
  if (!clientPromise) {
    const client = new MongoClient(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
    });
    // Never cache a rejected connection attempt: a transient Atlas pause or
    // network blip would otherwise poison every route until the process
    // restarts. Clearing the promise lets the next request retry.
    clientPromise = client.connect().catch((error) => {
      clientPromise = null;
      client.close().catch(() => {});
      throw error;
    });
  }
  return clientPromise;
}

export async function getDb() {
  const client = await getMongoClient();
  return client.db(process.env.MONGODB_DB || "jira-dashboard");
}

export async function getCollection(name) {
  const db = await getDb();
  return db.collection(name);
}

export async function ensureIndexes() {
  if (!isMongoConfigured()) return;
  const db = await getDb();
  await Promise.all([
    db.collection(COLLECTIONS.issues).createIndexes([
      { key: { key: 1 }, unique: true },
      { key: { projectKey: 1 } },
      { key: { status: 1 } },
      { key: { statusCategory: 1 } },
      { key: { priority: 1 } },
      { key: { type: 1 } },
      { key: { "assignee.accountId": 1 } },
      { key: { "assigneeSpans.accountId": 1 } },
      { key: { "assigneeSpans.from": 1 } },
      { key: { "worklogs.authorAccountId": 1 } },
      { key: { "worklogs.started": 1 } },
      { key: { created: 1 } },
      { key: { updated: 1 } },
      { key: { resolutionDate: 1 } },
      { key: { dueDate: 1 } },
      { key: { summary: "text" } },
      { key: { key: 1, projectKey: 1 } },
    ]),
    db.collection(COLLECTIONS.projects).createIndexes([
      { key: { key: 1 }, unique: true },
    ]),
    db.collection(COLLECTIONS.users).createIndexes([
      { key: { accountId: 1 }, unique: true },
      { key: { displayName: 1 } },
    ]),
    db.collection(COLLECTIONS.syncState).createIndexes([{ key: { syncType: 1 }, unique: true }]),
    db.collection(COLLECTIONS.performanceReports).createIndexes([
      { key: { type: 1, assigneeId: 1, periodKey: 1 }, unique: true },
      { key: { periodKey: 1 } },
      { key: { assigneeId: 1, updatedAt: -1 } },
    ]),
  ]);
}

export { COLLECTIONS };