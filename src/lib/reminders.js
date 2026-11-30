import { getCollection, isMongoConfigured, COLLECTIONS } from "./db.js";
import { sendGoogleChat, isGoogleChatConfigured } from "./googleChat.js";
import { normalizeStatus } from "./constants.js";

export const DEFAULT_TIMEZONE = "Asia/Kolkata";
export const DEFAULT_REMINDER_CRON = "0 9 * * 1-5";

// Google Chat rejects webhook payloads larger than 32 KB. Keep a margin and
// split the report across multiple cards when a very large batch is due.
const MAX_CARD_BYTES = 28_000;
const DAY_MS = 24 * 60 * 60 * 1000;
// A ticket renders as a decoratedText row plus a divider (two widgets), and Chat
// caps a card at 100 widgets. Keep a margin and collapse long lists so the
// message stays scannable.
const MAX_TICKETS_PER_CARD = 40;
const COLLAPSIBLE_THRESHOLD = 8;
const UNCOLLAPSIBLE_WIDGETS = 2;

const PRIORITY_RANK = { highest: 0, high: 1, medium: 2, low: 3, lowest: 4 };
// Jira sites often use descriptive priority names ("High - Business critical"),
// so match the leading keyword rather than requiring an exact value. "lowest"
// is checked before "low" to keep the two apart.
const PRIORITY_PATTERNS = [
  ["highest", /^highest\b/],
  ["lowest", /^lowest\b/],
  ["high", /^high\b/],
  ["medium", /^medium\b/],
  ["low", /^low\b/],
];

// Chat renders light and dark themes, so highlight colours are mid-tone tones
// that stay legible on either background.
const PROJECT_TEXT_COLOR = "#2684FF";
const ACCENT_TEXT_COLOR = "#2684FF";
// Light brand tint (the email's callout border) for the metric tile outlines.
// Chat colours are 0-1 floats, not hex.
const ACCENT_BORDER_COLOR = { red: 0.698, green: 0.867, blue: 1 };
const MUTED_TEXT_COLOR = "#5F6368";
const PRIORITY_TEXT_COLORS = {
  highest: "#D93025",
  high: "#E8710A",
  medium: "#B26A00",
  low: "#1A73E8",
  lowest: "#5F6368",
};

// Status tones deliberately avoid blue so they don't collide with the project
// link colour. Keyed by the normalised status, with a statusCategory fallback.
const STATUS_TEXT_COLORS = {
  "in progress": "#0B7285",
  "in review": "#6E4EA8",
  blocked: "#D93025",
  "to do": "#5F6368",
  cancelled: "#5F6368",
  done: "#1E8E3E",
};
const STATUS_CATEGORY_TEXT_COLORS = {
  new: "#5F6368",
  indeterminate: "#0B7285",
  done: "#1E8E3E",
};

// Public, Google-hosted Material icons (Chat requires an HTTPS image URL).
const HEADER_ICON_URL = "https://www.gstatic.com/images/icons/material/system/2x/calendar_today_black_24dp.png";
const LINK_ICON_URL = "https://www.gstatic.com/images/icons/material/system/2x/open_in_new_black_24dp.png";

export function normalizePriority(priority) {
  const value = String(priority || "").trim().toLowerCase();
  for (const [name, pattern] of PRIORITY_PATTERNS) {
    if (pattern.test(value)) return name;
  }
  return "";
}

function priorityRank(priority) {
  return PRIORITY_RANK[normalizePriority(priority)] ?? 5;
}

export function priorityTextColor(priority) {
  return PRIORITY_TEXT_COLORS[normalizePriority(priority)] || MUTED_TEXT_COLOR;
}

export function statusTextColor(status, statusCategory) {
  const normalized = normalizeStatus(status).toLowerCase();
  return (
    STATUS_TEXT_COLORS[normalized] ||
    STATUS_CATEGORY_TEXT_COLORS[String(statusCategory || "").toLowerCase()] ||
    MUTED_TEXT_COLOR
  );
}

export function getReminderTimezone() {
  return process.env.REMINDER_TIMEZONE || DEFAULT_TIMEZONE;
}

export function getReminderCron() {
  return process.env.REMINDER_CRON || DEFAULT_REMINDER_CRON;
}

export function isReminderConfigured() {
  return isMongoConfigured() && isGoogleChatConfigured();
}

