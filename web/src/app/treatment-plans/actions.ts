"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getActivePractice } from "@/lib/active-practice";
async function context(){
 const supabase=await createClient(); const {data:{user}}=await supabase.auth.getUser(); if(!user) redirect("/login");
 const {membership}=await getActivePractice(supabase,user.id);
 if(!membership) throw new Error("No active clinic membership was found.");
 return {supabase,user,memberships:[membership]};
}
function clinicRole(memberships:Array<{practice_id:string;role:string}>,practiceId:string){
 const member=memberships.find(candidate=>candidate.practice_id===practiceId);
 if(!member||![ "owner","admin","dentist" ].includes(member.role)) throw new Error("Your role in this patient's clinic cannot manage treatment plans.");
 return member;
}
function rupeesToPaise(value:string){const v=value.trim().replace(/[₹,\s]/g,"");if(!/^\d{1,8}(\.\d{1,2})?$/.test(v))throw new Error("Enter a valid amount in rupees.");const n=Math.round(Number(v)*100);if(!Number.isSafeInteger(n)||n>1000000000)throw new Error("Treatment fee is outside the allowed range.");return n;}
export async function createTreatmentPlan(fd:FormData){
 const {supabase,user,memberships}=await context();
 const submissionKey=String(fd.get("submission_key")??"").trim();
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(submissionKey))throw new Error("This form has expired. Refresh the page and try again.");
 const sourceSurfaceItemId=String(fd.get("source_surface_item_id")??"").trim();
 const patientId=String(fd.get("patient_id")??"").trim(),title=String(fd.get("title")??"").trim(),fdi=String(fd.get("fdi_code")??"").trim(),procedure=String(fd.get("procedure_name")??"").trim(),doctor=String(fd.get("doctor_name")??"").trim(),fee=rupeesToPaise(String(fd.get("unit_fee_rupees")??"0")),gst=Number(fd.get("gst_percent")??0),planned=Number(fd.get("sittings_planned")??1),consent=String(fd.get("consent_signed_by")??"").trim();
 if(!patientId||title.length<2||title.length>160||procedure.length<2||procedure.length>120||doctor.length>100)throw new Error("Please complete the required treatment details.");
 if(fdi&&!/^(1[1-8]|2[1-8]|3[1-8]|4[1-8]|[5-8][1-5])$/.test(fdi))throw new Error("Enter a valid FDI tooth number.");
 if(!Number.isFinite(gst)||gst<0||gst>28||!Number.isInteger(gst*100))throw new Error("GST must be between 0 and 28 percent.");
 if(!Number.isInteger(planned)||planned<1||planned>50)throw new Error("Sittings must be between 1 and 50.");
 const {data:patient,error:pe}=await supabase.from("patients").select("id,practice_id,branch_id").eq("id",patientId).in("practice_id",memberships.map(candidate=>candidate.practice_id)).is("archived_at",null).maybeSingle();if(pe||!patient)throw new Error("Select an active patient from a clinic available to this account.");const member=clinicRole(memberships,patient.practice_id);
 if(sourceSurfaceItemId){
  const {data:source,error:sourceError}=await supabase.from("tooth_surface_items").select("id,patient_id,fdi_code,lifecycle_state").eq("id",sourceSurfaceItemId).eq("practice_id",member.practice_id).eq("patient_id",patientId).maybeSingle();
  if(sourceError||!source||source.lifecycle_state!=="PLANNED"||source.fdi_code!==fdi)throw new Error("The linked FDI chart entry is not a planned finding for this patient.");
 }
 const {data:plan,error}=await supabase.from("treatment_plans").insert({practice_id:member.practice_id,branch_id:patient.branch_id,patient_id:patientId,doctor_name:doctor,title,fdi_code:fdi,procedure_name:procedure,unit_fee_paise:fee,gst_bps:Math.round(gst*100),sittings_planned:planned,sittings_completed:0,status:"PROPOSED",consent_signed_by:"",consent_signed_at:null,created_by:user.id,submission_key:submissionKey,source_surface_item_id:sourceSurfaceItemId||null}).select("id").single();
 if(error?.code==="23505")redirect("/treatment-plans?duplicate=1&patient="+encodeURIComponent(patientId));
 if(error)throw new Error("Could not save treatment plan: "+error.message);
 if(consent){
  const {error:activationError}=await supabase.rpc("transition_treatment_plan",{target_plan_id:plan.id,transition_action:"activate",consent_signer:consent});
  if(activationError)throw new Error("Treatment plan was saved as proposed, but consent activation failed: "+activationError.message);
 }
 await supabase.from("audit_logs").insert({practice_id:member.practice_id,actor_user_id:user.id,action:"treatment_plan_created",entity_type:"treatment_plan",entity_id:plan.id,details:{patient_id:patientId,status:consent?"ACTIVE":"PROPOSED"}});
 revalidatePath("/treatment-plans");redirect("/treatment-plans?created=1&patient="+encodeURIComponent(patientId));
}
export async function advanceTreatmentSitting(fd:FormData){
 const {supabase,user,memberships}=await context();
 const id=String(fd.get("plan_id")??""),signer=String(fd.get("consent_signed_by")??"").trim();
 const {data:p,error:re}=await supabase.from("treatment_plans").select("id,practice_id,patient_id,sittings_planned,sittings_completed,status,consent_signed_by").eq("id",id).in("practice_id",memberships.map(candidate=>candidate.practice_id)).maybeSingle();
 if(re||!p)throw new Error("Treatment plan was not found in a clinic available to this account.");
 const member=clinicRole(memberships,p.practice_id);if(p.status==="COMPLETED")throw new Error("This treatment plan is already completed.");
 if(!p.consent_signed_by){if(!signer||signer.length>120)throw new Error("Record the patient or guardian consent signer before starting treatment.");const {data:activated,error:activationError}=await supabase.rpc("transition_treatment_plan",{target_plan_id:id,transition_action:"activate",consent_signer:signer});if(activationError||!activated)throw new Error("Consent could not be recorded. "+(activationError?.message??"Refresh and try again."));await supabase.from("audit_logs").insert({practice_id:member.practice_id,actor_user_id:user.id,action:"treatment_consent_recorded",entity_type:"treatment_plan",entity_id:id,details:{consent_signed_by:signer}});revalidatePath("/treatment-plans");redirect("/treatment-plans?updated=1&patient="+encodeURIComponent(p.patient_id));}
 if(p.status!=="ACTIVE"||!p.consent_signed_by)throw new Error("This plan is not active with recorded consent. Refresh and verify the treatment status before recording a sitting.");
 const {data:transition,error:transitionError}=await supabase.rpc("transition_treatment_plan",{target_plan_id:id,transition_action:"advance",consent_signer:""});
 if(transitionError||!transition)throw new Error("Treatment progress could not be updated. "+(transitionError?.message??"Refresh and verify the plan before retrying."));
 const result=transition as {sittings_completed:number;status:string};
 await supabase.from("audit_logs").insert({practice_id:member.practice_id,actor_user_id:user.id,action:"treatment_sitting_completed",entity_type:"treatment_plan",entity_id:id,details:{sittings_completed:result.sittings_completed,status:result.status}});
 revalidatePath("/treatment-plans");redirect("/treatment-plans?updated=1&patient="+encodeURIComponent(p.patient_id));
}
