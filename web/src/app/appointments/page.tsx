import Link from "next/link";
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAppointment, updateAppointmentStatus } from "./actions";
import DesktopAppointmentsPage from "./desktop-page";

const statusLabel: Record<string, string> = {
  scheduled: "Scheduled", arrived: "Arrived", in_treatment: "In treatment",
  completed: "Completed", no_show: "No show", cancelled: "Cancelled"
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata"
  }).format(new Date(value));
}

export default async function AppointmentsPage({ searchParams }: { searchParams: Promise<{created?: string; saved?: string}> }) {
  if (process.env.POCKETDENTAL_DESKTOP_MODE === "1") return <DesktopAppointmentsPage />;
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");
  const { data: member, error: memberError } = await supabase.from("practice_members")
    .select("practice_id, role").eq("user_id", user.id).eq("is_active", true).limit(1).maybeSingle();
  if (memberError || !member) redirect("/setup/clinic");

  const canManage = ["owner", "admin", "dentist", "receptionist"].includes(member.role);
  const [{ data: patients }, { data: branches }, { data: dentists }, appointmentResult, params] = await Promise.all([
    supabase.from("patients").select("id, patient_code, full_name, phone")
      .eq("practice_id", member.practice_id).is("archived_at", null).order("full_name").limit(500),
    supabase.from("branches").select("id, name").eq("practice_id", member.practice_id).eq("is_active", true).order("created_at"),
    supabase.from("practice_members").select("user_id").eq("practice_id", member.practice_id)
      .eq("role", "dentist").eq("is_active", true),
    supabase.from("appointments")
      .select("id, starts_at, ends_at, status, reason, dentist_user_id, patients!appointments_patient_same_practice_fk(full_name, phone), branches!appointments_branch_same_practice_fk(name)")
      .eq("practice_id", member.practice_id).gte("starts_at", new Date(Date.now() - 7 * 86400000).toISOString())
      .order("starts_at", { ascending: true }).limit(100),
    searchParams
  ]);

  const appointments = appointmentResult.data ?? [];
  const submissionKey = randomUUID();

  return <main className="appointments-shell">
    <header className="appointments-header">
      <div><Link href="/" className="patients-back">← Back to workspace</Link><p className="patients-eyebrow">CLINIC WORKSPACE</p><h1>Appointments</h1><p className="patients-subtitle">Schedule visits and track each patient's appointment status.</p></div>
      <span className="patients-count">{appointments?.length ?? 0} upcoming / recent</span>
    </header>
    {params.created && <div className="patients-success" role="status">Appointment scheduled successfully.</div>}
    {params.saved && <div className="patients-success" role="status">Appointment status updated.</div>}
    {appointmentResult.error && <div className="patients-error" role="alert">The appointment schedule could not be loaded. Refresh the page; if the problem continues, contact your clinic administrator.</div>}

    {canManage && <section className="patients-card">
      <div className="patients-card-head"><div><h2>Book an appointment</h2><p>Only patients and staff belonging to this clinic can be selected.</p></div></div>
      <form action={createAppointment} className="appointment-form">
        <input type="hidden" name="submission_key" value={submissionKey}/>
        <div><label htmlFor="a-patient">Patient *</label><select id="a-patient" name="patient_id" required defaultValue=""><option value="" disabled>Select patient</option>{(patients ?? []).map(p => <option key={p.id} value={p.id}>{p.full_name} · {p.patient_code ?? p.phone ?? "Patient"}</option>)}</select></div>
        <div><label htmlFor="a-branch">Branch *</label><select id="a-branch" name="branch_id" required defaultValue=""><option value="" disabled>Select branch</option>{(branches ?? []).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
        <div><label htmlFor="a-dentist">Dentist</label><select id="a-dentist" name="dentist_user_id" defaultValue=""><option value="">Not assigned</option>{(dentists ?? []).map(d => <option key={d.user_id} value={d.user_id}>Dentist · {d.user_id.slice(0, 8)}</option>)}</select></div>
        <div><label htmlFor="a-start">Date and time (India) *</label><input id="a-start" name="starts_at" type="datetime-local" required/></div>
        <div><label htmlFor="a-duration">Duration</label><select id="a-duration" name="duration" defaultValue="30"><option value="15">15 minutes</option><option value="20">20 minutes</option><option value="30">30 minutes</option><option value="45">45 minutes</option><option value="60">1 hour</option><option value="90">1 hour 30 minutes</option></select></div>
        <div><label htmlFor="a-reason">Visit reason</label><input id="a-reason" name="reason" maxLength={300} placeholder="e.g. Consultation, cleaning, follow-up"/></div>
        <button className="patient-submit" type="submit" disabled={!patients?.length || !branches?.length}>Schedule appointment</button>
      </form>
      {!patients?.length && <p className="appointment-hint">Register a patient before booking an appointment.</p>}
      {!branches?.length && <p className="appointment-hint">Add an active branch in Clinic settings before booking.</p>}
    </section>}

    <section className="patients-card">
      <div className="patients-card-head"><div><h2>Appointment schedule</h2><p>Appointments from the last 7 days onward, ordered by start time.</p></div></div>
      <div className="patient-table-wrap"><table className="patient-table appointment-table"><thead><tr><th>Date & time</th><th>Patient</th><th>Branch</th><th>Dentist</th><th>Status</th>{canManage && <th>Update</th>}</tr></thead><tbody>
        {(appointments ?? []).map(a => {
          const patient = Array.isArray(a.patients) ? a.patients[0] : a.patients;
          const branch = Array.isArray(a.branches) ? a.branches[0] : a.branches;
          return <tr key={a.id}>
            <td>{formatDate(a.starts_at)}<small>{Math.round((new Date(a.ends_at).getTime() - new Date(a.starts_at).getTime()) / 60000)} min</small><small>Ref: {a.id.slice(0, 8).toUpperCase()}</small></td>
            <td><strong>{patient?.full_name ?? "Patient record"}</strong><small>{a.reason || "Visit"}</small></td>
            <td>{branch?.name ?? "—"}</td>
            <td>{a.dentist_user_id ? a.dentist_user_id.slice(0, 8) : "Unassigned"}</td>
            <td><span className="appointment-status">{statusLabel[a.status] ?? a.status}</span></td>
            {canManage && <td><form action={updateAppointmentStatus} className="appointment-status-form"><input type="hidden" name="appointment_id" value={a.id}/><select name="status" defaultValue={a.status} aria-label="Appointment status">{Object.entries(statusLabel).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select><button type="submit">Save</button></form></td>}
          </tr>;
        })}
        {!appointments?.length && <tr><td colSpan={canManage ? 6 : 5} className="patient-empty">No appointments found for this period.</td></tr>}
      </tbody></table></div>
    </section>
    <p className="patients-footnote">Dentist overlap is checked in the booking form and enforced again by a database constraint, including simultaneous booking attempts. Back-to-back appointments are allowed.</p>
  </main>;
}
