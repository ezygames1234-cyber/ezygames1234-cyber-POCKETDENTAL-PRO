"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getActivePractice } from "@/lib/active-practice";

const conditions = ["HEALTHY","CARIES","RCT","CROWN","FILLING","EXTRACTED","IMPLANT","WATCH"];
const validFdi = (dentition: string, code: string) =>
  dentition === "ADULT" ? /^(1[1-8]|2[1-8]|3[1-8]|4[1-8])$/.test(code)
    : dentition === "PRIMARY" && /^(5[1-5]|6[1-5]|7[1-5]|8[1-5])$/.test(code);

async function clinicContext(patientId: string, allowed: string[]) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { membership } = await getActivePractice(supabase, user.id);
  if (!membership) throw new Error("No active clinic membership is available for this account.");
  const { data: patient, error: patientError } = await supabase.from("patients").select("id,practice_id")
    .eq("id", patientId).eq("practice_id", membership.practice_id).is("archived_at", null).maybeSingle();
  if (patientError || !patient) throw new Error("Patient not found in the active clinic.");
  if (!allowed.includes(membership.role)) throw new Error("Your role in this patient's clinic cannot perform this clinical action.");
  return { supabase, user, practiceId: membership.practice_id };
}

export async function saveToothState(formData: FormData) {
  let stage = "read_form";
  try {
    const patientId = String(formData.get("patient_id") ?? "");
    const dentition = String(formData.get("dentition_type") ?? "");
    const code = String(formData.get("fdi_code") ?? "");
    const condition = String(formData.get("condition_code") ?? "");
    const notes = String(formData.get("surface_notes") ?? "").trim();
    if (!validFdi(dentition, code) || !conditions.includes(condition) || notes.length > 1000) {
      throw new Error("Invalid tooth chart details.");
    }

    stage = "check_clinic_access";
    const { supabase, user, practiceId } = await clinicContext(patientId, ["owner","admin","dentist"]);

    stage = "save_tooth_state";
    const { error } = await supabase.from("tooth_states").upsert({
      practice_id: practiceId, patient_id: patientId, dentition_type: dentition,
      fdi_code: code, condition_code: condition, surface_notes: notes, updated_by: user.id,
      updated_at: new Date().toISOString()
    }, { onConflict: "patient_id,dentition_type,fdi_code" });
    if (error) {
      console.error("[DentalChart] tooth_states upsert failed", {
        code: error.code, message: error.message, details: error.details, hint: error.hint
      });
      throw new Error("Could not save tooth chart. " + error.message);
    }

    stage = "write_audit_log";
    const { error: auditError } = await supabase.from("audit_logs").insert({
      practice_id: practiceId, actor_user_id: user.id, action: "tooth_chart_updated",
      entity_type: "patient", entity_id: patientId, details: { fdi_code: code, condition }
    });
    if (auditError) {
      console.error("[DentalChart] audit log insert failed", {
        code: auditError.code, message: auditError.message, details: auditError.details, hint: auditError.hint
      });
    }

    stage = "revalidate";
    revalidatePath("/patients/" + patientId);
  } catch (error) {
    console.error("[DentalChart] saveToothState failed at stage " + stage, {
      message: error instanceof Error ? error.message : String(error)
    });
    throw error;
  }
  redirect("/patients/" + String(formData.get("patient_id")) + "?tooth=1");
}

export async function addClinicalNote(formData: FormData) {
  const patientId = String(formData.get("patient_id") ?? "");
  const fields = ["subjective","objective","assessment","plan_text","prescription_summary"] as const;
  const values = Object.fromEntries(fields.map(k => [k, String(formData.get(k) ?? "").trim()]));
  if (!fields.some(k => values[k]) || fields.some(k => values[k].length > 5000)) throw new Error("Enter clinical note details (maximum 5,000 characters per field).");
  const { supabase, user, practiceId } = await clinicContext(patientId, ["owner","admin","dentist","assistant"]);
  const { error } = await supabase.from("clinical_notes").insert({
    practice_id: practiceId, patient_id: patientId, author_user_id: user.id, ...values, signed: false
  });
  if (error) throw new Error("Could not save clinical note. " + error.message);
  await supabase.from("audit_logs").insert({
    practice_id: practiceId, actor_user_id: user.id, action: "clinical_note_added",
    entity_type: "patient", entity_id: patientId, details: { signed: false }
  });
  revalidatePath("/patients/" + patientId);
  redirect("/patients/" + patientId + "?note=1");
}