// Renders the given instant as a YYYY-MM-DD calendar date in the target
// timezone. Using "en-CA" yields the ISO-like ordering directly. Falls back to
// UTC when the timezone id is unsupported so a typo never breaks the reminder.
export function getDateKeyInTimeZone(date = new Date(), timeZone = DEFAULT_TIMEZONE) {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date instanceof Date ? date : new Date(date));
  } catch {
    return new Date(date).toISOString().slice(0, 10);
  }
}

// Jira due dates are date-only values ("2026-10-15"), which the sync stores as
// UTC midnight. "Due today" is therefore the half-open range [today, tomorrow)
// built from the local calendar date, not from the local clock time.
export function getDueTodayRange({ date = new Date(), timeZone = DEFAULT_TIMEZONE } = {}) {
  const dateKey = getDateKeyInTimeZone(date, timeZone);
  const start = new Date(`${dateKey}T00:00:00.000Z`);
  const end = new Date(start.getTime() + DAY_MS);
  return { dateKey, start, end };
}

export async function getDueTodayTickets({ date = new Date(), timeZone = DEFAULT_TIMEZONE } = {}) {
  if (!isMongoConfigured()) {
    throw new Error("MONGODB_URI is not configured. Add it to your .env file.");
  }

  const { dateKey, start, end } = getDueTodayRange({ date, timeZone });
  const col = await getCollection(COLLECTIONS.issues);

  const docs = await col
    .find(
      {
        dueDate: { $gte: start, $lt: end },
        statusCategory: { $ne: "done" },
      },
      {
        projection: {
          key: 1,
          summary: 1,
          projectName: 1,
          priority: 1,
          status: 1,
          statusCategory: 1,
          "assignee.displayName": 1,
          "assignee.avatarUrl": 1,
          dueDate: 1,
        },
      }
    )
    .toArray();

  const tickets = docs
    .map((d) => ({
      key: d.key,
      summary: d.summary || "",
      projectName: d.projectName || "",
      priority: d.priority || "",
      status: d.status || "",
      statusCategory: d.statusCategory || "",
      assignee: d.assignee?.displayName || "Unassigned",
      avatarUrl: d.assignee?.avatarUrl || null,
      dueDate: d.dueDate || null,
    }))
    .sort((a, b) => priorityRank(a.priority) - priorityRank(b.priority) || String(a.key).localeCompare(String(b.key)));

  return { dateKey, timeZone, tickets };
}

