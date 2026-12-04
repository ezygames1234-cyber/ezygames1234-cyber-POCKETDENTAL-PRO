"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const allowedRoles = ["admin", "dentist", "receptionist", "assistant", "accountant"];

export async function updateTeamMember(formData: FormData) {
  const memberId = String(formData.get("member_id") ?? "");
  const role = String(formData.get("role") ?? "");
  const activeValue = String(formData.get("active") ?? "");

  if (!/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(memberId)) throw new Error("Invalid staff membership.");
  if (!allowedRoles.includes(role)) throw new Error("Select a valid staff role.");
  if (!["true", "false"].includes(activeValue)) throw new Error("Select a valid access status.");

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: membership, error: membershipError } = await supabase
    .from("practice_members")
    .select("practice_id, role")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .in("role", ["owner", "admin"])
    .limit(1)
    .maybeSingle();

  if (membershipError || !membership) throw new Error("Only an active clinic owner or administrator can manage staff.");

  const { error } = await supabase.rpc("manage_practice_member", {
    target_member: memberId,
    new_role: role,
    new_active: activeValue === "true"
  });

  if (error) throw new Error(error.message || "Staff access could not be updated.");
  revalidatePath("/team");
  revalidatePath("/");
  redirect("/team?saved=1");
}