const surfaceCodes = ["M","D","O","I","B","F","L","P","WHOLE"] as const;
const findingCodes = ["CARIES","RESTORATION","FRACTURE","SEALANT","RCT","CROWN","EXTRACTION","IMPLANT","OTHER"] as const;
const lifecycleStates = ["BASELINE","PLANNED","COMPLETED"] as const;

export async function saveToothSurfaceItem(formData: FormData) {
  const patientId = String(formData.get("patient_id") ?? "").trim();
  const sessionId = String(formData.get("session_id") ?? "").trim();
  const dentition = String(formData.get("dentition_type") ?? "").trim();
  const surface = String(formData.get("surface_code") ?? "").trim();
  const finding = String(formData.get("finding_code") ?? "").trim();
  const lifecycle = String(formData.get("lifecycle_state") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();
  let toothCodes: string[] = [];
  try {
    const parsed = JSON.parse(String(formData.get("fdi_codes") ?? "[]"));
    if (Array.isArray(parsed)) toothCodes = parsed.filter((x): x is string => typeof x === "string");
  } catch { throw new Error("Select one or more valid FDI teeth."); }
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) throw new Error("Choose a valid dated examination before saving chart findings.");
  if (!toothCodes.length || toothCodes.length > 32 || new Set(toothCodes).size !== toothCodes.length) {
    throw new Error("Select between 1 and 32 teeth.");
  }
  const validCode = (code: string) => dentition === "ADULT"
    ? /^(1[1-8]|2[1-8]|3[1-8]|4[1-8])$/.test(code)
    : dentition === "PRIMARY" && /^(5[1-5]|6[1-5]|7[1-5]|8[1-5])$/.test(code);
  const surfaceAppliesToTooth = (code: string) => {
    if (surface === "WHOLE" || surface === "M" || surface === "D") return true;
    const anterior = Number(code[1]) <= 3;
    const upperArch = ["1","2","5","6"].includes(code[0]);
    if (surface === "I" || surface === "F") return anterior;
    if (surface === "O" || surface === "B") return !anterior;
    if (surface === "P") return upperArch;
    if (surface === "L") return !upperArch;
    return false;
  };
  if (!toothCodes.every(validCode) || !surfaceCodes.includes(surface as typeof surfaceCodes[number]) ||
      !toothCodes.every(surfaceAppliesToTooth) ||
      !findingCodes.includes(finding as typeof findingCodes[number]) ||
      !lifecycleStates.includes(lifecycle as typeof lifecycleStates[number]) || notes.length > 1500) {
    throw new Error("Check the FDI tooth, anatomically valid surface, finding and lifecycle details.");
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { membership } = await getActivePractice(supabase,user.id);
  if (!membership) throw new Error("No active clinic membership is available for this account.");
  const { data: patient, error: patientError } = await supabase.from("patients").select("id,practice_id")
    .eq("id",patientId).eq("practice_id",membership.practice_id)
    .is("archived_at",null).maybeSingle();
  if (patientError || !patient) throw new Error("Patient not found in the active clinic.");
  if (!["owner","admin","dentist"].includes(membership.role)) {
    throw new Error("Your role in this patient's clinic cannot edit the FDI surface chart.");
  }
  const member = membership;
  const {data:session,error:sessionError}=await supabase.from("tooth_chart_sessions")
    .select("id,status").eq("id",sessionId).eq("practice_id",member.practice_id).eq("patient_id",patientId).maybeSingle();
  if(sessionError || !session || session.status!=="OPEN") {
    throw new Error("The selected examination is unavailable or signed. Refresh and choose an open examination.");
  }
  const {data:previousRows,error:previousError}=await supabase.from("tooth_surface_items")
    .select("fdi_code,lifecycle_state").eq("practice_id",member.practice_id).eq("patient_id",patientId)
    .eq("session_id",sessionId).eq("dentition_type",dentition).in("fdi_code",toothCodes).eq("surface_code",surface).eq("finding_code",finding);
  if(previousError) {
    console.error("[DentalChart] existing lifecycle lookup failed", {
      patientId, code:previousError.code, message:previousError.message
    });
    throw new Error("Could not verify the existing treatment status. No chart changes were saved; please retry.");
  }
  for(const previous of previousRows??[]) {
    if(previous.lifecycle_state==="COMPLETED" && lifecycle!=="COMPLETED") {
      throw new Error("Tooth "+previous.fdi_code+" is marked completed. Use an authorized correction workflow instead of moving it backwards.");
    }
    if(previous.lifecycle_state==="PLANNED" && lifecycle==="BASELINE") {
      throw new Error("Tooth "+previous.fdi_code+" is already planned. Change it to completed when treatment is finished; do not reset it to baseline.");
    }
  }
  const rows = toothCodes.map(fdi_code => ({
    practice_id:member.practice_id, patient_id:patientId, session_id:sessionId, dentition_type:dentition,
    fdi_code, surface_code:surface, finding_code:finding, lifecycle_state:lifecycle,
    notes, created_by:user.id, updated_by:user.id, updated_at:new Date().toISOString()
  }));
  const { error } = await supabase.from("tooth_surface_items").upsert(rows, {
    onConflict:"session_id,dentition_type,fdi_code,surface_code,finding_code"
  });
  if (error) throw new Error("Could not save FDI surface findings. " + error.message);
  const {error:auditError}=await supabase.from("audit_logs").insert({
    practice_id:member.practice_id, actor_user_id:user.id, action:"tooth_surface_items_saved",
    entity_type:"patient", entity_id:patientId,
    details:{session_id:sessionId,fdi_codes:toothCodes,surface_code:surface,finding_code:finding,lifecycle_state:lifecycle,previous_states:previousRows??[]}
  });
  if(auditError) {
    console.error("[DentalChart] surface chart saved but audit log insert failed", {
      patientId, fdiCodes:toothCodes, surface, finding, lifecycle,
      code:auditError.code, message:auditError.message
    });
  }
  revalidatePath("/patients/" + patientId);
  redirect("/patients/" + patientId + "?session=" + sessionId + "&surface=1&savedToothChart=1&selectedTeeth=" + encodeURIComponent(toothCodes.join(",")) + "&selectedDentition=" + dentition + "&selectedSurface=" + surface);
}


export async function createToothChartSession(formData: FormData) {
  const patientId=String(formData.get("patient_id")??"").trim();
  const examinationDate=String(formData.get("examination_date")??"").trim();
  const selectedTitle=String(formData.get("title")??"").trim();
  const customTitle=String(formData.get("custom_title")??"").trim();
  const title=selectedTitle==="Other"?(customTitle||"Other"):selectedTitle;
  const sourceValue=String(formData.get("source_session_id")??"").trim();
  const sourceSessionId=sourceValue || null;
  if(!/^[0-9a-f-]{36}$/i.test(patientId) || !/^\d{4}-\d{2}-\d{2}$/.test(examinationDate) || title.length>160 ||
    (sourceSessionId && !/^[0-9a-f-]{36}$/i.test(sourceSessionId))) {
    throw new Error("Enter a valid examination date and title.");
  }
  const {supabase}=await clinicContext(patientId,["owner","admin","dentist"]);
  const {data:sessionId,error}=await supabase.rpc("create_tooth_chart_session",{
    target_patient:patientId,target_examination_date:examinationDate,
    target_title:title,source_session:sourceSessionId
  });
  if(error || !sessionId) throw new Error("Could not create the dated examination. "+(error?.message??"No session ID returned."));
  revalidatePath("/patients/"+patientId);
  redirect("/patients/"+patientId+"?session="+sessionId);
}

export async function signToothChartSession(formData: FormData) {
  const patientId=String(formData.get("patient_id")??"").trim();
  const sessionId=String(formData.get("session_id")??"").trim();
  if(!/^[0-9a-f-]{36}$/i.test(patientId)||!/^[0-9a-f-]{36}$/i.test(sessionId)) {
    throw new Error("A valid patient and examination are required.");
  }
  const {supabase}=await clinicContext(patientId,["owner","admin","dentist"]);
  const {error}=await supabase.rpc("sign_tooth_chart_session",{target_session:sessionId});
  if(error) throw new Error("Could not sign the examination. "+error.message);
  revalidatePath("/patients/"+patientId);
  redirect("/patients/"+patientId+"?session="+sessionId);
}

export async function savePatientPrescription(formData: FormData) {
  const patientId=String(formData.get("patient_id")??"").trim();
  if(!/^[0-9a-f-]{36}$/i.test(patientId)) throw new Error("A valid patient is required.");
  const {supabase,user,practiceId}=await clinicContext(patientId,["owner","admin","dentist"]);
  let items: unknown;
  try { items=JSON.parse(String(formData.get("items_json")??"")); } catch { throw new Error("Prescription items are invalid."); }
  if(!Array.isArray(items)||items.length<1||items.length>30) throw new Error("Add between 1 and 30 medicines.");
  const clean=items.map((raw:any)=>{
    if(!raw||typeof raw!=="object") throw new Error("Invalid medicine entry.");
    const fields=["name","strength","form","route","frequency","quantity","instructions"];
    const value:any={};
    for(const field of fields){const v=String(raw[field]??"").trim();if(v.length>300)throw new Error("Prescription fields must be under 300 characters.");value[field]=v;}
    if(!value.name)throw new Error("Medicine brand is required.");
    return value;
  });
  const nextDate=String(formData.get("next_visit_date")??"").trim()||null;
  if(nextDate&&!/^\d{4}-\d{2}-\d{2}$/.test(nextDate))throw new Error("Enter a valid next visit date.");
  const {data:doctorProfile}=await supabase.from("practice_prescription_doctors").select("doctor_name,qualification,registration_number").eq("practice_id",practiceId).eq("user_id",user.id).maybeSingle();
  const {data:clinicProfile}=await supabase.from("practice_prescription_clinics").select("clinic_address,clinic_phone").eq("practice_id",practiceId).maybeSingle();
  const doctorName=String(doctorProfile?.doctor_name||user.user_metadata?.full_name||user.user_metadata?.name||user.email||"Clinic dentist").trim().slice(0,160);
  const qualification=String(doctorProfile?.qualification??formData.get("doctor_qualification")??"").trim().slice(0,120);
  const registration=String(doctorProfile?.registration_number??formData.get("registration_number")??"").trim().slice(0,80);
  const instructionList=String(formData.get("instructions")??"").split(/\r?\n/).map(value=>value.trim()).filter(Boolean);
  if(instructionList.length>4||instructionList.some(value=>value.length>220))throw new Error("A prescription can contain up to four dental instructions, each under 220 characters.");
  const instructions=instructionList.join("\n");
  const {data:practice,error:practiceError}=await supabase.from("practices").select("name").eq("id",practiceId).maybeSingle();
  if(practiceError||!practice)throw new Error("Clinic profile could not be verified.");
  const {error}=await supabase.from("patient_prescriptions").insert({
    practice_id:practiceId,patient_id:patientId,issued_by:user.id,doctor_name:doctorName,
    doctor_qualification:qualification||null,registration_number:registration||null,
    clinic_name:practice.name,clinic_address:clinicProfile?.clinic_address??"",clinic_phone:clinicProfile?.clinic_phone??"",
    items:clean,instructions,next_visit_date:nextDate
  });
  if(error)throw new Error("Could not save prescription. Check the staging prescription permissions and retry. "+error.message);
  await supabase.from("audit_logs").insert({practice_id:practiceId,actor_user_id:user.id,action:"patient_prescription_issued",entity_type:"patient",entity_id:patientId,details:{item_count:clean.length,next_visit_date:nextDate}});
  revalidatePath("/patients/"+patientId);
  redirect("/patients/"+patientId+"?prescription=1");
}


export async function savePrescriptionProfile(formData: FormData) {
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) redirect("/login");
  const {membership}=await getActivePractice(supabase,user.id);
  if(!membership || !["owner","admin","dentist"].includes(membership.role)) throw new Error("You cannot edit prescription profile details.");
  const clinicAddress=String(formData.get("clinic_address")??"").trim();
  const clinicPhone=String(formData.get("clinic_phone")??"").trim();
  const doctorName=String(formData.get("doctor_name")??"").trim();
  const qualification=String(formData.get("qualification")??"").trim();
  const registration=String(formData.get("registration_number")??"").trim();
  if(clinicAddress.length>500||clinicPhone.length>30||doctorName.length<2||doctorName.length>160||qualification.length>120||registration.length>80) throw new Error("Please check the clinic and doctor profile fields.");
  const {error:clinicError}=await supabase.from("practice_prescription_clinics").upsert({practice_id:membership.practice_id,clinic_address:clinicAddress,clinic_phone:clinicPhone,updated_by:user.id,updated_at:new Date().toISOString()},{onConflict:"practice_id"});
  if(clinicError) throw new Error("Could not save clinic prescription details. "+clinicError.message);
  const {error:doctorError}=await supabase.from("practice_prescription_doctors").upsert({practice_id:membership.practice_id,user_id:user.id,doctor_name:doctorName,qualification,registration_number:registration,updated_at:new Date().toISOString()},{onConflict:"practice_id,user_id"});
  if(doctorError) throw new Error("Could not save doctor prescription details. "+doctorError.message);
  revalidatePath("/patients");
  redirect("/patients/"+String(formData.get("patient_id")??"")+"?prescription_profile=saved");
}

