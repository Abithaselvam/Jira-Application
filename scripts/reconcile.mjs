// Reconciliation validator for the Overview dashboard.
//
// Pulls the live analytics records from MongoDB (the same data the dashboard
// renders) and checks every required invariant:
//   - Total Tickets        <-> sum of status KPI counts
//   - Total Logged Hours   <-> agent hours
//   - Total Logged Hours   <-> client/project hours
//   - Agent / client totals <-> underlying worklog data
//
// It also cross-checks the record pipeline against raw MongoDB aggregates and
// flags issues whose stored worklogs are incomplete (Jira truncates worklogs
// to 20 per issue unless the sync backfills them).
//
// Usage: npm run reconcile   (optional: pass a month like "2026-08" to scope)

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

function loadEnv() {
  const env = {};
  const envPath = path.join(root, ".env");
  if (!fs.existsSync(envPath)) return env;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return env;
}

const env = loadEnv();
if (!env.MONGODB_URI) {
  console.error("MONGODB_URI is not configured in .env");
  process.exit(1);
}
process.env.MONGODB_URI = env.MONGODB_URI;
process.env.MONGODB_DB = env.MONGODB_DB || "jira-dashboard";

const requestedMonth = process.argv[2] || "";

const { getTicketAnalytics } = await import("../src/lib/ticketAnalytics.js");
const { reconcile, applyFilters, monthLabel, KPI_BUCKETS } = await import("../src/lib/ticketAnalytics.calc.js");
const { getCollection, COLLECTIONS } = await import("../src/lib/db.js");

const fmtH = (h) => `${(Number(h) || 0).toFixed(2)}h`;
const pad = (s, n = 24) => String(s).padEnd(n);

function fmtCheck(label, pass, detail = "") {
  const mark = pass ? "PASS" : "FAIL";
  console.log(`  [${mark}] ${label}${detail ? ` — ${detail}` : ""}`);
  return pass;
}

function printReconcile(rep, label) {
  console.log(`\n== ${label} ==`);
  console.log(`  tickets: total=${rep.totalTickets}, status buckets sum=${rep.statusSum}, diff=${rep.statusDiff}, unclassified=${JSON.stringify(rep.unclassified)}`);
  fmtCheck("status KPIs sum == Total Tickets", rep.statusReconciles, rep.statusDiff !== 0 ? `gap of ${rep.statusDiff}` : "");
  console.log(`  hours: total=${fmtH(rep.totalHours)}, agents=${fmtH(rep.agentHours)}, clients=${fmtH(rep.clientHours)}, period-worklogs=${fmtH(rep.worklogHours)}`);
  fmtCheck("Total Logged Hours == agent hours", Math.abs(rep.totalVsAgentDiff) < 0.01, `diff ${fmtH(rep.totalVsAgentDiff)}`);
  fmtCheck("Total Logged Hours == client hours", Math.abs(rep.totalVsClientDiff) < 0.01, `diff ${fmtH(rep.totalVsClientDiff)}`);
  fmtCheck("agent hours == client hours", Math.abs(rep.agentVsClientDiff) < 0.01, `diff ${fmtH(rep.agentVsClientDiff)}`);
  fmtCheck("hours == underlying period worklogs", Math.abs(rep.hoursVsWorklogsDiff) < 0.01, `diff ${fmtH(rep.hoursVsWorklogsDiff)}`);
  fmtCheck("worklogs complete (no truncation)", !rep.truncated, `${rep.worklogCount} stored of ${rep.declaredWorklogCount} declared`);
  if (rep.byAgent.length > 0) {
    console.log("  top agents:");
    for (const row of rep.byAgent.slice(0, 5)) console.log(`    ${pad(row.assignee, 24)} ${fmtH(row.hours)}  tickets=${row.tickets}`);
  }
}

const { records } = await getTicketAnalytics();
const duplicateKeys = records.length - new Set(records.map((r) => r.key)).size;
console.log(`Source: mongo (${records.length} issue records)`);
console.log("Monthly grouping: worklog start date (worklogs[].started) — a ticket counts in a month when it has >=1 worklog started that month (not an issue date field).");
console.log(`Duplicate issue keys in records: ${duplicateKeys}`);

// 1) All-time reconciliation
printReconcile(reconcile(records), "All time (no month filter)");

// 2) Raw MongoDB aggregates (pipeline cross-check)
const issues = await getCollection(COLLECTIONS.issues);
const [raw] = await issues
  .aggregate([
    {
      $group: {
        _id: null,
        issueCount: { $sum: 1 },
        issueTimeSpentSec: { $sum: { $ifNull: ["$timeSpentSec", 0] } },
        wlSec: {
          $sum: {
            $sum: {
              $map: {
                input: { $ifNull: ["$worklogs", []] },
                as: "w",
                in: { $ifNull: ["$$w.timeSpentSec", 0] },
              },
            },
          },
        },
        wlLen: { $sum: { $size: { $ifNull: ["$worklogs", []] } } },
        wlCount: { $sum: { $ifNull: ["$worklogCount", 0] } },
      },
    },
  ])
  .toArray();

if (raw) {
  const truncatedCount = await issues.countDocuments({
    $expr: { $lt: [{ $size: { $ifNull: ["$worklogs", []] } }, "$worklogCount"] },
  });
  console.log("\n== Raw MongoDB aggregates ==");
  console.log(`  issues: ${raw.issueCount}`);
  console.log(`  issue-level timeSpentSec: ${fmtH(raw.issueTimeSpentSec / 3600)}`);
  console.log(`  worklog sum: ${fmtH(raw.wlSec / 3600)}  (gap ${fmtH((raw.issueTimeSpentSec - raw.wlSec) / 3600)})`);
  console.log(`  worklogs: ${raw.wlLen} stored / ${raw.wlCount} declared, truncated issues=${truncatedCount}`);
  const issueDiff = Math.round((raw.issueTimeSpentSec - raw.wlSec) / 360) / 10;
  fmtCheck("issue timeSpentSec == worklog sum", issueDiff === 0, `diff ${issueDiff}h (expected when worklogs truncated)`);
  fmtCheck("records count == Mongo issue count (no dup/loss in pipeline)", raw.issueCount === records.length, `${records.length} records vs ${raw.issueCount} issues`);
}

// 3) Per-month reconciliation
const months = [...new Set(records.flatMap((r) => (r.worklogs || []).map((w) => (w?.started ? w.started.slice(0, 7) : ""))).filter(Boolean))].sort();
for (const month of months) {
  if (requestedMonth && month !== requestedMonth) continue;
  const scoped = applyFilters(records, { month });
  printReconcile(reconcile(scoped, month), `${monthLabel(month)} (${month}) — ${scoped.length} tickets`);
}

console.log("\nDone.");
process.exit(0);