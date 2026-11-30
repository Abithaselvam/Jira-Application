import React from "react";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { MultiSelect } from "@/components/ui/MultiSelect";

vi.mock("next/image", () => ({
  default: () => React.createElement("span", { "data-testid": "mock-image" }),
}));

const OPTIONS = [
  { value: "Project", label: "Project", count: 5 },
  { value: "Service / Support", label: "Service / Support", count: 3 },
  { value: "Research / Analysis / Estimation", label: "Research / Analysis / Estimation", count: 2 },
];

describe("MultiSelect", () => {
  it("shows the placeholder when nothing is selected", () => {
    render(<MultiSelect label="Category" options={OPTIONS} value={[]} onChange={() => {}} placeholder="All categories" />);
    expect(screen.getByText("All categories")).toBeInTheDocument();
  });

  it("renders selected values as chips", () => {
    render(<MultiSelect label="Category" options={OPTIONS} value={["Project"]} onChange={() => {}} />);
    expect(screen.getByText("Project")).toBeInTheDocument();
  });

  it("toggles an option on and off when clicked", () => {
    const onChange = vi.fn();
    function Harness() {
      const [value, setValue] = React.useState([]);
      return (
        <MultiSelect
          label="Category"
          options={OPTIONS}
          value={value}
          onChange={(v) => {
            onChange(v);
            setValue(v);
          }}
        />
      );
    }
    render(<Harness />);

    fireEvent.click(screen.getByRole("button", { name: /All/i }));
    const list = screen.getByTestId("multiselect-list");
    fireEvent.click(within(list).getByText("Service / Support"));
    expect(onChange).toHaveBeenLastCalledWith(["Service / Support"]);

    fireEvent.click(within(list).getByText("Service / Support"));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it("shows option counts in the dropdown", () => {
    render(<MultiSelect label="Category" options={OPTIONS} value={[]} onChange={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /All/i }));
    expect(screen.getByText("5")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
  });
});
