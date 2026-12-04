"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

async function getManagerContext() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: membership, error } = await supabase
    .from("practice_members")
    .select("practice_id, role")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .in("role", ["owner", "admin"])
    .limit(1)
    .maybeSingle();

  if (error || !membership) throw new Error("Only an active clinic owner or administrator can change clinic settings.");
  return { supabase, user, practiceId: membership.practice_id };
}

export async function updateClinicName(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  if (name.length < 2 || name.length > 120) throw new Error("Clinic name must be between 2 and 120 characters.");

  const { supabase, user, practiceId } = await getManagerContext();
  const { error } = await supabase.from("practices").update({ name }).eq("id", practiceId);
  if (error) throw new Error("Could not update clinic name. Please check the database migration and try again.");

  await supabase.from("audit_logs").insert({
    practice_id: practiceId,
    actor_user_id: user.id,
    action: "clinic_profile_updated",
    entity_type: "practice",
    details: { changed_fields: ["name"] }
  });

  revalidatePath("/");
  revalidatePath("/settings");
  redirect("/settings?saved=clinic");
}

export async function addBranch(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const address = String(formData.get("address") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  if (name.length < 2 || name.length > 100) throw new Error("Branch name must be between 2 and 100 characters.");
  if (address.length > 250 || phone.length > 30) throw new Error("Please shorten the branch address or phone number.");

  const { supabase, user, practiceId } = await getManagerContext();
  const { data, error } = await supabase.from("branches").insert({
    practice_id: practiceId,
    name,
    address: address || null,
    phone: phone || null
  }).select("id").single();

  if (error || !data) throw new Error("Could not add branch. Please check the clinic settings migration and try again.");

  await supabase.from("audit_logs").insert({
    practice_id: practiceId,
    actor_user_id: user.id,
    action: "branch_created",
    entity_type: "branch",
    entity_id: data.id,
    details: { branch_name: name }
  });

  revalidatePath("/");
  revalidatePath("/settings");
  redirect("/settings?saved=branch");
}
