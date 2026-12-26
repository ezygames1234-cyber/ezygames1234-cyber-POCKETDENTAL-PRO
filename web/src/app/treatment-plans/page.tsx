import Link from "next/link";
import {randomUUID} from "node:crypto";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import {getActivePractice} from "@/lib/active-practice";
import {createTreatmentPlan,advanceTreatmentSitting} from "./actions";
import SearchablePicker from "../components/SearchablePicker";
const planTitles=["Comprehensive oral rehabilitation","Emergency pain relief","Preventive dental care","Caries control and restorations","Root canal treatment and restoration","Extraction and replacement","Periodontal treatment","Prosthetic rehabilitation","Fixed prosthodontic treatment","Removable prosthodontic treatment","Implant rehabilitation","Orthodontic treatment","Paediatric dental care","Oral surgery","Cosmetic smile rehabilitation","Occlusal rehabilitation","Full mouth rehabilitation","Maintenance and review plan"];
const procedures=["Oral examination and treatment planning","Scaling and polishing","Root planing / periodontal debridement","Fluoride application","Pit and fissure sealant","Composite restoration","Glass ionomer cement (GIC) restoration","Amalgam restoration / replacement","Indirect pulp capping","Direct pulp capping","Pulpotomy","Pulpectomy","Root canal treatment (RCT)","Re-RCT","Apicoectomy","Post and core build-up","Tooth-coloured filling","Temporary restoration","Crown preparation and cementation","PFM crown","Zirconia crown","E-max / all-ceramic crown","Full metal crown","Bridge preparation and cementation","Veneer","Inlay / onlay","Complete denture","Removable partial denture","Cast partial denture","Flexible denture","Denture reline / repair","Dental implant placement","Implant crown","Implant-supported bridge","Simple extraction","Surgical extraction","Wisdom tooth removal","Alveoloplasty","Cyst enucleation","Frenectomy","Biopsy","Gingivectomy","Flap surgery","Splinting of mobile teeth","Night guard / occlusal splint","Orthodontic consultation","Fixed orthodontic appliance","Clear aligner therapy","Retainer delivery","Space maintainer","Paediatric extraction","Stainless steel crown","Pulp therapy for primary tooth","Teeth whitening","Smile design","Diastema closure","Occlusal adjustment","TMJ evaluation and management","Review and maintenance visit"];
function suggestedPlanTitle(procedure:string|undefined){
 const value=(procedure??"").toLowerCase();
 if(/root canal|re-rct|pulp|apico|post and core/.test(value))return "Root canal treatment and restoration";
 if(/extract|wisdom|alveol|cyst|frenectomy|biopsy/.test(value))return "Extraction and replacement";
 if(/scal|periodont|gingiv|flap|root plan/.test(value))return "Periodontal treatment";
 if(/crown|bridge|denture|prosthe|veneer|inlay|implant/.test(value))return "Prosthetic rehabilitation";
 if(/orthodont|aligner|retainer|space maintainer/.test(value))return "Orthodontic treatment";
 if(/paediatric|primary|stainless steel/.test(value))return "Paediatric dental care";
 if(/whiten|smile|diastema/.test(value))return "Cosmetic smile rehabilitation";
 if(/restor|filling|caries|composite|glass ionomer|gic|amalgam/.test(value))return "Caries control and restorations";
 return "";
}
function suggestedProcedure(procedure:string|undefined){
 const value=(procedure??"").trim().toLowerCase();
 return procedures.find(item=>item.toLowerCase()===value)??"";
}
const money=(p:number)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(p/100);
const labels:Record<string,string>={PROPOSED:"Proposed estimate",ACTIVE:"Active",COMPLETED:"Completed"};
export default async function TreatmentPlansPage({searchParams}:{searchParams:Promise<{created?:string;updated?:string;duplicate?:string;patient?:string;tooth?:string;procedure?:string;surface?:string;source?:string}>}){
 const supabase=await createClient();const {data:{user},error:ae}=await supabase.auth.getUser();if(ae||!user)redirect("/login");
 const {membership}=await getActivePractice(supabase,user.id);if(!membership)redirect("/license-status");
 const memberships=[membership];
 const practiceIds=memberships.map(member=>member.practice_id);
 const manageablePracticeIds=memberships.filter(member=>["owner","admin","dentist"].includes(member.role)).map(member=>member.practice_id);
 const roleByPractice=new Map(memberships.map(member=>[member.practice_id,member.role]));
 const [patientsResult,plansResult,q]=await Promise.all([
  supabase.from("patients").select("id,practice_id,full_name,patient_code").in("practice_id",practiceIds).is("archived_at",null).order("full_name"),
  supabase.from("treatment_plans").select("id,practice_id,patient_id,title,fdi_code,procedure_name,doctor_name,unit_fee_paise,gst_bps,sittings_planned,sittings_completed,status,consent_signed_by,source_surface_item_id,created_at").in("practice_id",practiceIds).order("created_at",{ascending:false}).limit(100),
  searchParams
 ]);
 if(patientsResult.error){
  console.error("[TreatmentPlans] Patient list could not be loaded",{code:patientsResult.error.code,message:patientsResult.error.message});
  throw new Error("Patient list could not be loaded safely. Please retry before creating a treatment plan.");
 }
 if(plansResult.error){
  console.error("[TreatmentPlans] Treatment plans could not be loaded",{code:plansResult.error.code,message:plansResult.error.message});
  throw new Error("Treatment plan history could not be loaded safely. Please retry; no missing plans are being assumed.");
 }
 const patients=patientsResult.data??[],plans=plansResult.data??[];
 const manageablePatients=patients.filter(patient=>manageablePracticeIds.includes(patient.practice_id));
 const names=new Map(patients.map(p=>[p.id,p.full_name]));
 const sourceIds=[...new Set((plans??[]).map(p=>p.source_surface_item_id).filter((id):id is string=>Boolean(id)))];
 const sourceResult=sourceIds.length?await supabase.from("tooth_surface_items").select("id,surface_code,finding_code,session_id").in("practice_id",practiceIds).in("id",sourceIds):{data:[],error:null};
 if(sourceResult.error){
  console.error("[TreatmentPlans] Linked chart entries could not be loaded",{code:sourceResult.error.code,message:sourceResult.error.message});
  throw new Error("Linked FDI chart details could not be verified. Please retry before reviewing treatment plans.");
 }
 const sourceSessionIds=[...new Set((sourceResult.data??[]).map(item=>item.session_id).filter((id):id is string=>Boolean(id)))];
 const sourceSessionsResult=sourceSessionIds.length?await supabase.from("tooth_chart_sessions").select("id,examination_date,title").in("practice_id",practiceIds).in("id",sourceSessionIds):{data:[],error:null};
 if(sourceSessionsResult.error){
  console.error("[TreatmentPlans] Linked examination dates could not be loaded",{code:sourceSessionsResult.error.code,message:sourceSessionsResult.error.message});
  throw new Error("Linked examination dates could not be verified. Please retry before reviewing treatment plans.");
 }
 const sourceById=new Map((sourceResult.data??[]).map(item=>[item.id,item]));
 const sourceSessionById=new Map((sourceSessionsResult.data??[]).map(session=>[session.id,session]));
 const canManage=manageablePracticeIds.length>0;
 const returnPatientId=q.patient&&patients.some(patient=>patient.id===q.patient)?q.patient:"";
 const workspaceHref=returnPatientId?`/patients/${returnPatientId}`:"/";
 return <main className="patients-shell"><header className="patients-header"><div><Link href={workspaceHref} className="patients-back">← Back to workspace</Link><p className="patients-eyebrow">CLINIC OPERATIONS</p><h1>Treatment plans</h1><p className="patients-subtitle">Estimates, consent and treatment sitting progress.</p></div><span className="patients-count">{plans?.length??0} plans</span></header>
 {q.created&&<div className="patients-success" role="status">Treatment plan created successfully.</div>}{q.updated&&<div className="patients-success" role="status">Treatment progress updated.</div>}{q.duplicate&&<div className="patients-success" role="status">This form was already submitted. No additional treatment plan was created.</div>}
 {canManage&&<section className="patients-card"><div className="patients-card-head"><div><h2>Create treatment plan</h2><p>Save an estimate. Record consent to activate the plan.</p>{q.source&&<p className="patients-success">Prefilled from FDI {q.tooth??"—"} · {q.surface==="WHOLE"?"Whole tooth":q.surface?`Surface ${q.surface}`:"surface not specified"} · {q.procedure??"Clinical finding"}. Verify before saving.</p>}</div></div><form action={createTreatmentPlan} className="patient-form">
 <input type="hidden" name="submission_key" value={randomUUID()}/><input type="hidden" name="source_surface_item_id" value={q.source??""}/>
 <div><label>Patient *</label><select name="patient_id" required defaultValue={q.patient??""}><option value="" disabled>Select patient</option>{(manageablePatients??[]).map(p=><option key={p.id} value={p.id}>{p.full_name} · {p.patient_code??"No code"}</option>)}</select></div>
 <SearchablePicker name="title" label="Plan title *" options={planTitles} defaultValue={suggestedPlanTitle(q.procedure)} placeholder="Search, select or type a plan title" maxLength={160} required hint="Predefined Indian dental treatment plans are available; custom titles are also accepted." />
 <SearchablePicker name="procedure_name" label="Procedure *" options={procedures} defaultValue={suggestedProcedure(q.procedure)} placeholder="Search, select or type a procedure" maxLength={120} required hint="Predefined dental procedures are available; custom procedures are also accepted." />
 <div><label>FDI tooth number</label><input name="fdi_code" maxLength={2} defaultValue={q.tooth??""} placeholder="e.g. 46"/></div>
 <div><label>Doctor name</label><input name="doctor_name" maxLength={100} placeholder="Treating dentist"/></div>
 <div><label>Fee (₹)</label><input name="unit_fee_rupees" inputMode="decimal" defaultValue="0" required/></div>
 <div><label>GST (%)</label><input name="gst_percent" type="number" min="0" max="28" step="0.01" defaultValue="0" required/></div>
 <div><label>Planned sittings</label><input name="sittings_planned" type="number" min="1" max="50" defaultValue="1" required/></div>
 <div><label>Consent signed by</label><input name="consent_signed_by" maxLength={120} placeholder="Leave blank until signed"/></div>
 <div className="patient-form-wide"><button className="patient-submit" type="submit">Save treatment plan</button></div></form></section>}
 <section className="patients-card"><div className="patients-card-head"><div><h2>Clinic treatment plans</h2><p>Latest 100 plans · Consent and sitting status</p></div></div>
 {(plans??[]).length?<div className="clinical-note-list">{(plans??[]).map(p=>{const canManagePlan=["owner","admin","dentist"].includes(roleByPractice.get(p.practice_id)??"");const gst=Math.round(p.unit_fee_paise*p.gst_bps/10000);return <article className="clinical-note" key={p.id}><div><strong>{p.title}</strong><span>{labels[p.status]??p.status}</span></div>
 <p><b>Patient:</b> {names.get(p.patient_id)??"Patient record"} · <b>Tooth:</b> {p.fdi_code||"Not specified"} · <b>Surface:</b> {p.source_surface_item_id?(sourceById.get(p.source_surface_item_id)?.surface_code==="WHOLE"?"Whole tooth":sourceById.get(p.source_surface_item_id)?.surface_code??"Linked chart item"):"Not linked"}</p>{p.source_surface_item_id&&sourceById.get(p.source_surface_item_id)&&<p><b>Linked finding:</b> {sourceById.get(p.source_surface_item_id)?.finding_code.replaceAll("_"," ")} · <b>Examination:</b> {(()=>{const session=sourceSessionById.get(sourceById.get(p.source_surface_item_id)!.session_id);return session?new Date(session.examination_date+"T00:00:00").toLocaleDateString("en-IN")+" · "+(session.title||"Dated chart"):"Legacy / unavailable"})()}</p>}<p><b>Procedure:</b> {p.procedure_name} · <b>Doctor:</b> {p.doctor_name||"Not specified"}</p>
 <p><b>Fee:</b> {money(p.unit_fee_paise)} · <b>GST:</b> {p.gst_bps/100}% ({money(gst)}) · <b>Total:</b> {money(p.unit_fee_paise+gst)}</p><p><b>Sittings:</b> {p.sittings_completed} / {p.sittings_planned} · <b>Consent:</b> {p.consent_signed_by||"Not recorded"}</p>
 {canManagePlan&&p.status!=="COMPLETED"&&<form action={advanceTreatmentSitting} className="clinical-form"><input type="hidden" name="plan_id" value={p.id}/>{!p.consent_signed_by&&<label>Consent signer *<input name="consent_signed_by" maxLength={120} placeholder="Patient / guardian name" required/></label>}<button className="patient-submit" type="submit">{p.consent_signed_by?"Record next sitting":"Record consent & activate"}</button></form>}
 </article>})}</div>:<p className="patient-empty">No treatment plans yet. Create the first plan above.</p>}</section>
 <p className="patients-footnote">Treatment estimates are clinic workflow records. Verify applicable GST treatment and obtain documented patient consent under your clinic's approved process.</p></main>;
}
