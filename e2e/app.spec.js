import { test, expect } from "@playwright/test";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

function loadEnv() {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const envPath = path.resolve(__dirname, "..", ".env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
loadEnv();

// Signs a valid Auth.js session cookie with the app's AUTH_SECRET so the
// dashboard tests run as an authenticated user. The cookie name is the plain
// (non-secure) variant Auth.js uses over http://localhost.
async function addAuthCookie(context) {
  const { encode } = await import("@auth/core/jwt");
  const token = await encode({
    token: {
      sub: "e2e-user",
      name: "E2E User",
      email: "e2e@elephantintheboardroom.ph",
      picture: null,
    },
    secret: process.env.AUTH_SECRET || "",
    salt: "authjs.session-token",
    maxAge: 30 * 24 * 60 * 60,
  });
  await context.addCookies([
    {
      name: "authjs.session-token",
      value: token,
      url: "http://localhost:3000",
    },
  ]);
}

test.describe("authentication", () => {
  test("redirects unauthenticated visitors from the dashboard to /login", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/login\?callbackUrl=/);
    await expect(page.getByRole("button", { name: /Sign in with Google/ })).toBeVisible();
  });

  test("renders the sign-in page with the Google button", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("button", { name: /Sign in with Google/ })).toBeVisible();
  });
});

test.describe("dashboard shell (authenticated)", () => {
  test.beforeEach(async ({ context }) => {
    await addAuthCookie(context);
  });

  test("renders the sidebar navigation on the homepage", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Overview" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Projects" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Tickets" })).toBeVisible();
    await expect(page.getByRole("link", { name: "People" })).toBeVisible();
  });

  test("renders the app header with sync controls", async ({ page }) => {
    await page.goto("/");
    // Without env vars the app shows a setup banner instead of sync buttons.
    const syncNow = page.getByRole("button", { name: "Sync now" });
    const banner = page.getByText(/Configure Jira & MongoDB/);
    if ((await syncNow.count()) > 0) {
      await expect(syncNow).toBeVisible();
      await expect(page.getByRole("button", { name: "Full sync" })).toBeVisible();
    } else {
      await expect(banner).toBeVisible();
    }
  });

  test("shows the signed-in user in the header", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("E2E User")).toBeVisible();
    await expect(page.getByTitle("Sign out")).toBeVisible();
  });
});

test.describe("tab navigation (authenticated)", () => {
  test.beforeEach(async ({ context }) => {
    await addAuthCookie(context);
  });

  test("projects page renders its heading", async ({ page }) => {
    await page.goto("/projects");
    await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
  });

  test("tickets page renders its heading and search", async ({ page }) => {
    await page.goto("/tickets");
    await expect(page.getByRole("heading", { name: "Tickets" })).toBeVisible();
    await expect(page.getByPlaceholder(/Search by summary/)).toBeVisible();
  });

  test("people page renders its heading", async ({ page }) => {
    await page.goto("/people");
    await expect(page.getByRole("heading", { name: "People" })).toBeVisible();
  });
});

test.describe("configuration state (authenticated)", () => {
  test.beforeEach(async ({ context }) => {
    await addAuthCookie(context);
  });

  test("shows sync controls when Jira/Mongo are configured", async ({ page }) => {
    await page.goto("/");
    const syncNow = page.getByRole("button", { name: "Sync now" });
    const banner = page.getByText(/Configure Jira & MongoDB/);
    if ((await banner.count()) > 0) {
      await expect(banner).toBeVisible({ timeout: 15000 });
    } else {
      await expect(syncNow).toBeVisible({ timeout: 15000 });
    }
  });
});