export function escapeChatText(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function getJiraBaseUrl() {
  const site = (process.env.JIRA_SITE || "").replace(/^https?:\/\//, "").replace(/\/+$/, "");
  return site ? `https://${site}` : "";
}

export function formatDueDate(dueDate) {
  if (!dueDate) return "—";
  const d = dueDate instanceof Date ? dueDate : new Date(dueDate);
  return Number.isNaN(d.getTime()) ? "—" : d.toISOString().slice(0, 10);
}

// Jira due dates are calendar dates stored at UTC midnight, so they are rendered
// in UTC to avoid an off-by-one from the reminder timezone.
function formatCalendarDate(dateLike, { withWeekday = false } = {}) {
  if (dateLike == null || dateLike === "") return "";
  const d =
    typeof dateLike === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dateLike)
      ? new Date(`${dateLike}T12:00:00.000Z`)
      : dateLike instanceof Date
        ? dateLike
        : new Date(dateLike);
  if (!d || Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    ...(withWeekday ? { weekday: "long" } : {}),
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function formatHumanDate(dateKey) {
  return formatCalendarDate(dateKey, { withWeekday: true });
}

export function formatShortDate(dateLike) {
  return formatCalendarDate(dateLike);
}

// Deep link to Jira's issue search, scoped to the same "due today, not done"
// set the card lists.
export function buildJiraDueTodayUrl(dateKey) {
  const base = getJiraBaseUrl();
  if (!base || !dateKey) return "";
  const jql = `duedate = ${dateKey} AND statusCategory != Done ORDER BY priority DESC`;
  return `${base}/issues/?jql=${encodeURIComponent(jql)}`;
}

// At-a-glance metrics mirror the metric grid in the report email template.
export function buildReminderSummary(tickets = []) {
  const list = Array.isArray(tickets) ? tickets : [];
  const projects = new Set();
  let high = 0;
  let unassigned = 0;

  for (const ticket of list) {
    const priority = normalizePriority(ticket.priority);
    if (priority === "highest" || priority === "high") high += 1;
    if (!ticket.assignee || /^unassigned$/i.test(String(ticket.assignee))) unassigned += 1;
    projects.add(ticket.projectName || "No project");
  }

  return { total: list.length, high, unassigned, projects: projects.size };
}

function metric(value, label) {
  return { title: String(value), subtitle: label };
}

function overviewSection(summary) {
  return {
    widgets: [
      {
        textParagraph: {
          text: `<font color="${ACCENT_TEXT_COLOR}"><b>JIRA ANALYTICS · DUE-DATE REMINDERS</b></font>`,
        },
      },
      {
        grid: {
          columnCount: 2,
          borderStyle: { type: "STROKE", cornerRadius: 8, strokeColor: ACCENT_BORDER_COLOR },
          items: [
            metric(summary.total, "Due today"),
            metric(summary.high, "High priority"),
            metric(summary.unassigned, "Unassigned"),
            metric(summary.projects, "Projects"),
          ],
        },
      },
    ],
  };
}

function footerSection() {
  return {
    widgets: [
      {
        textParagraph: {
          text: `<font color="${MUTED_TEXT_COLOR}">Generated from synced Jira data · Confidential — internal use only.</font>`,
        },
      },
    ],
  };
}

function ticketRow(ticket, base) {
  const escapedKey = escapeChatText(ticket.key);
  const key = base
    ? `<a href="${base}/browse/${encodeURIComponent(ticket.key)}"><b>${escapedKey}</b></a>`
    : `<b>${escapedKey}</b>`;
  const summaryText = ticket.summary ? `  ${escapeChatText(ticket.summary)}` : "";

  // Only the rich `text` field is escaped before markup is injected; every
  // dynamic value below is escaped, the tags themselves are ours.
  const project = `<font color="${PROJECT_TEXT_COLOR}"><b>${escapeChatText(ticket.projectName || "No project")}</b></font>`;
  const assignee = `<b>${escapeChatText(ticket.assignee || "Unassigned")}</b>`;
  const priority = `<font color="${priorityTextColor(ticket.priority)}"><b>${escapeChatText(ticket.priority || "No priority")}</b></font>`;
  const metaLine = [project, assignee, priority].join("  ·  ");
  const dueLine = ticket.dueDate
    ? `<br><font color="${MUTED_TEXT_COLOR}">Due ${escapeChatText(formatShortDate(ticket.dueDate))}</font>`
    : "";
  const statusLine = ticket.status
    ? `<br><font color="${statusTextColor(ticket.status, ticket.statusCategory)}"><b>${escapeChatText(ticket.status)}</b></font>`
    : "";

  return {
    decoratedText: {
      text: `${key}${summaryText}<br>${metaLine}${dueLine}${statusLine}`,
      wrapText: true,
      startIcon: ticket.avatarUrl ? { iconUrl: ticket.avatarUrl } : { knownIcon: "PERSON" },
    },
  };
}

export function buildDueTodayCard(
  tickets,
  { dateKey = "", timeZone = DEFAULT_TIMEZONE, part = 1, totalParts = 1, summary } = {}
) {
  const base = getJiraBaseUrl();
  const overview = summary || buildReminderSummary(tickets);
  const humanDate = formatHumanDate(dateKey);
  const title = totalParts > 1 ? `Tickets due today · Part ${part} of ${totalParts}` : "Tickets due today";
  const subtitle = [humanDate, `${overview.total} ${overview.total === 1 ? "ticket" : "tickets"}`]
    .filter(Boolean)
    .join(" · ");

  const widgets = [];
  tickets.forEach((ticket, index) => {
    if (index > 0) widgets.push({ divider: {} });
    widgets.push(ticketRow(ticket, base));
  });

  const listSection = {
    header: "Due today · highest priority first",
    widgets,
  };
  if (tickets.length > COLLAPSIBLE_THRESHOLD) {
    listSection.collapsible = true;
    listSection.uncollapsibleWidgetsCount = UNCOLLAPSIBLE_WIDGETS;
  }

  const sections = [overviewSection(overview), listSection];

  const jiraUrl = buildJiraDueTodayUrl(dateKey);
  if (jiraUrl) {
    sections.push({
      widgets: [
        {
          buttonList: {
            buttons: [
              {
                text: "Open the due-today filter in Jira",
                color: { red: 0.149, green: 0.518, blue: 1 },
                icon: { iconUrl: LINK_ICON_URL },
                onClick: { openLink: { url: jiraUrl } },
              },
            ],
          },
        },
      ],
    });
  }

  sections.push(footerSection());

  const text = [
    `Tickets due today — ${overview.total} ${overview.total === 1 ? "ticket" : "tickets"}`,
    humanDate ? `(${humanDate})` : "",
    overview.high ? `· ${overview.high} high priority` : "",
    overview.unassigned ? `· ${overview.unassigned} unassigned` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return {
    text,
    cardsV2: [
      {
        cardId: "due-today",
        card: {
          header: {
            title,
            subtitle: subtitle || undefined,
            imageUrl: HEADER_ICON_URL,
            imageType: "SQUARE",
            imageAltText: "Calendar",
          },
          sections,
        },
      },
    ],
  };
}

export function buildEmptyCard({ dateKey = "", timeZone = DEFAULT_TIMEZONE } = {}) {
  const humanDate = formatHumanDate(dateKey);
  return {
    text: `No tickets are due today${humanDate ? ` (${humanDate})` : ""}.`,
    cardsV2: [
      {
        cardId: "due-today-empty",
        card: {
          header: { title: "Tickets due today", subtitle: humanDate || undefined },
          sections: [
            {
              widgets: [
                {
                  textParagraph: {
                    text: `<font color="${ACCENT_TEXT_COLOR}"><b>JIRA ANALYTICS · DUE-DATE REMINDERS</b></font>`,
                  },
                },
                { textParagraph: { text: "Nothing is due today. You're all caught up." } },
              ],
            },
            footerSection(),
          ],
        },
      },
    ],
  };
}

// Greedily packs tickets into cards that stay under both the webhook byte limit
// and Chat's per-card widget ceiling.
export function chunkTickets(
  tickets,
  {
    dateKey = "",
    timeZone = DEFAULT_TIMEZONE,
    maxBytes = MAX_CARD_BYTES,
    maxTickets = MAX_TICKETS_PER_CARD,
    summary,
  } = {}
) {
  const chunks = [];
  let current = [];
  const overview = summary || buildReminderSummary(tickets);
  const sizeOf = (list) =>
    Buffer.byteLength(
      JSON.stringify(buildDueTodayCard(list, { dateKey, timeZone, summary: overview })),
      "utf8"
    );

  for (const ticket of tickets) {
    const candidate = [...current, ticket];
    if (current.length > 0 && (candidate.length > maxTickets || sizeOf(candidate) > maxBytes)) {
      chunks.push(current);
      current = [ticket];
    } else {
      current = candidate;
    }
  }
  if (current.length) chunks.push(current);
  return chunks;
}

export function buildDueTodayMessages(tickets, options = {}) {
  if (!tickets.length) return [buildEmptyCard(options)];
  const summary = buildReminderSummary(tickets);
  const chunks = chunkTickets(tickets, { ...options, summary });
  return chunks.map((chunk, index) =>
    buildDueTodayCard(chunk, { ...options, summary, part: index + 1, totalParts: chunks.length })
  );
}

export async function sendDueTodayReminder(options = {}) {
  const {
    preview = false,
    date = new Date(),
    timeZone = getReminderTimezone(),
    sendEmpty = process.env.REMINDER_SEND_EMPTY === "true",
    fetchImpl,
  } = options;

  const { dateKey, tickets } = await getDueTodayTickets({ date, timeZone });
  const messages = buildDueTodayMessages(tickets, { dateKey, timeZone });

  const shouldSend = !preview && (tickets.length > 0 || sendEmpty);
  let sent = 0;
  if (shouldSend) {
    for (const message of messages) {
      await sendGoogleChat(message, { fetchImpl });
      sent += 1;
    }
  }

  return { dateKey, timeZone, count: tickets.length, tickets, messages, sent, preview };
}

// Scheduler entry point: never throws, so a failing reminder can't take down the
// process. Returns a result object describing what happened.
export async function runDueTodayReminder({ logger = () => {} } = {}) {
  if (!isMongoConfigured()) {
    logger("reminder skipped: MongoDB not configured");
    return { skipped: true, reason: "mongo_not_configured" };
  }
  if (!isGoogleChatConfigured()) {
    logger("reminder skipped: Google Chat webhook not configured");
    return { skipped: true, reason: "chat_not_configured" };
  }
  try {
    const result = await sendDueTodayReminder();
    logger(`reminder sent: ${result.count} ticket(s) due today`, { sent: result.sent });
    return result;
  } catch (error) {
    logger("reminder failed", { error: error.message });
    return { error: error.message };
  }
}
