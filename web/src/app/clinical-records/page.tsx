import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import DesktopClinicalRecordsPage from "./desktop-page";

type ClinicalNote = {
  id: string;
  practice_id: string;
  patient_id: string;
  subjective: string;
  objective: string;
  assessment: string;
  plan_text: string;
  prescription_summary: string;
  signed: boolean;
  created_at: string;
};

export default async function ClinicalRecordsPage() {
  if (process.env.POCKETDENTAL_DESKTOP_MODE === "1") return <DesktopClinicalRecordsPage />;
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: memberships, error: membershipError } = await supabase
    .from("practice_members")
    .select("practice_id,role")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(100);

  if (membershipError) throw new Error("Clinic access could not be verified.");
  const clinicalMemberships = (memberships ?? []).filter(item =>
    ["owner", "admin", "dentist", "assistant"].includes(item.role)
  );
  if (!clinicalMemberships.length) {
    return <main className="patients-shell">
      <header className="patients-header"><div><Link href="/" className="patients-back">← Back to workspace</Link><p className="patients-eyebrow">CLINIC OPERATIONS</p><h1>Clinical records</h1><p className="patients-subtitle">Clinical notes are available to authorized clinical team members.</p></div></header>
      <section className="patients-card"><h2>Clinical access required</h2><p className="patient-empty">Your current clinic role does not have permission to view clinical notes.</p></section>
    </main>;
  }

  const practiceIds = clinicalMemberships.map(item => item.practice_id);
  const { data: notes, error: notesError } = await supabase
    .from("clinical_notes")
    .select("id,practice_id,patient_id,subjective,objective,assessment,plan_text,prescription_summary,signed,created_at")
    .in("practice_id", practiceIds)
    .order("created_at", { ascending: false })
    .limit(200);

  if (notesError) {
    console.error("[ClinicalRecords] note list failed", { code: notesError.code, message: notesError.message });
    throw new Error("Clinical records could not be loaded safely. Please verify the staging database migrations and access policies.");
  }

  const patientIds = [...new Set((notes ?? []).map(note => note.patient_id))];
  const { data: patients, error: patientsError } = patientIds.length
    ? await supabase.from("patients").select("id,full_name,patient_code").in("id", patientIds)
    : { data: [], error: null };

  if (patientsError) throw new Error("Patient details for clinical records could not be verified.");
  const patientById = new Map((patients ?? []).map(patient => [patient.id, patient] as const));

  return <main className="patients-shell">
    <header className="patients-header">
      <div><Link href="/" className="patients-back">← Back to workspace</Link><p className="patients-eyebrow">CLINIC OPERATIONS</p><h1>Clinical records</h1><p className="patients-subtitle">Append-only clinical notes across your authorized clinics · Latest 200 entries</p></div>
      <Link href="/patients" className="patient-whatsapp-link">Open patients →</Link>
    </header>
    <section className="patients-card">
      <div className="patients-card-head"><div><h2>Clinical notes</h2><p>Patient-linked records · India time</p></div><span className="patients-count">{notes?.length ?? 0} records</span></div>
      {(notes ?? []).length ? <div className="clinical-note-list">
        {(notes as ClinicalNote[]).map(note => {
          const patient = patientById.get(note.patient_id);
          if (!patient) return null;
          return <article className="clinical-note" key={note.id}>
            <div><strong>{patient.full_name}</strong><span>{note.signed ? "Signed" : "Unsigned"}</span></div>
            <p><b>{patient.patient_code || "Patient record"}</b> · {new Date(note.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</p>
            {note.subjective && <p><b>Subjective:</b> {note.subjective}</p>}
            {note.objective && <p><b>Objective:</b> {note.objective}</p>}
            {note.assessment && <p><b>Assessment:</b> {note.assessment}</p>}
            {note.plan_text && <p><b>Plan:</b> {note.plan_text}</p>}
            {note.prescription_summary && <p><b>Prescription:</b> {note.prescription_summary}</p>}
            <Link className="fdi-handoff-link" href={`/patients/${patient.id}`}>Open patient clinical workspace →</Link>
          </article>;
        })}
      </div> : <p className="patient-empty">No clinical notes have been recorded yet. Add a note from an authorized patient's clinical workspace.</p>}
    </section>
    <p className="patients-footnote">Clinical information is restricted to your active clinic memberships. Use synthetic records in staging; verify clinical retention and privacy policies before real-patient use.</p>
  </main>;
}
