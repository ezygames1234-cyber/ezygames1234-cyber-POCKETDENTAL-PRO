"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import DesktopFdiOdontogram from "../../desktop/desktop-fdi-odontogram";
import DesktopFdiComparison from "../../desktop/desktop-fdi-comparison";
import Tooth3DViewer from "./tooth-3d-viewer";

type Patient = Awaited<ReturnType<NonNullable<Window["pocketDental"]>["getPatient"]>>;
type Note = Awaited<ReturnType<NonNullable<Window["pocketDental"]>["listClinicalNotes"]>>[number];
type Session = Awaited<ReturnType<NonNullable<Window["pocketDental"]>["listChartSessions"]>>[number];
type Finding = Awaited<ReturnType<NonNullable<Window["pocketDental"]>["listSurfaceItems"]>>[number];
type Radiograph = Awaited<ReturnType<NonNullable<Window["pocketDental"]>["listRadiographs"]>>[number];
type Plan = Awaited<ReturnType<NonNullable<Window["pocketDental"]>["listTreatmentPlans"]>>[number];

const FDI_OPTIONS = [...Array.from({length:4},(_,q)=>Array.from({length:8},(_,i)=>String((q+1)*10+i+1))).flat(), "51","52","53","54","55","61","62","63","64","65","71","72","73","74","75","81","82","83","84","85"];
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const money = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);

