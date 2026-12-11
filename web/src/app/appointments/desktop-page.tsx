"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

const statuses = ["scheduled","arrived","in_treatment","completed","no_show","cancelled"];
const labels: Record<string,string> = { scheduled:"Scheduled",arrived:"Arrived",in_treatment:"In treatment",completed:"Completed",no_show:"No show",cancelled:"Cancelled" };
const indiaDate = (date: Date) => new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(date);
const localDateTime = () => { const d=new Date(Date.now()+5.5*60*60*1000); return d.toISOString().slice(0,16); };
const showDate = (value:string) => new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"}).format(new Date(value));

type Api = NonNullable<Window["pocketDental"]>;
type Appointment = Awaited<ReturnType<Api["listAppointments"]>>[number];

export default function DesktopAppointmentsPage(){
  const [rows,setRows]=useState<Appointment[]>([]);
  const [patients,setPatients]=useState<Awaited<ReturnType<Api["listAppointmentPatients"]>>>([]);
  const [branches,setBranches]=useState<Awaited<ReturnType<Api["listAppointmentBranches"]>>>([]);
  const [dentists,setDentists]=useState<Awaited<ReturnType<Api["listDentists"]>>>([]);
  const [role,setRole]=useState("");
  const [draft,setDraft]=useState({patientId:"",branchId:"",dentistUserId:"",startsAt:localDateTime(),duration:"30",reason:""});
  const [filter,setFilter]=useState({from:indiaDate(new Date(Date.now()-7*86400000)),to:"",status:"",query:""});
  const [filterDraft,setFilterDraft]=useState(filter);
  const [history,setHistory]=useState<{appointmentId:string;events:Awaited<ReturnType<Api["getAppointmentHistory"]>>}|null>(null);
  const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState("");

  const canManage=["owner","admin","dentist","receptionist"].includes(role);
  const load=useCallback(async()=>{
    const api=window.pocketDental;if(!api)throw new Error("The Windows local data service is unavailable.");
    const auth=await api.getAuthState();if(!auth.session)throw new Error("Your local clinic session has expired. Sign in again.");
    setRole(auth.session.role);
    const list=await api.listAppointments({from:filter.from?new Date(filter.from+"T00:00:00+05:30").toISOString():undefined,to:filter.to?new Date(filter.to+"T23:59:59+05:30").toISOString():undefined,status:filter.status||undefined,query:filter.query||undefined});
    setRows(list);
    if(["owner","admin","dentist","receptionist"].includes(auth.session.role)){
      const [p,b,d]=await Promise.all([api.listAppointmentPatients(),api.listAppointmentBranches(),api.listDentists()]);
      setPatients(p);setBranches(b);setDentists(d);
      setDraft(x=>({...x,patientId:x.patientId||p[0]?.id||"",branchId:x.branchId||b[0]?.id||""}));
    }
  },[filter]);
  useEffect(()=>{let alive=true;(async()=>{try{await load();}catch(e){if(alive)setError(e instanceof Error?e.message:"Could not load appointments.");}finally{if(alive)setLoading(false);}})();return()=>{alive=false};},[load]);
  async function refresh(){setLoading(true);setError("");try{await load();}catch(e){setError(e instanceof Error?e.message:"Could not refresh appointments.");}finally{setLoading(false);}}
  async function act(fn:()=>Promise<unknown>,message:string):Promise<boolean>{
    setBusy(true);setError("");setNotice("");
    try{
      await fn();
      try{await load();setNotice(message);}
      catch{setNotice(message+" The change was saved, but the schedule could not refresh; use Apply filters to reload.");}
      return true;
    }catch(e){setError(e instanceof Error?e.message:"The appointment operation failed.");return false;}
    finally{setBusy(false);}
  }
  async function book(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();if(!draft.patientId||!draft.branchId)return;
    const saved=await act(()=>window.pocketDental!.createAppointment({patientId:draft.patientId,branchId:draft.branchId,dentistUserId:draft.dentistUserId||undefined,startsAt:draft.startsAt,duration:Number(draft.duration),reason:draft.reason,submissionKey:crypto.randomUUID()}),"Appointment scheduled in the local clinic.");
    if(saved)setDraft(current=>({...current,startsAt:localDateTime(),reason:""}));
  }
  return <main className="appointments-shell">
    <header className="appointments-header"><div><Link href="/desktop" className="patients-back">← Back to workspace</Link><p className="patients-eyebrow">CLINIC WORKSPACE · WINDOWS OFFLINE</p><h1>Appointments</h1><p className="patients-subtitle">Schedule visits and track each patient's appointment status.</p></div><span className="patients-count">{rows.length} appointments</span></header>
    {error&&<div className="patients-error" role="alert">{error}</div>}{notice&&<div className="patients-success" role="status">{notice}</div>}
    {canManage&&<section className="patients-card"><div className="patients-card-head"><div><h2>Book an appointment</h2><p>Appointments use India Standard Time and are saved to this computer.</p></div></div>
      <form className="appointment-form" onSubmit={book}>
        <div><label>Patient *</label><select required value={draft.patientId} onChange={e=>setDraft({...draft,patientId:e.target.value})}><option value="">Select patient</option>{patients.map(p=><option key={p.id} value={p.id}>{p.fullName} · {p.patientCode}</option>)}</select></div>
        <div><label>Branch *</label><select required value={draft.branchId} onChange={e=>setDraft({...draft,branchId:e.target.value})}><option value="">Select branch</option>{branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
        <div><label>Dentist</label><select value={draft.dentistUserId} onChange={e=>setDraft({...draft,dentistUserId:e.target.value})}><option value="">Not assigned</option>{dentists.map(d=><option key={d.userId} value={d.userId}>{d.fullName}</option>)}</select></div>
        <div><label>Date and time (IST) *</label><input type="datetime-local" required value={draft.startsAt} onChange={e=>setDraft({...draft,startsAt:e.target.value})}/></div>
        <div><label>Duration</label><select value={draft.duration} onChange={e=>setDraft({...draft,duration:e.target.value})}>{["15","20","30","45","60","90"].map(v=><option key={v} value={v}>{v} minutes</option>)}</select></div>
        <div><label>Visit reason</label><input maxLength={300} value={draft.reason} onChange={e=>setDraft({...draft,reason:e.target.value})} placeholder="Consultation, cleaning, follow-up…"/></div>
        <button className="patient-submit" disabled={busy||!patients.length||!branches.length}>Schedule appointment</button>
      </form>{!patients.length&&<p className="appointment-hint">Register a patient before booking.</p>}{!branches.length&&<p className="appointment-hint">Add an active branch in clinic settings before booking.</p>}
    </section>}
    <section className="patients-card"><div className="patients-card-head"><div><h2>Appointment schedule</h2><p>Filter the local clinic schedule.</p></div></div>
      <div className="patient-form"><div><label>From</label><input type="date" value={filterDraft.from} onChange={e=>setFilterDraft({...filterDraft,from:e.target.value})}/></div><div><label>To</label><input type="date" value={filterDraft.to} onChange={e=>setFilterDraft({...filterDraft,to:e.target.value})}/></div><div><label>Status</label><select value={filterDraft.status} onChange={e=>setFilterDraft({...filterDraft,status:e.target.value})}><option value="">All statuses</option>{statuses.map(s=><option key={s} value={s}>{labels[s]}</option>)}</select></div><div><label>Search</label><input value={filterDraft.query} onChange={e=>setFilterDraft({...filterDraft,query:e.target.value})} placeholder="Patient or phone"/></div><button className="patient-submit" type="button" onClick={()=>{setFilter(filterDraft);}}>Apply filters</button></div>
      <div className="patient-table-wrap"><table className="patient-table appointment-table"><thead><tr><th>Date & time</th><th>Patient</th><th>Branch</th><th>Dentist</th><th>Status</th>{canManage&&<th>Update</th>}<th>History</th></tr></thead><tbody>
      {loading?<tr><td colSpan={canManage?7:6} className="patient-empty">Loading local appointments…</td></tr>:rows.map(a=><tr key={a.id}><td>{showDate(a.startsAt)}<small>{Math.round((new Date(a.endsAt).getTime()-new Date(a.startsAt).getTime())/60000)} min</small></td><td><strong>{a.patientName}</strong><small>{a.patientCode} · {a.reason||"Visit"}</small></td><td>{a.branchName}</td><td>{a.dentistName||"Unassigned"}</td><td><span className="appointment-status">{labels[a.status]||a.status}</span></td>{canManage&&<td><select aria-label="Appointment status" value={a.status} disabled={busy} onChange={e=>void act(()=>window.pocketDental!.updateAppointmentStatus({appointmentId:a.id,status:e.target.value}),"Appointment status updated.")}>{statuses.map(s=><option key={s} value={s}>{labels[s]}</option>)}</select></td>}<td><button type="button" className="patient-submit" onClick={async()=>{try{const events=await window.pocketDental!.getAppointmentHistory(a.id);setHistory({appointmentId:a.id,events});}catch(e){setError(e instanceof Error?e.message:"Could not load appointment history.");}}}>View</button></td></tr>)}
      {!loading&&!rows.length&&<tr><td colSpan={canManage?7:6} className="patient-empty">No appointments match these filters.</td></tr>}</tbody></table></div>
      {history&&<article className="clinical-note"><strong>Appointment history · {history.appointmentId.slice(0,8)}</strong><button type="button" className="patient-submit" onClick={()=>setHistory(null)}>Close</button>{history.events.map(ev=><p key={ev.id}>{new Date(ev.createdAt).toLocaleString("en-IN")} · {ev.actorName} · {ev.action} · {ev.detailsJson}</p>)}</article>}
    </section><p className="patients-footnote">Local appointment booking validates dentist availability and prevents overlapping appointments. Changes remain on this computer; cloud sync is not implied.</p>
  </main>;
}
