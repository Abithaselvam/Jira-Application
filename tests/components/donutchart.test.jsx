import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { DonutChart } from "@/components/charts/DonutChart";

vi.mock("@/components/charts/chartTheme", () => ({
  AXIS_TICK: {},
  GRID_STROKE: "#eaecf0",
  CHART_COLORS: ["#2684FF"],
  tooltipProps: () => ({ cursor: {} }),
}));

vi.mock("recharts", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    ResponsiveContainer: ({ children }) =>
      React.cloneElement(children, { width: 300, height: 300 }),
  };
});

const fmtHours = (h) => `${h}h`;
const data = [
  { name: "Client A", hours: 6 },
  { name: "Client B", hours: 3 },
  { name: "Other", hours: 1 },
];

describe("DonutChart", () => {
  it("renders the centre value and label inside the chart area", () => {
    render(
      <DonutChart
        data={data}
        valueKey="hours"
        valueFormatter={fmtHours}
        centerLabel="Total hours"
        centerValue={10}
      />
    );
    expect(screen.getByText("10h")).toBeInTheDocument();
    expect(screen.getByText("Total hours")).toBeInTheDocument();
  });

  it("renders a legend whose values and percentages reconcile with the total", () => {
    render(
      <DonutChart
        data={data}
        valueKey="hours"
        valueFormatter={fmtHours}
        centerLabel="Total hours"
        centerValue={10}
      />
    );
    expect(screen.getByText("Client A")).toBeInTheDocument();
    expect(screen.getByText("6h")).toBeInTheDocument();
    expect(screen.getByText("60.0%")).toBeInTheDocument();
    expect(screen.getByText("Client B")).toBeInTheDocument();
    expect(screen.getByText("3h")).toBeInTheDocument();
    expect(screen.getByText("30.0%")).toBeInTheDocument();
    expect(screen.getByText("Other")).toBeInTheDocument();
    expect(screen.getByText("1h")).toBeInTheDocument();
    expect(screen.getByText("10.0%")).toBeInTheDocument();
  });
});