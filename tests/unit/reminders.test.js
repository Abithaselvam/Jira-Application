import { describe, it, expect, afterEach } from "vitest";
import {
  getDateKeyInTimeZone,
  getDueTodayRange,
  escapeChatText,
  formatDueDate,
  formatHumanDate,
  formatShortDate,
  buildJiraDueTodayUrl,
  buildDueTodayCard,
  buildEmptyCard,
  buildReminderSummary,
  chunkTickets,
  buildDueTodayMessages,
  priorityTextColor,
  statusTextColor,
  getReminderCron,
  getReminderTimezone,
  DEFAULT_REMINDER_CRON,
  DEFAULT_TIMEZONE,
} from "@/lib/reminders";

const ticket = (overrides = {}) => ({
  key: "ABC-1",
  summary: "Sample issue",
  projectName: "Alpha",
  priority: "High",
  status: "In Progress",
  statusCategory: "indeterminate",
  assignee: "Jane Doe",
  avatarUrl: "https://avatar.example.test/jane.png",
  dueDate: new Date("2026-10-15T00:00:00.000Z"),
  ...overrides,
});

const sectionsOf = (payload) => payload.cardsV2[0].card.sections;
const listSectionOf = (payload) => sectionsOf(payload)[1];
const firstRow = (payload) => listSectionOf(payload).widgets[0].decoratedText;

describe("getDateKeyInTimeZone", () => {
  it("uses the timezone's calendar date, not UTC", () => {
    const instant = new Date("2026-10-14T20:00:00.000Z");
    expect(getDateKeyInTimeZone(instant, "UTC")).toBe("2026-10-14");
    expect(getDateKeyInTimeZone(instant, "Asia/Kolkata")).toBe("2026-10-15");
  });

  it("falls back to UTC for an unsupported timezone", () => {
    const instant = new Date("2026-10-14T20:00:00.000Z");
    expect(getDateKeyInTimeZone(instant, "Not/AZone")).toBe("2026-10-14");
  });

  it("defaults to the configured timezone", () => {
    expect(getDateKeyInTimeZone(new Date("2026-10-14T20:00:00.000Z"))).toBe("2026-10-15");
  });
});

describe("getDueTodayRange", () => {
  it("builds a UTC-midnight half-open range for the local date", () => {
    const { dateKey, start, end } = getDueTodayRange({
      date: new Date("2026-10-14T20:00:00.000Z"),
      timeZone: "Asia/Kolkata",
    });
    expect(dateKey).toBe("2026-10-15");
    expect(start.toISOString()).toBe("2026-10-15T00:00:00.000Z");
    expect(end.toISOString()).toBe("2026-10-16T00:00:00.000Z");
    expect(end.getTime() - start.getTime()).toBe(24 * 60 * 60 * 1000);
  });
});

describe("escapeChatText", () => {
  it("escapes HTML-significant characters", () => {
    expect(escapeChatText("a & b < c > d")).toBe("a &amp; b &lt; c &gt; d");
  });

  it("handles null and undefined", () => {
    expect(escapeChatText(null)).toBe("");
    expect(escapeChatText(undefined)).toBe("");
  });
});

describe("date formatting", () => {
  it("formatDueDate renders an ISO date", () => {
    expect(formatDueDate(new Date("2026-10-15T00:00:00.000Z"))).toBe("2026-10-15");
    expect(formatDueDate("2026-10-15T00:00:00.000Z")).toBe("2026-10-15");
    expect(formatDueDate(null)).toBe("—");
    expect(formatDueDate("not-a-date")).toBe("—");
  });

  it("formatHumanDate renders a weekday label without timezone drift", () => {
    expect(formatHumanDate("2026-10-15")).toBe("Thursday, 15 Oct 2026");
    expect(formatHumanDate("")).toBe("");
  });

  it("formatShortDate renders a compact date", () => {
    expect(formatShortDate("2026-10-15")).toBe("15 Oct 2026");
    expect(formatShortDate(new Date("2026-10-15T00:00:00.000Z"))).toBe("15 Oct 2026");
    expect(formatShortDate(null)).toBe("");
  });
});

