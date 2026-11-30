import React from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { TicketAnalyticsDashboard } from "@/components/dashboard/overview/TicketAnalyticsDashboard";

const routerMocks = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => routerMocks }));

vi.mock("@/components/charts/DonutChart", async () => {
  const React = await import("react");
  return { DonutChart: () => React.createElement("div", { "data-testid": "mock-donut" }) };
});
vi.mock("@/components/charts/VerticalBars", async () => {
  const React = await import("react");
  // Renders each datum as a button so tests can simulate a bar click.
  return {
    VerticalBars: ({ data = [], onBarClick }) =>
      React.createElement(
        "div",
        { "data-testid": "mock-bars" },
        (data || []).map((d, i) =>
          React.createElement(
            "button",
            {
              key: `${d.name}-${i}`,
              type: "button",
              "data-testid": `mock-bar-${i}`,
              onClick: () => onBarClick?.(d, i),
            },
            d.name
          )
        )
      ),
  };
});

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

const analyticsFixture = {
  records: [
    { id: "1", key: "PLAT-1", summary: "s1", assignee: "Amelia Stone", assigneeId: "u-amelia", project: "Platform Core", projectKey: "PLAT", client: "Platform Core", category: "Service / Support", status: "To Do", month: "2026-08", hours: 5, worklogs: [{ timeSpentSec: 18000, started: "2026-08-10T10:00:00Z" }], worklogCount: 1, createdAt: "2026-08-10T10:00:00Z" },
    { id: "2", key: "PLAT-2", summary: "s2", assignee: "Amelia Stone", assigneeId: "u-amelia", project: "Platform Core", projectKey: "PLAT", client: "Platform Core", category: "CI / CD", status: "To Do", month: "2026-08", hours: 4, worklogs: [{ timeSpentSec: 14400, started: "2026-08-12T10:00:00Z" }], worklogCount: 1, createdAt: "2026-08-12T10:00:00Z" },
    { id: "3", key: "WEB-1", summary: "s3", assignee: "Brian Carter", assigneeId: "u-brian", project: "Web Portal", projectKey: "WEB", client: "Web Portal", category: "Project", status: "Completed", month: "2026-07", hours: 3, worklogs: [{ timeSpentSec: 10800, started: "2026-07-12T10:00:00Z" }], worklogCount: 1, createdAt: "2026-07-12T10:00:00Z" },
    { id: "4", key: "PLAT-3", summary: "s4", assignee: null, assigneeId: null, project: "Platform Core", projectKey: "PLAT", client: "Platform Core", category: "Internal Requests", status: "In Progress", month: "2026-08", hours: 2, worklogs: [{ timeSpentSec: 7200, started: "2026-08-15T10:00:00Z" }], worklogCount: 1, createdAt: "2026-08-15T10:00:00Z" },
  ],
  facets: {
    months: [
      { value: "2026-07", label: "Jul 2026", count: 1 },
      { value: "2026-08", label: "Aug 2026", count: 3 },
    ],
    assignees: [
      { value: "u-amelia", label: "Amelia Stone", count: 2 },
      { value: "u-brian", label: "Brian Carter", count: 1 },
      { value: "__unassigned__", label: "Unassigned", count: 1 },
    ],
    projects: [
      { value: "PLAT", label: "Platform Core", count: 3 },
      { value: "WEB", label: "Web Portal", count: 1 },
    ],
    categories: [
      { value: "Service / Support", label: "Service / Support", count: 1 },
      { value: "CI / CD", label: "CI / CD", count: 1 },
      { value: "Project", label: "Project", count: 1 },
      { value: "Internal Requests", label: "Internal Requests", count: 1 },
    ],
    statuses: [
      { value: "To Do", label: "To Do", count: 2 },
      { value: "Completed", label: "Completed", count: 1 },
      { value: "In Progress", label: "In Progress", count: 1 },
    ],
  },
  generatedAt: new Date().toISOString(),
};

