"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function registerPatient(formData: FormData) {
  const fullName = String(formData.get("full_name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").replace(/\D/g, "");
  const dob = String(formData.get("date_of_birth") ?? "").trim();
  const gender = String(formData.get("gender") ?? "").trim();
  const address = String(formData.get("address") ?? "").trim();
  const emergency = String(formData.get("emergency_contact") ?? "").trim();
  const relation = String(formData.get("phone_relation_label") ?? "Self").trim();
  const branchId = String(formData.get("branch_id") ?? "").trim();
  const requestedPracticeId = String(formData.get("practice_id") ?? "").trim();
  const alerts = String(formData.get("medical_alerts") ?? "").split(",").map(x => x.trim()).filter(Boolean).slice(0, 20);
  if (fullName.length < 2 || fullName.length > 120) throw new Error("Enter a valid patient name.");
  if (phone.length < 10 || phone.length > 13) throw new Error("Enter a valid 10 to 13 digit phone number.");
  if (dob && (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || new Date(dob) > new Date())) throw new Error("Enter a valid date of birth.");
  if (!["Male","Female","Other","Prefer not to say"].includes(gender)) throw new Error("Select a gender.");
  if (address.length > 500 || emergency.length > 120 || relation.length > 40) throw new Error("Please shorten the contact details.");

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: member, error: memberError } = await supabase.from("practice_members")
    .select("practice_id, role").eq("user_id", user.id).eq("is_active", true)
    .eq("practice_id", requestedPracticeId).maybeSingle();
  if (memberError || !member || !["owner","admin","dentist","assistant","receptionist"].includes(member.role)) {
    throw new Error("Your account does not have patient-registration access to the selected clinic. Please switch clinics and retry.");
  }
  // Stop an accidental repeat submission for the same patient while allowing
  // families to share a mobile number across different patient names.
  const { data: samePhonePatients, error: duplicateCheckError } = await supabase.from("patients")
    .select("id, full_name").eq("practice_id", member.practice_id).eq("phone", phone)
    .is("archived_at", null).limit(100);
  if (duplicateCheckError) throw new Error("Could not verify whether this patient is already registered. Please retry.");
  const normalizedName = fullName.toLocaleLowerCase().replace(/\s+/g, " ");
  const duplicate = (samePhonePatients ?? []).some(p =>
    p.full_name.toLocaleLowerCase().replace(/\s+/g, " ") === normalizedName
  );
  if (duplicate) redirect(`/patients?practice_id=${encodeURIComponent(member.practice_id)}&duplicate=1`);
  let validBranch: string | null = null;
  if (branchId) {
    const { data: branch, error: branchError } = await supabase.from("branches").select("id")
      .eq("id", branchId).eq("practice_id", member.practice_id).eq("is_active", true).maybeSingle();
    if (branchError) throw new Error("Could not verify the selected clinic branch. Please retry.");
    if (!branch) throw new Error("Choose an active branch in this clinic.");
    validBranch = branch.id;
  }
  const { data: patient, error } = await supabase.from("patients").insert({
    practice_id: member.practice_id, branch_id: validBranch, full_name: fullName, phone,
    date_of_birth: dob || null, gender, address: address || null, emergency_contact: emergency || null,
    phone_relation_label: relation || "Self", medical_alerts: alerts
  }).select("id, patient_code").single();
  if (error || !patient) throw new Error("Patient registration failed. Confirm migration 0004 has been applied.");
  const { error: auditError } = await supabase.from("audit_logs").insert({
    practice_id: member.practice_id, actor_user_id: user.id, action: "patient_registered",
    entity_type: "patient", entity_id: patient.id, details: { patient_code: patient.patient_code }
  });
  if (auditError) {
    console.error("Patient registration audit insert failed", {
      practiceId: member.practice_id,
      patientId: patient.id,
      actorUserId: user.id,
      error: auditError.message,
    });
  }
  revalidatePath("/");
  revalidatePath("/patients");
  redirect(`/patients?practice_id=${encodeURIComponent(member.practice_id)}&created=1`);
}
