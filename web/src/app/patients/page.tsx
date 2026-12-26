import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { registerPatient } from "./actions";
import { getActivePractice } from "@/lib/active-practice";
import PatientRegistrationHelp from "./patient-registration-help";

export default async function PatientsPage({ searchParams }: { searchParams: Promise<{created?: string; duplicate?: string; practice_id?: string; intent?: string; search?: string}> }) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");
  const params = await searchParams;
  const { membership: member, practices } = await getActivePractice(supabase, user.id);
  if (!member) redirect("/license-status");
  const selectedPracticeId = member.practice_id;
  const selectedPractice = practices.find(practice => practice.id === selectedPracticeId);
  if (!selectedPractice) throw new Error("The selected clinic is unavailable.");
  const searchTerm = (params.search ?? "").replace(/[,%()*]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  let patientSearch = supabase.from("patients").select("id, patient_code, full_name, phone, date_of_birth, medical_alerts, created_at")
    .eq("practice_id", selectedPracticeId).is("archived_at", null);
  if (searchTerm) {
    const pattern = `%${searchTerm}%`;
    patientSearch = patientSearch.or(`full_name.ilike.${pattern},phone.ilike.${pattern},patient_code.ilike.${pattern}`);
  }
  const [patientsResult, branchesResult] = await Promise.all([
    patientSearch.order("created_at", {ascending:false}).limit(searchTerm ? 1000 : 100),
    supabase.from("branches").select("id, name").eq("practice_id", selectedPracticeId).eq("is_active", true).order("created_at"),
  ]);
  if (patientsResult.error) throw new Error("Could not load patients for this clinic. Please retry.");
  if (branchesResult.error) throw new Error("Could not load clinic branches. Please retry.");
  const patients = [...(patientsResult.data ?? [])];
  if (searchTerm && patients.length === 1000) {
    for (let from = 1000; ; from += 1000) {
      const { data: page, error } = await patientSearch.order("created_at", { ascending: false }).range(from, from + 999);
      if (error) throw new Error("Could not complete the patient search. Please retry.");
      patients.push(...(page ?? []));
      if (!page || page.length < 1000) break;
    }
  }
  const branches = branchesResult.data;
  const canRegister = ["owner","admin","dentist","assistant","receptionist"].includes(member.role);
  return <main className="patients-shell">
    <header className="patients-header"><div><Link href="/" className="patients-back">← Back to workspace</Link><p className="patients-eyebrow">CLINIC WORKSPACE</p><h1>{params.intent === "dental-chart" ? "Select a patient for Dental Chart" : "Patients"}</h1><p className="patients-subtitle">{params.intent === "dental-chart" ? "Choose a patient to open their existing dated FDI dental chart." : "Patient registration and clinic records."}</p><p className="patients-subtitle">Active clinic: <strong>{selectedPractice.name}</strong></p></div><div><Link href="/treatment-plans" className="patients-back">Open Treatment Plans →</Link><span className="patients-count">{patients?.length ?? 0} recent records</span></div></header>
    {canRegister && <PatientRegistrationHelp />}
    {params.created && <div className="patients-success" role="status">Patient registered successfully.</div>}{params.duplicate && <div className="patients-warning" role="status">This patient name and mobile number are already registered. Open the existing record instead of creating another entry.</div>}
    {canRegister && <section className="patients-card"><div className="patients-card-head"><div><h2>Register a patient</h2><p>Create a patient record in this clinic.</p></div></div>
      <form action={registerPatient} className="patient-form">
        <input type="hidden" name="practice_id" value={selectedPracticeId}/>
        <div><label htmlFor="p-name">Full name *</label><input id="p-name" name="full_name" placeholder="Patient full name" maxLength={120} required/></div>
        <div><label htmlFor="p-phone">Mobile number *</label><input id="p-phone" name="phone" type="tel" inputMode="numeric" placeholder="10-digit mobile number" minLength={10} maxLength={10} pattern="[0-9]{10}" title="Enter exactly 10 digits" required/></div>
        <div><label htmlFor="p-dob">Date of birth</label><input id="p-dob" name="date_of_birth" type="date"/></div>
        <div><label htmlFor="p-gender">Gender *</label><select id="p-gender" name="gender" defaultValue="" required><option value="" disabled>Select gender</option><option>Female</option><option>Male</option><option>Other</option><option>Prefer not to say</option></select></div>
        <div><label htmlFor="p-branch">Branch</label><select id="p-branch" name="branch_id" defaultValue=""><option value="">No branch selected</option>{(branches ?? []).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
        <div><label htmlFor="p-relation">Phone belongs to</label><select id="p-relation" name="phone_relation_label" defaultValue="Self"><option>Self</option><option>Parent</option><option>Spouse</option><option>Child</option><option>Guardian</option><option>Other</option></select></div>
        <div className="patient-wide"><label htmlFor="p-address">Address</label><input id="p-address" name="address" placeholder="House, street, area, city" maxLength={500}/></div>
        <div><label htmlFor="p-emergency">Emergency contact</label><input id="p-emergency" name="emergency_contact" placeholder="Name and phone" maxLength={120}/></div>
        <div><label htmlFor="p-alerts">Medical alerts</label><input id="p-alerts" name="medical_alerts" placeholder="Allergy, diabetes, BP (comma separated)"/></div>
        <button id="patient-register-submit" className="patient-submit" type="submit">Register patient</button>
      </form>
    </section>}
    <section className="patients-card"><div className="patients-card-head"><div><h2>{searchTerm ? "Search results" : "Recent patients"}</h2><p>{searchTerm ? `Matching patients for “${searchTerm}” · up to 100 records.` : "Latest 100 patient records in this clinic."}</p></div></div>
      <form className="patient-search-form" action="/patients" method="get" role="search"><label htmlFor="patient-search">Find a patient</label><div><input id="patient-search" name="search" type="search" defaultValue={searchTerm} placeholder="Name, mobile number or patient code" /><button type="submit">Search</button>{searchTerm && <Link href="/patients">Clear</Link>}</div></form>
      <div className="patient-table-wrap"><table className="patient-table"><thead><tr><th>Patient</th><th>Mobile</th><th>Date of birth</th><th>Medical alerts</th></tr></thead><tbody>
        {(patients ?? []).map(p => <tr key={p.id}><td><Link href={`/patients/${p.id}`} className="patient-record-link"><strong>{p.full_name}</strong><small>{p.patient_code || "Code pending"} · {params.intent === "dental-chart" ? "Open dental chart →" : "Open patient record →"}</small></Link></td><td>{p.phone || "—"}</td><td>{p.date_of_birth ? new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeZone:"Asia/Kolkata"}).format(new Date(p.date_of_birth + "T00:00:00+05:30")) : "—"}</td><td>{p.medical_alerts?.length ? <span className="patient-alert">{p.medical_alerts.join(", ")}</span> : <span className="patient-muted">None recorded</span>}</td></tr>)}
        {!patients?.length && <tr><td colSpan={4} className="patient-empty">{searchTerm ? "No patients match this search. Try another name, mobile number or patient code." : "No patients registered yet. Use the form above to create the first record."}</td></tr>}
      </tbody></table></div>
    </section>
    <p className="patients-footnote">Patient records are scoped to the selected clinic and controlled by your role in that clinic.</p>
  </main>;
}
