"use server";

import { signIn, signOut } from "@/lib/auth";

export async function googleSignIn(formData) {
  const callbackUrl = String(formData?.get("callbackUrl") || "/");
  await signIn("google", { redirectTo: callbackUrl.startsWith("/") ? callbackUrl : "/" });
}

export async function signOutAction() {
  await signOut({ redirectTo: "/login" });
}