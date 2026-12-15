"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import HandbookPrintButton from "./handbook-print-button";

const sections = [
 {id:"clinic",title:"1. Clinic setup and branches",steps:["Confirm the active clinic and branch before entering records.","Verify clinic name, address, currency (INR) and India local date/time settings.","Keep each staff member on an individual account; do not share passwords."]},
 {id:"patients",title:"2. Patient registration",steps:["Search by patient name, mobile number or patient code before creating a new patient.","Confirm identity and enter only verified demographics, emergency contact and medical alerts.","Use the patient workspace as the single source for that patient's notes, examinations, images and treatment history."]},
 {id:"appointments",title:"3. Appointments and reception",steps:["Select the correct patient, branch and dentist; confirm the visit date, local time and duration.","Record arrival, completion, cancellation or rescheduling only when the event actually occurs.","Use reminders carefully and verify the contact number before sending patient communications."]},
 {id:"clinical",title:"4. Clinical notes, dental chart and RVG",steps:["Open the correct patient and dated examination before recording findings.","Record FDI tooth and surface, finding, lifecycle status and notes from the actual clinical assessment.","Copy-forward is a starting point, not proof: review every carried finding before signing.","Attach each RVG image to the correct patient and examination; tag the FDI tooth when known.","Compare images only for the same patient and tooth. Never treat a missing chart entry as proof that disease was resolved.","Unsigned notes remain unsigned until reviewed and signed by the responsible clinician."]},
 {id:"treatment",title:"5. Treatment plans and sittings",steps:["Create an estimate with the correct procedure, tooth, quantity, fee and clinical notes.","Explain options and costs to the patient; an estimate is not consent and does not prove treatment was performed.","Activate a plan only after discussion. Mark work complete only after it has actually been delivered.","Keep consent and sitting records linked to the correct patient and treatment plan."]},
 {id:"billing",title:"6. Billing and payments",steps:["Review patient identity and treatment line items before issuing an invoice.","Verify tax, discounts, totals and outstanding balance before finalizing.","Record a payment only after funds are received, with the actual amount, date and payment method.","An invoice is not a payment receipt; reconcile both records."]},
 {id:"laboratory",title:"7. Laboratory management",steps:["Create an order for the correct patient and link the relevant treatment plan when available.","Record each work type, material, tooth, shade, laboratory, technician, due date, fee and instructions.","Update status at real handoffs: sent, in progress, ready and delivered.","Check the received work against the prescription before marking delivery complete."]},
 {id:"inventory",title:"8. Inventory and suppliers",steps:["Use consistent item names, units and reorder thresholds.","Record purchases as stock-in and actual consumption as stock-out; include a reason or reference.","Review low-stock items and investigate adjustments rather than hiding discrepancies.","Do not allow negative stock or use inventory adjustments as a substitute for recording actual consumption."]},
 {id:"team",title:"9. Team, roles and access",steps:["Create a separate local account for each staff member.","Grant only the permissions needed for the person's duties and review access periodically.","Deactivate access promptly when a staff member leaves the clinic.","Never share owner credentials or leave an unlocked clinic workstation unattended."]},
 {id:"reports",title:"10. Reports and daily close",steps:["Choose the correct reporting period using India local dates.","Reconcile collections, invoices, appointments, laboratory work and stock movements against source records.","Export CSV only to a secure location; reports may contain confidential patient information.","Create encrypted backups regularly, store them separately from the computer and periodically test recovery."]}
];
const standards = ["Use synthetic patient information for training and acceptance testing; never use real patient data in demos.","Verify the patient, clinic and branch before every clinical or financial action.","Document what happened; never backdate, fabricate or infer a clinical event.","Protect patient confidentiality and follow clinic policy and the treating dentist's clinical judgment.","A backup is useful only when its recovery process has been tested."];

