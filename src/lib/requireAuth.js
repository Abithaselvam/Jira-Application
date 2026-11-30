import { auth } from "./auth";

// Secure session check for route handlers / server components. Returns the
// session when authenticated, otherwise null.
export async function requireAuth() {
  const session = await auth();
  if (!session?.user) return null;
  return session;
}