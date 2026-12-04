"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
const managerRoles=["owner","admin","receptionist","accountant"];
const stockRoles=["owner","admin","dentist","assistant","receptionist","accountant"];
async function context(allowed:string[]){
 const supabase=await createClient(); const {data:{user},error:authError}=await supabase.auth.getUser();
 if(authError||!user) redirect("/login");
 const {data:member,error}=await supabase.from("practice_members").select("practice_id:practiceId,role").eq("user_id",user.id).eq("is_active",true).limit(1).maybeSingle();
 if(error||!member) redirect("/setup/clinic");
 if(!allowed.includes(member.role)) throw new Error("Your clinic role cannot perform this inventory action.");
 return {supabase,user,practiceId:member.practice_id};
}
function qty(v:string){if(!/^\d{1,10}(\.\d{1,3})?$/.test(v.trim())) throw new Error("Enter a valid quantity (up to 3 decimal places)."); const n=Number(v);if(!Number.isFinite(n)||n<=0||n>100000000)throw new Error("Quantity must be greater than zero.");return n;}
export async function createInventoryItem(fd:FormData){
 const {supabase,user,practiceId}=await context(managerRoles);
 const item_name=String(fd.get("item_name")??"").trim(),category=String(fd.get("category")??"GENERAL").trim(),unit=String(fd.get("unit")??"PCS").trim(),branch_id=String(fd.get("branch_id")??"").trim()||null,reorder_level=Number(fd.get("reorder_level")??0);
 if(item_name.length<2||item_name.length>120||category.length<2||category.length>60||unit.length<1||unit.length>20||!Number.isFinite(reorder_level)||reorder_level<0||reorder_level>100000000)throw new Error("Check the item details and reorder level.");
 const {data,error}=await supabase.from("inventory_items").insert({practice_id:practiceId,branch_id,item_name,category,unit,reorder_level,created_by:user.id}).select("id").single();
 if(error||!data)throw new Error("Could not create inventory item: "+(error?.message??""));
 await supabase.from("audit_logs").insert({practice_id:practiceId,actor_user_id:user.id,action:"inventory_item_created",entity_type:"inventory_item",entity_id:data.id,details:{item_name,unit}});
 revalidatePath("/inventory");redirect("/inventory?item=created");
}
export async function createInventorySupplier(fd:FormData){
 const {supabase,user,practiceId}=await context(managerRoles);
 const supplier_name=String(fd.get("supplier_name")??"").trim(),phone=String(fd.get("phone")??"").trim(),email=String(fd.get("email")??"").trim(),notes=String(fd.get("notes")??"").trim();
 if(supplier_name.length<2||supplier_name.length>120||phone.length>30||email.length>160||notes.length>500)throw new Error("Check the supplier details.");
 const {data,error}=await supabase.from("inventory_suppliers").insert({practice_id:practiceId,supplier_name,phone,email,notes,created_by:user.id}).select("id").single();
 if(error||!data)throw new Error("Could not save supplier: "+(error?.message??""));
 await supabase.from("audit_logs").insert({practice_id:practiceId,actor_user_id:user.id,action:"inventory_supplier_created",entity_type:"inventory_supplier",entity_id:data.id,details:{supplier_name}});
 revalidatePath("/inventory");redirect("/inventory?supplier=created");
}
export async function recordInventoryMovement(fd:FormData){
 const {supabase,user,practiceId}=await context(stockRoles);
 const item_id=String(fd.get("item_id")??"").trim(),supplier_id=String(fd.get("supplier_id")??"").trim()||null,movement_type=String(fd.get("movement_type")??""),quantity=qty(String(fd.get("quantity")??"")),reference=String(fd.get("reference")??"").trim(),notes=String(fd.get("notes")??"").trim(),cost=String(fd.get("unit_cost_rupees")??"").trim();
 if(!item_id||!["PURCHASE","USAGE","ADJUSTMENT_IN","ADJUSTMENT_OUT"].includes(movement_type)||reference.length>120||notes.length>500)throw new Error("Check the stock movement details.");
 if(movement_type==="PURCHASE"&&!supplier_id)throw new Error("Select a supplier for a purchase.");
 let unit_cost_paise:number|null=null;
 if(cost){const v=cost.replace(/[₹,\s]/g,"");if(!/^\d{1,8}(\.\d{1,2})?$/.test(v))throw new Error("Enter a valid unit cost in rupees.");unit_cost_paise=Math.round(Number(v)*100);if(!Number.isSafeInteger(unit_cost_paise)||unit_cost_paise>1000000000)throw new Error("Unit cost is outside the supported limit.");}
 const {data:item,error:itemErr}=await supabase.from("inventory_items").select("id").eq("id",item_id).eq("practice_id",practiceId).eq("is_active",true).maybeSingle();
 if(itemErr||!item)throw new Error("Select an active stock item from this clinic.");
 if(supplier_id){const {data:s,error}=await supabase.from("inventory_suppliers").select("id").eq("id",supplier_id).eq("practice_id",practiceId).maybeSingle();if(error||!s)throw new Error("Select a supplier from this clinic.");}
 const {data,error}=await supabase.from("inventory_movements").insert({practice_id:practiceId,item_id,supplier_id,movement_type,quantity,unit_cost_paise,reference,notes,recorded_by:user.id}).select("id").single();
 if(error||!data)throw new Error("Stock movement failed: "+(error?.message??""));
 await supabase.from("audit_logs").insert({practice_id:practiceId,actor_user_id:user.id,action:"inventory_stock_movement",entity_type:"inventory_movement",entity_id:data.id,details:{item_id,movement_type,quantity,supplier_id}});
 revalidatePath("/inventory");redirect("/inventory?stock=updated");
}
