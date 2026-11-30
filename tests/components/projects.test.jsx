import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ProjectsDashboard } from "@/components/dashboard/projects/ProjectsDashboard";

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

const fixture = {
  projects: [
    { key: "ABC", name: "Alpha", total: 3, open: 2, done: 1, completionRate: 33.3, timeSpentSec: 3600, avatarUrl: null },
    { key: "XYZ", name: "Omega", total: 0, open: 0, done: 0, completionRate: 0, timeSpentSec: 0, avatarUrl: null },
  ],
  counts: { total: 3, open: 2, done: 1 },
  months: [
    { value: "2026-07", label: "Jul 2026", count: 1 },
    { value: "2026-08", label: "Aug 2026", count: 2 },
  ],
  filters: { category: "Project", month: "" },
};

describe("ProjectsDashboard", () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = vi.fn(async (url) => {
      const path = String(url);
      if (path.startsWith("/api/projects")) return jsonResponse(fixture);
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

  it("renders projects and the month filter populated from the API", async () => {
    render(<ProjectsDashboard />);
    await waitFor(() => expect(screen.getByText("Alpha")).toBeInTheDocument());
    expect(screen.getByLabelText("Month")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Aug 2026/ })).toBeInTheDocument();
  });

  it("refetches with the month query param when a month is selected", async () => {
    const user = userEvent.setup();
    render(<ProjectsDashboard />);
    await waitFor(() => expect(screen.getByText("Alpha")).toBeInTheDocument());

    await user.selectOptions(screen.getByLabelText("Month"), "2026-08");

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/api/projects?month=2026-08"),
        expect.anything()
      );
    });
  });
});