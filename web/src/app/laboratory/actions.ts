"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const createRoles=["owner","admin","dentist"];
const updateRoles=["owner","admin","dentist","receptionist"];

async function context(roles:string[]){
 const supabase=await createClient();
 const {data:{user},error:authError}=await supabase.auth.getUser();
 if(authError||!user) redirect("/login");
 const {data:member,error}=await supabase.from("practice_members").select("practice_id,role")
  .eq("user_id",user.id).eq("is_active",true).limit(1).maybeSingle();
 if(error||!member) redirect("/setup/clinic");
 if(!roles.includes(member.role)) throw new Error("Your clinic role cannot perform this laboratory action.");
 return {supabase,user,practiceId:member.practice_id};
}

export async function createLabOrder(fd:FormData){
 const {supabase,user,practiceId}=await context(createRoles);
 const patient_id=String(fd.get("patient_id")??"").trim();
 const branch_id=String(fd.get("branch_id")??"").trim()||null;
 const lab_name=String(fd.get("lab_name")??"").trim();
 const work_type=String(fd.get("work_type")??"").trim();
 const tooth_code=String(fd.get("tooth_code")??"").trim().toUpperCase();
 const shade=String(fd.get("shade")??"").trim();
 const due_date=String(fd.get("due_date")??"").trim()||null;
 const notes=String(fd.get("notes")??"").trim();
 const cost=String(fd.get("cost_rupees")??"0").trim().replace(/[₹,\s]/g,"");
 if(!patient_id||lab_name.length<2||lab_name.length>120||work_type.length<2||work_type.length>120||
  tooth_code.length>12||shade.length>40||notes.length>1000||
  (due_date&&!/^\d{4}-\d{2}-\d{2}$/.test(due_date))||
  !/^\d{1,8}(\.\d{1,2})?$/.test(cost)) throw new Error("Check the laboratory order details.");
 const cost_paise=Math.round(Number(cost)*100);
 if(!Number.isSafeInteger(cost_paise)||cost_paise>1000000000) throw new Error("Laboratory cost is outside the supported limit.");
 const [{data:patient},{data:branch}]=await Promise.all([
  supabase.from("patients").select("id").eq("id",patient_id).eq("practice_id",practiceId).is("archived_at",null).maybeSingle(),
  branch_id?supabase.from("branches").select("id").eq("id",branch_id).eq("practice_id",practiceId).eq("is_active",true).maybeSingle():Promise.resolve({data:{id:null}})
 ]);
 if(!patient|| (branch_id&&!branch)) throw new Error("Select a patient and branch belonging to this clinic.");
 const order_number="LAB-"+new Date().toISOString().slice(0,10).replaceAll("-","")+"-"+randomUUID().slice(0,6).toUpperCase();
 const {data:order,error}=await supabase.from("lab_orders").insert({
  practice_id:practiceId,branch_id,patient_id,order_number,lab_name,work_type,tooth_code,shade,due_date,cost_paise,notes,created_by:user.id
 }).select("id").single();
 if(error||!order) throw new Error("Laboratory order could not be saved: "+(error?.message??""));
 await supabase.from("audit_logs").insert({practice_id:practiceId,actor_user_id:user.id,action:"lab_order_created",entity_type:"lab_order",entity_id:order.id,details:{order_number,lab_name,work_type}});
 revalidatePath("/laboratory");
 redirect("/laboratory?created=1");
}

export async function updateLabOrderStatus(fd:FormData){
 const {supabase,user,practiceId}=await context(updateRoles);
 const order_id=String(fd.get("order_id")??"").trim();
 const status=String(fd.get("status")??"").trim();
 const note=String(fd.get("note")??"").trim();
 if(!order_id||!["SENT","RECEIVED","FITTED","CANCELLED"].includes(status)||note.length>500) throw new Error("Invalid laboratory status update.");
 const {error}=await supabase.rpc("transition_lab_order",{p_order_id:order_id,p_new_status:status,p_note:note});
 if(error) throw new Error("Laboratory status could not be updated: "+error.message);
 await supabase.from("audit_logs").insert({practice_id:practiceId,actor_user_id:user.id,action:"lab_order_status_updated",entity_type:"lab_order",entity_id:order_id,details:{status}});
 revalidatePath("/laboratory");
 redirect("/laboratory?saved=1");
}
