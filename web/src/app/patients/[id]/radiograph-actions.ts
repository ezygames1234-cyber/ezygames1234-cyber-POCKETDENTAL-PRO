"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const allowedMime = new Map([["image/jpeg","jpg"],["image/png","png"],["image/webp","webp"]]);
const validFdi = (code:string) => !code || /^(1[1-8]|2[1-8]|3[1-8]|4[1-8]|[5-8][1-5])$/.test(code);

export async function uploadPatientRadiograph(formData:FormData) {
  const patientId=String(formData.get("patient_id")??"").trim();
  const fdiCode=String(formData.get("fdi_code")??"").trim();
  const notes=String(formData.get("notes")??"").trim();
  const chartSessionId=String(formData.get("tooth_chart_session_id")??"").trim();
  if(chartSessionId && !/^[0-9a-f-]{36}$/i.test(chartSessionId)) throw new Error("Choose a valid examination for this radiograph.");
  const file=formData.get("radiograph");
  if (!(file instanceof File) || file.size<1 || file.size>20*1024*1024 || !allowedMime.has(file.type)) {
    throw new Error("Choose a JPEG, PNG or WebP image up to 20 MB.");
  }
  if (!validFdi(fdiCode) || notes.length>1000) throw new Error("Check the FDI tooth number and notes.");
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) redirect("/login");
  const {data:memberships,error:memberError}=await supabase.from("practice_members")
    .select("practice_id,role").eq("user_id",user.id).eq("is_active",true).limit(100);
  if(memberError||!memberships?.length) throw new Error("No active clinic membership is available for this account.");
  const {data:patient,error:patientError}=await supabase.from("patients").select("id,practice_id")
    .eq("id",patientId).in("practice_id",memberships.map(candidate=>candidate.practice_id))
    .is("archived_at",null).maybeSingle();
  if(patientError||!patient) throw new Error("Patient not found in a clinic available to this account.");
  const member=memberships.find(candidate=>candidate.practice_id===patient.practice_id);
  if(!member||!["owner","admin","dentist","assistant"].includes(member.role)) {
    throw new Error("Your role in this patient's clinic cannot upload radiographs.");
  }
  if(chartSessionId) {
    const {data:session,error:sessionError}=await supabase.from("tooth_chart_sessions")
      .select("id,status").eq("id",chartSessionId).eq("practice_id",member.practice_id).eq("patient_id",patientId).maybeSingle();
    if(sessionError||!session) throw new Error("The selected examination does not belong to this patient.");
    if(session.status!=="OPEN") throw new Error("This examination is signed and locked. Upload the image without linking it, or select an open examination.");
  }
  const extension=allowedMime.get(file.type)!;
  const bytes=new Uint8Array(await file.arrayBuffer());
  const isJpeg=file.type==="image/jpeg"&&bytes.length>=3&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff;
  const isPng=file.type==="image/png"&&bytes.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
  const isWebp=file.type==="image/webp"&&bytes.length>=12&&String.fromCharCode(...bytes.slice(0,4))==="RIFF"&&String.fromCharCode(...bytes.slice(8,12))==="WEBP";
  if(!isJpeg&&!isPng&&!isWebp) throw new Error("The selected file does not match its image format.");
  const path=`${member.practice_id}/${patientId}/${crypto.randomUUID()}.${extension}`;
  const safeName=file.name.replace(/[^a-zA-Z0-9._ ()-]/g,"_").slice(0,200)||`radiograph.${extension}`;
  const {error:uploadError}=await supabase.storage.from("pocketdental-rvg")
    .upload(path,bytes,{contentType:file.type,upsert:false});
  if(uploadError) throw new Error("Radiograph upload failed: "+uploadError.message);
  const {error:recordError}=await supabase.from("patient_radiographs").insert({
    practice_id:member.practice_id,patient_id:patientId,storage_path:path,
    original_file_name:safeName,mime_type:file.type,file_size_bytes:file.size,
    fdi_code:fdiCode,notes,tooth_chart_session_id:chartSessionId||null,uploaded_by:user.id
  });
  if(recordError) {
    const {error:cleanupError}=await supabase.storage.from("pocketdental-rvg").remove([path]);
    if(cleanupError) {
      // Surface failed private-object cleanup for operator follow-up instead of hiding an orphan.
      console.error("[Radiograph] metadata insert and storage cleanup both failed", {
        patientId, storagePath:path, recordCode:recordError.code,
        recordMessage:recordError.message, cleanupMessage:cleanupError.message
      });
    }
    throw new Error(cleanupError
      ? "Radiograph details could not be saved; temporary image cleanup needs administrator review."
      : "Radiograph details could not be saved: "+recordError.message);
  }
  const {error:auditError}=await supabase.from("audit_logs").insert({
    practice_id:member.practice_id,actor_user_id:user.id,action:"patient_radiograph_uploaded",
    entity_type:"patient",entity_id:patientId,details:{radiograph_file:safeName,fdi_code:fdiCode,mime_type:file.type,tooth_chart_session_id:chartSessionId||null}
  });
  if(auditError) {
    console.error("[Radiograph] upload succeeded but audit log insert failed", {
      patientId, storagePath:path, code:auditError.code, message:auditError.message
    });
  }
  revalidatePath("/patients/"+patientId);
  redirect("/patients/"+patientId+(chartSessionId?"?session="+chartSessionId+"&rvg=1":"?rvg=1"));
}
