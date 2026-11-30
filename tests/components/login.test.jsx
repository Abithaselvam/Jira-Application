import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { SignInCard } from "@/components/auth/SignInCard";

vi.mock("@/app/actions/auth", () => ({
  googleSignIn: vi.fn(),
}));

describe("SignInCard", () => {
  it("renders the Google sign-in button", () => {
    render(<SignInCard />);
    expect(screen.getByRole("button", { name: /Sign in with Google/ })).toBeInTheDocument();
  });

  it("shows an access-denied message for unauthorized emails", () => {
    render(<SignInCard error="AccessDenied" />);
    expect(screen.getByText(/not authorized/i)).toBeInTheDocument();
    expect(screen.getByText(/elephantintheboardroom domains/i)).toBeInTheDocument();
  });

  it("does not show an error banner on a clean sign-in page", () => {
    render(<SignInCard />);
    expect(screen.queryByText(/not authorized/i)).not.toBeInTheDocument();
  });
});