describe("buildJiraDueTodayUrl", () => {
  const original = process.env.JIRA_SITE;
  afterEach(() => {
    if (original === undefined) delete process.env.JIRA_SITE;
    else process.env.JIRA_SITE = original;
  });

  it("builds a JQL deep link scoped to the day and non-done tickets", () => {
    process.env.JIRA_SITE = "acme.atlassian.net";
    const url = buildJiraDueTodayUrl("2026-10-15");
    expect(url).toContain("https://acme.atlassian.net/issues/?jql=");
    const jql = decodeURIComponent(url.split("jql=")[1]);
    expect(jql).toBe("duedate = 2026-10-15 AND statusCategory != Done ORDER BY priority DESC");
  });

  it("returns empty when Jira is not configured", () => {
    delete process.env.JIRA_SITE;
    expect(buildJiraDueTodayUrl("2026-10-15")).toBe("");
  });
});

describe("buildReminderSummary", () => {
  it("counts totals, high priority, unassigned and unique projects", () => {
    const summary = buildReminderSummary([
      ticket({ key: "ABC-1", priority: "Highest", assignee: "Jane Doe", projectName: "Alpha" }),
      ticket({ key: "ABC-2", priority: "highest", assignee: "Unassigned", projectName: "Alpha" }),
      ticket({ key: "ABC-3", priority: "High", assignee: "", projectName: "Omega" }),
      ticket({ key: "ABC-4", priority: "Low", assignee: "Sam", projectName: "Beta" }),
    ]);
    expect(summary).toEqual({ total: 4, high: 3, unassigned: 2, projects: 3 });
  });

  it("understands descriptive Jira priority names", () => {
    const summary = buildReminderSummary([
      ticket({ key: "ABC-1", priority: "High - Business critical" }),
      ticket({ key: "ABC-2", priority: "Highest - Emergency" }),
      ticket({ key: "ABC-3", priority: "Lowest - Someday" }),
      ticket({ key: "ABC-4", priority: "Low - Standard changes" }),
      ticket({ key: "ABC-5", priority: "Medium - Non-critical but urgent" }),
    ]);
    expect(summary.high).toBe(2);
  });

  it("handles an empty list", () => {
    expect(buildReminderSummary([])).toEqual({ total: 0, high: 0, unassigned: 0, projects: 0 });
    expect(buildReminderSummary()).toEqual({ total: 0, high: 0, unassigned: 0, projects: 0 });
  });
});