describe("TicketAnalyticsDashboard", () => {
  let fetchMock;

  beforeEach(() => {
    routerMocks.push.mockClear();
    routerMocks.replace.mockClear();
    fetchMock = vi.fn(async (url) => {
      const path = String(url);
      if (path.startsWith("/api/ticket-analytics")) return jsonResponse(analyticsFixture);
      if (path.startsWith("/api/sync/status")) {
        return jsonResponse({ configured: { mongo: false, jira: false }, running: false });
      }
      return jsonResponse({ error: "not found" }, 404);
    });
    global.fetch = fetchMock;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete global.fetch;
  });

  it("renders KPIs from the dataset", async () => {
    render(<TicketAnalyticsDashboard />);
    await waitFor(() => expect(screen.getByText("Total Tickets")).toBeInTheDocument());
    const totalCard = screen.getByText("Total Tickets", { selector: "p" }).closest("div");
    expect(within(totalCard).getByText("4")).toBeInTheDocument(); // total
    const toDoCard = screen.getByText("To Do", { selector: "p" }).closest("div");
    expect(within(toDoCard).getByText("2")).toBeInTheDocument(); // To Do count
    const completedCard = screen.getByText("Completed", { selector: "p" }).closest("div");
    expect(within(completedCard).getByText("1")).toBeInTheDocument(); // Completed count
  });

  it("renders every status KPI card, including Cancelled", async () => {
    render(<TicketAnalyticsDashboard />);
    await waitFor(() => expect(screen.getByText("Total Tickets")).toBeInTheDocument());
    const expected = {
      "To Do": "2",
      "New Prospect": "0",
      "In Progress": "1",
      "Onhold": "0",
      "In Review": "0",
      "Awaiting Client Feedback": "0",
      "QA Assigned": "0",
      "Completed": "1",
      "Cancelled": "0",
    };
    for (const [label, value] of Object.entries(expected)) {
      const card = screen.getByText(label, { selector: "p" }).closest("div");
      expect(within(card).getByText(value)).toBeInTheDocument();
    }
  });

  it("renders chart and table sections", async () => {
    render(<TicketAnalyticsDashboard />);
    await waitFor(() => expect(screen.getByTestId("mock-bars")).toBeInTheDocument());
    expect(screen.getByTestId("mock-donut")).toBeInTheDocument();
    expect(screen.getByText("Time Logged by Agent")).toBeInTheDocument();
    expect(screen.getByText("Time Spent on Client")).toBeInTheDocument();
    expect(screen.getByText("Time Spent on Client Table")).toBeInTheDocument();
    expect(screen.getByText("Assignee Summary")).toBeInTheDocument();
    // table headers
    expect(screen.getAllByText("Assignee").length).toBeGreaterThan(0);
    expect(screen.getByText("Ticket Key")).toBeInTheDocument();
  });

  it("updates KPIs when a filter is applied", async () => {
    const user = userEvent.setup();
    render(<TicketAnalyticsDashboard />);
    await waitFor(() => expect(screen.getByText("Total Tickets")).toBeInTheDocument());

    const comboboxes = screen.getAllByRole("combobox");
    await user.selectOptions(comboboxes[0], "2026-07"); // Month filter

    await waitFor(() => {
      const totalCard = screen.getByText("Total Tickets").closest("div");
      expect(within(totalCard).getByText("1")).toBeInTheDocument();
    });
  });

  it("shows empty states when the dataset is empty", async () => {
    fetchMock.mockImplementation(async (url) => {
      if (String(url).startsWith("/api/sync/status")) {
        return jsonResponse({ configured: { mongo: false, jira: false }, running: false });
      }
      return jsonResponse({
        records: [],
        facets: { months: [], assignees: [], projects: [], categories: [], statuses: [] },
        generatedAt: new Date().toISOString(),
      });
    });
    render(<TicketAnalyticsDashboard />);
    await waitFor(() => expect(screen.getByText("Total Tickets")).toBeInTheDocument());
    const totalCard = screen.getByText("Total Tickets", { selector: "p" }).closest("div");
    expect(within(totalCard).getByText("0")).toBeInTheDocument();
    // Section-level empty states
    expect(screen.getAllByText("No data").length).toBeGreaterThan(0);
    expect(screen.getByText("No time entries")).toBeInTheDocument();
    expect(screen.getByText("No tickets")).toBeInTheDocument();
  });

  it("shows a global empty state when filters match nothing", async () => {
    const user = userEvent.setup();
    render(<TicketAnalyticsDashboard />);
    await waitFor(() => expect(screen.getByText("Total Tickets")).toBeInTheDocument());

    const comboboxes = screen.getAllByRole("combobox");
    await user.selectOptions(comboboxes[0], "2026-08"); // Month
    await user.selectOptions(comboboxes[1], "u-brian"); // Assignee (no tickets in Aug)

    expect(await screen.findByText("No tickets match your filters")).toBeInTheDocument();
    expect(screen.getByText("Clear filters")).toBeInTheDocument();
  });

  it("shows an error state when the API fails", async () => {
    fetchMock.mockImplementation(async (url) => {
      if (String(url).startsWith("/api/sync/status")) {
        return jsonResponse({ configured: { mongo: false, jira: false }, running: false });
      }
      return jsonResponse({ error: "boom" }, 500);
    });
    render(<TicketAnalyticsDashboard />);
    await waitFor(() => expect(screen.getByText("Could not load analytics")).toBeInTheDocument());
    expect(screen.getByText("Try again")).toBeInTheDocument();
  });

  it("navigates to the assignee profile when a bar is clicked", async () => {
    const user = userEvent.setup();
    render(<TicketAnalyticsDashboard />);
    await waitFor(() => expect(screen.getByTestId("mock-bars")).toBeInTheDocument());

    const ameliaBar = screen.getByTestId("mock-bar-0"); // top hours = Amelia Stone
    expect(ameliaBar).toHaveTextContent("Amelia Stone");
    await user.click(ameliaBar);

    expect(routerMocks.push).toHaveBeenCalledTimes(1);
    expect(routerMocks.push).toHaveBeenCalledWith("/people/u-amelia");
  });

  it("carries the selected month into the profile URL when a bar is clicked", async () => {
    const user = userEvent.setup();
    render(<TicketAnalyticsDashboard />);
    await waitFor(() => expect(screen.getByTestId("mock-bars")).toBeInTheDocument());

    const comboboxes = screen.getAllByRole("combobox");
    await user.selectOptions(comboboxes[0], "2026-08"); // Month filter
    await user.click(screen.getByTestId("mock-bar-0"));

    expect(routerMocks.push).toHaveBeenCalledWith("/people/u-amelia?month=2026-08");
  });
});
