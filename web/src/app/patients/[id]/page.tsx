import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getActivePractice } from "@/lib/active-practice";
import { addClinicalNote, createToothChartSession, signToothChartSession } from "./actions";
import FdiSurfaceChart from "./fdi-surface-chart";
import PatientRadiographs from "./radiographs";
import FdiChartComparison from "./fdi-chart-comparison";
import ExaminationTitleField from "../../components/ExaminationTitleField";
import ClinicalNoteField from "./ClinicalNoteField";
import PrescriptionBuilder from "./prescription-builder";
import PrescriptionHistory from "./prescription-history";
import ClinicalWorkspaceHelp from "./clinical-workspace-help";


export default async function PatientWorkspace({ params, searchParams }: {params:Promise<{id:string}>;searchParams:Promise<{note?:string;surface?:string;rvg?:string;rvgTooth?:string;session?:string;prescription?:string;savedToothChart?:string;selectedTeeth?:string;selectedDentition?:string;selectedSurface?:string}>}) {
  const {id} = await params;
  const query = await searchParams;
  const supabase = await createClient();
  const {data:{user},error:authError} = await supabase.auth.getUser();
  if(authError || !user) redirect("/login");
  const {membership} = await getActivePractice(supabase,user.id);
  if(!membership) redirect("/setup/clinic");
  const {data:patient,error:patientError} = await supabase.from("patients")
    .select("id,practice_id,patient_code,full_name,phone,date_of_birth,gender,address,emergency_contact,medical_alerts,created_at")
    .eq("id",id).eq("practice_id",membership.practice_id)
    .is("archived_at",null).maybeSingle();
  if(patientError || !patient) notFound();
  const member=membership;
  const [{data:practice},{data:prescriptions,error:prescriptionsError},{data:prescriptionBrands},{data:prescriptionClinic},{data:prescriptionDoctor}]=await Promise.all([
    supabase.from("practices").select("name").eq("id",member.practice_id).maybeSingle(),
    supabase.from("patient_prescriptions").select("id,doctor_name,doctor_qualification,registration_number,clinic_name,clinic_address,clinic_phone,items,instructions,next_visit_date,created_at").eq("patient_id",id).eq("practice_id",member.practice_id).order("created_at",{ascending:false}).limit(30),
    supabase.from("practice_prescription_brands").select("id,brand_name,strength").eq("practice_id",member.practice_id).order("brand_name"),
    supabase.from("practice_prescription_clinics").select("clinic_address,clinic_phone").eq("practice_id",member.practice_id).maybeSingle(),
    supabase.from("practice_prescription_doctors").select("doctor_name,qualification,registration_number").eq("practice_id",member.practice_id).eq("user_id",user.id).maybeSingle()
  ]);
  // Prescription history is an optional add-on: a read failure must not block access
  // to the patient's core chart, notes, appointments, or radiographs.
  const prescriptionHistoryUnavailable=Boolean(prescriptionsError);
  if(prescriptionsError){
    console.error("[PatientWorkspace] Prescription history could not be loaded",{
      patientId:id,code:prescriptionsError.code,message:prescriptionsError.message
    });
  }
  const doctorName=String(user.user_metadata?.full_name??user.user_metadata?.name??user.email??"Clinic dentist");
  const canPrescribe=["owner","admin","dentist"].includes(member.role);
  const [notesResult,appointmentResult] = await Promise.all([
    supabase.from("clinical_notes").select("id,subjective,objective,assessment,plan_text,prescription_summary,signed,created_at,author_user_id")
      .eq("patient_id",id).eq("practice_id",member.practice_id).order("created_at",{ascending:false}).limit(30),
    supabase.from("appointments").select("starts_at,reason").eq("patient_id",id).eq("practice_id",member.practice_id)
      .in("status",["scheduled","arrived"]).gte("starts_at",new Date().toISOString()).order("starts_at",{ascending:true}).limit(1).maybeSingle()
  ]);
  if(notesResult.error){
    console.error("[PatientWorkspace] Clinical notes could not be loaded",{patientId:id,code:notesResult.error.code,message:notesResult.error.message});
    throw new Error("Clinical notes could not be loaded safely. Please retry; no missing notes are being assumed.");
  }
  if(appointmentResult.error){
    console.error("[PatientWorkspace] Next appointment could not be loaded",{patientId:id,code:appointmentResult.error.code,message:appointmentResult.error.message});
    throw new Error("The next appointment status could not be verified. Please retry.");
  }
  // Keep the full append-only examination audit visible for long-term patients.
  const chartEvents: Array<{
    id:string; session_id:string; event_type:string; old_fdi_code:string|null; new_fdi_code:string;
    old_surface_code:string|null; new_surface_code:string; old_finding_code:string|null; new_finding_code:string;
    old_lifecycle_state:string|null; new_lifecycle_state:string;
    old_notes:string|null; new_notes:string; occurred_at:string;
  }> = [];
  const chartEventPageSize=200;
  for(let from=0;;from+=chartEventPageSize){
    const {data:page,error:eventError}=await supabase.from("tooth_surface_item_events")
      .select("id,session_id,event_type,old_fdi_code,new_fdi_code,old_surface_code,new_surface_code,old_finding_code,new_finding_code,old_lifecycle_state,new_lifecycle_state,old_notes,new_notes,occurred_at")
      .eq("patient_id",id).eq("practice_id",member.practice_id)
      .order("occurred_at",{ascending:false}).order("id",{ascending:false})
      .range(from,from+chartEventPageSize-1);
    if(eventError){
      console.error("[PatientWorkspace] FDI chart history could not be loaded",{patientId:id,code:eventError.code,message:eventError.message});
      throw new Error("The FDI chart history is unavailable. Please verify the clinical history migration and clinic access.");
    }
    chartEvents.push(...(page??[]));
    if(!page||page.length<chartEventPageSize)break;
  }
  const {data:chartSessions,error:sessionListError}=await supabase.from("tooth_chart_sessions")
    .select("id,examination_date,title,status,created_at,copied_from_session_id")
    .eq("patient_id",id).eq("practice_id",member.practice_id)
    .order("examination_date",{ascending:false}).order("created_at",{ascending:false});
  if(sessionListError) {
    console.error("[PatientWorkspace] Dated chart sessions could not be loaded",{patientId:id,code:sessionListError.code,message:sessionListError.message});
    throw new Error("Dated dental examinations could not be loaded safely. Please verify migration 0029 and clinic access.");
  }
  // Patient-wide events must be resolved to their owning dated examination.
  const chartSessionById=new Map((chartSessions??[]).map(session=>[session.id,session]));
  const activeSession=(chartSessions??[]).find(session=>session.id===query.session)??chartSessions?.[0]??null;
  const activeSessionIndex=activeSession?(chartSessions??[]).findIndex(session=>session.id===activeSession.id):-1;
  const previousSession=activeSessionIndex>=0?(chartSessions??[])[activeSessionIndex+1]??null:null;

  // Page through the complete current-state chart. A fixed latest-200 limit can
  // hide older teeth/findings for long-term patients.
  const surfaceItems: Array<{
    id:string; dentition_type:string; fdi_code:string; surface_code:string;
    finding_code:string; lifecycle_state:string; notes:string|null; created_at:string; updated_at:string;
  }> = [];
  const surfacePageSize = 200;
  for (let from = 0; ; from += surfacePageSize) {
    const {data:page,error:surfaceError} = await supabase.from("tooth_surface_items")
      .select("id,dentition_type,fdi_code,surface_code,finding_code,lifecycle_state,notes,created_at,updated_at")
      .eq("patient_id",id).eq("practice_id",member.practice_id)
      .eq("session_id",activeSession?.id??"00000000-0000-0000-0000-000000000000")
      .order("updated_at",{ascending:false}).order("id",{ascending:false})
      .range(from,from+surfacePageSize-1);
    if(surfaceError) {
      console.error("[PatientWorkspace] FDI surface chart could not be loaded", {
        patientId:id, code:surfaceError.code, message:surfaceError.message
      });
      throw new Error("The FDI surface chart could not be loaded safely. No chart entries are being assumed absent.");
    }
    surfaceItems.push(...(page??[]));
    if(!page || page.length<surfacePageSize) break;
  }
  const previousSurfaceItems: Array<{
    id:string; dentition_type:string; fdi_code:string; surface_code:string;
    finding_code:string; lifecycle_state:string; notes:string|null; updated_at:string;
  }> = [];
  if(previousSession) {
    for(let from=0;;from+=surfacePageSize) {
      const {data:page,error:previousSurfaceError}=await supabase.from("tooth_surface_items")
        .select("id,dentition_type,fdi_code,surface_code,finding_code,lifecycle_state,notes,updated_at")
        .eq("patient_id",id).eq("practice_id",member.practice_id).eq("session_id",previousSession.id)
        .order("fdi_code",{ascending:true}).order("id",{ascending:true})
        .range(from,from+surfacePageSize-1);
      if(previousSurfaceError) {
        console.error("[PatientWorkspace] Previous FDI examination could not be loaded",{patientId:id,sessionId:previousSession.id,code:previousSurfaceError.code,message:previousSurfaceError.message});
        throw new Error("The previous dental examination could not be loaded safely. Comparison is unavailable.");
      }
      previousSurfaceItems.push(...(page??[]));
      if(!page||page.length<surfacePageSize)break;
    }
  }
  const notes=notesResult.data;
  const nextAppointment=appointmentResult.data;

  // Load every radiograph in stable pages so an older same-tooth image is not
  // silently omitted by a fixed latest-30 limit.
  const radiographs: Array<{
    id: string; storage_path: string; original_file_name: string;
    mime_type: string; file_size_bytes: number; fdi_code: string;
    notes: string | null; created_at: string; tooth_chart_session_id: string | null;
  }> = [];
  const radiographPageSize = 100;
  for (let from = 0; ; from += radiographPageSize) {
    const { data: page, error: radiographError } = await supabase
      .from("patient_radiographs")
      .select("id,storage_path,original_file_name,mime_type,file_size_bytes,fdi_code,notes,created_at,tooth_chart_session_id")
      .eq("patient_id", id)
      .eq("practice_id", member.practice_id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + radiographPageSize - 1);
    if (radiographError) {
      throw new Error("Unable to load this patient's radiographs safely.");
    }
    radiographs.push(...(page ?? []));
    if (!page || page.length < radiographPageSize) break;
  }

  const signedRadiographs = await Promise.all((radiographs ?? []).map(async item => {
    const {data, error} = await supabase.storage.from("pocketdental-rvg").createSignedUrl(item.storage_path,3600);
    if (error || !data?.signedUrl) {
      console.error("[PatientWorkspace] Radiograph signing failed", {
        patientId: id,
        radiographId: item.id,
        code: error?.name,
        message: error?.message ?? "No signed URL returned",
      });
      throw new Error("A patient radiograph could not be securely opened. The image list is unavailable until storage access is restored.");
    }
    return {...item,signed_url:data.signedUrl};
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
    {query.surface && <div className="patients-success" role="status">FDI surface findings saved successfully.</div>}
    {query.rvg && <div className="patients-success" role="status">Patient X-ray image uploaded successfully.</div>}
    <section id="cw-patient-overview" className="patients-card"><div className="patients-card-head"><div><h2>Patient overview</h2><p>{patient.gender ?? "Gender not recorded"}{patient.date_of_birth ? " · DOB "+patient.date_of_birth : ""}</p></div></div>
      <div className="clinical-overview"><div><b>Address</b><span>{patient.address || "Not recorded"}</span></div><div><b>Emergency contact</b><span>{patient.emergency_contact || "Not recorded"}</span></div><div><b>Medical alerts</b><span>{patient.medical_alerts?.length ? patient.medical_alerts.join(", ") : "None recorded"}</span></div></div>
    </section>
    <section className="patients-card patient-chart-rvg-card">
      <div className="patients-card-head"><div><h2>Dental chart and patient imaging</h2><p>Review the same patient's 2D FDI chart and tagged RVG images together.</p></div></div>
      <section id="cw-examinations" className="fdi-history" aria-label="Dated examinations">
        <h4>Dated dental examinations</h4>
        {activeSession ? <div className="fdi-history-list">
          <article><b>{new Date(activeSession.examination_date+"T00:00:00").toLocaleDateString("en-IN",{dateStyle:"long"})} · {activeSession.title||"Dental examination"}</b>
            <em data-state={activeSession.status}>{activeSession.status==="SIGNED"?"Signed":"Open · editable"}</em>
            {activeSession.title.startsWith("Legacy chart import")&&<small>Imported existing chart. Original examination date was not available; this date is the import date, not a historical clinical date.</small>}
          </article>
        </div> : <p className="patient-empty">No dated examination exists yet. Create the first examination to begin session-based charting.</p>}
        {(chartSessions??[]).length>1&&<div className="fdi-session-links">{chartSessions!.map(session=><Link key={session.id} href={`/patients/${id}?session=${session.id}`} className={session.id===activeSession?.id?"fdi-handoff-link is-active":"fdi-handoff-link"}>{new Date(session.examination_date+"T00:00:00").toLocaleDateString("en-IN")} · {session.title||session.status}</Link>)}</div>}
        {canEditChart&&activeSession?.status==="OPEN"&&<form id="cw-sign-examination" action={signToothChartSession} className="clinical-form">
          <input type="hidden" name="patient_id" value={id}/>
          <input type="hidden" name="session_id" value={activeSession.id}/>
          <p className="patients-footnote">Signing freezes this examination. Review the copied findings and notes before signing; ordinary edits will no longer be allowed.</p>
          <button className="patient-submit" type="submit">Sign and lock this examination</button>
        </form>}
        {canEditChart&&<form id="cw-examination-create" action={createToothChartSession} className="clinical-form">
          <input type="hidden" name="patient_id" value={id}/>
          <label>New examination date<input name="examination_date" type="date" required max={new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"})} defaultValue={new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"})}/></label>
          <ExaminationTitleField />
          <label>Copy forward from<select name="source_session_id" defaultValue={activeSession?.id??""}><option value="">Start with a blank chart</option>{(chartSessions??[]).map(session=><option key={session.id} value={session.id}>{new Date(session.examination_date+"T00:00:00").toLocaleDateString("en-IN")} · {session.title||session.status}</option>)}</select></label>
          <button className="patient-submit" type="submit">Create new examination</button>
          <p className="patients-footnote">Copy-forward creates new findings in this examination. Earlier examinations are not overwritten. Review copied findings before signing.</p>
        </form>}
      </section>
      <div className="patient-chart-rvg-layout">
        <section id="cw-fdi-chart" className="patient-chart-rvg-pane">
          <div className="patients-card-head"><div><h3>Surface-level findings and treatment status</h3><p>FDI notation · Multi-tooth selection · Existing, planned and completed records.</p></div></div>
          {query.savedToothChart==="1"&&<p className="fdi-save-confirmation" role="status">Dental chart saved successfully. Your selected tooth selection has been restored.</p>}{activeSession ? <FdiSurfaceChart patientId={id} sessionId={activeSession.id} sessionStatus={activeSession.status} items={(surfaceItems ?? []).map(item=>({...item,notes:item.notes??""}))} radiographs={signedRadiographs.filter((item): item is NonNullable<typeof item> => item !== null).map(item=>({...item,notes:item.notes??""}))} canEdit={canEditChart} canBill={canBill} initialToothFilter={query.rvgTooth??""} initialSelectedTeeth={query.selectedTeeth??""} initialSelectedDentition={query.selectedDentition??""} initialSelectedSurface={query.selectedSurface??""}/> : <p className="patient-empty">Create a dated examination to display the FDI chart.</p>}
        </section>
        <section className="patient-chart-rvg-pane" id="rvg-images">
          <div className="patients-card-head"><div><h3>RVG and dental imaging</h3><p>Same-patient private X-rays · FDI tooth tagging · Image adjustments.</p></div></div>
          <PatientRadiographs key={query.rvgTooth??"all"} patientId={id} items={signedRadiographs.filter((item): item is NonNullable<typeof item> => item !== null).map(item=>({...item,notes:item.notes??""}))} canUpload={canUploadRadiographs} initialToothFilter={query.rvgTooth??""} activeSessionId={activeSession?.status==="OPEN"?activeSession.id:""}/>
        </section>
      </div>
      <div id="cw-comparison">{activeSession&&<FdiChartComparison current={activeSession} previous={previousSession} currentItems={surfaceItems} previousItems={previousSurfaceItems} currentRadiographs={signedRadiographs.filter(item=>item?.tooth_chart_session_id===activeSession.id)} previousRadiographs={signedRadiographs.filter(item=>item?.tooth_chart_session_id===previousSession?.id)}/>}</div>
      <div id="cw-chart-history" className="fdi-history"><h4>FDI chart change history · all examinations</h4>
        <p className="patients-footnote">Patient-wide audit history. Each event identifies its dated examination; the chart and comparison above show only the selected examination.</p>
        {(chartEvents??[]).length?<div className="fdi-history-list">{(chartEvents??[]).map(event=>{ const owningSession=chartSessionById.get(event.session_id); return <article key={event.id}>
          <b>#{event.new_fdi_code} · {event.new_surface_code==="WHOLE"?"Whole tooth":event.new_surface_code}</b>
          <span>{event.event_type==="CREATED"?"Finding recorded":"Finding updated"} · {event.new_finding_code.replaceAll("_"," ")}</span>
          <small>Examination: {owningSession?`${new Date(owningSession.examination_date+"T00:00:00").toLocaleDateString("en-IN")} · ${owningSession.title||"Dental examination"}`:"Session details unavailable"}</small>
          {owningSession&&<Link className="fdi-handoff-link" href={`/patients/${id}?session=${owningSession.id}`}>Open this examination chart →</Link>}
          {event.event_type==="UPDATED"&&(event.old_fdi_code!==event.new_fdi_code||event.old_surface_code!==event.new_surface_code||event.old_finding_code!==event.new_finding_code)&&<small>Previous entry: #{event.old_fdi_code??event.new_fdi_code} · {event.old_surface_code==="WHOLE"?"Whole tooth":event.old_surface_code??event.new_surface_code} · {(event.old_finding_code??event.new_finding_code).replaceAll("_"," ")}</small>}
          <em data-state={event.new_lifecycle_state}>{event.old_lifecycle_state?event.old_lifecycle_state+" → ":""}{event.new_lifecycle_state}</em>
          {event.event_type==="UPDATED"&&event.old_notes!==null&&event.old_notes!==event.new_notes&&<small>Previous note: {event.old_notes||"No note"}</small>}
          {event.new_notes&&<small>Current note: {event.new_notes}</small>}
          <small>{new Date(event.occurred_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} · Clinician action</small>
        </article>; })}</div>:<p className="patient-empty">No chart history events recorded yet. New surface-chart saves will appear here after the history migration is applied.</p>}
      </div>
    </section>

    <div id="cw-prescription"><PrescriptionBuilder patientId={id} patientName={patient.full_name} patientPhone={patient.phone??""} clinicName={practice?.name??"Dental clinic"} doctorName={doctorName} canPrescribe={canPrescribe} brands={prescriptionBrands??[]} profile={{clinic_address:prescriptionClinic?.clinic_address??"",clinic_phone:prescriptionClinic?.clinic_phone??"",doctor_name:prescriptionDoctor?.doctor_name??doctorName,qualification:prescriptionDoctor?.qualification??"",registration_number:prescriptionDoctor?.registration_number??""}} savedPrescription={query.prescription==="1"?(prescriptions?.[0]??null):null}/></div>
    <div id="cw-prescription-history"><PrescriptionHistory prescriptions={prescriptions??[]} unavailable={prescriptionHistoryUnavailable}/></div>
    {canAddNote && <section id="cw-add-note" className="patients-card"><div className="patients-card-head"><div><h2>Add clinical note</h2><p>New notes are saved as unsigned entries. Existing notes are not overwritten.</p></div></div>
      <form action={addClinicalNote} className="clinical-form"><input type="hidden" name="patient_id" value={id}/>
        <ClinicalNoteField name="subjective" label="Subjective / patient complaint" suggestions={["Pain in tooth / region (specify tooth and duration).","Sensitivity to cold / hot / sweet.","Pain on chewing or biting.","Food lodgement between teeth.","Swelling in gums / face (specify site and duration).","Bleeding gums while brushing.","Bad breath / unpleasant taste.","Broken or fractured tooth.","Difficulty in opening mouth / chewing.","Routine dental check-up; no specific complaint.","Follow-up visit after dental treatment."]}/>
        <ClinicalNoteField name="objective" label="Objective / examination findings" suggestions={["Extraoral examination: facial symmetry maintained; no visible swelling.","Intraoral examination: oral mucosa appears within normal limits.","Visible plaque and calculus deposits present.","Gingival inflammation / erythema noted.","Dental caries noted; record tooth number and surfaces.","Existing restoration present; check marginal integrity.","Tenderness on percussion present (record tooth).","Tooth mobility present (record grade and tooth).","Soft-tissue swelling / sinus opening noted (record site).","Missing tooth / teeth noted (record FDI numbers).","Radiographic examination advised / reviewed; record findings."]}/>
        <ClinicalNoteField name="assessment" label="Assessment / diagnosis" suggestions={["Dental caries (record tooth and surfaces).","Deep dental caries; pulpal status requires assessment.","Reversible pulpitis (based on clinical findings).","Irreversible pulpitis (based on clinical findings).","Pulp necrosis / non-vital tooth (tests and imaging to correlate).","Apical periodontitis (record symptoms and radiographic findings).","Gingivitis.","Periodontitis (record stage / grade after periodontal assessment).","Dental attrition / abrasion / erosion.","Fractured tooth / fractured restoration.","Partially erupted third molar / pericoronitis (if clinically confirmed).","Partially edentulous / completely edentulous state."]}/>
        <ClinicalNoteField name="plan_text" label="Plan" suggestions={["Explain findings and discuss treatment options with the patient.","Oral hygiene instructions and brushing technique demonstrated.","Professional scaling and polishing advised.","Restoration planned; confirm tooth and material after examination.","Pulp vitality tests and indicated radiograph before finalising treatment.","Endodontic treatment planned if confirmed by clinical and radiographic assessment.","Extraction advised only after assessment, discussion and consent.","Crown / prosthetic rehabilitation to be considered after required treatment.","Review after treatment; monitor symptoms and healing.","Review in 3–7 days or earlier if symptoms worsen.","Refer to an appropriate specialist for further evaluation."]}/>
        <button className="patient-submit" type="submit">Save unsigned clinical note</button>
      </form>
    </section>}
    <section id="cw-clinical-history" className="patients-card"><div className="patients-card-head"><div><h2>Clinical history</h2><p>Latest 30 entries · Append-only notes</p></div></div>
      {(notes ?? []).length ? <div className="clinical-note-list">{(notes ?? []).map(note=><article className="clinical-note" key={note.id}><div><strong>{new Date(note.created_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})}</strong><span>{note.signed ? "Signed" : "Unsigned"}</span></div>
        {note.subjective && <p><b>Subjective:</b> {note.subjective}</p>}{note.objective && <p><b>Objective:</b> {note.objective}</p>}{note.assessment && <p><b>Assessment:</b> {note.assessment}</p>}{note.plan_text && <p><b>Plan:</b> {note.plan_text}</p>}{note.prescription_summary && <p><b>Prescription:</b> {note.prescription_summary}</p>}
      </article>)}</div> : <p className="patient-empty">No clinical notes have been recorded.</p>}
    </section>
    <p className="patients-footnote">Clinical information is scoped to this clinic. This workspace does not replace clinical judgement or a verified medical record workflow.</p>
    <ClinicalWorkspaceHelp />
  </main>;
}
