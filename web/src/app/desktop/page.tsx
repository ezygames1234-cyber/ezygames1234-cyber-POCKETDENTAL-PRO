"use client";

import { useCallback, useEffect, useState } from "react";
import type { CSSProperties, FormEvent, ReactNode } from "react";

type LocalSession = { userId: string; practiceId: string; role: string; username: string; fullName: string; clinicName: string };
type Patient = { id: string; patientCode: string; fullName: string; phone: string; dateOfBirth: string | null; gender: string; medicalAlerts: string[]; branchName: string | null; createdAt: string };
type Branch = { id: string; name: string };

export default function DesktopWorkspacePage() {
  const [available, setAvailable] = useState(false);
  const [checking, setChecking] = useState(true);
  const [hasOwner, setHasOwner] = useState(false);
  const [session, setSession] = useState<LocalSession | null>(null);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [clinicName, setClinicName] = useState("");
  const [patientName, setPatientName] = useState("");
  const [phone, setPhone] = useState("");
  const [gender, setGender] = useState("Female");
  const [branchId, setBranchId] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [medicalAlerts, setMedicalAlerts] = useState("");

  const refreshPatients = useCallback(async () => {
    const api = window.pocketDental;
    if (!api) return;
    const [patientRows, branchRows] = await Promise.all([api.listPatients(), api.listBranches()]);
    setPatients(patientRows);
    setBranches(branchRows);
  }, []);

  useEffect(() => {
    let alive = true;
    async function initialize() {
      try {
        if (!window.pocketDental) return;
        const [runtime, auth] = await Promise.all([window.pocketDental.getRuntimeInfo(), window.pocketDental.getAuthState()]);
        if (!alive) return;
        setAvailable(runtime.platform === "win32" && runtime.mode === "desktop-web-shell");
        setHasOwner(auth.hasOwner);
        setSession(auth.session);
        if (auth.session) await refreshPatients();
      } catch (cause) {
        if (alive) setError(cause instanceof Error ? cause.message : "Could not initialize local clinic storage.");
      } finally {
        if (alive) setChecking(false);
      }
    }
    void initialize();
    return () => { alive = false; };
  }, [refreshPatients]);

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const api = window.pocketDental;
      if (!api) throw new Error("The POCKETDENTAL PRO Windows runtime is not available.");
      const next = hasOwner
        ? await api.login({ username, password })
        : await api.bootstrapOwner({ username, fullName, clinicName, password });
      setSession(next); setHasOwner(true); setPassword("");
      await refreshPatients();
      setNotice("Signed in to the encrypted local clinic workspace.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Local sign-in failed.");
    } finally { setBusy(false); }
  }

  async function submitPatient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const api = window.pocketDental;
      if (!api) throw new Error("The local desktop bridge is unavailable.");
      await api.registerPatient({
        fullName: patientName, phone, gender, branchId,
        dateOfBirth: dateOfBirth || undefined,
        medicalAlerts: medicalAlerts.split(",").map(value => value.trim()).filter(Boolean)
      });
      setPatientName(""); setPhone(""); setDateOfBirth(""); setMedicalAlerts("");
      await refreshPatients();
      setNotice("Patient saved to this computer's encrypted clinic database.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Patient registration failed.");
    } finally { setBusy(false); }
  }

  async function signOut() {
    setBusy(true); setError("");
    try { await window.pocketDental?.logout(); setSession(null); setPatients([]); setNotice("Signed out."); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not sign out."); }
    finally { setBusy(false); }
  }

  return <main style={{minHeight:"100vh",background:"#F5F7FA",color:"#0B1F44",padding:"32px 18px",fontFamily:"Arial,sans-serif"}}>
    <div style={{maxWidth:1080,margin:"0 auto"}}>
      <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:16,flexWrap:"wrap",marginBottom:28}}>
        <div><p style={{margin:0,color:"#007BFF",fontWeight:700,letterSpacing:2,fontSize:12}}>SVANAM SOFTS</p><h1 style={{margin:"6px 0",fontSize:30}}>POCKETDENTAL PRO</h1><p style={{margin:0,color:"#52627A"}}>Windows offline workspace · Local encrypted storage</p></div>
        {session && <button onClick={signOut} disabled={busy} style={buttonSecondary}>Sign out</button>}
      </header>
      {checking ? <Panel>Checking the Windows desktop runtime…</Panel> : !available ? <Panel><h2>Windows desktop runtime required</h2><p>This workspace is available inside the POCKETDENTAL PRO Windows application. The normal web/PWA version is unchanged.</p></Panel> : !session ? <Panel>
        <h2>{hasOwner ? "Sign in to your clinic" : "Set up your clinic"}</h2>
        <p>{hasOwner ? "Use your local desktop username and password. No Google or internet sign-in is required." : "Create the first local owner account. This clinic is stored on this computer."}</p>
        <form onSubmit={submitAuth} style={formGrid}>
          {!hasOwner && <><Field label="Owner full name"><input required minLength={2} maxLength={120} value={fullName} onChange={e=>setFullName(e.target.value)} style={fieldStyle}/></Field><Field label="Clinic name"><input required minLength={2} maxLength={120} value={clinicName} onChange={e=>setClinicName(e.target.value)} style={fieldStyle}/></Field></>}
          <Field label="Username"><input required minLength={3} maxLength={64} autoComplete="username" value={username} onChange={e=>setUsername(e.target.value)} style={fieldStyle}/></Field>
          <Field label="Password (minimum 12 characters)"><input required minLength={12} maxLength={128} type="password" autoComplete={hasOwner?"current-password":"new-password"} value={password} onChange={e=>setPassword(e.target.value)} style={fieldStyle}/></Field>
          <button disabled={busy} style={buttonPrimary}>{busy ? "Please wait…" : hasOwner ? "Sign in locally" : "Create local clinic"}</button>
        </form>
      </Panel> : <>
        <Panel>
          <div style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}><div><h2 style={{marginTop:0}}>{session.clinicName}</h2><p style={{marginBottom:0,color:"#52627A"}}>Welcome, {session.fullName} · {session.role}</p></div><span style={localTag}>LOCAL DATABASE MODE</span></div>
        </Panel>
        <Panel>
          <h2>Register patient</h2>
          <form onSubmit={submitPatient} style={formGrid}>
            <Field label="Full name"><input required minLength={2} maxLength={120} value={patientName} onChange={e=>setPatientName(e.target.value)} style={fieldStyle}/></Field>
            <Field label="Mobile number"><input required inputMode="numeric" maxLength={16} value={phone} onChange={e=>setPhone(e.target.value)} style={fieldStyle}/></Field>
            <Field label="Date of birth"><input type="date" value={dateOfBirth} onChange={e=>setDateOfBirth(e.target.value)} style={fieldStyle}/></Field>
            <Field label="Gender"><select value={gender} onChange={e=>setGender(e.target.value)} style={fieldStyle}><option>Female</option><option>Male</option><option>Other</option><option>Prefer not to say</option></select></Field>
            <Field label="Branch"><select value={branchId} onChange={e=>setBranchId(e.target.value)} style={fieldStyle}><option value="">Default branch</option>{branches.map(branch=><option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></Field>
            <Field label="Medical alerts (comma separated)"><input value={medicalAlerts} onChange={e=>setMedicalAlerts(e.target.value)} style={fieldStyle}/></Field>
            <button disabled={busy} style={buttonPrimary}>{busy ? "Saving…" : "Save patient locally"}</button>
          </form>
        </Panel>
        <Panel>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12}}><h2 style={{marginTop:0}}>Recent patients</h2><strong>{patients.length} records</strong></div>
          {patients.length ? <div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",textAlign:"left"}}><thead><tr>{["Patient","Patient ID","Mobile","Branch","Medical alerts"].map(x=><th key={x} style={tableHead}>{x}</th>)}</tr></thead><tbody>{patients.map(patient=><tr key={patient.id}><td style={tableCell}><strong>{patient.fullName}</strong></td><td style={tableCell}>{patient.patientCode}</td><td style={tableCell}>{patient.phone}</td><td style={tableCell}>{patient.branchName||"—"}</td><td style={tableCell}>{patient.medicalAlerts.join(", ")||"None"}</td></tr>)}</tbody></table></div> : <p style={{color:"#64748B"}}>No local patients yet. Register a test patient to verify this workflow.</p>}
        </Panel>
      </>}
      {error && <p role="alert" style={{background:"#FEE2E2",color:"#991B1B",padding:12,borderRadius:8}}>{error}</p>}
      {notice && <p role="status" style={{background:"#DCFCE7",color:"#166534",padding:12,borderRadius:8}}>{notice}</p>}
      <p style={{color:"#64748B",fontSize:12,marginTop:24}}>Development milestone: local authentication and patient registration/listing pilot. Other clinic modules are not yet migrated to local storage.</p>
    </div>
  </main>;
}