describe("buildDueTodayCard", () => {
  const original = process.env.JIRA_SITE;
  afterEach(() => {
    if (original === undefined) delete process.env.JIRA_SITE;
    else process.env.JIRA_SITE = original;
  });

  it("renders a structured, emoji-free header with the human date and count", () => {
    process.env.JIRA_SITE = "acme.atlassian.net";
    const payload = buildDueTodayCard([ticket()], { dateKey: "2026-10-15", timeZone: "Asia/Kolkata" });
    const { header } = payload.cardsV2[0].card;
    expect(header.title).toBe("Tickets due today");
    expect(header.subtitle).toBe("Thursday, 15 Oct 2026 · 1 ticket");
    expect(header.imageUrl).toContain("gstatic.com");
    expect(header.imageType).toBe("SQUARE");
    expect(payload.text).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
  });

  it("opens with a kicker and a four-tile at-a-glance grid", () => {
    process.env.JIRA_SITE = "acme.atlassian.net";
    const [overview] = sectionsOf(
      buildDueTodayCard(
        [
          ticket({ key: "ABC-1", priority: "Highest", assignee: "", projectName: "Alpha" }),
          ticket({ key: "ABC-2", priority: "High", projectName: "Omega" }),
        ],
        { dateKey: "2026-10-15" }
      )
    );
    expect(overview.widgets[0].textParagraph.text).toContain("JIRA ANALYTICS · DUE-DATE REMINDERS");
    expect(overview.widgets[0].textParagraph.text).toContain('<font color="#2684FF">');
    const { grid } = overview.widgets[1];
    expect(grid.columnCount).toBe(2);
    expect(grid.borderStyle).toEqual({
      type: "STROKE",
      cornerRadius: 8,
      strokeColor: { red: 0.698, green: 0.867, blue: 1 },
    });
    expect(grid.items).toEqual([
      { title: "2", subtitle: "Due today" },
      { title: "2", subtitle: "High priority" },
      { title: "1", subtitle: "Unassigned" },
      { title: "2", subtitle: "Projects" },
    ]);
  });

  it("names the list section and ends with the confidential footer", () => {
    process.env.JIRA_SITE = "acme.atlassian.net";
    const sections = sectionsOf(buildDueTodayCard([ticket()], { dateKey: "2026-10-15" }));
    expect(sections[1].header).toBe("Due today · highest priority first");
    expect(sections.at(-1).widgets[0].textParagraph.text).toContain(
      "Generated from synced Jira data · Confidential"
    );
  });

  it("summarises the extra context in the fallback message text", () => {
    process.env.JIRA_SITE = "acme.atlassian.net";
    const payload = buildDueTodayCard(
      [
        ticket({ key: "ABC-1", priority: "Highest", assignee: "" }),
        ticket({ key: "ABC-2", priority: "Low", assignee: "Jane Doe" }),
      ],
      { dateKey: "2026-10-15" }
    );
    expect(payload.text).toContain("2 tickets");
    expect(payload.text).toContain("1 high priority");
    expect(payload.text).toContain("1 unassigned");
  });

  it("uses decoratedText with the required ticket fields, highlights and a linked key", () => {
    process.env.JIRA_SITE = "acme.atlassian.net";
    const row = firstRow(buildDueTodayCard([ticket()], { dateKey: "2026-10-15" }));
    expect(row.text).toContain("https://acme.atlassian.net/browse/ABC-1");
    expect(row.text).toContain("<b>ABC-1</b>");
    expect(row.text).toContain("Sample issue");
    expect(row.text).toContain('<font color="#2684FF"><b>Alpha</b></font>');
    expect(row.text).toContain("<b>Jane Doe</b>");
    expect(row.text).toContain('<font color="#E8710A"><b>High</b></font>');
    expect(row.text).toContain("Due 15 Oct 2026");
    expect(row.text).toContain('<font color="#0B7285"><b>In Progress</b></font>');
  });

  it("color-codes priorities with legible tones", () => {
    expect(priorityTextColor("Highest")).toBe("#D93025");
    expect(priorityTextColor("high")).toBe("#E8710A");
    expect(priorityTextColor("Lowest")).toBe("#5F6368");
    expect(priorityTextColor(undefined)).toBe("#5F6368");
    expect(priorityTextColor("Unusual")).toBe("#5F6368");
  });

  it("color-codes descriptive priority names by their leading keyword", () => {
    expect(priorityTextColor("Highest - Emergency")).toBe("#D93025");
    expect(priorityTextColor("High - Business critical")).toBe("#E8710A");
    expect(priorityTextColor("Medium - Non-critical but urgent")).toBe("#B26A00");
    expect(priorityTextColor("Low - Standard changes")).toBe("#1A73E8");
    expect(priorityTextColor("Lowest - Someday")).toBe("#5F6368");
  });

  it("color-codes statuses and falls back to the status category", () => {
    expect(statusTextColor("In Progress")).toBe("#0B7285");
    expect(statusTextColor("Ready for QA")).toBe("#6E4EA8");
    expect(statusTextColor("Blocked")).toBe("#D93025");
    expect(statusTextColor("To Do")).toBe("#5F6368");
    // Unknown statuses fall back to the status category, then to muted grey.
    expect(statusTextColor("Escalated", "indeterminate")).toBe("#0B7285");
    expect(statusTextColor("Escalated", "new")).toBe("#5F6368");
    expect(statusTextColor("", "")).toBe("#5F6368");
  });

  it("shows the assignee avatar and falls back to a person icon", () => {
    process.env.JIRA_SITE = "acme.atlassian.net";
    const withAvatar = firstRow(buildDueTodayCard([ticket()], { dateKey: "2026-10-15" }));
    expect(withAvatar.startIcon).toEqual({ iconUrl: "https://avatar.example.test/jane.png" });

    const noAvatar = firstRow(
      buildDueTodayCard([ticket({ assignee: "Unassigned", avatarUrl: null })], { dateKey: "2026-10-15" })
    );
    expect(noAvatar.startIcon).toEqual({ knownIcon: "PERSON" });
    expect(noAvatar.text).toContain("Unassigned");
  });

  it("escapes every dynamic value in the rich text field", () => {
    process.env.JIRA_SITE = "acme.atlassian.net";
    const row = firstRow(
      buildDueTodayCard(
        [ticket({ summary: "<script> & boom", assignee: "A & B", projectName: "R&D" })],
        { dateKey: "2026-10-15" }
      )
    );
    expect(row.text).toContain("&lt;script&gt; &amp; boom");
    expect(row.text).toContain("<b>ABC-1</b>");
    expect(row.text).not.toContain("<script>");
    expect(row.text).toContain("R&amp;D");
    expect(row.text).toContain("A &amp; B");
  });

  it("separates tickets with dividers and adds a Jira filter button", () => {
    process.env.JIRA_SITE = "acme.atlassian.net";
    const widgets = listSectionOf(
      buildDueTodayCard([ticket(), ticket({ key: "ABC-2" })], { dateKey: "2026-10-15" })
    ).widgets;
    expect(widgets.map((w) => Object.keys(w)[0])).toEqual(["decoratedText", "divider", "decoratedText"]);

    const button = sectionsOf(buildDueTodayCard([ticket()], { dateKey: "2026-10-15" }))[2].widgets[0]
      .buttonList.buttons[0];
    expect(button.onClick.openLink.url).toContain("/issues/?jql=");
    expect(button.icon.iconUrl).toContain("gstatic.com");
    expect(button.color).toEqual({ red: 0.149, green: 0.518, blue: 1 });
  });

  it("omits the link and button when Jira is not configured", () => {
    delete process.env.JIRA_SITE;
    const sections = sectionsOf(buildDueTodayCard([ticket()], { dateKey: "2026-10-15" }));
    expect(sections).toHaveLength(3);
    expect(sections[1].widgets[0].decoratedText.text).toContain("<b>ABC-1</b>");
    expect(sections[1].widgets[0].decoratedText.text).not.toContain("<a href");
  });

  it("collapses long lists", () => {
    process.env.JIRA_SITE = "acme.atlassian.net";
    const tickets = Array.from({ length: 9 }, (_, i) => ticket({ key: `ABC-${i + 1}` }));
    const section = listSectionOf(buildDueTodayCard(tickets, { dateKey: "2026-10-15" }));
    expect(section.collapsible).toBe(true);
    expect(section.uncollapsibleWidgetsCount).toBe(2);
  });

  it("labels multi-part reports", () => {
    const payload = buildDueTodayCard([ticket()], { dateKey: "2026-10-15", part: 2, totalParts: 3 });
    expect(payload.cardsV2[0].card.header.title).toBe("Tickets due today · Part 2 of 3");
  });
});

