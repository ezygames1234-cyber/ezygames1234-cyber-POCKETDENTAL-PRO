import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { registerPatient } from "./actions";
import DesktopPatientsPage from "./desktop-page";

export default async function PatientsPage({ searchParams }: { searchParams: Promise<{created?: string; duplicate?: string; practice_id?: string}> }) {
  if (process.env.POCKETDENTAL_DESKTOP_MODE === "1") return <DesktopPatientsPage />;
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");
  const params = await searchParams;
  const { data: memberships, error: membershipsError } = await supabase.from("practice_members")
    .select("practice_id, role").eq("user_id", user.id).eq("is_active", true).order("created_at");
  if (membershipsError) throw new Error("Could not verify your clinic access. Please retry.");
  if (!memberships?.length) redirect("/setup/clinic");
  const { data: practices, error: practicesError } = await supabase.from("practices")
    .select("id, name").in("id", memberships.map(m => m.practice_id)).order("name");
  if (practicesError || !practices?.length) throw new Error("Could not load your clinic list. Please retry.");
  const selectedPracticeId = memberships.some(m => m.practice_id === params.practice_id)
    ? params.practice_id! : memberships[0].practice_id;
  const member = memberships.find(m => m.practice_id === selectedPracticeId)!;
  const selectedPractice = practices.find(practice => practice.id === selectedPracticeId);
  if (!selectedPractice) throw new Error("The selected clinic is unavailable.");
  const [patientsResult, branchesResult] = await Promise.all([
    supabase.from("patients").select("id, patient_code, full_name, phone, date_of_birth, medical_alerts, created_at")
      .eq("practice_id", selectedPracticeId).is("archived_at", null).order("created_at", {ascending:false}).limit(100),
    supabase.from("branches").select("id, name").eq("practice_id", selectedPracticeId).eq("is_active", true).order("created_at"),
  ]);
  if (patientsResult.error) throw new Error("Could not load patients for this clinic. Please retry.");
  if (branchesResult.error) throw new Error("Could not load clinic branches. Please retry.");
  const patients = patientsResult.data;
  const branches = branchesResult.data;
  const canRegister = ["owner","admin","dentist","assistant","receptionist"].includes(member.role);
  return <main className="patients-shell">
    <header className="patients-header"><div><Link href="/" className="patients-back">← Back to workspace</Link><p className="patients-eyebrow">CLINIC WORKSPACE</p><h1>Patients</h1><p className="patients-subtitle">Patient registration and clinic records.</p><p className="patients-subtitle">Active clinic: <strong>{selectedPractice.name}</strong></p></div><div><Link href="/treatment-plans" className="patients-back">Open Treatment Plans →</Link><span className="patients-count">{patients?.length ?? 0} recent records</span></div></header>
    {memberships.length > 1 && <section className="patients-card"><form method="get" className="patient-form"><div><label htmlFor="patient-practice">Switch clinic</label><select id="patient-practice" name="practice_id" defaultValue={selectedPracticeId}>{practices.filter(practice => memberships.some(m => m.practice_id === practice.id)).map(practice => <option key={practice.id} value={practice.id}>{practice.name}</option>)}</select></div><button className="patient-submit" type="submit">Open selected clinic</button></form></section>}
    {params.created && <div className="patients-success" role="status">Patient registered successfully.</div>}{params.duplicate && <div className="patients-warning" role="status">This patient name and mobile number are already registered. Open the existing record instead of creating another entry.</div>}
    {canRegister && <section className="patients-card"><div className="patients-card-head"><div><h2>Register a patient</h2><p>Create a patient record in this clinic.</p></div></div>
      <form action={registerPatient} className="patient-form">
        <input type="hidden" name="practice_id" value={selectedPracticeId}/>
        <div><label htmlFor="p-name">Full name *</label><input id="p-name" name="full_name" placeholder="Patient full name" maxLength={120} required/></div>
        <div><label htmlFor="p-phone">Mobile number *</label><input id="p-phone" name="phone" type="tel" inputMode="numeric" placeholder="10-digit mobile number" maxLength={13} required/></div>
        <div><label htmlFor="p-dob">Date of birth</label><input id="p-dob" name="date_of_birth" type="date"/></div>
        <div><label htmlFor="p-gender">Gender *</label><select id="p-gender" name="gender" defaultValue="" required><option value="" disabled>Select gender</option><option>Female</option><option>Male</option><option>Other</option><option>Prefer not to say</option></select></div>
        <div><label htmlFor="p-branch">Branch</label><select id="p-branch" name="branch_id" defaultValue=""><option value="">No branch selected</option>{(branches ?? []).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
        <div><label htmlFor="p-relation">Phone belongs to</label><select id="p-relation" name="phone_relation_label" defaultValue="Self"><option>Self</option><option>Parent</option><option>Spouse</option><option>Child</option><option>Guardian</option><option>Other</option></select></div>
        <div className="patient-wide"><label htmlFor="p-address">Address</label><input id="p-address" name="address" placeholder="House, street, area, city" maxLength={500}/></div>
        <div><label htmlFor="p-emergency">Emergency contact</label><input id="p-emergency" name="emergency_contact" placeholder="Name and phone" maxLength={120}/></div>
        <div><label htmlFor="p-alerts">Medical alerts</label><input id="p-alerts" name="medical_alerts" placeholder="Allergy, diabetes, BP (comma separated)"/></div>
        <button className="patient-submit" type="submit">Register patient</button>
      </form>
    </section>}
    <section className="patients-card"><div className="patients-card-head"><div><h2>Recent patients</h2><p>Latest 100 patient records in this clinic.</p></div></div>
      <div className="patient-table-wrap"><table className="patient-table"><thead><tr><th>Patient</th><th>Mobile</th><th>Date of birth</th><th>Medical alerts</th></tr></thead><tbody>
        {(patients ?? []).map(p => <tr key={p.id}><td><Link href={`/patients/${p.id}`} className="patient-record-link"><strong>{p.full_name}</strong><small>{p.patient_code || "Code pending"} · Open patient record →</small></Link></td><td>{p.phone || "—"}</td><td>{p.date_of_birth ? new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeZone:"Asia/Kolkata"}).format(new Date(p.date_of_birth + "T00:00:00+05:30")) : "—"}</td><td>{p.medical_alerts?.length ? <span className="patient-alert">{p.medical_alerts.join(", ")}</span> : <span className="patient-muted">None recorded</span>}</td></tr>)}
        {!patients?.length && <tr><td colSpan={4} className="patient-empty">No patients registered yet. Use the form above to create the first record.</td></tr>}
      </tbody></table></div>
    </section>
    <p className="patients-footnote">Patient records are scoped to the selected clinic and controlled by your role in that clinic.</p>
  </main>;
}
