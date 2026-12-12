"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Api = NonNullable<Window["pocketDental"]>;
type Patient = Awaited<ReturnType<Api["searchPatients"]>>[number];
type Plan = Awaited<ReturnType<Api["listTreatmentPlans"]>>[number];
const PROCEDURE_SUGGESTIONS=["Consultation","Scaling and polishing","Composite restoration","Glass ionomer restoration","Root canal treatment","Post and core","Zirconia crown","PFM crown","Metal crown","Bridge","Complete denture","Removable partial denture","Extraction","Surgical extraction","Implant placement","Whitening","Fluoride application","Pit and fissure sealant","Custom procedure"] as const;
const money=(paise:number)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(paise/100);
const draftTotal=(items:Array<{quantity:string;fee:string}>)=>items.reduce((sum,item)=>{const quantity=Number(item.quantity),fee=Number(item.fee);return sum+(Number.isFinite(quantity)&&Number.isFinite(fee)&&quantity>0&&fee>=0?Math.round(fee*100)*quantity:0);},0);

export default function DesktopTreatmentPlansPage(){
 const [patients,setPatients]=useState<Patient[]>([]);
 const [plans,setPlans]=useState<Array<{patient:Patient;plan:Plan}>>([]);
 const [role,setRole]=useState("");
 const [consentFor,setConsentFor]=useState<string|null>(null);
 const [consent,setConsent]=useState({signerName:"",signerRelationship:"Patient",consentMethod:"WRITTEN" as "WRITTEN"|"VERBAL",consentStatement:"I confirm that the proposed treatment plan and its estimated costs have been explained to me, and I consent to proceed."});
 const [draft,setDraft]=useState({patientId:"",title:"",notes:"",items:[{procedureName:"Consultation",custom:false,fdiCode:"",quantity:"1",fee:"0"}]});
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
 async function run(fn:()=>Promise<unknown>,message:string):Promise<boolean>{setBusy(true);setError("");setNotice("");try{await fn();try{await load();}catch(refreshError){setError("Saved successfully, but the screen could not refresh. Reload this page to confirm the latest record.");}setNotice(message);return true;}catch(e){setError(e instanceof Error?e.message:"Treatment plan operation failed.");return false;}finally{setBusy(false);}}
 function updateItem(index:number,patch:Partial<(typeof draft.items)[number]>){setDraft(current=>({...current,items:current.items.map((item,i)=>i===index?{...item,...patch}:item)}));}
 function addItem(){setDraft(current=>current.items.length>=50?current:{...current,items:[...current.items,{procedureName:"",custom:false,fdiCode:"",quantity:"1",fee:"0"}]});}
 async function create(e:React.FormEvent<HTMLFormElement>){e.preventDefault();if(!draft.items.length||draft.items.length>50){setError("A treatment plan must contain 1–50 items.");return;}const items=draft.items.map(item=>({procedureName:item.procedureName.trim(),fdiCode:item.fdiCode||null,quantity:Number(item.quantity),unitFeePaise:Math.round(Number(item.fee)*100)}));if(items.some(item=>!item.procedureName||!Number.isFinite(item.quantity)||!Number.isInteger(item.quantity)||item.quantity<1||!Number.isFinite(item.unitFeePaise)||item.unitFeePaise<0||item.unitFeePaise>1000000000)){setError("Check every procedure, quantity and unit fee.");return;}if(await run(()=>window.pocketDental!.createTreatmentPlan({patientId:draft.patientId,title:draft.title,notes:draft.notes,items}),"Treatment plan saved in the encrypted local clinic database.")){setDraft(v=>({...v,title:"",notes:"",items:[{procedureName:"Consultation",custom:false,fdiCode:"",quantity:"1",fee:"0"}]}));}}
 return <main className="patients-shell">
  <header className="patients-header"><div><Link href="/desktop" className="patients-back">← Back to workspace</Link><p className="patients-eyebrow">CLINIC WORKSPACE · WINDOWS OFFLINE</p><h1>Treatment plans</h1><p className="patients-subtitle">Create estimates, manage treatment status and track planned procedures.</p></div><span className="patients-count">{plans.length} plans</span></header>
  {error&&<div className="patients-error" role="alert">{error}</div>}{notice&&<div className="patients-success" role="status">{notice}</div>}
  {canManage&&<section className="patients-card"><div className="patients-card-head"><div><h2>Create treatment plan</h2><p>Add a procedure with optional FDI tooth reference. Fees are entered in INR.</p></div></div>
   <form className="patient-form" onSubmit={create}>
    <div><label>Patient *</label><select required value={draft.patientId} onChange={e=>setDraft({...draft,patientId:e.target.value})}><option value="">Select patient</option>{patients.map(p=><option key={p.id} value={p.id}>{p.fullName} · {p.patientCode}</option>)}</select></div>
    <div><label>Plan title *</label><input required maxLength={160} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})} placeholder="e.g. Root canal and crown"/></div>
    <div className="patient-wide"><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}><div><strong>Procedure items ({draft.items.length}/50)</strong><p style={{margin:"4px 0 0",fontSize:13,color:"#52627A"}}>Estimated total: <b>{money(draftTotal(draft.items))}</b></p></div><button type="button" className="patient-submit" onClick={addItem} disabled={draft.items.length>=50}>Add procedure</button></div>{draft.items.map((item,index)=><div key={index} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(130px,1fr))",gap:10,alignItems:"end",padding:"12px 0",borderBottom:"1px solid #E2E8F0"}}><div><label>Procedure *</label><select required value={item.custom?"Custom procedure":item.procedureName} onChange={e=>updateItem(index,{custom:e.target.value==="Custom procedure",procedureName:e.target.value==="Custom procedure"?"":e.target.value})}><option value="">Choose procedure</option>{PROCEDURE_SUGGESTIONS.filter(x=>x!=="Custom procedure").map(name=><option key={name} value={name}>{name}</option>)}<option value="Custom procedure">Custom procedure</option></select>{item.custom&&<input required maxLength={160} value={item.procedureName} onChange={e=>updateItem(index,{procedureName:e.target.value})} placeholder="Enter custom procedure" style={{marginTop:6}}/>}</div><div><label>FDI tooth</label><input maxLength={2} value={item.fdiCode} onChange={e=>updateItem(index,{fdiCode:e.target.value.replace(/[^0-9]/g,"").slice(0,2)})} placeholder="e.g. 46"/></div><div><label>Quantity</label><input type="number" min="1" max="50" step="1" required value={item.quantity} onChange={e=>updateItem(index,{quantity:e.target.value})}/></div><div><label>Unit fee (₹)</label><input type="number" min="0" step="0.01" required value={item.fee} onChange={e=>updateItem(index,{fee:e.target.value})}/></div><button type="button" aria-label={"Remove procedure "+(index+1)} disabled={draft.items.length===1} onClick={()=>setDraft(current=>({...current,items:current.items.filter((_,i)=>i!==index)}))}>Remove</button></div>)}</div>
    <div className="patient-wide"><label>Notes</label><textarea maxLength={2000} value={draft.notes} onChange={e=>setDraft({...draft,notes:e.target.value})}/></div>
    <button className="patient-submit" disabled={busy||!patients.length}>{busy?"Saving…":"Save treatment plan"}</button>
   </form>{!patients.length&&<p className="appointment-hint">Register a patient before creating a treatment plan.</p>}
  </section>}
  <section className="patients-card"><div className="patients-card-head"><div><h2>Clinic treatment plans</h2><p>Local plans are grouped by patient and sorted by latest update.</p></div></div>
   {loading?<p className="patient-empty">Loading local treatment plans…</p>:plans.length?<div className="clinical-note-list">{plans.map(({patient,plan})=><article className="clinical-note" key={plan.id}><div><strong>{plan.title}</strong><span>{plan.status.replaceAll("_"," ")}</span></div><p><b>Patient:</b> {patient.fullName} · {patient.patientCode}</p><p><b>Estimated total:</b> {money(plan.totalAmountPaise)} · <b>Items:</b> {plan.itemCount}</p>{plan.notes&&<p>{plan.notes}</p>}<p><b>Created:</b> {new Date(plan.createdAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} · <b>By:</b> {plan.createdByName}</p>
    {!plan.hasConsent&&(plan.status==="DRAFT"||plan.status==="ACTIVE")&&canManage&&<div style={{marginTop:12}}>
      {consentFor!==plan.id?<button type="button" className="patient-submit" disabled={busy} onClick={()=>{setConsentFor(plan.id);setConsent({signerName:"",signerRelationship:"Patient",consentMethod:"WRITTEN",consentStatement:"I confirm that the proposed treatment plan and its estimated costs have been explained to me, and I consent to proceed."});}}>Record consent</button>:
      <form className="patient-form" onSubmit={e=>{e.preventDefault();void run(()=>window.pocketDental!.recordTreatmentPlanConsent({patientId:patient.id,planId:plan.id,...consent}),"Consent recorded and locked to this plan snapshot.").then(ok=>{if(ok)setConsentFor(null);});}}>
       <p><b>Record actual consent</b>. Enter the person who gave consent. This records the details now; it does not create a scanned signature.</p>
       <div><label>Signer name *</label><input required minLength={2} maxLength={160} value={consent.signerName} onChange={e=>setConsent(v=>({...v,signerName:e.target.value}))}/></div>
       <div><label>Relationship to patient *</label><input required minLength={2} maxLength={80} value={consent.signerRelationship} onChange={e=>setConsent(v=>({...v,signerRelationship:e.target.value}))} placeholder="Patient, parent, guardian…"/></div>
       <div><label>Consent method *</label><select value={consent.consentMethod} onChange={e=>setConsent(v=>({...v,consentMethod:e.target.value as "WRITTEN"|"VERBAL"}))}><option value="WRITTEN">Written</option><option value="VERBAL">Verbal</option></select></div>
       <div className="patient-wide"><label>Consent statement *</label><textarea required minLength={20} maxLength={1000} value={consent.consentStatement} onChange={e=>setConsent(v=>({...v,consentStatement:e.target.value}))}/></div>
       <button className="patient-submit" disabled={busy}>Save immutable consent record</button>
       <button type="button" disabled={busy} onClick={()=>setConsentFor(null)}>Cancel</button>
      </form>}
     </div>}
     {plan.hasConsent&&<p><b>Consent:</b> Recorded · plan snapshot locked for audit.</p>}
    {canManage&&plan.hasConsent&&plan.status==="DRAFT"&&<button type="button" className="patient-submit" disabled={busy} onClick={()=>void run(()=>window.pocketDental!.updateTreatmentPlanStatus({patientId:patient.id,planId:plan.id,status:"ACTIVE"}),"Treatment plan activated.")}>Activate plan</button>}
    {canManage&&plan.hasConsent&&plan.status==="ACTIVE"&&<button type="button" className="patient-submit" disabled={busy} onClick={()=>void run(()=>window.pocketDental!.updateTreatmentPlanStatus({patientId:patient.id,planId:plan.id,status:"COMPLETED"}),"Treatment plan marked completed.")}>Mark completed</button>}
   </article>)}</div>:<p className="patient-empty">No treatment plans in this local clinic.</p>}
  </section>
  <p className="patients-footnote">Windows offline treatment plans use the encrypted local database. This screen does not call Supabase or Google sign-in. Consent capture is recorded locally with an immutable plan snapshot. This metadata record is not a scanned signed consent document.</p>
 </main>;
}
