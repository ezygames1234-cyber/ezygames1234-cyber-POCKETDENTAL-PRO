"use client";
import Link from "next/link";
import {FormEvent,useCallback,useEffect,useState} from "react";
type Api=NonNullable<Window["pocketDental"]>;
type Note=Awaited<ReturnType<Api["listRecentClinicalNotes"]>>[number];
export default function DesktopClinicalRecordsPage(){
 const [notes,setNotes]=useState<Note[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),[query,setQuery]=useState(""),[signed,setSigned]=useState<"all"|"signed"|"unsigned">("all");
 const loadNotes=useCallback(async(filters:{query?:string;signed?:"all"|"signed"|"unsigned"}={},showLoading=true)=>{
  if(showLoading)setLoading(true);setError("");
  try{const api=window.pocketDental;if(!api)throw new Error("The Windows local data service is unavailable.");const auth=await api.getAuthState();if(!auth.session)throw new Error("Sign in to the local clinic.");if(!["owner","admin","dentist","assistant"].includes(auth.session.role))throw new Error("Your clinic role does not have permission to view clinical notes.");setNotes(await api.listRecentClinicalNotes(filters));}
  catch(e){setError(e instanceof Error?e.message:"Could not load clinical records.");}
  finally{if(showLoading)setLoading(false);}
 },[]);
 useEffect(()=>{void loadNotes();},[loadNotes]);
 function applyFilters(event:FormEvent<HTMLFormElement>){event.preventDefault();void loadNotes({query,signed});}
 return <main className="patients-shell"><header className="patients-header"><div><Link href="/desktop" className="patients-back">← Back to workspace</Link><p className="patients-eyebrow">CLINIC OPERATIONS · WINDOWS OFFLINE</p><h1>Clinical records</h1><p className="patients-subtitle">Append-only patient clinical notes across this local clinic.</p></div><span className="patients-count">{notes.length} records</span></header>
 {error&&<div className="patients-error" role="alert">{error}</div>}
 <section className="patients-card"><div className="patients-card-head"><div><h2>Clinical notes</h2><p>Latest 200 matching notes · India time</p></div></div>
  <form className="patient-form" onSubmit={applyFilters}><label>Search patient, ID or note text<input value={query} maxLength={200} onChange={event=>setQuery(event.target.value)} placeholder="Name, patient code, assessment…"/></label><label>Signature status<select value={signed} onChange={event=>setSigned(event.target.value as typeof signed)}><option value="all">All notes</option><option value="signed">Signed</option><option value="unsigned">Unsigned</option></select></label><button className="patient-primary" disabled={loading}>{loading?"Loading…":"Apply filters"}</button></form>
 {loading?<p className="patient-empty">Loading clinical notes…</p>:notes.length?<div className="clinical-note-list">{notes.map(note=><article className="clinical-note" key={note.id}><div><strong>{note.patientName}</strong><span>{note.signed?"Signed":"Unsigned"}</span></div><p><b>{note.patientCode}</b> · {new Date(note.createdAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"})}</p>{note.subjective&&<p><b>Subjective:</b> {note.subjective}</p>}{note.objective&&<p><b>Objective:</b> {note.objective}</p>}{note.assessment&&<p><b>Assessment:</b> {note.assessment}</p>}{note.planText&&<p><b>Plan:</b> {note.planText}</p>}{note.prescriptionSummary&&<p><b>Prescription:</b> {note.prescriptionSummary}</p>}<Link className="fdi-handoff-link" href={"/patients/"+note.patientId}>Open patient clinical workspace →</Link></article>)}</div>:<p className="patient-empty">No clinical notes match these filters. Add notes from a patient's clinical workspace.</p>}</section>
 <p className="patients-footnote">Clinical notes are read from the encrypted local clinic database. This index is read-only; create notes from an authorized patient workspace. Search returns up to 200 matching local records.</p></main>;
}