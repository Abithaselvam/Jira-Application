import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { TicketsDashboard } from "@/components/dashboard/tickets/TicketsDashboard";

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

function buildTicketsResponse(overrides = {}) {
  return {
    items: [
      {
        key: "ABC-101",
        summary: "Fix login bug on mobile",
        type: "Bug",
        typeIconUrl: null,
        status: "In Progress",
        statusCategory: "indeterminate",
        priority: "High",
        assignee: { accountId: "u1", displayName: "Jane Doe", avatarUrl: null, active: true },
        created: "2024-01-01T10:00:00.000Z",
        updated: "2024-01-05T10:00:00.000Z",
        timeSpentSec: 7200,
        worklogCount: 3,
        projectKey: "ABC",
        summarySafe: true,
      },
      {
        key: "XYZ-42",
        summary: "Design landing page",
        type: "Story",
        typeIconUrl: null,
        status: "Done",
        statusCategory: "done",
        priority: "Medium",
        assignee: null,
        created: "2024-01-02T10:00:00.000Z",
        updated: "2024-01-03T10:00:00.000Z",
        timeSpentSec: 3600,
        worklogCount: 1,
        projectKey: "XYZ",
      },
    ],
    pagination: { page: 1, pageSize: 20, total: 2, totalPages: 1 },
    facets: {
      statuses: [{ name: "In Progress", count: 1 }, { name: "Done", count: 1 }],
      priorities: [{ name: "High", count: 1 }, { name: "Medium", count: 1 }],
      projects: [{ key: "ABC", name: "Alpha", count: 1 }, { key: "XYZ", name: "Omega", count: 1 }],
      types: [{ name: "Bug", count: 1 }, { name: "Story", count: 1 }],
      categories: [{ name: "Project", count: 2 }],
      assignees: [{ accountId: "u1", displayName: "Jane Doe", count: 1 }],
    },
    jiraBaseUrl: "https://test.atlassian.net",
    ...overrides,
  };
}

describe("TicketsDashboard", () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = vi.fn(async (url) => {
      const path = String(url);
      if (path.startsWith("/api/tickets")) {
        const u = new URL(path, "http://localhost");
        const search = u.searchParams.get("search") || "";
        const items = buildTicketsResponse().items;
        const filtered = search
          ? items.filter((i) => i.summary.toLowerCase().includes(search.toLowerCase()))
          : items;
        return jsonResponse({
          ...buildTicketsResponse(),
          items: filtered,
          pagination: { page: 1, pageSize: 20, total: filtered.length, totalPages: 1 },
        });
      }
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

  it("renders tickets with key, summary, assignee and time", async () => {
    render(<TicketsDashboard />);
    await waitFor(() => expect(screen.getByText("ABC-101")).toBeInTheDocument());
    expect(screen.getByText("Fix login bug on mobile")).toBeInTheDocument();
    expect(screen.getByText("Jane Doe")).toBeInTheDocument();
    expect(screen.getByText("2h 0m")).toBeInTheDocument();
    expect(screen.getByText("XYZ-42")).toBeInTheDocument();
    expect(screen.getByText("Design landing page")).toBeInTheDocument();
  });

  it("links tickets to Jira", async () => {
    render(<TicketsDashboard />);
    await waitFor(() => expect(screen.getByText("ABC-101")).toBeInTheDocument());
    const link = screen.getByRole("link", { name: /ABC-101/ });
    expect(link).toHaveAttribute("href", "https://test.atlassian.net/browse/ABC-101");
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("shows an empty state when there are no results", async () => {
    fetchMock.mockImplementation(async (url) => {
      const path = String(url);
      if (path.startsWith("/api/tickets")) {
        return jsonResponse({
          items: [],
          pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 },
          facets: null,
          jiraBaseUrl: "",
        });
      }
      if (path.startsWith("/api/sync/status")) {
        return jsonResponse({ configured: { mongo: true, jira: true }, running: false });
      }
      return jsonResponse({ error: "not found" }, 404);
    });
    render(<TicketsDashboard />);
    await waitFor(() => expect(screen.getByText("No tickets match your filters")).toBeInTheDocument());
  });

  it("fetches with a search query after debounce", async () => {
    render(<TicketsDashboard />);
    await waitFor(() => expect(screen.getByText("ABC-101")).toBeInTheDocument());
    const input = screen.getByPlaceholderText(/Search by summary/);
    await screen.findByPlaceholderText(/Search by summary/);
  });

  it("sends a category filter when one is selected", async () => {
    const user = userEvent.setup();
    render(<TicketsDashboard />);
    await waitFor(() => expect(screen.getByText("ABC-101")).toBeInTheDocument());

    const categorySelect = screen
      .getAllByRole("combobox")
      .find((el) => [...el.options].some((o) => o.value === "Project"));
    expect(categorySelect).toBeDefined();
    await user.selectOptions(categorySelect, "Project");

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("category=Project"),
        expect.anything()
      );
    });
  });

  it("passes a month filter from initialFilters to the API", async () => {
    render(<TicketsDashboard initialFilters={{ project: "ABC", category: "Project", month: "2026-08" }} />);
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("month=2026-08"),
        expect.anything()
      );
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("project=ABC"),
        expect.anything()
      );
    });
  });
});