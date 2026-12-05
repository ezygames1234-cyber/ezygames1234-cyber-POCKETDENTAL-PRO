import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { addClinicalNote } from "./actions";
import DentalChart from "./dental-chart";
import FdiSurfaceChart from "./fdi-surface-chart";
import PatientRadiographs from "./radiographs";

const conditions = ["HEALTHY","CARIES","RCT","CROWN","FILLING","EXTRACTED","IMPLANT","WATCH"];
const labels: Record<string,string> = {HEALTHY:"Healthy",CARIES:"Caries",RCT:"RCT",CROWN:"Crown",FILLING:"Filling",EXTRACTED:"Extracted",IMPLANT:"Implant",WATCH:"Observe"};

export default async function PatientWorkspace({ params, searchParams }: {params:Promise<{id:string}>;searchParams:Promise<{note?:string;tooth?:string;surface?:string;rvg?:string;rvgTooth?:string}>}) {
  const {id} = await params;
  const query = await searchParams;
  const supabase = await createClient();
  const {data:{user},error:authError} = await supabase.auth.getUser();
  if(authError || !user) redirect("/login");
  const {data:member,error:memberError} = await supabase.from("practice_members").select("practice_id,role")
    .eq("user_id",user.id).eq("is_active",true).limit(1).maybeSingle();
  if(memberError || !member) redirect("/setup/clinic");
  const [{data:patient},{data:teeth},{data:notes},{data:surfaceItems},{data:radiographs},{data:nextAppointment}] = await Promise.all([
    supabase.from("patients").select("id,patient_code,full_name,phone,date_of_birth,gender,address,emergency_contact,medical_alerts,created_at")
      .eq("id",id).eq("practice_id",member.practice_id).is("archived_at",null).maybeSingle(),
    supabase.from("tooth_states").select("dentition_type,fdi_code,condition_code,surface_notes,updated_at")
      .eq("patient_id",id).eq("practice_id",member.practice_id).order("fdi_code"),
    supabase.from("clinical_notes").select("id,subjective,objective,assessment,plan_text,prescription_summary,signed,created_at,author_user_id")
      .eq("patient_id",id).eq("practice_id",member.practice_id).order("created_at",{ascending:false}).limit(30),
    supabase.from("tooth_surface_items").select("id,dentition_type,fdi_code,surface_code,finding_code,lifecycle_state,notes,created_at")
      .eq("patient_id",id).eq("practice_id",member.practice_id).order("created_at",{ascending:false}).limit(200),
    supabase.from("patient_radiographs").select("id,storage_path,original_file_name,mime_type,file_size_bytes,fdi_code,notes,created_at")
      .eq("patient_id",id).eq("practice_id",member.practice_id).order("created_at",{ascending:false}).limit(30),
    supabase.from("appointments").select("starts_at,reason").eq("patient_id",id).eq("practice_id",member.practice_id)
      .in("status",["scheduled","arrived"]).gte("starts_at",new Date().toISOString()).order("starts_at",{ascending:true}).limit(1).maybeSingle()
  ]);
  if(!patient) notFound();
  const signedRadiographs = await Promise.all((radiographs ?? []).map(async item => {
    const {data} = await supabase.storage.from("pocketdental-rvg").createSignedUrl(item.storage_path,3600);
    return data?.signedUrl ? {...item,signed_url:data.signedUrl} : null;
  }));
  const canEditChart=["owner","admin","dentist"].includes(member.role);
  const canBill=["owner","admin","receptionist","accountant"].includes(member.role);
  const canAddNote=["owner","admin","dentist","assistant"].includes(member.role);
  const canUploadRadiographs=["owner","admin","dentist","assistant"].includes(member.role);
  const phoneDigits=(patient.phone??"").replace(/[^0-9]/g,"");
  const whatsappNumber=phoneDigits.length===10?"91"+phoneDigits:phoneDigits.length===11&&phoneDigits.startsWith("0")?"91"+phoneDigits.slice(1):phoneDigits;
  const appointmentWhen=nextAppointment?.starts_at?new Date(nextAppointment.starts_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"}):"";
  const whatsappMessage="Hello "+patient.full_name+", this is a reminder from your dental clinic."+(appointmentWhen?" Your dental appointment is scheduled for "+appointmentWhen+".":" Please contact us to arrange your next visit.")+" Please reply to confirm or contact us if you need to reschedule. Thank you.";
  const whatsappHref=whatsappNumber.length>=10&&whatsappNumber.length<=15?"https://wa.me/"+whatsappNumber+"?text="+encodeURIComponent(whatsappMessage):"";
  return <main className="patients-shell">
    <header className="patients-header"><div><Link href="/patients" className="patients-back">← Back to patients</Link><p className="patients-eyebrow">CLINICAL WORKSPACE</p><h1>{patient.full_name}</h1><p className="patients-subtitle">{patient.patient_code ?? "Patient"} · {patient.phone ?? "No mobile recorded"}</p></div>{whatsappHref&&<a className="patient-whatsapp-link" href={whatsappHref} target="_blank" rel="noreferrer">Message / reminder on WhatsApp ↗</a>}</header>
    {query.note && <div className="patients-success" role="status">Clinical note saved as an unsigned entry.</div>}
    {query.tooth && <div className="patients-success" role="status">Dental chart updated successfully.</div>}
    {query.surface && <div className="patients-success" role="status">FDI surface findings saved successfully.</div>}
    {query.rvg && <div className="patients-success" role="status">Patient X-ray image uploaded successfully.</div>}
    <section className="patients-card"><div className="patients-card-head"><div><h2>Patient overview</h2><p>{patient.gender ?? "Gender not recorded"}{patient.date_of_birth ? " · DOB "+patient.date_of_birth : ""}</p></div></div>
      <div className="clinical-overview"><div><b>Address</b><span>{patient.address || "Not recorded"}</span></div><div><b>Emergency contact</b><span>{patient.emergency_contact || "Not recorded"}</span></div><div><b>Medical alerts</b><span>{patient.medical_alerts?.length ? patient.medical_alerts.join(", ") : "None recorded"}</span></div></div>
    </section>
    <section className="patients-card"><div className="patients-card-head"><div><h2>FDI dental chart</h2><p>Select any tooth to view or update its condition. Adult and primary dentition.</p></div></div>
      <DentalChart patientId={id} toothStates={(teeth ?? []).map(t=>({dentition_type:t.dentition_type,fdi_code:t.fdi_code,condition_code:t.condition_code,surface_notes:t.surface_notes}))} canEdit={canEditChart}/>
      {!canEditChart && <p className="patients-footnote">Your role has read-only access to the dental chart.</p>}
    </section>
    <section className="patients-card"><div className="patients-card-head"><div><h2>Surface-level findings and treatment status</h2><p>FDI notation · Multi-tooth selection · Existing, planned and completed records.</p></div></div>
      <FdiSurfaceChart patientId={id} items={(surfaceItems ?? []).map(item=>({...item,notes:item.notes??""}))} canEdit={canEditChart} canBill={canBill}/>
    </section>
    <section className="patients-card" id="rvg-images"><div className="patients-card-head"><div><h2>RVG and dental imaging</h2><p>Private patient-linked X-rays · FDI tooth tagging · Image adjustments.</p></div></div>
      <PatientRadiographs key={query.rvgTooth??"all"} patientId={id} items={signedRadiographs.filter((item): item is NonNullable<typeof item> => item !== null)} canUpload={canUploadRadiographs} initialToothFilter={query.rvgTooth??""}/>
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
