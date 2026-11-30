# Jira Analytics

A production-grade analytics dashboard for your Jira Cloud workspace. Built with **Next.js (App Router)**, **Tailwind CSS**, **MongoDB**, and **Recharts**.

Pulls projects, users, and issues from your Jira account via the Jira Cloud REST API v3, caches them in MongoDB, and serves a fast, premium dashboard with KPIs, charts, filters, and CSV export.

![Tabs](https://img.shields.io/badge/tabs-overview%20%7C%20projects%20%7C%20tickets%20%7C%20people-2684FF)
![Tests](https://img.shields.io/badge/tests-103%20passing-36B37E)

---

## Features

| Tab | Highlights |
| --- | --- |
| **Overview** | KPI cards (tickets, open, projects, users, completion, time logged, avg resolution), created-vs-resolved trend (30d), status donut, priority/type bars, top projects & assignees |
| **Projects** | Project cards with completion %, open/done counts, time logged; drill-down per project with charts, assignee workload, and a link to filtered tickets |
| **Tickets** | Searchable (summary / key / assignee), filterable (status, priority, project, assignee, type), sortable, paginated table with worklog info and direct Jira links + **CSV export** |
| **People** | Team roster with per-person workload (open / active / done, completion %, time logged, last activity) |

Other capabilities:

- **Background sync** — incremental sync on a `node-cron` schedule plus an initial full sync on first boot, and manual *Sync now* / *Full sync* buttons in the header.
- **Performance reports** — weekly individual and monthly team reports. Page 1 (cards, charts and ticket activity) is always live from synced Jira data; only the qualitative assessment on page 2 is saved. Ticket ownership is resolved at the end of a closed period, or now while it is open, so a reassignment moves the ticket and its effort to the new owner. `In Review` remains open and is not counted as completed.
- **Due-date reminders** — a daily Google Chat card listing tickets due today (assignee, key, project, priority, due date), plus a *Send reminder* button in the header.
- **Rate-limit safe** — sequential pagination, `429`/`5xx` backoff with `Retry-After`, and a concurrency guard so only one sync runs at a time.
- **Server-side secrets** — your Jira API token lives only in `.env`; the browser never talks to Jira.
- **Responsive** — mobile-first layout with a collapsible sidebar, scrollable tables, and fluid charts.
- **Resilient** — skeleton loaders, empty states, error states, and a "not configured" banner when env vars are missing. A failed MongoDB connection is not cached, so the next request retries after a transient outage or Atlas resume.

---

## Architecture

```
┌──────────────────┐    ┌───────────────────┐    ┌────────────────────┐    ┌───────────────┐
│ Jira Cloud API   │───▶│ Sync engine       │───▶│ MongoDB Atlas      │───▶│ Next.js       │
│ (REST API v3)    │    │ (node-cron +      │    │ projects / users / │    │ App Router    │
│ Basic auth       │    │  on-demand)       │    │ issues / sync_state│    │ Tailwind UI   │
└──────────────────┘    └───────────────────┘    └────────────────────┘    └───────────────┘
                                                                                  │
                                      API routes (/api/stats, /api/tickets, ...) ─┘
```

- Jira is called **only from the server** and only by the sync engine.
- Dashboards are served from MongoDB aggregation pipelines, so page loads never hit Jira.
- `src/instrumentation.js` registers the scheduler when the Node server starts (`next start`).

---

## Getting Started

### Prerequisites

- Node.js **20+** (tested on 24)
- A MongoDB database — [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) free tier is recommended
- A Jira Cloud account with an API token

### 1. Create a Jira API token

1. Go to <https://id.atlassian.com/manage-profile/security/api-tokens>
2. **Create API token** → copy the token (shown once).
3. Your **site** is the subdomain of your Jira URL, e.g. `mycompany.atlassian.net`.
4. The **email** is the Atlassian account email that owns the token.

### 2. Configure environment

```bash
cp .env.example .env
```

Edit `.env`:

```dotenv
JIRA_SITE=mycompany.atlassian.net
JIRA_EMAIL=you@example.com
JIRA_API_TOKEN=your-api-token
MONGODB_URI=mongodb+srv://user:password@cluster0.mongodb.net/
MONGODB_DB=jira-dashboard
SYNC_CRON=*/30 * * * *
AUTO_SYNC_ON_BOOT=true
```

> The app runs fine without env vars — it shows a configuration banner so you can verify the UI before wiring up Jira/Mongo.

### 3. Install & run

```bash
npm install
npm run dev        # http://localhost:3000
```

On first boot the app performs a **full sync** (auto on start) and then keeps data fresh with incremental syncs every 30 minutes.

For production:

```bash
npm run build
npm run start
```

---

## Testing

```bash
npm run lint          # ESLint
npm test              # unit + component + integration tests (Vitest)
npm run test:e2e      # Playwright E2E against a production build
npm run build         # production build gate
``

| Suite | What it covers |
| --- | --- |
| `tests/unit` | Formatters, status/color mappings, Jira payload mappers, JQL builders |
| `tests/components` | UI primitives, Overview KPI rendering, Tickets table, Jira links, empty/error states |
| `tests/integration` | Mongo aggregation pipelines (in-memory MongoDB) + the full Jira→Mongo sync pipeline |
| `e2e` | App shell, tab navigation, configuration banner (Playwright + Chromium) |

---

## API Routes

| Route | Method | Description |
| --- | --- | --- |
| `/api/stats/overview` | GET | KPIs, 30-day trend, status/priority/type distributions, top projects & assignees |
| `/api/projects` | GET | All projects with ticket aggregates |
| `/api/projects/[key]` | GET | Project detail: KPIs, charts, assignee workload |
| `/api/tickets` | GET | Paginated, filtered, sorted ticket list + facet options |
| `/api/users` | GET | Team roster with workload |
| `/api/sync/status` | GET | Sync state, counts, last run |
| `/api/sync` | POST | Trigger incremental or full sync (returns `202`) |
| `/api/reminders/due-today` | POST | Send (or `?preview=1` to preview) the "tickets due today" Google Chat report |

---

## Sync Behaviour

- **Full sync** — fetches all projects, users, and issues (paginated, `maxResults=100`). Runs on first boot or via *Full sync* button.
- **Incremental sync** — JQL `updated >= "<last sync>"` so only changed issues are re-fetched. Runs on the cron schedule or via *Sync now*.
- **Rate limiting** — retries with exponential backoff on `429`/`5xx`, honours `Retry-After`, and never runs two syncs concurrently.
- **Worklogs** — total time per issue comes from `timetracking.timeSpentSeconds`; recent entries come from `expand=worklog` on the search API, so thousands of tickets can be synced without an API call per issue.
- **Assignment history** — issue search also expands `changelog`; assignee changes are reduced to compact ownership spans on each issue. Performance reports use those spans to distinguish genuinely new assignments from carried-over work.
  - After upgrading, run **Full sync** once (`node scripts/full-sync.mjs`) so existing tickets get their history. Incremental syncs only enrich tickets that changed.
  - If history has not been backfilled yet, reports fall back to the ticket's current assignee and show a note in the report toolbar.

---

## Due-date Reminders (Google Chat)

A daily card is posted to a Google Chat space listing every **not-done** ticket whose **due date is today**. Each row shows the assignee (with avatar) and the ticket key (linked to Jira), with the **project** in blue, the **assignee** in bold, a **colour-coded priority**, the due date, and a **colour-coded status** line — plus a button that opens the same "due today" filter in Jira.

**Setup**

1. In Google Chat open the target space → **Apps & integrations** → **Webhooks** → **Add**, and copy the URL.
2. Add it to `.env`:

   ```dotenv
   GOOGLE_CHAT_WEBHOOK_URL=https://chat.googleapis.com/v1/spaces/.../messages?key=...&token=...
   REMINDER_CRON=0 9 * * 1-5
   REMINDER_TIMEZONE=Asia/Kolkata
   REMINDER_SEND_EMPTY=false
   ```

3. The scheduler registers the reminder independently of the Jira sync schedule. You can also send it on demand with the header **Send reminder** button or `POST /api/reminders/due-today?preview=1`.

**Important — backfill:** `duedate` is a newly synced field. After deploying, run a **Full sync** (header button or `node scripts/full-sync.mjs`) once so existing issues get a `dueDate`. Incremental syncs only update issues changed since the last run, so they will not backfill old tickets.

**Notes**

- "Today" is evaluated in `REMINDER_TIMEZONE`; Jira due dates are date-only and stored at UTC midnight.
- Incoming webhooks cannot `@`-mention real users, so assignees appear as plain text.
- Very large batches are split across multiple cards to stay under Google Chat's payload limit.

---

## Project Structure

```
src/
├── app/
│   ├── (dashboard)/          # UI routes (Overview, Projects, Tickets, People)
│   ├── api/                  # Route handlers (server-side data)
│   ├── layout.js             # Root layout + fonts
│   └── globals.css           # Design tokens + Tailwind v4
├── components/
│   ├── charts/               # Recharts wrappers (area, donut, bars, bar-list)
│   ├── dashboard/            # Sidebar, topbar, sync controls, per-tab dashboards
│   └── ui/                   # Design system (Card, Badge, StatCard, Skeleton, ...)
├── hooks/                    # useApi, useSyncStatus
├── lib/
│   ├── aggregations.js       # MongoDB aggregation pipelines
│   ├── db.js                 # Mongo client + index management
│   ├── jira.js               # Jira API client (auth, pagination, backoff)
│   ├── sync.js               # Sync engine
│   ├── googleChat.js         # Google Chat incoming-webhook client
│   ├── reminders.js          # Due-today query, card builder, send
│   └── scheduler.js          # node-cron scheduler
└── instrumentation.js        # Runs the scheduler on server start
```

---

## Security Notes

- The Jira API token and Mongo URI are **server-only** env vars.
- All Jira requests go through the sync engine; the browser only calls your own API routes.
- No authentication is added to the dashboard itself (by design). Put it behind a VPN / reverse-proxy auth if it's not on an internal network.

## License

Private project.