import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getActivePractice } from "@/lib/active-practice";

type Result = { id: string; section: string; title: string; detail: string; href: string };

export default async function GlobalSearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const params = await searchParams;
  const term = (params.q ?? "").replace(/[,%()*]/g, " ").replace(/\\s+/g, " ").trim().slice(0, 100);
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");
  const { membership } = await getActivePractice(supabase, user.id);
  if (!membership) redirect("/license-status");
  if (!term) return <main className="patients-shell"><header className="patients-header"><div><Link href="/" className="patients-back">← Back to workspace</Link><p className="patients-eyebrow">CLINIC SEARCH</p><h1>Search clinic records</h1><p className="patients-subtitle">Enter a name, phone number, patient code, procedure, invoice or record detail.</p></div></header><section className="patients-card"><form action="/search" method="get" className="patient-search-form"><label htmlFor="global-query">Search all clinic records</label><div><input id="global-query" name="q" type="search" autoFocus placeholder="Search clinic data..." required/><button type="submit">Search</button></div></form></section></main>;

  const pattern = `%${term}%`;
  const practiceId = membership.practice_id;
  const [patients, appointments, plans, labs, invoices, inventory, notes, prescriptions] = await Promise.all([
    supabase.from("patients").select("id,full_name,patient_code,phone").eq("practice_id", practiceId).is("archived_at", null).or(`full_name.ilike.${pattern},patient_code.ilike.${pattern},phone.ilike.${pattern}`).limit(50),
    supabase.from("appointments").select("id,reason,starts_at,status,patients!appointments_patient_same_practice_fk(full_name,phone)").eq("practice_id", practiceId).ilike("reason", pattern).order("starts_at", {ascending:false}).limit(30),
    supabase.from("treatment_plans").select("id,patient_id,title,procedure_name,fdi_code,status").eq("practice_id", practiceId).or(`title.ilike.${pattern},procedure_name.ilike.${pattern},fdi_code.ilike.${pattern}`).limit(30),
    supabase.from("lab_orders").select("id,order_number,patient_id,lab_name,work_type,tooth_code,status").eq("practice_id", practiceId).or(`order_number.ilike.${pattern},lab_name.ilike.${pattern},work_type.ilike.${pattern},tooth_code.ilike.${pattern}`).limit(30),
    supabase.from("invoices").select("id,patient_id,invoice_number,description,status").eq("practice_id", practiceId).or(`invoice_number.ilike.${pattern},description.ilike.${pattern}`).limit(30),
    supabase.from("inventory_items").select("id,item_name,category,current_stock").eq("practice_id", practiceId).or(`item_name.ilike.${pattern},category.ilike.${pattern}`).limit(30),
    ["owner","admin","dentist","assistant"].includes(membership.role)
      ? supabase.from("clinical_notes").select("id,patient_id,subjective,objective,assessment,plan_text,prescription_summary,created_at").eq("practice_id", practiceId).or(`subjective.ilike.${pattern},objective.ilike.${pattern},assessment.ilike.${pattern},plan_text.ilike.${pattern},prescription_summary.ilike.${pattern}`).order("created_at",{ascending:false}).limit(30)
      : Promise.resolve({data:[],error:null}),
    supabase.from("patient_prescriptions").select("id,patient_id,doctor_name,clinic_name,instructions,next_visit_date,created_at").eq("practice_id", practiceId).or(`doctor_name.ilike.${pattern},clinic_name.ilike.${pattern},instructions.ilike.${pattern}`).order("created_at",{ascending:false}).limit(30)
  ]);
  const patientIds = new Set<string>();
  for (const row of [...(plans.data??[]), ...(labs.data??[]), ...(invoices.data??[]), ...(notes.data??[]), ...(prescriptions.data??[])]) patientIds.add(row.patient_id);
  const patientLookup = patientIds.size ? await supabase.from("patients").select("id,full_name").eq("practice_id", practiceId).in("id", [...patientIds]) : {data:[],error:null};
  const patientNames = new Map((patientLookup.data??[]).map(p=>[p.id,p.full_name]));
  const results: Result[] = [];
  for (const p of patients.data??[]) results.push({id:p.id,section:"Patients",title:p.full_name,detail:[p.patient_code,p.phone].filter(Boolean).join(" · "),href:`/patients/${p.id}`});
  for (const a of appointments.data??[]) { const patient=Array.isArray(a.patients)?a.patients[0]:a.patients; results.push({id:a.id,section:"Appointments",title:patient?.full_name??"Appointment",detail:[a.reason,a.status,new Date(a.starts_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})].filter(Boolean).join(" · "),href:"/appointments"}); }
  for (const p of plans.data??[]) results.push({id:p.id,section:"Treatment plans",title:p.title,detail:[patientNames.get(p.patient_id),p.procedure_name,p.fdi_code].filter(Boolean).join(" · "),href:"/treatment-plans"});
  for (const l of labs.data??[]) results.push({id:l.id,section:"Laboratory",title:l.order_number??l.lab_name,detail:[patientNames.get(l.patient_id),l.work_type,l.tooth_code,l.status].filter(Boolean).join(" · "),href:"/laboratory"});
  for (const i of invoices.data??[]) results.push({id:i.id,section:"Billing",title:i.invoice_number,detail:[patientNames.get(i.patient_id),i.description,i.status].filter(Boolean).join(" · "),href:"/billing"});
  for (const i of inventory.data??[]) results.push({id:i.id,section:"Inventory",title:i.item_name,detail:[i.category,`Stock: ${i.current_stock}`].filter(Boolean).join(" · "),href:"/inventory"});
  for (const n of notes.data??[]) results.push({id:n.id,section:"Clinical records",title:patientNames.get(n.patient_id)??"Clinical note",detail:[n.subjective,n.objective,n.assessment,n.plan_text,n.prescription_summary].filter(Boolean).join(" · ").slice(0,240),href:`/patients/${n.patient_id}`});
  for (const p of prescriptions.data??[]) results.push({id:p.id,section:"Prescriptions",title:patientNames.get(p.patient_id)??"Patient prescription",detail:[p.doctor_name,p.clinic_name,p.instructions,p.next_visit_date?`Next visit: ${p.next_visit_date}`:""].filter(Boolean).join(" · ").slice(0,240),href:`/patients/${p.patient_id}`});
  const queryErrors = [patients,appointments,plans,labs,invoices,inventory,notes,prescriptions].filter(r=>r.error);
  return <main className="patients-shell"><header className="patients-header"><div><Link href="/" className="patients-back">← Back to workspace</Link><p className="patients-eyebrow">CLINIC SEARCH</p><h1>Search results</h1><p className="patients-subtitle">Clinic-wide results for “{term}” · {results.length} matches.</p></div><span className="patients-count">{results.length} results</span></header>
    <section className="patients-card"><form action="/search" method="get" className="patient-search-form"><label htmlFor="global-query">Search all clinic records</label><div><input id="global-query" name="q" type="search" defaultValue={term} required/><button type="submit">Search</button></div></form></section>
    {queryErrors.length>0&&<p className="patients-warning" role="status">Some sections could not be searched with your current clinic permissions or database setup. Results below include the sections that were available.</p>}
    <section className="patients-card"><div className="clinical-note-list">{results.map(r=><article className="clinical-note" key={r.section+":"+r.id}><div><strong>{r.title}</strong><span>{r.section}</span></div><p>{r.detail||"Matching clinic record"}</p><Link className="fdi-handoff-link" href={r.href}>Open {r.section.toLowerCase()} →</Link></article>)}</div>{!results.length&&<p className="patient-empty">No matching records were found in the searchable clinic sections.</p>}</section>
  </main>;
}