export default function DesktopHandbookPage(){
 const [search,setSearch] = useState("");
 const visibleSections = useMemo(() => {
  const term = search.trim().toLocaleLowerCase();
  if (!term) return sections;
  return sections.filter(section => [section.title,...section.steps].join(" ").toLocaleLowerCase().includes(term));
 },[search]);
 const visibleStandards = useMemo(() => {
  const term = search.trim().toLocaleLowerCase();
  if (!term) return standards;
  return standards.filter(item => item.toLocaleLowerCase().includes(term));
 },[search]);

 return <main className="desktop-handbook" style={{maxWidth:1040,margin:"0 auto",padding:"28px 20px 60px",color:"#0B1F44"}}>
  <div className="handbook-screen-only" style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap"}}>
   <Link href="/desktop" style={{color:"#007BFF",fontWeight:700,textDecoration:"none"}}>← Back to Windows workspace</Link>
   <HandbookPrintButton />
  </div>
  <p style={{margin:"22px 0 4px",fontSize:11,fontWeight:800,letterSpacing:1.2,color:"#007BFF"}}>SVANAM SOFTS · WINDOWS OFFLINE EDITION</p>
  <h1 style={{fontSize:30,margin:"0 0 8px"}}>POCKETDENTAL PRO Product Guidance & Module Walkthrough</h1>
  <p style={{color:"#52627A",maxWidth:760,lineHeight:1.65}}>Offline operating handbook for clinic setup, patient care workflows, billing, laboratory, inventory, team access and daily close.</p>
  <div className="handbook-screen-only" style={{margin:"22px 0 12px",display:"grid",gap:8}}>
   <label htmlFor="handbook-search" style={{fontSize:13,fontWeight:700,color:"#17365D"}}>Search handbook topics and instructions</label>
   <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
    <input id="handbook-search" type="search" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Try: RVG, consent, backup, payments…" style={{flex:"1 1 320px",minWidth:0,padding:"11px 12px",border:"1px solid #CBD5E1",borderRadius:8,fontSize:14,color:"#17365D",background:"#fff"}} />
    {search && <button type="button" onClick={()=>setSearch("")} style={{padding:"10px 13px",border:"1px solid #CBD5E1",borderRadius:8,background:"#fff",color:"#17365D",fontWeight:600,cursor:"pointer"}}>Clear search</button>}
   </div>
   <p aria-live="polite" style={{margin:0,fontSize:12,color:"#64748B"}}>{visibleSections.length} of {sections.length} modules · {visibleStandards.length} of {standards.length} operating standards shown</p>
  </div>
  <nav className="handbook-screen-only" aria-label="Handbook contents" style={{display:"flex",flexWrap:"wrap",gap:8,margin:"12px 0 22px"}}>
   {visibleSections.map(section=><a key={section.id} href={"#"+section.id} style={{padding:"7px 10px",border:"1px solid #CBD5E1",borderRadius:8,color:"#17365D",background:"#fff",fontSize:12,textDecoration:"none"}}>{section.title.replace(/^\d+\. /,"")}</a>)}
  </nav>
  <div style={{display:"grid",gap:14}}>
   {visibleSections.map(section=><section id={section.id} key={section.id} style={{background:"#fff",border:"1px solid #DCE4EF",borderRadius:12,padding:18,scrollMarginTop:18}}>
    <h2 style={{fontSize:19,margin:"0 0 10px"}}>{section.title}</h2>
    <ol style={{margin:0,paddingLeft:22,lineHeight:1.75,color:"#334155"}}>{section.steps.map(step=><li key={step} style={{paddingLeft:4,marginBottom:5}}>{step}</li>)}</ol>
   </section>)}
   {visibleSections.length===0 && visibleStandards.length===0 && <section aria-live="polite" style={{background:"#F5F7FA",border:"1px solid #DCE4EF",borderRadius:12,padding:20,color:"#52627A"}}><h2 style={{fontSize:18,margin:"0 0 6px",color:"#17365D"}}>No matching handbook topic</h2><p style={{margin:0}}>Try a different word, such as patient, chart, consent, laboratory, inventory or backup.</p></section>}
  </div>
  {visibleStandards.length>0 && <section style={{marginTop:18,background:"#EAF3FF",border:"1px solid #B8D7F5",borderRadius:12,padding:18}}>
   <h2 style={{fontSize:19,margin:"0 0 10px"}}>Daily operating standards</h2>
   <ul style={{margin:0,paddingLeft:22,lineHeight:1.75}}>{visibleStandards.map(item=><li key={item}>{item}</li>)}</ul>
  </section>}
  <p style={{marginTop:18,color:"#64748B",fontSize:12,lineHeight:1.6}}>This offline handbook provides operational guidance. It does not replace clinical judgment, statutory requirements, clinic policy or verification of the actual patient record. Some advanced workflows may not yet be available in the Windows migration build.</p>
  <style>{`@media print {
    @page { size: A4; margin: 14mm; }
    html, body { background: #fff !important; color: #111827 !important; }
    .desktop-handbook { max-width: none !important; padding: 0 !important; color: #111827 !important; }
    .handbook-screen-only { display: none !important; }
    .desktop-handbook section { break-inside: avoid-page; box-shadow: none !important; }
    .desktop-handbook h1 { font-size: 22pt !important; }
    .desktop-handbook h2 { font-size: 14pt !important; }
    .desktop-handbook p, .desktop-handbook li { color: #1f2937 !important; }
    a { color: inherit !important; text-decoration: none !important; }
  }`}</style>
 </main>;
}
