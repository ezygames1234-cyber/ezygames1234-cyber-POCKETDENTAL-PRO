"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Api = NonNullable<Window["pocketDental"]>;
type Patient = Awaited<ReturnType<Api["searchPatients"]>>[number];
type Plan = Awaited<ReturnType<Api["listTreatmentPlans"]>>[number];
const PROCEDURE_SUGGESTIONS=["Consultation","Scaling and polishing","Composite restoration","Glass ionomer restoration","Root canal treatment","Post and core","Zirconia crown","PFM crown","Metal crown","Bridge","Complete denture","Removable partial denture","Extraction","Surgical extraction","Implant placement","Whitening","Fluoride application","Pit and fissure sealant","Custom procedure"] as const;\nconst money=(paise:number)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(paise/100);

export default function DesktopTreatmentPlansPage(){
 const [patients,setPatients]=useState<Patient[]>([]);
 const [plans,setPlans]=useState<Array<{patient:Patient;plan:Plan}>>([]);
 const [role,setRole]=useState("");
 const [draft,setDraft]=useState({patientId:"",title:"",procedureName:"",fdiCode:"",quantity:"1",fee:"0",notes:""});
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const canManage=["owner","admin","dentist"].includes(role);
 const load=useCallback(async()=>{
  const api=window.pocketDental;if(!api)throw new Error("The Windows local data service is unavailable.");
  const auth=await api.getAuthState();if(!auth.session)throw new Error("Your local clinic session has expired. Sign in again.");
  setRole(auth.session.role);
  if(!["owner","admin","dentist","assistant"].includes(auth.session.role))throw new Error("Your clinic role cannot view treatment plans.");
  const rows=await api.searchPatients({includeArchived:false,limit:500});
  setPatients(rows);
  const groups=await Promise.all(rows.map(async patient=>(await api.listTreatmentPlans(patient.id)).map(plan=>({patient,plan}))));
  setPlans(groups.flat().sort((a,b)=>b.plan.createdAt.localeCompare(a.plan.createdAt)));
  setDraft(v=>({...v,patientId:v.patientId||rows[0]?.id||""}));
 },[]);
 useEffect(()=>{let active=true;(async()=>{try{await load();}catch(e){if(active)setError(e instanceof Error?e.message:"Could not load treatment plans.");}finally{if(active)setLoading(false);}})();return()=>{active=false};},[load]);
 async function run(fn:()=>Promise<unknown>,message:string){setBusy(true);setError("");setNotice("");try{await fn();await load();setNotice(message);}catch(e){setError(e instanceof Error?e.message:"Treatment plan operation failed.");}finally{setBusy(false);}}
 async function create(e:React.FormEvent<HTMLFormElement>){e.preventDefault();const fee=Number(draft.fee);if(!Number.isFinite(fee)||fee<0||fee>10000000){setError("Enter a valid fee in rupees.");return;}await run(()=>window.pocketDental!.createTreatmentPlan({patientId:draft.patientId,title:draft.title,notes:draft.notes,items:[{procedureName:draft.procedureName,fdiCode:draft.fdiCode||null,quantity:Number(draft.quantity),unitFeePaise:Math.round(fee*100)}]}),"Treatment plan saved in the encrypted local clinic database.");setDraft(v=>({...v,title:"",procedureName:"",fdiCode:"",quantity:"1",fee:"0",notes:""}));}
 return <main className="patients-shell">
  <header className="patients-header"><div><Link href="/desktop" className="patients-back">← Back to workspace</Link><p className="patients-eyebrow">CLINIC WORKSPACE · WINDOWS OFFLINE</p><h1>Treatment plans</h1><p className="patients-subtitle">Create estimates, manage treatment status and track planned procedures.</p></div><span className="patients-count">{plans.length} plans</span></header>
  {error&&<div className="patients-error" role="alert">{error}</div>}{notice&&<div className="patients-success" role="status">{notice}</div>}
  {canManage&&<section className="patients-card"><div className="patients-card-head"><div><h2>Create treatment plan</h2><p>Add a procedure with optional FDI tooth reference. Fees are entered in INR.</p></div></div>
   <form className="patient-form" onSubmit={create}>
    <div><label>Patient *</label><select required value={draft.patientId} onChange={e=>setDraft({...draft,patientId:e.target.value})}><option value="">Select patient</option>{patients.map(p=><option key={p.id} value={p.id}>{p.fullName} · {p.patientCode}</option>)}</select></div>
    <div><label>Plan title *</label><input required maxLength={160} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})} placeholder="e.g. Root canal and crown"/></div>
    <div><label>Procedure *</label><input required list="desktop-procedure-suggestions" maxLength={160} value={draft.procedureName} onChange={e=>setDraft({...draft,procedureName:e.target.value})} placeholder="Choose or type a procedure"/><datalist id="desktop-procedure-suggestions">{PROCEDURE_SUGGESTIONS.map(item=><option key={item} value={item}/>)}</datalist><small>Suggestions are editable; custom procedures are accepted.</small></div>
    <div><label>FDI tooth number</label><input maxLength={2} value={draft.fdiCode} onChange={e=>setDraft({...draft,fdiCode:e.target.value.replace(/[^0-9]/g,"").slice(0,2)})} placeholder="e.g. 46"/></div>
    <div><label>Quantity</label><input type="number" min="1" max="50" step="1" required value={draft.quantity} onChange={e=>setDraft({...draft,quantity:e.target.value})}/></div>
    <div><label>Unit fee (₹)</label><input type="number" min="0" step="0.01" required value={draft.fee} onChange={e=>setDraft({...draft,fee:e.target.value})}/></div>
    <div className="patient-wide"><label>Notes</label><textarea maxLength={2000} value={draft.notes} onChange={e=>setDraft({...draft,notes:e.target.value})}/></div>
    <button className="patient-submit" disabled={busy||!patients.length}>{busy?"Saving…":"Save treatment plan"}</button>
   </form>{!patients.length&&<p className="appointment-hint">Register a patient before creating a treatment plan.</p>}
  </section>}
  <section className="patients-card"><div className="patients-card-head"><div><h2>Clinic treatment plans</h2><p>Local plans are grouped by patient and sorted by latest update.</p></div></div>
   {loading?<p className="patient-empty">Loading local treatment plans…</p>:plans.length?<div className="clinical-note-list">{plans.map(({patient,plan})=><article className="clinical-note" key={plan.id}><div><strong>{plan.title}</strong><span>{plan.status.replaceAll("_"," ")}</span></div><p><b>Patient:</b> {patient.fullName} · {patient.patientCode}</p><p><b>Estimated total:</b> {money(plan.totalAmountPaise)} · <b>Items:</b> {plan.itemCount}</p>{plan.notes&&<p>{plan.notes}</p>}<p><b>Created:</b> {new Date(plan.createdAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} · <b>By:</b> {plan.createdByName}</p>
    {canManage&&plan.status==="DRAFT"&&<button type="button" className="patient-submit" disabled={busy} onClick={()=>void run(()=>window.pocketDental!.updateTreatmentPlanStatus({patientId:patient.id,planId:plan.id,status:"ACTIVE"}),"Treatment plan activated.")}>Activate plan</button>}
    {canManage&&plan.status==="ACTIVE"&&<button type="button" className="patient-submit" disabled={busy} onClick={()=>void run(()=>window.pocketDental!.updateTreatmentPlanStatus({patientId:patient.id,planId:plan.id,status:"COMPLETED"}),"Treatment plan marked completed.")}>Mark completed</button>}
   </article>)}</div>:<p className="patient-empty">No treatment plans in this local clinic.</p>}
  </section>
  <p className="patients-footnote">Windows offline treatment plans use the encrypted local database. This screen does not call Supabase or Google sign-in. Detailed consent and sitting-by-sitting clinical workflow still require parity work.</p>
 </main>;
}
