import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Dashboard from "./dashboard-client";
import type { ClinicActivityItem } from "@/lib/activity";

function indiaDayBounds() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const day = `${value("year")}-${value("month")}-${value("day")}`;
  const start = new Date(`${day}T00:00:00+05:30`);
  return { start: start.toISOString(), end: new Date(start.getTime() + 86400000).toISOString() };
}

export default async function Home() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: memberships, error: membershipError } = await supabase
    .from("practice_members")
    .select("practice_id, role")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(1);

  if (membershipError) throw new Error("Could not verify clinic access.");
  if (!memberships?.length) redirect("/license-status");
  const membership = memberships[0];
  const practiceId = membership.practice_id;
  const bounds = indiaDayBounds();

  const [practiceResult, branchResult, patientsResult, appointmentsCountResult, membersResult, appointmentsResult, activityResult, memberRolesResult] = await Promise.all([
    supabase.from("practices").select("name").eq("id", practiceId).maybeSingle(),
    supabase.from("branches").select("name").eq("practice_id", practiceId).eq("is_active", true).order("created_at").limit(1).maybeSingle(),
    supabase.from("patients").select("id", { count: "exact", head: true }).eq("practice_id", practiceId).is("archived_at", null),
    supabase.from("appointments").select("id", { count: "exact", head: true }).eq("practice_id", practiceId).gte("starts_at", bounds.start).lt("starts_at", bounds.end),
    supabase.from("practice_members").select("id", { count: "exact", head: true }).eq("practice_id", practiceId).eq("is_active", true),
    supabase.from("appointments").select("id, starts_at, status, reason, patients!appointments_patient_same_practice_fk(full_name)").eq("practice_id", practiceId).gte("starts_at", bounds.start).lt("starts_at", bounds.end).order("starts_at", { ascending: true }).limit(6),
    (supabase as any).from("clinic_activity").select("id, action, entity_type, entity_id, actor_user_id, created_at").eq("practice_id", practiceId).order("created_at", { ascending: false }).limit(5),
    supabase.from("practice_members").select("user_id, role").eq("practice_id", practiceId).eq("is_active", true),
  ]);

  const roleByUser = new Map<string, string>((memberRolesResult.data ?? []).map((row) => [row.user_id, row.role] as [string, string]));
  const activity: ClinicActivityItem[] = (activityResult.data ?? []).map((row: any) => ({
    id: row.id,
    action: row.action,
    entity_type: row.entity_type,
    entity_id: row.entity_id,
    actor_user_id: row.actor_user_id,
    created_at: row.created_at,
    actor_role: row.actor_user_id ? roleByUser.get(row.actor_user_id) ?? "staff" : "staff",
  }));

  const appointments = (appointmentsResult.data ?? []).map((row) => {
    const patient = Array.isArray(row.patients) ? row.patients[0] : row.patients;
    return {
      id: row.id,
      startsAt: row.starts_at,
      status: row.status,
      reason: row.reason,
      patientName: patient?.full_name ?? "Patient record",
    };
  });

  return (
    <Dashboard
      userEmail={user.email ?? ""}
      role={membership.role}
      clinicName={practiceResult.data?.name ?? "Clinic workspace"}
      branchName={branchResult.data?.name ?? "No active branch"}
      patientCount={patientsResult.count ?? 0}
      appointmentCount={appointmentsCountResult.count ?? 0}
      teamCount={membersResult.count ?? 0}
      appointments={appointments}
      activity={activity}
    />
  );
}
