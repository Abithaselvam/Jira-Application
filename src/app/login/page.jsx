import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { SignInCard } from "@/components/auth/SignInCard";

export const metadata = { title: "Sign in · Jira Analytics" };

export default async function LoginPage({ searchParams }) {
  const session = await auth();
  if (session?.user) redirect("/");

  const params = await searchParams;
  return <SignInCard error={params?.error} callbackUrl={params?.callbackUrl || "/"} />;
}