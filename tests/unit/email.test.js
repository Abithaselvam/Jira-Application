import { describe, it, expect, afterEach } from "vitest";
import { isAllowedEmail, getAllowedEmailDomains } from "@/lib/email";

describe("email allowlist", () => {
  const original = process.env.ALLOWED_EMAIL_DOMAINS;

  afterEach(() => {
    if (original === undefined) delete process.env.ALLOWED_EMAIL_DOMAINS;
    else process.env.ALLOWED_EMAIL_DOMAINS = original;
  });

  it("defaults to the four elephantintheboardroom domains", () => {
    delete process.env.ALLOWED_EMAIL_DOMAINS;
    expect(getAllowedEmailDomains()).toEqual([
      "elephantintheboardroom.co.in",
      "elephantintheboardroom.ph",
      "elephantintheboardroom.in",
      "elephantintheboardroom.com.au",
    ]);
  });

  it("allows emails ending in the four company domains", () => {
    delete process.env.ALLOWED_EMAIL_DOMAINS;
    expect(isAllowedEmail("krishna@elephantintheboardroom.ph")).toBe(true);
    expect(isAllowedEmail("person@elephantintheboardroom.co.in")).toBe(true);
    expect(isAllowedEmail("person@elephantintheboardroom.in")).toBe(true);
    expect(isAllowedEmail("person@elephantintheboardroom.com.au")).toBe(true);
  });

  it("rejects @gmail.com, lookalikes and subdomains", () => {
    delete process.env.ALLOWED_EMAIL_DOMAINS;
    expect(isAllowedEmail("user@gmail.com")).toBe(false);
    expect(isAllowedEmail("user@elephantintheboardroom.com")).toBe(false);
    expect(isAllowedEmail("user@not-elephantintheboardroom.ph")).toBe(false);
    expect(isAllowedEmail("user@evil.elephantintheboardroom.ph")).toBe(false);
  });

  it("matches the domain case-insensitively", () => {
    delete process.env.ALLOWED_EMAIL_DOMAINS;
    expect(isAllowedEmail("USER@ElephantInTheBoardroom.PH")).toBe(true);
  });

  it("rejects missing or malformed emails", () => {
    expect(isAllowedEmail(null)).toBe(false);
    expect(isAllowedEmail("")).toBe(false);
    expect(isAllowedEmail("   ")).toBe(false);
    expect(isAllowedEmail("no-at-sign")).toBe(false);
    expect(isAllowedEmail("name@")).toBe(false);
  });

  it("honors the ALLOWED_EMAIL_DOMAINS env override", () => {
    process.env.ALLOWED_EMAIL_DOMAINS = "acme.com, acme.org";
    expect(isAllowedEmail("a@acme.com")).toBe(true);
    expect(isAllowedEmail("a@acme.org")).toBe(true);
    expect(isAllowedEmail("a@elephantintheboardroom.ph")).toBe(false);
  });
});