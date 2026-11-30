import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { VerticalBars } from "@/components/charts/VerticalBars";

vi.mock("@/components/charts/chartTheme", () => ({
  AXIS_TICK: {},
  GRID_STROKE: "#eaecf0",
  CHART_COLORS: ["#2684FF"],
  tooltipProps: () => ({}),
}));

vi.mock("recharts", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    ResponsiveContainer: ({ children }) =>
      React.cloneElement(children, { width: 500, height: 320 }),
  };
});

const fmtHours = (h) => `${h}h`;
const data = [
  { name: "Amelia Stone", hours: 12 },
  { name: "Brian Carter", hours: 8 },
];

describe("VerticalBars", () => {
  it("renders horizontal bars with formatted, truncated labels without crashing", () => {
    const { container } = render(
      <VerticalBars
        data={data}
        dataKey="hours"
        nameKey="name"
        horizontal
        height={320}
        colors={data.map(() => "#F9A8D4")}
        valueFormatter={fmtHours}
        valueTickFormatter={fmtHours}
        labelFormatter={(name) => (name.length > 5 ? `${name.slice(0, 5)}…` : name)}
        categoryWidth={100}
        unit="Hours"
        dataLabelFormatter={fmtHours}
      />
    );

    // The chart must render (previously this threw "Objects are not valid as a React child").
    expect(container.querySelector("svg")).toBeTruthy();
    // Category labels are formatted via labelFormatter.
    expect(screen.getAllByText(/Amel/).length).toBeGreaterThan(0);
    // Numeric ticks are formatted with the "h" suffix via valueTickFormatter.
    expect(screen.getAllByText(/h$/).length).toBeGreaterThan(0);
  });

  it("renders without a tick-formatter (defaults) for plain bar charts", () => {
    const { container } = render(
      <VerticalBars
        data={[{ name: "A", count: 3 }, { name: "B", count: 5 }]}
        dataKey="count"
        nameKey="name"
        height={240}
      />
    );
    expect(container.querySelector("svg")).toBeTruthy();
    expect(screen.getAllByText(/^\d+$/).length).toBeGreaterThan(0);
  });

  it("invokes onBarClick with the clicked bar's data entry", () => {
    const onBarClick = vi.fn();
    const { container } = render(
      <VerticalBars
        data={data}
        dataKey="hours"
        nameKey="name"
        horizontal
        height={320}
        onBarClick={onBarClick}
      />
    );

    const bars = container.querySelectorAll(".recharts-bar-rectangle");
    expect(bars.length).toBe(data.length);

    fireEvent.click(bars[1]);
    expect(onBarClick).toHaveBeenCalledTimes(1);
    expect(onBarClick.mock.calls[0][0]).toMatchObject({
      name: "Brian Carter",
      hours: 8,
    });
    expect(onBarClick.mock.calls[0][1]).toBe(1);
  });

  it("does not attach a click handler when onBarClick is omitted", () => {
    const { container } = render(
      <VerticalBars data={data} dataKey="hours" nameKey="name" horizontal height={320} />
    );
    const bars = container.querySelectorAll(".recharts-bar-rectangle");
    expect(bars.length).toBeGreaterThan(0);
    expect(() => fireEvent.click(bars[0])).not.toThrow();
  });
});