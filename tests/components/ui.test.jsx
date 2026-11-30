import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { StatCard } from "@/components/ui/StatCard";
import { StatusBadge } from "@/components/ui/Badge";
import { Pagination } from "@/components/ui/Pagination";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Button } from "@/components/ui/Button";
import { Avatar } from "@/components/ui/Avatar";
import { Skeleton } from "@/components/ui/Skeleton";

describe("StatCard", () => {
  it("renders label and value", () => {
    render(<StatCard label="Tickets" value="1,234" />);
    expect(screen.getByText("Tickets")).toBeInTheDocument();
    expect(screen.getByText("1,234")).toBeInTheDocument();
  });

  it("renders a positive delta badge", () => {
    render(<StatCard label="Tickets" value="10" delta={12} deltaLabel="% vs prev" />);
    expect(screen.getByText("▲ 12 % vs prev")).toBeInTheDocument();
  });

  it("renders a negative delta badge", () => {
    render(<StatCard label="Tickets" value="10" delta={-8} deltaLabel="%" />);
    expect(screen.getByText("▼ 8 %")).toBeInTheDocument();
  });
});

describe("StatusBadge", () => {
  it("renders the status name", () => {
    render(<StatusBadge name="In Progress" category="indeterminate" />);
    expect(screen.getByText("In Progress")).toBeInTheDocument();
  });

  it("applies a category color", () => {
    const { container } = render(<StatusBadge name="Done" category="done" />);
    const badge = container.querySelector("span");
    expect(badge.style.color).toBe("rgb(54, 179, 126)");
  });

  it("handles unknown statuses", () => {
    render(<StatusBadge name="Custom Thing" />);
    expect(screen.getByText("Custom Thing")).toBeInTheDocument();
  });
});

describe("Pagination", () => {
  it("renders page numbers and total", () => {
    const { container } = render(<Pagination page={1} totalPages={3} total={57} pageSize={20} />);
    expect(container.textContent).toContain("of 57");
    expect(container.textContent).toContain("1–20");
    expect(screen.getByRole("button", { name: "1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "3" })).toBeInTheDocument();
  });

  it("calls onPageChange when navigating", () => {
    const onPageChange = vi.fn();
    render(<Pagination page={2} totalPages={3} total={57} pageSize={20} onPageChange={onPageChange} />);
    fireEvent.click(screen.getByText("3"));
    expect(onPageChange).toHaveBeenCalledWith(3);
    fireEvent.click(screen.getByLabelText("Previous page"));
    expect(onPageChange).toHaveBeenCalledWith(1);
  });

  it("disables previous on the first page", () => {
    render(<Pagination page={1} totalPages={3} total={57} pageSize={20} />);
    expect(screen.getByLabelText("Previous page")).toBeDisabled();
  });
});

describe("ProgressBar", () => {
  it("renders with label", () => {
    render(<ProgressBar value={50} showLabel />);
    expect(screen.getByText("50%")).toBeInTheDocument();
  });
});

describe("Button", () => {
  it("renders children and handles clicks", () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Click me</Button>);
    fireEvent.click(screen.getByText("Click me"));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("disables while loading", () => {
    render(<Button loading>Save</Button>);
    expect(screen.getByRole("button")).toBeDisabled();
  });
});

describe("Avatar", () => {
  it("renders initials when no image is provided", () => {
    render(<Avatar name="Jane Doe" />);
    expect(screen.getByText("JD")).toBeInTheDocument();
  });

  it("renders an image when src is provided", () => {
    render(<Avatar name="Jane Doe" src="https://example.com/a.png" />);
    expect(screen.getByRole("img")).toBeInTheDocument();
  });
});

describe("Skeleton", () => {
  it("renders the skeleton element", () => {
    const { container } = render(<Skeleton className="h-10" />);
    expect(container.querySelector(".skeleton")).toBeInTheDocument();
  });
});