"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const conditions = ["HEALTHY","CARIES","RCT","CROWN","FILLING","EXTRACTED","IMPLANT","WATCH"];
const validFdi = (dentition: string, code: string) =>
  dentition === "ADULT" ? /^(1[1-8]|2[1-8]|3[1-8]|4[1-8])$/.test(code)
    : dentition === "PRIMARY" && /^(5[1-5]|6[1-5]|7[1-5]|8[1-5])$/.test(code);

async function clinicContext(patientId: string, allowed: string[]) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: member, error: memberError } = await supabase.from("practice_members")
    .select("practice_id, role").eq("user_id", user.id).eq("is_active", true).limit(1).maybeSingle();
  if (memberError || !member || !allowed.includes(member.role)) throw new Error("Your clinic role cannot perform this clinical action.");
  const { data: patient, error } = await supabase.from("patients").select("id")
    .eq("id", patientId).eq("practice_id", member.practice_id).is("archived_at", null).maybeSingle();
  if (error || !patient) throw new Error("Patient not found in this clinic.");
  return { supabase, user, practiceId: member.practice_id };
}

export async function saveToothState(formData: FormData) {
  let stage = "read_form";
  try {
    const patientId = String(formData.get("patient_id") ?? "");
    const dentition = String(formData.get("dentition_type") ?? "");
    const code = String(formData.get("fdi_code") ?? "");
    const condition = String(formData.get("condition_code") ?? "");
    const notes = String(formData.get("surface_notes") ?? "").trim();
    if (!validFdi(dentition, code) || !conditions.includes(condition) || notes.length > 1000) {
      throw new Error("Invalid tooth chart details.");
    }

    stage = "check_clinic_access";
    const { supabase, user, practiceId } = await clinicContext(patientId, ["owner","admin","dentist"]);

    stage = "save_tooth_state";
    const { error } = await supabase.from("tooth_states").upsert({
      practice_id: practiceId, patient_id: patientId, dentition_type: dentition,
      fdi_code: code, condition_code: condition, surface_notes: notes, updated_by: user.id,
      updated_at: new Date().toISOString()
    }, { onConflict: "patient_id,dentition_type,fdi_code" });
    if (error) {
      console.error("[DentalChart] tooth_states upsert failed", {
        code: error.code, message: error.message, details: error.details, hint: error.hint
      });
      throw new Error("Could not save tooth chart. " + error.message);
    }

    stage = "write_audit_log";
    const { error: auditError } = await supabase.from("audit_logs").insert({
      practice_id: practiceId, actor_user_id: user.id, action: "tooth_chart_updated",
      entity_type: "patient", entity_id: patientId, details: { fdi_code: code, condition }
    });
    if (auditError) {
      console.error("[DentalChart] audit log insert failed", {
        code: auditError.code, message: auditError.message, details: auditError.details, hint: auditError.hint
      });
    }

    stage = "revalidate";
    revalidatePath("/patients/" + patientId);
  } catch (error) {
    console.error("[DentalChart] saveToothState failed at stage " + stage, {
      message: error instanceof Error ? error.message : String(error)
    });
    throw error;
  }
  redirect("/patients/" + String(formData.get("patient_id")) + "?tooth=1");
}

export async function addClinicalNote(formData: FormData) {
  const patientId = String(formData.get("patient_id") ?? "");
  const fields = ["subjective","objective","assessment","plan_text","prescription_summary"] as const;
  const values = Object.fromEntries(fields.map(k => [k, String(formData.get(k) ?? "").trim()]));
  if (!fields.some(k => values[k]) || fields.some(k => values[k].length > 5000)) throw new Error("Enter clinical note details (maximum 5,000 characters per field).");
  const { supabase, user, practiceId } = await clinicContext(patientId, ["owner","admin","dentist","assistant"]);
  const { error } = await supabase.from("clinical_notes").insert({
    practice_id: practiceId, patient_id: patientId, author_user_id: user.id, ...values, signed: false
  });
  if (error) throw new Error("Could not save clinical note. " + error.message);
  await supabase.from("audit_logs").insert({
    practice_id: practiceId, actor_user_id: user.id, action: "clinical_note_added",
    entity_type: "patient", entity_id: patientId, details: { signed: false }
  });
  revalidatePath("/patients/" + patientId);
  redirect("/patients/" + patientId + "?note=1");
}
