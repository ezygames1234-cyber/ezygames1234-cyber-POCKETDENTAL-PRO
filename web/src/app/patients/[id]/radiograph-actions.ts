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
  const file=formData.get("radiograph");
  if (!(file instanceof File) || file.size<1 || file.size>20*1024*1024 || !allowedMime.has(file.type)) {
    throw new Error("Choose a JPEG, PNG or WebP image up to 20 MB.");
  }
  if (!validFdi(fdiCode) || notes.length>1000) throw new Error("Check the FDI tooth number and notes.");
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) redirect("/login");
  const {data:member,error:memberError}=await supabase.from("practice_members")
    .select("practice_id,role").eq("user_id",user.id).eq("is_active",true).limit(1).maybeSingle();
  if(memberError||!member||!["owner","admin","dentist","assistant"].includes(member.role)) {
    throw new Error("Your clinic role cannot upload radiographs.");
  }
  const {data:patient,error:patientError}=await supabase.from("patients").select("id")
    .eq("id",patientId).eq("practice_id",member.practice_id).is("archived_at",null).maybeSingle();
  if(patientError||!patient) throw new Error("Patient not found in this clinic.");
  const extension=allowedMime.get(file.type)!;
  const path=`${member.practice_id}/${patientId}/${crypto.randomUUID()}.${extension}`;
  const safeName=file.name.replace(/[^a-zA-Z0-9._ ()-]/g,"_").slice(0,200)||`radiograph.${extension}`;
  const {error:uploadError}=await supabase.storage.from("pocketdental-rvg")
    .upload(path,new Uint8Array(await file.arrayBuffer()),{contentType:file.type,upsert:false});
  if(uploadError) throw new Error("Radiograph upload failed: "+uploadError.message);
  const {error:recordError}=await supabase.from("patient_radiographs").insert({
    practice_id:member.practice_id,patient_id:patientId,storage_path:path,
    original_file_name:safeName,mime_type:file.type,file_size_bytes:file.size,
    fdi_code:fdiCode,notes,uploaded_by:user.id
  });
  if(recordError) {
    await supabase.storage.from("pocketdental-rvg").remove([path]);
    throw new Error("Radiograph details could not be saved: "+recordError.message);
  }
  await supabase.from("audit_logs").insert({
    practice_id:member.practice_id,actor_user_id:user.id,action:"patient_radiograph_uploaded",
    entity_type:"patient",entity_id:patientId,details:{radiograph_file:safeName,fdi_code:fdiCode,mime_type:file.type}
  });
  revalidatePath("/patients/"+patientId);
  redirect("/patients/"+patientId+"?rvg=1");
}
