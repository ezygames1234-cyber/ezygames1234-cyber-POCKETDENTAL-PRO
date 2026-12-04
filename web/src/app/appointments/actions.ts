"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const allowed = ["owner", "admin", "dentist", "receptionist"];

async function getContext() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: member, error } = await supabase.from("practice_members")
    .select("practice_id, role").eq("user_id", user.id).eq("is_active", true).limit(1).maybeSingle();
  if (error || !member) redirect("/setup/clinic");
  if (!allowed.includes(member.role)) throw new Error("Your clinic role cannot manage appointments.");
  return { supabase, user, practiceId: member.practice_id };
}

export async function createAppointment(formData: FormData) {
  const patientId = String(formData.get("patient_id") ?? "");
  const branchId = String(formData.get("branch_id") ?? "");
  const dentistId = String(formData.get("dentist_user_id") ?? "");
  const localStart = String(formData.get("starts_at") ?? "");
  const duration = Number(formData.get("duration") ?? 30);
  const reason = String(formData.get("reason") ?? "").trim();
  const submissionKey = String(formData.get("submission_key") ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(submissionKey)) {
    throw new Error("This booking form has expired. Refresh the page and try again.");
  }
  const { supabase, user, practiceId } = await getContext();
  const { data: previousSubmission, error: lookupError } = await supabase.from("appointments")
    .select("id").eq("practice_id", practiceId).eq("submission_key", submissionKey).maybeSingle();
  if (lookupError) throw new Error("Could not verify this booking submission. Please refresh and retry.");
  if (previousSubmission) {
    revalidatePath("/appointments");
    redirect("/appointments?created=1");
  }
  if (!patientId || !branchId) throw new Error("Select a patient and branch.");
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(localStart)) throw new Error("Choose a valid appointment date and time.");
  if (![15, 20, 30, 45, 60, 90].includes(duration)) throw new Error("Choose a valid appointment duration.");
  if (reason.length > 300) throw new Error("Appointment reason must be 300 characters or fewer.");

  // datetime-local values are interpreted in the clinic's India time zone.
  const start = new Date(localStart + ":00+05:30");
  if (Number.isNaN(start.getTime()) || start.getTime() < Date.now() - 5 * 60 * 1000) {
    throw new Error("Choose a future appointment time.");
  }
  const end = new Date(start.getTime() + duration * 60000);
  const startsAt = start.toISOString();
  const endsAt = end.toISOString();
  const [{ data: patient }, { data: branch }] = await Promise.all([
    supabase.from("patients").select("id, branch_id").eq("id", patientId).eq("practice_id", practiceId).is("archived_at", null).maybeSingle(),
    supabase.from("branches").select("id").eq("id", branchId).eq("practice_id", practiceId).eq("is_active", true).maybeSingle()
  ]);
  if (!patient || !branch) throw new Error("The selected patient or branch is not active in this clinic.");

  let assignedDentist: string | null = null;
  if (dentistId) {
    const { data: dentist } = await supabase.from("practice_members").select("user_id")
      .eq("practice_id", practiceId).eq("user_id", dentistId).eq("role", "dentist").eq("is_active", true).maybeSingle();
    if (!dentist) throw new Error("Choose an active dentist from this clinic.");
    assignedDentist = dentist.user_id;
    const { data: conflicts, error: conflictError } = await supabase.from("appointments")
      .select("id").eq("practice_id", practiceId).eq("dentist_user_id", assignedDentist)
      .not("status", "in", '("cancelled","no_show")')
      .lt("starts_at", endsAt).gt("ends_at", startsAt).limit(1);
    if (conflictError) throw new Error("Could not verify the dentist's schedule. Please retry.");
    if (conflicts?.length) throw new Error("This dentist already has an appointment during that time.");
  }

  const { data: appointment, error } = await supabase.from("appointments").insert({
    practice_id: practiceId, branch_id: branchId, patient_id: patientId,
    dentist_user_id: assignedDentist, starts_at: startsAt, ends_at: endsAt,
    status: "scheduled", reason: reason || null, submission_key: submissionKey
  }).select("id").single();
  if (error?.code === "23505") {
    const { data: savedSubmission } = await supabase.from("appointments").select("id")
      .eq("practice_id", practiceId).eq("submission_key", submissionKey).maybeSingle();
    if (savedSubmission) {
      revalidatePath("/appointments");
      redirect("/appointments?created=1");
    }
  }
  if (error?.code === "23P01") {
    throw new Error("This dentist's schedule was just booked for an overlapping time. Refresh the schedule and choose another time.");
  }
  if (error?.code === "42501") {
    throw new Error("Appointment creation is blocked by database permissions. Apply the latest POCKETDENTAL PRO appointment permissions migration.");
  }
  if (error || !appointment) throw new Error("Appointment could not be saved. Please retry or contact your clinic administrator.");

  await supabase.from("audit_logs").insert({
    practice_id: practiceId, actor_user_id: user.id, action: "appointment_created",
    entity_type: "appointment", entity_id: appointment.id,
    details: { starts_at: startsAt, duration_minutes: duration }
  });
  revalidatePath("/");
  revalidatePath("/appointments");
  redirect("/appointments?created=1");
}

export async function updateAppointmentStatus(formData: FormData) {
  const appointmentId = String(formData.get("appointment_id") ?? "");
  const status = String(formData.get("status") ?? "");
  const statuses = ["scheduled", "arrived", "in_treatment", "completed", "no_show", "cancelled"];
  if (!appointmentId || !statuses.includes(status)) throw new Error("Invalid appointment update.");
  const { supabase, user, practiceId } = await getContext();
  const { error } = await supabase.from("appointments").update({ status })
    .eq("id", appointmentId).eq("practice_id", practiceId);
  if (error?.code === "23P01") {
    throw new Error("This status change would create an overlapping dentist booking. Review the dentist's schedule first.");
  }
  if (error?.code === "42501") {
    throw new Error("Appointment updates are blocked by database permissions. Apply the latest POCKETDENTAL PRO appointment permissions migration.");
  }
  if (error) throw new Error("Appointment status could not be updated.");
  await supabase.from("audit_logs").insert({
    practice_id: practiceId, actor_user_id: user.id, action: "appointment_status_updated",
    entity_type: "appointment", entity_id: appointmentId, details: { status }
  });
  revalidatePath("/");
  revalidatePath("/appointments");
  redirect("/appointments?saved=1");
}
