import React from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { AssigneeProfile } from "@/components/dashboard/people/AssigneeProfile";
import AssigneeProfilePage from "@/app/(dashboard)/people/[assigneeId]/page.jsx";
import { formatDateTime } from "@/lib/format";

const routerMocks = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => routerMocks }));
vi.mock("next/link", () => ({
  default: ({ children, href, ...props }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock("next/image", () => ({
  default: () => React.createElement("span", { "data-testid": "mock-image" }),
}));

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

const profileFixture = {
  profile: {
    assigneeId: "u-amelia",
    displayName: "Amelia Stone",
    avatarUrl: null,
    emailAddress: "amelia@example.com",
    timeZone: "UTC",
    active: true,
    unassigned: false,
  },
  month: "2026-08",
  monthLabel: "Aug 2026",
  months: [
    { value: "2026-07", label: "Jul 2026", count: 1 },
    { value: "2026-08", label: "Aug 2026", count: 2 },
  ],
  kpis: {
    tickets: 2,
    totalHours: 9,
    projects: 1,
    lastActivity: "2026-08-20T09:00:00.000Z",
    buckets: {},
    worklogs: 3,
  },
  tickets: [
    {
      key: "PLAT-1",
      summary: "Do the thing",
      project: "Platform Core",
      projectKey: "PLAT",
      status: "In Progress",
      statusCategory: "indeterminate",
      category: "Project",
      hours: 5,
      updatedAt: "2026-08-20T09:00:00.000Z",
      lastWorklogAt: "2026-08-15T10:00:00.000Z",
      worklogCountInMonth: 2,
      worklogs: [
        { started: "2026-08-15T10:00:00.000Z", timeSpentSec: 7200, author: "Amelia Stone", authorAccountId: "u-amelia" },
        { started: "2026-08-10T10:00:00.000Z", timeSpentSec: 10800, author: "Amelia Stone", authorAccountId: "u-amelia" },
      ],
    },
    {
      key: "PLAT-2",
      summary: "Do the other thing",
      project: "Platform Core",
      projectKey: "PLAT",
      status: "To Do",
      statusCategory: "new",
      category: "CI / CD",
      hours: 4,
      updatedAt: "2026-08-18T09:00:00.000Z",
      lastWorklogAt: "2026-08-12T10:00:00.000Z",
      worklogCountInMonth: 1,
      worklogs: [
        { started: "2026-08-12T10:00:00.000Z", timeSpentSec: 14400, author: "Amelia Stone", authorAccountId: "u-amelia" },
      ],
    },
  ],
  jiraBaseUrl: "https://acme.atlassian.net",
  generatedAt: "2026-08-21T00:00:00.000Z",
  source: "mongo",
};

describe("AssigneeProfile", () => {
  let fetchMock;
  let respondWith;

  beforeEach(() => {
    routerMocks.push.mockClear();
    routerMocks.replace.mockClear();
    respondWith = () => jsonResponse(profileFixture);
    fetchMock = vi.fn(async (url) => {
      const path = String(url);
      if (path.startsWith("/api/people/")) return respondWith(path);
      if (path.startsWith("/api/sync/status")) {
        return jsonResponse({ configured: { mongo: true, jira: true }, running: false });
      }
      return jsonResponse({ error: "not found" }, 404);
    });
    global.fetch = fetchMock;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete global.fetch;
  });

  it("renders the profile header, KPIs and ticket rows", async () => {
    render(<AssigneeProfile assigneeId="u-amelia" initialMonth="2026-08" />);

    await waitFor(() => expect(screen.getByText("Amelia Stone")).toBeInTheDocument());
    expect(screen.getByText("amelia@example.com")).toBeInTheDocument();
    expect(screen.getByText(/· Aug 2026/)).toBeInTheDocument();

    // KPI cards
    expect(screen.getByText("Tickets Worked")).toBeInTheDocument();
    expect(screen.getByText("3 worklogs")).toBeInTheDocument();
    expect(screen.getByText("Hours Logged")).toBeInTheDocument();
    expect(screen.getByText("9.0h")).toBeInTheDocument();
    expect(screen.getByText("Projects Touched")).toBeInTheDocument();
    expect(screen.getAllByText("Last Updated").length).toBeGreaterThan(0);

    // Ticket rows: hours, status, summary
    const rows = screen.getAllByTestId("assignee-ticket-row");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("PLAT-1");
    expect(rows[0]).toHaveTextContent("Do the thing");
    expect(rows[0]).toHaveTextContent("5.0h");
    expect(rows[0]).toHaveTextContent("In Progress");
    expect(rows[1]).toHaveTextContent("4.0h");
  });

  it("shows last-updated and last-worklog timestamps per ticket", async () => {
    render(<AssigneeProfile assigneeId="u-amelia" initialMonth="2026-08" />);
    await waitFor(() => expect(screen.getAllByTestId("assignee-ticket-row")).toHaveLength(2));

    // Formatted with the same helper the component uses (timezone-safe).
    expect(screen.getByTitle(formatDateTime("2026-08-20T09:00:00.000Z"))).toBeInTheDocument();
    expect(screen.getByTitle(formatDateTime("2026-08-15T10:00:00.000Z"))).toBeInTheDocument();
    expect(screen.getByTitle(formatDateTime("2026-08-12T10:00:00.000Z"))).toBeInTheDocument();
  });

  it("links each ticket to Jira", async () => {
    render(<AssigneeProfile assigneeId="u-amelia" initialMonth="2026-08" />);
    await waitFor(() => expect(screen.getAllByTestId("jira-link")).toHaveLength(2));
    expect(screen.getAllByTestId("jira-link")[0]).toHaveAttribute(
      "href",
      "https://acme.atlassian.net/browse/PLAT-1"
    );
  });

  it("expands a row to list that month's worklog entries", async () => {
    const user = userEvent.setup();
    render(<AssigneeProfile assigneeId="u-amelia" initialMonth="2026-08" />);
    await waitFor(() => expect(screen.getAllByTestId("assignee-ticket-row")).toHaveLength(2));

    await user.click(screen.getAllByTestId("assignee-ticket-row")[0]);

    const worklogRow = screen.getByTestId("assignee-worklog-row");
    expect(worklogRow).toHaveTextContent("Worklog entries · Aug 2026 · 2");
    expect(worklogRow).toHaveTextContent("Amelia Stone");
    expect(worklogRow).toHaveTextContent("2.0h"); // 7200s
    expect(worklogRow).toHaveTextContent("3.0h"); // 10800s
    expect(
      within(worklogRow).getByText(formatDateTime("2026-08-15T10:00:00.000Z"))
    ).toBeInTheDocument();

    // Collapses again on a second click.
    await user.click(screen.getAllByTestId("assignee-ticket-row")[0]);
    expect(screen.queryByTestId("assignee-worklog-row")).toBeNull();
  });

  it("keeps the URL in sync when the month is switched", async () => {
    const user = userEvent.setup();
    render(<AssigneeProfile assigneeId="u-amelia" initialMonth="2026-08" />);
    await waitFor(() => expect(screen.getByText("Amelia Stone")).toBeInTheDocument());

    await user.selectOptions(screen.getByRole("combobox"), "2026-07");

    expect(routerMocks.replace).toHaveBeenCalledWith("/people/u-amelia?month=2026-07");
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([u]) => String(u).includes("month=2026-07"))
      ).toBe(true)
    );
  });

  it("shows an empty state with a way back to all months", async () => {
    const user = userEvent.setup();
    respondWith = () =>
      jsonResponse({ ...profileFixture, tickets: [], kpis: { ...profileFixture.kpis, tickets: 0, totalHours: 0, worklogs: 0 } });

    render(<AssigneeProfile assigneeId="u-amelia" initialMonth="2026-08" />);

    expect(await screen.findByText("No work logged in Aug 2026")).toBeInTheDocument();
    await user.click(screen.getByText("Show all months"));
    expect(routerMocks.replace).toHaveBeenCalledWith("/people/u-amelia");
  });

  it("shows a not-found state when the API reports 404", async () => {
    respondWith = () => jsonResponse({ error: "Assignee not found" }, 404);
    render(<AssigneeProfile assigneeId="ghost" initialMonth="" />);
    expect((await screen.findAllByText("Assignee not found")).length).toBeGreaterThan(0);
    expect(screen.getByText("Back to overview")).toBeInTheDocument();
  });

  it("renders a loading skeleton before data arrives", () => {
    respondWith = () => new Promise(() => {}); // never resolves
    render(<AssigneeProfile assigneeId="u-amelia" initialMonth="" />);
    expect(screen.getByText("Back to overview")).toBeInTheDocument();
    expect(document.querySelector(".skeleton")).toBeTruthy();
  });
});

// Next.js passes the page's dynamic param still percent-encoded (e.g.
// "712020%3Auuid" for colon-bearing Jira accountIds), while the API route
// receives it decoded. The page must decode exactly once so the component's
// encodeURIComponent round-trips to the id stored in MongoDB — otherwise every
// bar click 404s with "Assignee not found".
describe("AssigneeProfilePage params", () => {
  const renderPage = (assigneeId, month) =>
    AssigneeProfilePage({
      params: Promise.resolve({ assigneeId }),
      searchParams: Promise.resolve(month ? { month } : {}),
    });

  it("decodes a percent-encoded assigneeId before passing it down", async () => {
    const el = await renderPage("712020%3A2b8db845-5a60-429f-b5c5-cccef96c4d2e");
    expect(el.props.assigneeId).toBe("712020:2b8db845-5a60-429f-b5c5-cccef96c4d2e");
  });

  it("passes an already-decoded assigneeId through unchanged", async () => {
    const el = await renderPage("712020:2b8db845-5a60-429f-b5c5-cccef96c4d2e");
    expect(el.props.assigneeId).toBe("712020:2b8db845-5a60-429f-b5c5-cccef96c4d2e");
  });

  it("keeps raw ids with invalid percent sequences instead of throwing", async () => {
    const el = await renderPage("bad%zz-id");
    expect(el.props.assigneeId).toBe("bad%zz-id");
  });

  it("forwards the month search param", async () => {
    const el = await renderPage("__unassigned__", "2026-10");
    expect(el.props.assigneeId).toBe("__unassigned__");
    expect(el.props.initialMonth).toBe("2026-10");
  });

  it("defaults a missing month to an empty string", async () => {
    const el = await renderPage("u-amelia");
    expect(el.props.initialMonth).toBe("");
  });
});