export default function DesktopPatientWorkspace({ patientId }: { patientId: string }) {
  const [patient, setPatient] = useState<Patient | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [radiographs, setRadiographs] = useState<Radiograph[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [invoices, setInvoices] = useState<Awaited<ReturnType<NonNullable<Window["pocketDental"]>["listInvoices"]>>>([]);
  const [labs, setLabs] = useState<Awaited<ReturnType<NonNullable<Window["pocketDental"]>["listLabOrders"]>>>([]);
  const [activeSession, setActiveSession] = useState("");
  const [comparisonSessionId, setComparisonSessionId] = useState("");
  const [comparisonItems, setComparisonItems] = useState<Finding[]>([]);
  const [comparisonImages, setComparisonImages] = useState<{previous:any[];current:any[]}>({previous:[],current:[]});
  const [comparisonBusy, setComparisonBusy] = useState(false);
  const comparisonRequestRef = useRef(0);
  const sessionLoadRequestRef = useRef(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [noteDraft, setNoteDraft] = useState({ subjective: "", objective: "", assessment: "", planText: "", prescriptionSummary: "" });
  const [examDraft, setExamDraft] = useState({ examinationDate: today(), title: "Routine Examination" });
  const [customExamTitle, setCustomExamTitle] = useState("");
  const [findingDraft, setFindingDraft] = useState({ fdiCode: "11", surfaceCode: "WHOLE", dentitionType: "ADULT", findingCode: "CARIES", lifecycleState: "PLANNED", notes: "" });
  const [imagePreview, setImagePreview] = useState("");
  const [radiographDraft, setRadiographDraft] = useState({ imageType: "RVG", label: "Dental radiograph", fdiCode: "", chartSessionId: "" });

  const refresh = useCallback(async (preferredSessionId?: string) => {
    const api = window.pocketDental;
    if (!api) throw new Error("The Windows local data service is unavailable.");
    const requestId = ++sessionLoadRequestRef.current;
    const [auth, p, n, s, r, t, i, l] = await Promise.all([
      api.getAuthState(), api.getPatient(patientId), api.listClinicalNotes(patientId),
      api.listChartSessions(patientId), api.listRadiographs(patientId),
      api.listTreatmentPlans(patientId), api.listInvoices(patientId), api.listLabOrders(patientId)
    ]);
    if (!auth.session) throw new Error("Your local clinic session has expired. Sign in again.");
    setPatient(p); setNotes(n); setSessions(s); setRadiographs(r); setPlans(t); setInvoices(i); setLabs(l);
    if (requestId !== sessionLoadRequestRef.current) return;
    const chosen = s.find(x => x.id === preferredSessionId) || s.find(x => x.id === activeSession) || s[0];
    setActiveSession(chosen?.id || "");
    const nextFindings = chosen ? await api.listSurfaceItems({ patientId, sessionId: chosen.id }) : [];
    if (requestId === sessionLoadRequestRef.current) setFindings(nextFindings);
  }, [patientId, activeSession]);

  useEffect(() => {
    let alive = true;
    (async () => { try { await refresh(); } catch (e) { if (alive) setError(e instanceof Error ? e.message : "Could not load patient workspace."); } })();
    return () => { alive = false; };
  }, [refresh]);

  async function run(action: () => Promise<unknown>, message: string): Promise<boolean> {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await action();
      // Native file/signature dialogs return a cancellation result. Treat it as
      // a neutral no-op: do not refresh or announce a successful write.
      if (result && typeof result === "object" && "cancelled" in result && result.cancelled === true) return false;
      const preferredSessionId = typeof result === "string" ? result : undefined;
      try {
        await refresh(preferredSessionId);
        if (!preferredSessionId && comparisonSessionId && activeSession) await loadComparisonSession(comparisonSessionId);
        setNotice(message);
      } catch {
        setNotice(message + " The record was saved, but this screen could not refresh; reload the patient workspace.");
      }
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "The local operation failed.");
      return false;
    } finally { setBusy(false); }
  }

  async function openImage(id: string) {
    try {
      const result = await window.pocketDental!.getRadiograph({ patientId, radiographId: id });
      setImagePreview("data:" + result.mimeType + ";base64," + result.base64);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not open the dental image."); }
  }

  async function loadComparisonSession(sessionId: string) {
    const requestId = ++comparisonRequestRef.current;
    const currentSessionId = activeSession;
    setComparisonSessionId(sessionId);
    setComparisonItems([]);
    setComparisonImages({previous:[],current:[]});
    if (!sessionId || !currentSessionId) { setComparisonBusy(false); return; }
    setComparisonBusy(true); setError("");
    try {
      const [previousRows, allImages] = await Promise.all([
        window.pocketDental!.listSurfaceItems({patientId,sessionId}),
        window.pocketDental!.listRadiographs(patientId)
      ]);
      const previousImages = allImages.filter(image => image.chartSessionId === sessionId);
      const currentImages = allImages.filter(image => image.chartSessionId === currentSessionId);
      const [previousFull,currentFull] = await Promise.all([
        Promise.all(previousImages.map(image => window.pocketDental!.getRadiograph({patientId,radiographId:image.id}))),
        Promise.all(currentImages.map(image => window.pocketDental!.getRadiograph({patientId,radiographId:image.id})))
      ]);
      if (requestId !== comparisonRequestRef.current) return;
      setComparisonItems(previousRows);
      setComparisonImages({previous:previousFull,current:currentFull});
    } catch (e) {
      if (requestId !== comparisonRequestRef.current) return;
      setError(e instanceof Error ? e.message : "Could not load the earlier examination for comparison.");
      setComparisonSessionId("");
    } finally {
      if (requestId === comparisonRequestRef.current) setComparisonBusy(false);
    }
  }

  if (!patient && !error) return <main className="patients-shell"><p>Loading encrypted patient workspace…</p></main>;
  return <main className="patients-shell">
    <header className="patients-header"><div><Link href="/patients" className="patients-back">← Back to patients</Link><p className="patients-eyebrow">CLINIC WORKSPACE · WINDOWS OFFLINE</p><h1>{patient?.fullName || "Patient workspace"}</h1><p className="patients-subtitle">{patient?.patientCode} · {patient?.phone} · {patient?.branchName || "No branch"}</p></div></header>
    {error && <div className="patients-error" role="alert">{error}</div>}
    {notice && <div className="patients-success" role="status">{notice}</div>}
    {patient && <section className="patients-card"><div className="patients-card-head"><div><h2>Patient information</h2><p>{patient.gender} · DOB: {patient.dateOfBirth || "Not recorded"}</p></div></div><p>{patient.address || "Address not recorded"}</p><p>Emergency contact: {patient.emergencyContact || "Not recorded"}</p><p>Medical alerts: {patient.medicalAlerts?.join(", ") || "None recorded"}</p></section>}

    <section className="patients-card"><div className="patients-card-head"><div><h2>Dental examinations · FDI chart</h2><p>Each examination is stored separately. Signing locks the selected examination.</p></div></div>
      <div className="patient-form"><label>Examination<select value={activeSession} onChange={async e => { const id=e.target.value; const requestId=++sessionLoadRequestRef.current; comparisonRequestRef.current += 1; setComparisonBusy(false); setActiveSession(id); setComparisonSessionId(""); setComparisonItems([]); setComparisonImages({previous:[],current:[]}); if(!id){setFindings([]);return;} try { const nextFindings=await window.pocketDental!.listSurfaceItems({patientId,sessionId:id}); if(requestId===sessionLoadRequestRef.current)setFindings(nextFindings); } catch(error) { if(requestId===sessionLoadRequestRef.current)setError(error instanceof Error?error.message:"Could not load the selected examination."); } }}>{sessions.map(s=><option key={s.id} value={s.id}>{s.examinationDate} · {s.title} · {s.status}</option>)}</select></label></div>
      <form className="clinical-form" onSubmit={e=>{e.preventDefault();void run(async()=>{const title = examDraft.title === "Other" ? customExamTitle.trim() : examDraft.title; if (title.length < 2) throw new Error("Enter a custom examination title."); const s=await window.pocketDental!.createChartSession({patientId,examinationDate:examDraft.examinationDate,title,copyFromSessionId:activeSession||undefined});comparisonRequestRef.current += 1;setComparisonBusy(false);setComparisonSessionId("");setComparisonItems([]);setComparisonImages({previous:[],current:[]});return s.id;},"New examination created locally.");}}>
        <label>Date<input type="date" value={examDraft.examinationDate} max={today()} onChange={e=>setExamDraft({...examDraft,examinationDate:e.target.value})} required/></label>
        <label>Examination title<select value={examDraft.title} onChange={e=>setExamDraft({...examDraft,title:e.target.value})}><option>Routine Examination</option><option>Emergency Examination</option><option>Review</option><option>Other</option></select></label>{examDraft.title === "Other" && <label>Custom examination title<input value={customExamTitle} onChange={e=>setCustomExamTitle(e.target.value)} maxLength={120} required placeholder="Enter examination title"/></label>}
        <button className="patient-submit" disabled={busy}>Create examination (copy current findings)</button>
      </form>
      {activeSession && <>
      <section aria-label="Interactive FDI odontogram" style={{margin:"16px 0",padding:14,border:"1px solid #DCE4EF",borderRadius:12,background:"#F8FAFC"}}>
        <h3>Interactive FDI odontogram</h3>
        <p>Select a tooth surface to fill the finding editor. Yellow indicates planned findings; green indicates completed findings.</p>
        <DesktopFdiOdontogram items={findings} dentitionType={findingDraft.dentitionType} selectedTooth={findingDraft.fdiCode} selectedSurface={findingDraft.surfaceCode}
          disabled={sessions.find(s=>s.id===activeSession)?.status!=="OPEN"}
          onSelect={(dentitionType,fdiCode,surfaceCode)=>setFindingDraft(current=>({...current,dentitionType,fdiCode,surfaceCode}))}/>
      </section>
      <section aria-label="Individual tooth 3D viewer" style={{margin:"16px 0",padding:14,border:"1px solid #DCE4EF",borderRadius:12}}>
        <h3>Individual tooth 3D viewer</h3>
        <Tooth3DViewer fdiCode={findingDraft.fdiCode} surfaceCode={findingDraft.surfaceCode}/>
        <p className="patients-footnote">Educational visualization only. The supplied anatomy dataset does not include primary teeth or third molars.</p>
      </section>
      <form className="clinical-form" onSubmit={e=>{e.preventDefault();void run(()=>window.pocketDental!.saveSurfaceItem({patientId,sessionId:activeSession,...findingDraft}),"FDI finding saved to encrypted local storage.");}}>
        <h3>Record tooth finding</h3>
        <label>Dentition<select value={findingDraft.dentitionType} onChange={e=>setFindingDraft({...findingDraft,dentitionType:e.target.value,fdiCode:e.target.value === "ADULT" ? "11" : "51"})}><option value="ADULT">Permanent</option><option value="PRIMARY">Primary</option></select></label>
        <label>FDI tooth<input value={findingDraft.fdiCode} maxLength={2} inputMode="numeric" pattern="[1-8][1-8]" onChange={e=>setFindingDraft({...findingDraft,fdiCode:e.target.value.replace(/\D/g,"").slice(0,2)})} required/></label>
        <label>Surface<select value={findingDraft.surfaceCode} onChange={e=>setFindingDraft({...findingDraft,surfaceCode:e.target.value})}>{["WHOLE","M","D","O","I","B","F","L","P"].map(x=><option key={x}>{x}</option>)}</select></label>
        <label>Finding<select value={findingDraft.findingCode} onChange={e=>setFindingDraft({...findingDraft,findingCode:e.target.value})}>{["CARIES","RESTORATION","FRACTURE","SEALANT","RCT","CROWN","EXTRACTION","IMPLANT","OTHER"].map(x=><option key={x}>{x}</option>)}</select></label>
        <label>Status<select value={findingDraft.lifecycleState} onChange={e=>setFindingDraft({...findingDraft,lifecycleState:e.target.value})}>{["BASELINE","PLANNED","COMPLETED"].map(x=><option key={x}>{x}</option>)}</select></label>
        <label>Notes<input value={findingDraft.notes} onChange={e=>setFindingDraft({...findingDraft,notes:e.target.value})}/></label>
        <button className="patient-submit" disabled={busy}>Save tooth finding</button>
      </form>
      <div className="patient-table-wrap"><table className="patient-table"><thead><tr><th>Tooth</th><th>Surface</th><th>Finding</th><th>Status</th><th>Notes</th></tr></thead><tbody>{findings.map(f=><tr key={f.id}><td>{f.fdiCode}</td><td>{f.surfaceCode}</td><td>{f.findingCode}</td><td>{f.lifecycleState}</td><td>{f.notes}</td></tr>)}{!findings.length&&<tr><td colSpan={5}>No findings recorded in this examination.</td></tr>}</tbody></table></div>
      <button className="patient-submit" disabled={busy || sessions.find(s=>s.id===activeSession)?.status!=="OPEN"} onClick={()=>void run(()=>window.pocketDental!.signChartSession({patientId,sessionId:activeSession}),"Examination signed and locked.")}>Sign and lock examination</button></>}
      {activeSession && sessions.length>1 && <section aria-label="Previous and current FDI chart comparison" style={{margin:"18px 0",padding:14,border:"1px solid #DCE4EF",borderRadius:12}}>
        <h3>2D chart comparison · Previous vs current</h3>
        <p>Compare the selected examination with an earlier dated examination. Missing entries are not interpreted as clinically resolved.</p>
        <label>Previous examination<select value={comparisonSessionId} onChange={e=>void loadComparisonSession(e.target.value)}>
          <option value="">Select an earlier examination</option>
          {sessions.filter(s=>s.id!==activeSession && s.examinationDate < (sessions.find(current=>current.id===activeSession)?.examinationDate || "")).map(s=><option key={s.id} value={s.id}>{s.examinationDate} · {s.title} · {s.status}</option>)}
        </select></label>
        {comparisonBusy && <p role="status">Loading earlier examination…</p>}
        {comparisonSessionId && !comparisonBusy && <DesktopFdiComparison previousItems={comparisonItems} currentItems={findings}
          previousImages={comparisonImages.previous} currentImages={comparisonImages.current}
          previousSession={sessions.find(s=>s.id===comparisonSessionId)} currentSession={sessions.find(s=>s.id===activeSession)}/>}
      </section>}
    </section>

    <section className="patients-card"><div className="patients-card-head"><div><h2>RVG and dental images</h2><p>Images are encrypted in the local clinic vault. Link each image to its examination and FDI tooth when known so it appears in the correct comparison.</p></div></div>
      <form className="clinical-form" onSubmit={e=>{e.preventDefault();void run(()=>window.pocketDental!.importRadiograph({patientId,...radiographDraft,fdiCode:radiographDraft.fdiCode||undefined,chartSessionId:radiographDraft.chartSessionId||undefined}),"Dental image imported and linked to the selected examination.");}}>
        <label>Image type<select value={radiographDraft.imageType} onChange={e=>setRadiographDraft({...radiographDraft,imageType:e.target.value})}><option value="RVG">RVG / intraoral X-ray</option><option value="OPG">OPG</option><option value="CBCT">CBCT</option><option value="INTRAORAL_PHOTO">Intraoral photograph</option><option value="OTHER">Other dental image</option></select></label>
        <label>Image label<input value={radiographDraft.label} onChange={e=>setRadiographDraft({...radiographDraft,label:e.target.value})} maxLength={160} required/></label>
        <label>FDI tooth (optional)<select value={radiographDraft.fdiCode} onChange={e=>setRadiographDraft({...radiographDraft,fdiCode:e.target.value})}><option value="">Not assigned</option>{FDI_OPTIONS.map(code=><option key={code} value={code}>{code}</option>)}</select></label>
        <label>Link to open examination (optional)<select value={radiographDraft.chartSessionId} onChange={e=>setRadiographDraft({...radiographDraft,chartSessionId:e.target.value})}><option value="">Not linked to an examination</option>{sessions.filter(s=>s.status==="OPEN").map(s=><option key={s.id} value={s.id}>{s.examinationDate} · {s.title}</option>)}</select></label>
        <button className="patient-submit" disabled={busy || !radiographDraft.label.trim()}>Choose file and import image</button>
      </form>
      <div className="clinical-note-list">{radiographs.map(r=><article className="clinical-note" key={r.id}><strong>{r.label} · {r.fdiCode ? "FDI "+r.fdiCode : "Unassigned"}</strong><p>{r.imageType} · {Math.round(r.byteSize/1024)} KB · {new Date(r.uploadedAt).toLocaleString("en-IN")}</p><button className="patient-submit" onClick={()=>void openImage(r.id)}>View image</button></article>)}</div>
      {imagePreview&&<div><button className="patient-submit" onClick={()=>setImagePreview("")}>Close image</button><img src={imagePreview} alt="Patient dental radiograph" style={{display:"block",maxWidth:"100%",maxHeight:600,marginTop:12}}/></div>}
      {!radiographs.length&&<p className="patient-empty">No dental images uploaded.</p>}
    </section>

    <section className="patients-card"><div className="patients-card-head"><div><h2>Clinical notes</h2><p>New notes are appended as unsigned entries.</p></div></div>
      <form className="clinical-form" onSubmit={e=>{e.preventDefault();void run(()=>window.pocketDental!.addClinicalNote({patientId,...noteDraft}),"Clinical note saved locally.").then(saved=>{if(saved)setNoteDraft({subjective:"",objective:"",assessment:"",planText:"",prescriptionSummary:""});});}}>
        {(["subjective","objective","assessment","planText","prescriptionSummary"] as const).map((key)=><label key={key}>{({subjective:"Subjective / complaint",objective:"Objective / findings",assessment:"Assessment / diagnosis",planText:"Plan",prescriptionSummary:"Prescription"} as const)[key]}<textarea rows={2} value={noteDraft[key]} onChange={e=>setNoteDraft({...noteDraft,[key]:e.target.value})}/></label>)}
        <button className="patient-submit" disabled={busy}>Save clinical note</button>
      </form>
      <div className="clinical-note-list">{notes.map(n=><article className="clinical-note" key={n.id}><strong>{new Date(n.createdAt).toLocaleString("en-IN")} · {n.signed?"Signed":"Unsigned"} · {n.authorName}</strong>{n.subjective&&<p>Complaint: {n.subjective}</p>}{n.objective&&<p>Findings: {n.objective}</p>}{n.assessment&&<p>Assessment: {n.assessment}</p>}{n.planText&&<p>Plan: {n.planText}</p>}{n.prescriptionSummary&&<p>Prescription: {n.prescriptionSummary}</p>}</article>)}</div>
    </section>

    <section className="patients-card"><div className="patients-card-head"><div><h2>Treatment plans, billing and laboratory</h2><p>Local records for this patient.</p></div></div>
      <h3>Treatment plans</h3>{plans.map(p=><p key={p.id}>{p.title} · {p.status} · {money(p.totalAmountPaise)}</p>)}{!plans.length&&<p>No treatment plans.</p>}
      <h3>Invoices</h3>{invoices.map(i=><p key={i.id}>{i.invoiceNumber} · {i.status} · {money(i.totalPaise)} · Paid {money(i.paidPaise)}</p>)}{!invoices.length&&<p>No invoices.</p>}
      <h3>Laboratory orders</h3>{labs.map(l=><p key={l.id}>{l.orderNumber} · {l.workType} · {l.status} · Due {l.dueDate}</p>)}{!labs.length&&<p>No laboratory orders.</p>}
    </section>
    <p className="patients-footnote">Windows offline patient workspace. Records are read from and written to this computer's encrypted clinic database. Cloud sync is not implied.</p>
  </main>;
}
