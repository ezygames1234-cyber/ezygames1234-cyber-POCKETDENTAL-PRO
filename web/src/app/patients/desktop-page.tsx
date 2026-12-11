"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Session = { role: string; clinicName: string; username: string; fullName: string };
type Branch = { id: string; name: string };
type Patient = {
  id: string; patientCode: string; fullName: string; phone: string;
  dateOfBirth: string | null; medicalAlerts: string[]; branchName: string | null;
};

const canRegisterRoles = ["owner", "admin", "dentist", "assistant", "receptionist"];

export default function DesktopPatientsPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState({
    fullName: "", phone: "", dateOfBirth: "", gender: "", branchId: "",
    address: "", emergencyContact: "", phoneRelationLabel: "Self", medicalAlerts: ""
  });

  const load = useCallback(async (search: string) => {
    const api = window.pocketDental;
    if (!api) throw new Error("The Windows local data service is unavailable.");
    const [auth, rows, branchRows] = await Promise.all([
      api.getAuthState(),
      api.searchPatients({ query: search, includeArchived: false, limit: 100 }),
      api.listBranches()
    ]);
    if (!auth.session) throw new Error("Your local clinic session has expired. Sign in again.");
    setSession(auth.session);
    setPatients(rows.map(row => ({
      id: row.id, patientCode: row.patientCode, fullName: row.fullName,
      phone: row.phone, dateOfBirth: row.dateOfBirth,
      medicalAlerts: row.medicalAlerts || [], branchName: row.branchName
    })));
    setBranches(branchRows);
    setDraft(current => ({ ...current, branchId: current.branchId || branchRows[0]?.id || "" }));
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try { await load(""); }
      catch (cause) { if (active) setError(cause instanceof Error ? cause.message : "Could not load local patients."); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [load]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError(""); setNotice("");
    try {
      const api = window.pocketDental;
      if (!api) throw new Error("The Windows local data service is unavailable.");
      await api.registerPatient({
        fullName: draft.fullName, phone: draft.phone, dateOfBirth: draft.dateOfBirth || undefined,
        gender: draft.gender, address: draft.address || undefined,
        emergencyContact: draft.emergencyContact || undefined,
        phoneRelationLabel: draft.phoneRelationLabel,
        medicalAlerts: draft.medicalAlerts.split(",").map(value => value.trim()).filter(Boolean),
        branchId: draft.branchId || undefined
      });
      setDraft(current => ({ ...current, fullName: "", phone: "", dateOfBirth: "", gender: "", address: "", emergencyContact: "", medicalAlerts: "" }));
      try {
        await load("");
        setNotice("Patient registered successfully in the encrypted local clinic database.");
      } catch {
        setNotice("Patient registered successfully. The patient list could not refresh; use Search to reload.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Patient registration failed.");
    } finally { setSaving(false); }
  }

  return <main className="patients-shell">
    <header className="patients-header">
      <div><a href="/" className="patients-back">← Back to workspace</a><p className="patients-eyebrow">CLINIC WORKSPACE · WINDOWS OFFLINE</p><h1>Patients</h1><p className="patients-subtitle">Patient registration and clinic records.</p><p className="patients-subtitle">Active clinic: <strong>{session?.clinicName || "Local clinic"}</strong></p></div>
      <span className="patients-count">{patients.length} patient records</span>
    </header>
    {error && <div className="patients-error" role="alert">{error}</div>}
    {notice && <div className="patients-success" role="status">{notice}</div>}
    {canRegisterRoles.includes(session?.role || "") && <section className="patients-card">
      <div className="patients-card-head"><div><h2>Register a patient</h2><p>Create a patient record in this clinic.</p></div></div>
      <form onSubmit={submit} className="patient-form">
        <div><label htmlFor="p-name">Full name *</label><input id="p-name" value={draft.fullName} onChange={e => setDraft({...draft,fullName:e.target.value})} placeholder="Patient full name" maxLength={120} required /></div>
        <div><label htmlFor="p-phone">Mobile number *</label><input id="p-phone" type="tel" inputMode="numeric" value={draft.phone} onChange={e => setDraft({...draft,phone:e.target.value})} placeholder="10-digit mobile number" maxLength={13} required /></div>
        <div><label htmlFor="p-dob">Date of birth</label><input id="p-dob" type="date" value={draft.dateOfBirth} onChange={e => setDraft({...draft,dateOfBirth:e.target.value})} /></div>
        <div><label htmlFor="p-gender">Gender *</label><select id="p-gender" value={draft.gender} onChange={e => setDraft({...draft,gender:e.target.value})} required><option value="">Select gender</option><option>Female</option><option>Male</option><option>Other</option><option>Prefer not to say</option></select></div>
        <div><label htmlFor="p-branch">Branch</label><select id="p-branch" value={draft.branchId} onChange={e => setDraft({...draft,branchId:e.target.value})}><option value="">No branch selected</option>{branches.map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></div>
        <div><label htmlFor="p-relation">Phone belongs to</label><select id="p-relation" value={draft.phoneRelationLabel} onChange={e => setDraft({...draft,phoneRelationLabel:e.target.value})}><option>Self</option><option>Parent</option><option>Spouse</option><option>Child</option><option>Guardian</option><option>Other</option></select></div>
        <div className="patient-wide"><label htmlFor="p-address">Address</label><input id="p-address" value={draft.address} onChange={e => setDraft({...draft,address:e.target.value})} placeholder="House, street, area, city" maxLength={500} /></div>
        <div><label htmlFor="p-emergency">Emergency contact</label><input id="p-emergency" value={draft.emergencyContact} onChange={e => setDraft({...draft,emergencyContact:e.target.value})} placeholder="Name and phone" maxLength={120} /></div>
        <div><label htmlFor="p-alerts">Medical alerts</label><input id="p-alerts" value={draft.medicalAlerts} onChange={e => setDraft({...draft,medicalAlerts:e.target.value})} placeholder="Allergy, diabetes, BP (comma separated)" /></div>
        <button className="patient-submit" type="submit" disabled={saving}>{saving ? "Saving…" : "Register patient"}</button>
      </form>
    </section>}
    <section className="patients-card">
      <div className="patients-card-head"><div><h2>Recent patients</h2><p>Latest 100 patient records stored on this computer.</p></div></div>
      <div className="patient-form"><div><label htmlFor="patient-search">Search patients</label><input id="patient-search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Name, patient code or mobile number" /></div><button className="patient-submit" type="button" onClick={() => { setLoading(true); setError(""); void load(query).catch(cause => setError(cause instanceof Error ? cause.message : "Search failed.")).finally(() => setLoading(false)); }}>Search</button></div>
      <div className="patient-table-wrap"><table className="patient-table"><thead><tr><th>Patient</th><th>Mobile</th><th>Date of birth</th><th>Medical alerts</th></tr></thead><tbody>
        {loading ? <tr><td colSpan={4} className="patient-empty">Loading local patient records…</td></tr> : patients.map(patient => <tr key={patient.id}><td><Link href={`/patients/${patient.id}`} className="patient-record-link"><strong>{patient.fullName}</strong><small>{patient.patientCode} · Open patient workspace →</small></Link></td><td>{patient.phone || "—"}</td><td>{patient.dateOfBirth ? new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeZone:"Asia/Kolkata"}).format(new Date(patient.dateOfBirth + "T00:00:00+05:30")) : "—"}</td><td>{patient.medicalAlerts.length ? <span className="patient-alert">{patient.medicalAlerts.join(", ")}</span> : <span className="patient-muted">None recorded</span>}</td></tr>)}
        {!loading && !patients.length && <tr><td colSpan={4} className="patient-empty">No patients found in this local clinic.</td></tr>}
      </tbody></table></div>
    </section>
    <p className="patients-footnote">Patient records are stored locally in the encrypted clinic database. This Windows route does not use Supabase or Google sign-in.</p>
  </main>;
}
