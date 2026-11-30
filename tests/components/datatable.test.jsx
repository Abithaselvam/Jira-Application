import React from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect } from "vitest";
import { DataTable } from "@/components/ui/DataTable";

const rows = Array.from({ length: 25 }, (_, i) => ({
  key: `K-${String(i + 1).padStart(2, "0")}`,
  assignee: `Person ${i + 1}`,
  hours: (i + 1) * 1.5,
}));

const columns = [
  { key: "key", label: "Key", sortable: true },
  { key: "assignee", label: "Assignee", sortable: true },
  {
    key: "hours",
    label: "Hours",
    sortable: true,
    align: "right",
    render: (r) => <span>{r.hours}</span>,
  },
];

describe("DataTable", () => {
  it("paginates the data", async () => {
    const user = userEvent.setup();
    render(<DataTable data={rows} columns={columns} pageSize={10} getRowKey={(r) => r.key} />);

    // Page 1 shows the first pageSize rows
    expect(screen.getByText("K-01")).toBeInTheDocument();
    expect(screen.getByText("K-10")).toBeInTheDocument();
    expect(screen.queryByText("K-11")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(screen.getByText("K-11")).toBeInTheDocument();
    expect(screen.queryByText("K-01")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(screen.getByText("K-21")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Previous page" }));
    expect(screen.getByText("K-11")).toBeInTheDocument();
  });

  it("sorts by a column when its header is clicked", async () => {
    const user = userEvent.setup();
    render(<DataTable data={rows} columns={columns} pageSize={10} getRowKey={(r) => r.key} />);

    const hoursHeader = screen.getByRole("button", { name: /Hours/ });
    await user.click(hoursHeader); // first click: descending (new sort key)
    // Descending by hours: Person 25 (37.5h) first
    const firstRow = screen.getByText("K-25").closest("tr");
    expect(within(firstRow).getByText("Person 25")).toBeInTheDocument();

    await user.click(hoursHeader); // toggle to ascending
    const firstRowAsc = screen.getByText("K-01").closest("tr");
    expect(within(firstRowAsc).getByText("Person 1")).toBeInTheDocument();
  });

  it("renders an empty state when there is no data", () => {
    render(
      <DataTable
        data={[]}
        columns={columns}
        emptyTitle="No rows here"
        emptyDescription="Nothing to show"
        getRowKey={(r) => r.key}
      />
    );
    expect(screen.getByText("No rows here")).toBeInTheDocument();
    expect(screen.getByText("Nothing to show")).toBeInTheDocument();
  });
});
