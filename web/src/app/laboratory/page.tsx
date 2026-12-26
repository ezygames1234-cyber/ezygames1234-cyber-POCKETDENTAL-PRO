import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getActivePractice } from "@/lib/active-practice";
import { createLabOrder,updateLabOrderStatus } from "./actions";
import SearchablePicker from "../components/SearchablePicker";

const statusLabel:Record<string,string>={DRAFT:"Draft",SENT:"Sent to lab",RECEIVED:"Received",FITTED:"Fitted",CANCELLED:"Cancelled"};
const nextStatus:Record<string,string>={DRAFT:"SENT",SENT:"RECEIVED",RECEIVED:"FITTED"};
const money=(p:number)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(p/100);
const date=(v:string|null)=>v?new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeZone:"Asia/Kolkata"}).format(new Date(v+"T00:00:00+05:30")):"—";

export default async function LaboratoryPage({searchParams}:{searchParams:Promise<{created?:string;saved?:string}>}){
 const supabase=await createClient();
 const {data:{user},error:authError}=await supabase.auth.getUser();
 if(authError||!user) redirect("/login");
 const {membership:member}=await getActivePractice(supabase,user.id);
 if(!member) redirect("/setup/clinic");
 const [{data:patients},{data:branches},{data:orders,error:ordersError},params]=await Promise.all([
  supabase.from("patients").select("id,full_name,patient_code").eq("practice_id",member.practice_id).is("archived_at",null).order("full_name").limit(500),
  supabase.from("branches").select("id,name").eq("practice_id",member.practice_id).eq("is_active",true).order("name"),
  supabase.from("lab_orders").select("id,order_number,patient_id,branch_id,lab_name,work_type,tooth_code,shade,due_date,status,cost_paise,notes,created_at,patients!lab_orders_patient_same_practice_fk(full_name),branches!lab_orders_branch_same_practice_fk(name)")
   .eq("practice_id",member.practice_id).order("created_at",{ascending:false}).limit(200),
  searchParams
 ]);
 if(ordersError) throw new Error(`Laboratory orders query failed: ${ordersError.message}${ordersError.details ? " — " + ordersError.details : ""}${ordersError.hint ? " (Hint: " + ordersError.hint + ")" : ""}`);
 const canCreate=["owner","admin","dentist"].includes(member.role);
 const canUpdate=["owner","admin","dentist","receptionist"].includes(member.role);
 const active=orders??[];
 const pending=active.filter(o=>["DRAFT","SENT","RECEIVED"].includes(o.status)).length;
 const overdue=active.filter(o=>o.due_date&&new Date(o.due_date+"T23:59:59+05:30").getTime()<Date.now()&&!["FITTED","CANCELLED"].includes(o.status)).length;
 return <main className="patients-shell">
  <header className="patients-header"><div><Link href="/" className="patients-back">← Back to workspace</Link><p className="patients-eyebrow">CLINIC OPERATIONS</p><h1>Laboratory management</h1><p className="patients-subtitle">Create lab work orders and track dispatch, receipt and fitting.</p></div><span className="patients-count">{active.length} lab orders</span></header>
  {params.created&&<div className="patients-success" role="status">Laboratory order created successfully.</div>}
  {params.saved&&<div className="patients-success" role="status">Laboratory order status updated.</div>}
  <div className="stats-grid stats-grid-three billing-stats">
   <article className="stat-card"><div className="stat-top"><span>Open orders</span></div><div className="stat-value">{pending}</div><div className="stat-foot">Draft, sent or received</div></article>
   <article className="stat-card"><div className="stat-top"><span>Overdue</span></div><div className="stat-value">{overdue}</div><div className="stat-foot">Past due date and not fitted</div></article>
   <article className="stat-card"><div className="stat-top"><span>Orders recorded</span></div><div className="stat-value">{active.length}</div><div className="stat-foot">Latest 200 orders</div></article>
  </div>
  {canCreate&&<section className="patients-card"><div className="patients-card-head"><div><h2>Create laboratory order</h2><p>Link work to a patient and record the external laboratory and expected delivery.</p></div></div>
   <form action={createLabOrder} className="patient-form">
    <div><label>Patient *</label><select name="patient_id" required defaultValue=""><option value="" disabled>Select patient</option>{(patients??[]).map(p=><option key={p.id} value={p.id}>{p.full_name} · {p.patient_code??"Patient"}</option>)}</select></div>
    <div><label>Branch</label><select name="branch_id" defaultValue=""><option value="">Clinic-wide / not specified</option>{(branches??[]).map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
    <div><label>Laboratory / vendor *</label><input name="lab_name" maxLength={120} required placeholder="External dental laboratory"/></div>
    <SearchablePicker name="work_type" label="Work type(s) *" options={["Zirconia Crown","PFM Crown","E-max Crown","Metal Ceramic Crown","Full Ceramic Crown","Zirconia Bridge","PFM Bridge","Complete Denture","Acrylic Partial Denture","Flexible Denture","Cast Partial Denture","Implant Crown","Implant Bridge","Veneer","Inlay / Onlay","Night Guard / Occlusal Splint","Orthodontic Retainer","Clear Aligner","Repair / Relining"]} multiple placeholder="Search and select work types" hint="Select multiple items; custom work types are supported." />
    <div><label>Tooth number</label><input name="tooth_code" maxLength={12} placeholder="e.g. 16 or 11-13"/></div>
    <div><label>Shade</label><input name="shade" maxLength={40} placeholder="e.g. A2"/></div>
    <div><label>Expected delivery date</label><input name="due_date" type="date"/></div>
    <div><label>Lab cost (₹)</label><input name="cost_rupees" type="number" min="0" step="0.01" defaultValue="0"/></div>
    <div className="patient-wide"><SearchablePicker name="notes" label="Instructions / notes" options={["Match shade to adjacent natural teeth","Confirm stump shade","Maintain correct proximal contact","Check occlusion in centric and excursions","Provide accurate marginal fit","Maintain emergence profile","Use metal-free restoration","Provide cement space as specified","Include opposing cast","Include bite registration","Mount on articulator","Verify pontic design and tissue contact","Polish all margins and surfaces","Do not adjust occlusion without approval","Send for try-in before final glazing","Call clinic before changing material","Urgent fabrication / priority delivery","Return impressions and casts with work"]} multiple placeholder="Search, select or type laboratory instructions" hint="Select multiple instructions or enter your own note. Custom notes are supported." maxLength={1000}/></div>
    <div className="patient-wide"><button className="patient-submit" type="submit" disabled={!patients?.length}>Create lab order</button>{!patients?.length&&<p className="lab-hint">Register a patient before creating a lab order.</p>}</div>
   </form>
  </section>}
  <section className="patients-card"><div className="patients-card-head"><div><h2>Laboratory orders</h2><p>Latest 200 clinic orders, newest first.</p></div></div>
   <div className="patient-table-wrap"><table className="patient-table lab-table"><thead><tr><th>Order / patient</th><th>Lab / work</th><th>Tooth / shade</th><th>Due date</th><th>Cost</th><th>Status</th>{canUpdate&&<th>Update</th>}</tr></thead><tbody>
    {active.map(o=>{const patient=Array.isArray(o.patients)?o.patients[0]:o.patients;const branch=Array.isArray(o.branches)?o.branches[0]:o.branches;const next=nextStatus[o.status];return <tr key={o.id}>
     <td><strong>{o.order_number}</strong><small>{patient?.full_name??"Patient record"}{branch?.name?" · "+branch.name:""}</small></td>
     <td><strong>{o.lab_name}</strong><small>{o.work_type}</small></td>
     <td>{o.tooth_code||"—"}<small>{o.shade||"Shade not set"}</small></td>
     <td>{date(o.due_date)}</td><td>{money(Number(o.cost_paise))}</td>
     <td><span className="lab-status" data-status={o.status}>{statusLabel[o.status]??o.status}</span></td>
     {canUpdate&&<td>{next?<form action={updateLabOrderStatus} className="lab-update-form"><input type="hidden" name="order_id" value={o.id}/><input type="hidden" name="status" value={next}/><button type="submit">{next==="SENT"?"Mark sent":next==="RECEIVED"?"Mark received":"Mark fitted"}</button></form>:o.status==="DRAFT"||o.status==="SENT"||o.status==="RECEIVED"?<span>—</span>:<span>Closed</span>}</td>}
    </tr>})}
    {!active.length&&<tr><td colSpan={canUpdate?7:6} className="patient-empty">No laboratory orders yet. Create the first order above.</td></tr>}
   </tbody></table></div>
  </section>
  <p className="patients-footnote">Status history is recorded automatically and cannot be edited or deleted. Use test records first; confirm lab details and costs before using this module for live patient work.</p>
 </main>;
}
