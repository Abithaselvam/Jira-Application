import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";

const PUBLIC_PATHS = ["/login"];
const AUTH_API_PREFIX = "/api/auth";

// Next.js 16 renamed middleware to Proxy. The `auth()` wrapper augments the
// request with `req.auth` and is the Auth.js v5 pattern for optimistic checks.
export default auth((req) => {
  const { pathname, searchParams } = req.nextUrl;
  const isAuthed = Boolean(req.auth?.user);

  const isPublic =
    PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ||
    pathname.startsWith(AUTH_API_PREFIX);

  // API routes: fail with JSON instead of a redirect so client hooks degrade
  // cleanly. /api/auth/* is always allowed.
  if (pathname.startsWith("/api/") && pathname !== AUTH_API_PREFIX && !pathname.startsWith(`${AUTH_API_PREFIX}/`) && !isAuthed) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (isPublic) {
    // Authenticated users visiting /login go back to the dashboard (or the
    // callbackUrl they were originally heading to).
    if (isAuthed && pathname.startsWith("/login")) {
      const callbackUrl = searchParams.get("callbackUrl") || "/";
      return NextResponse.redirect(new URL(callbackUrl.startsWith("/") ? callbackUrl : "/", req.nextUrl));
    }
    return NextResponse.next();
  }

  // Everything else requires an authenticated session.
  if (!isAuthed) {
    const loginUrl = new URL("/login", req.nextUrl);
    loginUrl.searchParams.set("callbackUrl", pathname + req.nextUrl.search);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};