describe("buildEmptyCard", () => {
  it("renders a restrained all-clear card", () => {
    const payload = buildEmptyCard({ dateKey: "2026-10-15", timeZone: "Asia/Kolkata" });
    expect(payload.cardsV2[0].card.header.title).toBe("Tickets due today");
    expect(payload.cardsV2[0].card.header.subtitle).toBe("Thursday, 15 Oct 2026");
    const widgets = payload.cardsV2[0].card.sections[0].widgets;
    expect(widgets[0].textParagraph.text).toContain("JIRA ANALYTICS · DUE-DATE REMINDERS");
    expect(widgets[0].textParagraph.text).toContain('<font color="#2684FF">');
    expect(widgets[1].textParagraph.text).toBe("Nothing is due today. You're all caught up.");
    expect(payload.cardsV2[0].card.sections.at(-1).widgets[0].textParagraph.text).toContain(
      "Generated from synced Jira data · Confidential"
    );
    expect(payload.text).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
  });
});

describe("chunkTickets", () => {
  it("splits tickets when the payload exceeds the byte limit", () => {
    const tickets = Array.from({ length: 6 }, (_, i) => ticket({ key: `ABC-${i + 1}` }));
    const chunks = chunkTickets(tickets, { dateKey: "2026-10-15", maxBytes: 1 });
    expect(chunks.length).toBe(6);
    expect(chunks.every((c) => c.length === 1)).toBe(true);
  });

  it("splits tickets at the widget cap", () => {
    const tickets = Array.from({ length: 5 }, (_, i) => ticket({ key: `ABC-${i + 1}` }));
    const chunks = chunkTickets(tickets, { dateKey: "2026-10-15", maxTickets: 2, maxBytes: 1_000_000 });
    expect(chunks.map((c) => c.length)).toEqual([2, 2, 1]);
  });

  it("keeps everything in one chunk when under the limits", () => {
    const tickets = [ticket({ key: "ABC-1" }), ticket({ key: "ABC-2" })];
    const chunks = chunkTickets(tickets, { dateKey: "2026-10-15", maxBytes: 100000 });
    expect(chunks.length).toBe(1);
    expect(chunks[0]).toHaveLength(2);
  });
});

