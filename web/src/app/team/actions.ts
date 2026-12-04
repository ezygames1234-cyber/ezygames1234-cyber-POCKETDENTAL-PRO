"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

const allowedRoles = ["admin", "dentist", "receptionist", "assistant", "accountant"];

export async function inviteTeamMember(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const role = String(formData.get("role") ?? "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid staff email address.");
  if (!allowedRoles.includes(role)) throw new Error("Select a valid staff role.");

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
  if (membershipError || !membership) throw new Error("Only an active clinic owner or administrator can invite staff.");
  if (role === "admin" && membership.role !== "owner") throw new Error("Only the clinic owner can invite administrators.");

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error("Staff invitations need the server-side SUPABASE_SERVICE_ROLE_KEY configuration. No invitation was sent.");

  const admin = createSupabaseClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  const { data: invitation, error: insertError } = await supabase
    .from("practice_invitations")
    .insert({ practice_id: membership.practice_id, email, role, invited_by: user.id })
    .select("id")
    .single();
  if (insertError || !invitation) {
    if (insertError?.code === "23505") throw new Error("A pending invitation already exists for this email address.");
    throw new Error(insertError?.message || "Could not create the staff invitation.");
  }

  const origin = process.env.NEXT_PUBLIC_SITE_URL;
  if (!origin) {
    await admin.from("practice_invitations").delete().eq("id", invitation.id);
    throw new Error("Set NEXT_PUBLIC_SITE_URL to the deployed clinic workspace URL before sending invitations.");
  }

  const { error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo: new URL("/auth/callback?next=/team", origin).toString(),
    data: { practice_invitation_id: invitation.id }
  });
  if (inviteError) {
    await admin.from("practice_invitations").delete().eq("id", invitation.id);
    throw new Error(inviteError.message || "Supabase could not send the invitation email.");
  }

  revalidatePath("/team");
  redirect("/team?invited=1");
}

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