export async function addPrescriptionBrand(formData: FormData) {
  const patientId=String(formData.get("patient_id")??"").trim();
  const brandName=String(formData.get("brand_name")??"").trim();
  const strength=String(formData.get("strength")??"").trim();
  if(!/^[0-9a-f-]{36}$/i.test(patientId)||brandName.length<1||brandName.length>120||strength.length<1||strength.length>80) throw new Error("Enter a brand name and strength.");
  const {supabase,user,practiceId}=await clinicContext(patientId,["owner","admin","dentist"]);
  const {error}=await supabase.from("practice_prescription_brands").insert({practice_id:practiceId,brand_name:brandName,strength,created_by:user.id});
  if(error) throw new Error(error.code==="23505"?"This brand and strength are already in your clinic list.":"Could not add brand. "+error.message);
  revalidatePath("/patients/"+patientId);
  redirect("/patients/"+patientId+"?prescription_brands=saved");
}

export async function removePrescriptionBrand(formData: FormData) {
  const patientId=String(formData.get("patient_id")??"").trim();
  const brandId=String(formData.get("brand_id")??"").trim();
  if(!/^[0-9a-f-]{36}$/i.test(patientId)||!/^[0-9a-f-]{36}$/i.test(brandId)) throw new Error("Invalid brand selection.");
  const {supabase,practiceId}=await clinicContext(patientId,["owner","admin","dentist"]);
  const {error}=await supabase.from("practice_prescription_brands").delete().eq("id",brandId).eq("practice_id",practiceId);
  if(error) throw new Error("Could not remove brand. "+error.message);
  revalidatePath("/patients/"+patientId);
  redirect("/patients/"+patientId+"?prescription_brands=updated");
}
