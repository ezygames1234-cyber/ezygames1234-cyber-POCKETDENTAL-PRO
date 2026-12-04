import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { addClinicalNote, saveToothState } from "./actions";

const adultUpper = ["18","17","16","15","14","13","12","11","21","22","23","24","25","26","27","28"];
const adultLower = ["48","47","46","45","44","43","42","41","31","32","33","34","35","36","37","38"];
const primaryUpper = ["55","54","53","52","51","61","62","63","64","65"];
const primaryLower = ["85","84","83","82","81","71","72","73","74","75"];
const conditions = ["HEALTHY","CARIES","RCT","CROWN","FILLING","EXTRACTED","IMPLANT","WATCH"];
const labels: Record<string,string> = {HEALTHY:"Healthy",CARIES:"Caries",RCT:"RCT",CROWN:"Crown",FILLING:"Filling",EXTRACTED:"Extracted",IMPLANT:"Implant",WATCH:"Observe"};

export default async function PatientWorkspace({ params, searchParams }: {params:Promise<{id:string}>;searchParams:Promise<{note?:string}>}) {
  const {id} = await params;
  const query = await searchParams;
  const supabase = await createClient();
  const {data:{user},error:authError} = await supabase.auth.getUser();
  if(authError || !user) redirect("/login");
  const {data:member,error:memberError} = await supabase.from("practice_members").select("practice_id,role")
    .eq("user_id",user.id).eq("is_active",true).limit(1).maybeSingle();
  if(memberError || !member) redirect("/setup/clinic");
  const [{data:patient},{data:teeth},{data:notes}] = await Promise.all([
    supabase.from("patients").select("id,patient_code,full_name,phone,date_of_birth,gender,address,emergency_contact,medical_alerts,created_at")
      .eq("id",id).eq("practice_id",member.practice_id).is("archived_at",null).maybeSingle(),
    supabase.from("tooth_states").select("dentition_type,fdi_code,condition_code,surface_notes,updated_at")
      .eq("patient_id",id).eq("practice_id",member.practice_id).order("fdi_code"),
    supabase.from("clinical_notes").select("id,subjective,objective,assessment,plan_text,prescription_summary,signed,created_at,author_user_id")
      .eq("patient_id",id).eq("practice_id",member.practice_id).order("created_at",{ascending:false}).limit(30)
  ]);
  if(!patient) notFound();
  const canEditChart=["owner","admin","dentist"].includes(member.role);
  const canAddNote=["owner","admin","dentist","assistant"].includes(member.role);
  const state = new Map((teeth ?? []).map(t=>[t.fdi_code,t]));
  const renderArch = (codes:string[],dentition:string) => <div className="clinical-tooth-arch">{codes.map(code=>{
    const tooth=state.get(code); const condition=tooth?.condition_code ?? "HEALTHY";
    return <div className={"clinical-tooth condition-"+condition.toLowerCase()} key={dentition+code}>
      <strong>{code}</strong><small>{labels[condition] ?? condition}</small>
      {tooth?.surface_notes && <span title={tooth.surface_notes}>Notes</span>}
    </div>;
  })}</div>;
  return <main className="patients-shell">
    <header className="patients-header"><div><Link href="/patients" className="patients-back">← Back to patients</Link><p className="patients-eyebrow">CLINICAL WORKSPACE</p><h1>{patient.full_name}</h1><p className="patients-subtitle">{patient.patient_code ?? "Patient"} · {patient.phone ?? "No mobile recorded"}</p></div></header>
    {query.note && <div className="patients-success" role="status">Clinical note saved as an unsigned entry.</div>}
    <section className="patients-card"><div className="patients-card-head"><div><h2>Patient overview</h2><p>{patient.gender ?? "Gender not recorded"}{patient.date_of_birth ? " · DOB "+patient.date_of_birth : ""}</p></div></div>
      <div className="clinical-overview"><div><b>Address</b><span>{patient.address || "Not recorded"}</span></div><div><b>Emergency contact</b><span>{patient.emergency_contact || "Not recorded"}</span></div><div><b>Medical alerts</b><span>{patient.medical_alerts?.length ? patient.medical_alerts.join(", ") : "None recorded"}</span></div></div>
    </section>
    <section className="patients-card"><div className="patients-card-head"><div><h2>FDI dental chart</h2><p>Adult and primary dentition · Chart condition per tooth</p></div></div>
      <p className="clinical-arch-label">ADULT · UPPER ARCH</p>{renderArch(adultUpper,"ADULT")}
      <p className="clinical-arch-label">ADULT · LOWER ARCH</p>{renderArch(adultLower,"ADULT")}
      <p className="clinical-arch-label">PRIMARY · UPPER ARCH</p>{renderArch(primaryUpper,"PRIMARY")}
      <p className="clinical-arch-label">PRIMARY · LOWER ARCH</p>{renderArch(primaryLower,"PRIMARY")}
      {canEditChart ? <form action={saveToothState} className="clinical-form">
        <h3>Update tooth condition</h3><input type="hidden" name="patient_id" value={id}/>
        <label>Dentition<select name="dentition_type" defaultValue="ADULT"><option value="ADULT">Adult</option><option value="PRIMARY">Primary</option></select></label>
        <label>FDI tooth number<input name="fdi_code" placeholder="e.g. 46" maxLength={2} required/></label>
        <label>Condition<select name="condition_code" defaultValue="CARIES">{conditions.map(c=><option key={c} value={c}>{labels[c]}</option>)}</select></label>
        <label>Surface findings / notes<input name="surface_notes" maxLength={1000} placeholder="Optional clinical findings"/></label>
        <button className="patient-submit" type="submit">Save tooth chart</button>
      </form> : <p className="patients-footnote">Your role has read-only access to the dental chart.</p>}
    </section>
    {canAddNote && <section className="patients-card"><div className="patients-card-head"><div><h2>Add clinical note</h2><p>New notes are saved as unsigned entries. Existing notes are not overwritten.</p></div></div>
      <form action={addClinicalNote} className="clinical-form"><input type="hidden" name="patient_id" value={id}/>
        <label>Subjective / patient complaint<textarea name="subjective" rows={3} maxLength={5000}/></label>
        <label>Objective / examination findings<textarea name="objective" rows={3} maxLength={5000}/></label>
        <label>Assessment / diagnosis<textarea name="assessment" rows={3} maxLength={5000}/></label>
        <label>Plan<textarea name="plan_text" rows={3} maxLength={5000}/></label>
        <label>Prescription summary<textarea name="prescription_summary" rows={2} maxLength={5000}/></label>
        <button className="patient-submit" type="submit">Save unsigned clinical note</button>
      </form>
    </section>}
    <section className="patients-card"><div className="patients-card-head"><div><h2>Clinical history</h2><p>Latest 30 entries · Append-only notes</p></div></div>
      {(notes ?? []).length ? <div className="clinical-note-list">{(notes ?? []).map(note=><article className="clinical-note" key={note.id}><div><strong>{new Date(note.created_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})}</strong><span>{note.signed ? "Signed" : "Unsigned"}</span></div>
        {note.subjective && <p><b>Subjective:</b> {note.subjective}</p>}{note.objective && <p><b>Objective:</b> {note.objective}</p>}{note.assessment && <p><b>Assessment:</b> {note.assessment}</p>}{note.plan_text && <p><b>Plan:</b> {note.plan_text}</p>}{note.prescription_summary && <p><b>Prescription:</b> {note.prescription_summary}</p>}
      </article>)}</div> : <p className="patient-empty">No clinical notes have been recorded.</p>}
    </section>
    <p className="patients-footnote">Clinical information is scoped to this clinic. This workspace does not replace clinical judgement or a verified medical record workflow.</p>
  </main>;
}
