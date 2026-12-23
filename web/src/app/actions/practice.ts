"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ACTIVE_PRACTICE_COOKIE } from "@/lib/active-practice";

export async function switchActivePractice(formData: FormData) {
  const practiceId = String(formData.get("practice_id") ?? "").trim();
  const returnTo = String(formData.get("return_to") ?? "/").trim();
  const safeReturnTo = returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : "/";

  if (!practiceId) throw new Error("Select a clinic before continuing.");

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: membership, error } = await supabase
    .from("practice_members")
    .select("practice_id")
    .eq("practice_id", practiceId)
    .eq("user_id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (error || !membership) {
    throw new Error("You do not have active access to that clinic.");
  }

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_PRACTICE_COOKIE, practiceId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
  });

  redirect(safeReturnTo);
}