function Panel({children}:{children:ReactNode}) { return <section style={{background:"#FFFFFF",border:"1px solid #DCE4EF",borderRadius:14,padding:22,marginBottom:18,boxShadow:"0 4px 18px rgba(11,31,68,.04)"}}>{children}</section>; }
function Field({label,children}:{label:string;children:React.ReactNode}) { return <label style={{display:"flex",flexDirection:"column",gap:7,fontSize:13,fontWeight:600}}>{label}{children}</label>; }
const formGrid: CSSProperties = {display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))",gap:16,alignItems:"end"};
const fieldStyle: React.CSSProperties = {width:"100%",boxSizing:"border-box",padding:"12px 13px",border:"1px solid #CBD5E1",borderRadius:8,fontSize:15,background:"#FFFFFF",color:"#0B1F44"};
const buttonPrimary: React.CSSProperties = {padding:"13px 18px",border:0,borderRadius:8,background:"#007BFF",color:"#FFFFFF",fontWeight:700,cursor:"pointer",minHeight:44};
const buttonSecondary: React.CSSProperties = {...buttonPrimary,background:"#E2E8F0",color:"#0B1F44"};
const localTag: React.CSSProperties = {fontSize:11,fontWeight:700,letterSpacing:1,color:"#166534",background:"#DCFCE7",padding:"8px 11px",borderRadius:20,height:"fit-content"};
const tableHead: React.CSSProperties = {padding:"12px 10px",borderBottom:"2px solid #E2E8F0",fontSize:12,color:"#64748B"};
const tableCell: React.CSSProperties = {padding:"13px 10px",borderBottom:"1px solid #E2E8F0",fontSize:14};
