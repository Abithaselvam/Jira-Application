import { AppShell } from "@/components/dashboard/AppShell";
import { auth } from "@/lib/auth";

export default async function DashboardLayout({ children }) {
  const session = await auth();
  return <AppShell user={session?.user ?? null}>{children}</AppShell>;
}