describe("buildDueTodayMessages", () => {
  it("returns a single empty card when nothing is due", () => {
    const messages = buildDueTodayMessages([], { dateKey: "2026-10-15" });
    expect(messages).toHaveLength(1);
    expect(messages[0].cardsV2[0].cardId).toBe("due-today-empty");
  });

  it("returns a card per chunk", () => {
    const tickets = Array.from({ length: 4 }, (_, i) => ticket({ key: `ABC-${i + 1}` }));
    const messages = buildDueTodayMessages(tickets, { dateKey: "2026-10-15", maxBytes: 1 });
    expect(messages).toHaveLength(4);
    expect(messages[0].cardsV2[0].card.header.title).toBe("Tickets due today · Part 1 of 4");
  });

  it("keeps day-wide totals and metrics on every part of a split report", () => {
    const tickets = [
      ticket({ key: "ABC-1", priority: "Highest", assignee: "" }),
      ticket({ key: "ABC-2", priority: "High" }),
      ticket({ key: "ABC-3", priority: "Low" }),
    ];
    const messages = buildDueTodayMessages(tickets, { dateKey: "2026-10-15", maxBytes: 1 });
    expect(messages).toHaveLength(3);
    for (const message of messages) {
      const card = message.cardsV2[0].card;
      expect(card.header.subtitle).toBe("Thursday, 15 Oct 2026 · 3 tickets");
      expect(card.sections[0].widgets[1].grid.items).toEqual([
        { title: "3", subtitle: "Due today" },
        { title: "2", subtitle: "High priority" },
        { title: "1", subtitle: "Unassigned" },
        { title: "1", subtitle: "Projects" },
      ]);
    }
  });
});

describe("reminder config", () => {
  const origCron = process.env.REMINDER_CRON;
  const origTz = process.env.REMINDER_TIMEZONE;
  afterEach(() => {
    if (origCron === undefined) delete process.env.REMINDER_CRON;
    else process.env.REMINDER_CRON = origCron;
    if (origTz === undefined) delete process.env.REMINDER_TIMEZONE;
    else process.env.REMINDER_TIMEZONE = origTz;
  });

  it("uses defaults when unset", () => {
    delete process.env.REMINDER_CRON;
    delete process.env.REMINDER_TIMEZONE;
    expect(getReminderCron()).toBe(DEFAULT_REMINDER_CRON);
    expect(getReminderTimezone()).toBe(DEFAULT_TIMEZONE);
  });

  it("honors env overrides", () => {
    process.env.REMINDER_CRON = "0 8 * * *";
    process.env.REMINDER_TIMEZONE = "UTC";
    expect(getReminderCron()).toBe("0 8 * * *");
    expect(getReminderTimezone()).toBe("UTC");
  });
});
