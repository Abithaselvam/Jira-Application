import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ProjectHealthDashboard } from "@/components/dashboard/project-health/ProjectHealthDashboard";

vi.mock("next/link", () => ({
  default: ({ children, href, ...props }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

const fixture = {
  counts: { tickets: 3, originalEstimateSec: 28800, timeSpentSec: 12600, projects: 2 },
  estimateVsActual: [
    { projectKey: "ABC", client: "Alpha", tickets: 2, originalEstimateSec: 21600, timeSpentSec: 7200 },
    { projectKey: "XYZ", client: "Omega", tickets: 1, originalEstimateSec: 7200, timeSpentSec: 5400 },
  ],
  assigneeByClient: [
    { projectKey: "ABC", client: "Alpha", assignee: "u1", displayName: "Jane Doe", avatarUrl: null, timeSpentSec: 7200 },
    { projectKey: "XYZ", client: "Omega", assignee: "u2", displayName: "John Smith", avatarUrl: null, timeSpentSec: 5400 },
  ],
  hoursBrief: [
    { key: "ABC-1", summary: "Sample issue", client: "Alpha", projectKey: "ABC", originalEstimateSec: 14400, timeSpentSec: 7200 },
    { key: "XYZ-1", summary: "Design work", client: "Omega", projectKey: "XYZ", originalEstimateSec: 7200, timeSpentSec: 5400 },
  ],
  months: [{ value: "2026-08", label: "Aug 2026", count: 2 }],
  projects: [
    { value: "ABC", label: "Alpha", count: 2 },
    { value: "XYZ", label: "Omega", count: 1 },
  ],
  filters: { category: "Project", month: "", project: "" },
};

describe("ProjectHealthDashboard", () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = vi.fn(async (url) => {
      const path = String(url);
      if (path.startsWith("/api/project-health")) return jsonResponse(fixture);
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

  it("renders filters, charts and the hours brief table", async () => {
    render(<ProjectHealthDashboard />);
    await waitFor(() => expect(screen.getByText("Hours Brief")).toBeInTheDocument());

    expect(screen.getByLabelText("Month")).toBeInTheDocument();
    expect(screen.getByLabelText("Client / Project")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Aug 2026/ })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Omega/ })).toBeInTheDocument();

    expect(screen.getByText("Original Estimate vs Actual Logged")).toBeInTheDocument();
    expect(screen.getByText("Assignee vs Client Time Spent")).toBeInTheDocument();

    expect(screen.getByText("ABC-1")).toBeInTheDocument();
    expect(screen.getByText("Sample issue")).toBeInTheDocument();
    expect(screen.getByText("Design work")).toBeInTheDocument();
  });

  it("refetches with the month query param when a month is selected", async () => {
    const user = userEvent.setup();
    render(<ProjectHealthDashboard />);
    await waitFor(() => expect(screen.getByText("Hours Brief")).toBeInTheDocument());

    await user.selectOptions(screen.getByLabelText("Month"), "2026-08");

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/api/project-health?month=2026-08"),
        expect.anything()
      );
    });
  });

  it("refetches with the project query param when a client is selected", async () => {
    const user = userEvent.setup();
    render(<ProjectHealthDashboard />);
    await waitFor(() => expect(screen.getByText("Hours Brief")).toBeInTheDocument());

    await user.selectOptions(screen.getByLabelText("Client / Project"), "XYZ");

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/api/project-health?project=XYZ"),
        expect.anything()
      );
    });
  });

  it("shows an empty state when no project tickets exist", async () => {
    fetchMock = vi.fn(async (url) => {
      const path = String(url);
      if (path.startsWith("/api/project-health")) {
        return jsonResponse({
          counts: { tickets: 0, originalEstimateSec: 0, timeSpentSec: 0, projects: 0 },
          estimateVsActual: [],
          assigneeByClient: [],
          hoursBrief: [],
          months: [],
          projects: [],
          filters: { category: "Project", month: "", project: "" },
        });
      }
      if (path.startsWith("/api/sync/status")) {
        return jsonResponse({ configured: { mongo: false, jira: false }, running: false });
      }
      return jsonResponse({ error: "not found" }, 404);
    });
    global.fetch = fetchMock;

    render(<ProjectHealthDashboard />);
    await waitFor(() =>
      expect(screen.getByText("No project tickets in this period")).toBeInTheDocument()
    );
  });
});