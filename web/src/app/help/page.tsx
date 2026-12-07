"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, CalendarDays, CheckCircle2, ClipboardList, CreditCard, HeartPulse, Image as ImageIcon, MessageCircle, ShieldCheck, Stethoscope, UserRoundPlus, Wallet } from "lucide-react";

type Step = { title:string; purpose:string; actions:string[]; check:string; route:string; visual:string; caution?:string };
type Stage = { id:string; label:string; subtitle:string; icon:any; steps:Step[] };

const stages:Stage[] = [
 {id:"registration",label:"1. Register patient",subtitle:"Create one accurate patient record",icon:UserRoundPlus,steps:[
  {title:"Search before creating",purpose:"Prevent duplicate patient records and keep the patient's full history together.",actions:["Open Patients from the main navigation.","Search by mobile number, patient code or name.","If a matching record appears, open it and verify identity before proceeding."],check:"Proceed only when you are confident this is the correct person.",route:"/patients",visual:"Search existing patient"},
  {title:"Enter patient details",purpose:"Create a reliable identity that can be reused for appointments, examinations, plans and invoices.",actions:["Enter the patient's name as confirmed by them.","Enter and verify the mobile number and who owns it.","Complete the required demographic fields; add age, address and other details only when verified.","Review spelling and digits, then save."],check:"Confirm the patient code/name and mobile number on the saved record.",route:"/patients",visual:"Patient registration"},
  {title:"Record the reason for visit",purpose:"Understand why the patient came in and route them to the right next step.",actions:["Ask the patient to describe the concern in their own words.","Record the chief complaint and its duration in the appropriate clinical area.","For urgent symptoms, follow your clinic's triage and emergency protocol; do not let software guidance delay care."],check:"The complaint is recorded against the correct patient, without guessing a diagnosis.",route:"/patients",visual:"Visit reason",caution:"Clinical triage and diagnosis remain the treating clinician's responsibility."}
 ]},
 {id:"appointment",label:"2. Appointment & arrival",subtitle:"Schedule and manage the visit",icon:CalendarDays,steps:[
  {title:"Create or confirm appointment",purpose:"Make sure the patient is expected at the correct clinic, branch and time.",actions:["Open Appointments.","Select the existing patient record; register first if needed.","Choose branch, dentist, date, time and realistic duration.","Add a short visit reason and save."],check:"Verify the appointment appears on the correct date and schedule.",route:"/appointments",visual:"Appointment details"},
  {title:"Mark patient arrival",purpose:"Keep the live clinic queue accurate so the team knows who is waiting and who is being treated.",actions:["Find the appointment in today's list.","Confirm the patient's identity at reception.","Update the status to Arrived, then In treatment when the visit begins.","If the patient did not attend or cancelled, use the correct status."],check:"The appointment status matches what actually happened.",route:"/appointments",visual:"Visit status"}
 ]},
 {id:"examination",label:"3. History & examination",subtitle:"Document what was reported and observed",icon:Stethoscope,steps:[
  {title:"Review relevant history",purpose:"Give the dentist context before examination and treatment decisions.",actions:["Open the patient's workspace and confirm identity.","Review available previous notes, allergies, medical history and prior dental treatment.","Ask the patient to confirm whether the information is current.","Record updates only after asking; mark unknown information as unknown."],check:"Relevant history has been reviewed and verified for this visit.",route:"/patients",visual:"Patient history",caution:"Do not infer medical history or make treatment decisions from a software prompt."},
  {title:"Create a dated examination",purpose:"Keep each visit's findings traceable instead of overwriting earlier examinations.",actions:["Start a new examination for the actual visit date.","Record the chief complaint, history of present illness and examination findings in the appropriate fields.","Use the dental chart to select the correct FDI tooth and surface.","Record only findings the clinician has actually assessed."],check:"The examination is dated, attached to the correct patient and reflects the actual findings.",route:"/clinical-records",visual:"Examination note"},
  {title:"Attach and review images",purpose:"Keep radiographs and clinical images linked to the correct patient and examination.",actions:["Open the radiographs/RVG area in the patient workspace.","Upload the correct image and verify patient identity before saving.","Add tooth/region and date details when the interface supports them.","Compare images only with appropriate clinical context."],check:"The image belongs to the correct patient and is clearly identifiable.",route:"/patients",visual:"Radiograph / RVG",caution:"An image alone is not a diagnosis; interpretation belongs to the treating dentist."},
  {title:"Review and sign the record",purpose:"Make sure the clinical record is complete before treating it as final.",actions:["Review the note for accuracy and completeness.","Correct errors before signing.","Sign or lock only after the clinician has reviewed and approved the entry."],check:"The final record is accurate, attributable and not accidentally left as an unsigned draft.",route:"/clinical-records",visual:"Review & sign"}
 ]},
 {id:"plan",label:"4. Diagnosis & treatment plan",subtitle:"Agree the care plan with the patient",icon:ClipboardList,steps:[
  {title:"Document clinical assessment",purpose:"Connect examination findings to the dentist's professional assessment.",actions:["Review the patient's complaint, history, chart and relevant images.","Document the dentist's assessment in the clinical record.","Use tooth numbers and clinical terms consistently.","If information is uncertain, document that uncertainty rather than inventing a finding."],check:"The assessment is written by the responsible clinician and linked to the right visit.",route:"/clinical-records",visual:"Clinical assessment"},
  {title:"Prepare treatment plan and estimate",purpose:"Show the proposed procedures, teeth, fees and planned sittings clearly.",actions:["Open Treatment Plans and select the correct patient.","Add each proposed procedure and relevant FDI tooth number.","Enter clinic-approved fees, tax and number of sittings.","Review the estimate with the patient and explain alternatives where clinically appropriate."],check:"The plan and estimate match the clinician's proposal and clinic pricing.",route:"/treatment-plans",visual:"Treatment plan"},
  {title:"Record consent and progress",purpose:"Keep patient agreement and treatment progress separate from the proposed estimate.",actions:["Explain the proposed care and obtain consent using the clinic's approved process.","Record consent only after it is actually obtained.","Update sitting status as treatment is delivered, not in advance.","Document changes to the plan and obtain any additional consent required."],check:"Consent and completed sittings reflect real events, not planned events.",route:"/treatment-plans",visual:"Consent & sittings",caution:"This guide is an operational aid, not a substitute for informed-consent policy or clinical judgment."},
  {title:"Coordinate laboratory work if needed",purpose:"Track external work such as crowns, bridges or appliances without losing patient context.",actions:["Create the lab order for the correct patient.","Select the lab and describe the exact work, tooth, shade and instructions.","Use the confirmed expected delivery date.","Update sent, received and fitted statuses only when each event occurs."],check:"The lab order can be traced to the patient and the planned procedure.",route:"/laboratory",visual:"Laboratory order"}
 ]},
 {id:"billing",label:"5. Invoice & payment",subtitle:"Bill accurately and record actual receipts",icon:Wallet,steps:[
  {title:"Prepare the invoice",purpose:"Convert the agreed services into an accurate bill.",actions:["Open Billing and select the correct patient.","Choose the service or procedure and enter the agreed amount.","Check discounts, tax, subtotal and total against clinic policy.","Review the invoice before issuing it."],check:"Patient, services, amounts and invoice total are correct.",route:"/billing",visual:"Invoice preview"},
  {title:"Record payment received",purpose:"Record only money that the clinic has actually received.",actions:["Enter the amount received now and select cash, UPI, card or bank as applicable.","Add a transaction/reference number when available.","For part-payments, record only the amount received and leave the remaining balance outstanding.","Do not enter an expected payment as received."],check:"The receipt matches the real transaction and is not duplicated.",route:"/billing",visual:"Payment receipt"},
  {title:"Close the visit and reconcile",purpose:"Leave a clear financial status for reception and the next visit.",actions:["Check invoice total, receipts and outstanding balance.","Confirm payment method and reference details.","Compare the day's receipts with actual cash, UPI and bank settlements.","Correct discrepancies using the clinic's approved process."],check:"The patient account and daily collection records agree with actual receipts.",route:"/billing",visual:"Account balance"}
 ]},
 {id:"followup",label:"6. Reminders & follow-up",subtitle:"Plan the next visit and communication safely",icon:MessageCircle,steps:[
  {title:"Set the next appointment",purpose:"Make the next visit visible to the clinic and patient.",actions:["Use the dentist's recommended review date or sitting schedule.","Create the next appointment for the correct patient, branch and dentist.","Add a clear appointment purpose and duration.","Confirm the date and time with the patient."],check:"The next visit is saved and visible in the schedule.",route:"/appointments",visual:"Next appointment"},
  {title:"Manage reminders",purpose:"Reduce missed visits while respecting patient contact preferences.",actions:["Verify the patient's mobile number and preferred contact method.","Check whether the current clinic deployment provides a reminder/notification control.","If available, configure and verify the reminder using the clinic's approved template and timing.","If no reminder control is available, use the clinic's approved manual reminder process and record that it was sent."],check:"Never assume a reminder was sent automatically; verify the actual send status.",route:"/settings",visual:"Reminder schedule",caution:"The current Help implementation has not verified an automated reminder or WhatsApp messaging feature. Do not promise automatic messages until that functionality is confirmed and tested."},
  {title:"Follow up after treatment",purpose:"Close the care loop and keep follow-up communication professional.",actions:["Record the follow-up date and clinical instruction given by the dentist.","Use only clinic-approved message templates and the patient's consented contact channel.","Do not send sensitive diagnosis, images or clinical details through an unsecured group chat.","Record contact attempts and the patient's response in the appropriate patient record."],check:"Follow-up is documented, privacy-aware and traceable.",route:"/patients",visual:"Follow-up record"}
 ]},
 {id:"close",label:"7. Daily clinic close",subtitle:"Keep records, stock and team activity consistent",icon:ShieldCheck,steps:[
  {title:"Review the day's work",purpose:"Make sure operational records reflect what happened during the day.",actions:["Review appointments and update completed, cancelled and no-show statuses.","Check that clinical notes and treatment progress are saved.","Review pending lab work and stock movements.","Check invoices, receipts and outstanding balances."],check:"Open items have an owner and a clear next action.",route:"/reports",visual:"Daily review"},
  {title:"Protect patient information",purpose:"Keep access controlled and patient data private.",actions:["Use individual staff accounts and the minimum role access required.","Sign out of shared devices according to clinic policy.","Do not share passwords, patient exports or identifiable clinical details in public or group chats.","Deactivate access when a staff member leaves."],check:"Access and data handling follow clinic policy.",route:"/team",visual:"Privacy & access"}
 ]}
];

function ScreenIllustration({step}:{step:Step}) {
 return <div className="guide-visual" aria-label={step.visual+" visual example"}>
  <div className="guide-visual-top"><span className="guide-dot"/><span className="guide-dot"/><span className="guide-dot"/><b>POCKETDENTAL PRO</b><small>VISUAL WALKTHROUGH</small></div>
  <div className="guide-visual-body">
   <div className="guide-visual-side"><i/><i/><i/><i/><i/></div>
   <div className="guide-visual-main">
    <div className="guide-visual-title"><span>{step.visual}</span><em>Example screen</em></div>
    <div className="guide-visual-field"><small>STEP 1 · FIND THE RIGHT RECORD</small><strong>{step.visual}</strong><span>Use verified patient and visit details</span></div>
    <div className="guide-visual-row"><div><small>Patient / visit</small><b>Confirm details</b></div><div><small>Status</small><b className="guide-visual-status">Review</b></div></div>
    <div className="guide-visual-lines"><i/><i/><i/></div>
    <div className="guide-visual-action"><span>Review before saving</span><b>Next action →</b></div>
   </div>
  </div>
  <p>This is an instructional illustration, not a live patient record.</p>
 </div>;
}

export default function HelpHandbookPage() {
 const [stageIndex,setStageIndex]=useState(0);
 const [stepIndex,setStepIndex]=useState(0);
 const stage=stages[stageIndex];
 const step=stage.steps[stepIndex];
 const overall=useMemo(()=>stages.reduce((n,s)=>n+s.steps.length,0),[]);
 useEffect(()=>{
  const from=new URLSearchParams(window.location.search).get("from") || "/";
  const routeStage:Record<string,number>={"/":0,"/patients":0,"/appointments":1,"/clinical-records":2,"/treatment-plans":3,"/laboratory":3,"/billing":4,"/settings":5,"/reports":6,"/team":6};
  // A patient workspace is already beyond registration: start at examination.
  const patientWorkspace = from.startsWith("/patients/");
  const key=Object.keys(routeStage).sort((a,b)=>b.length-a.length).find(path=>from===path||from.startsWith(path+"/"));
  if(patientWorkspace){setStageIndex(2);setStepIndex(0);}
  else if(key){setStageIndex(routeStage[key]);setStepIndex(0);}
 },[]);
 const completedBefore=stages.slice(0,stageIndex).reduce((n,s)=>n+s.steps.length,0)+stepIndex;
 function chooseStage(i:number){setStageIndex(i);setStepIndex(0);}
 function next(){if(stepIndex<stage.steps.length-1)setStepIndex(i=>i+1);else if(stageIndex<stages.length-1){setStageIndex(i=>i+1);setStepIndex(0);}}
 function back(){if(stepIndex>0)setStepIndex(i=>i-1);else if(stageIndex>0){setStageIndex(i=>i-1);setStepIndex(stages[stageIndex-1].steps.length-1);}}
 const Icon=stage.icon;
 return <main className="guide-page">
  <header className="guide-header"><div className="guide-brand"><div className="guide-brand-mark"><BookOpen size={22}/></div><div><b>POCKETDENTAL PRO</b><span>CLINIC WORKFLOW GUIDE</span></div></div><Link href="/" className="guide-back"><ArrowLeft size={16}/> Back to clinic</Link></header>
  <section className="guide-hero"><div><span className="guide-eyebrow">YOUR IN-APP CLINICAL WORKFLOW ASSISTANT</span><h1>From first hello to follow-up.</h1><p>A practical, visual walkthrough for the complete patient journey. Follow each step in order, see what to enter, understand what comes next, and open the relevant module.</p><div className="guide-hero-pills"><span><CheckCircle2 size={14}/> Step-by-step</span><span><ImageIcon size={14}/> Visual examples</span><span><HeartPulse size={14}/> Patient journey</span></div></div><div className="guide-hero-art"><div className="guide-art-card"><div className="guide-art-icon"><Stethoscope size={26}/></div><b>Patient care journey</b><div className="guide-art-track"><i/><i/><i/><i/><i/><i/></div><small>REGISTER → EXAMINE → PLAN → BILL → FOLLOW UP</small></div></div></section>
  <div className="guide-progress-wrap"><div><b>Complete patient journey</b><span>{completedBefore+1} of {overall} guide steps</span></div><div className="guide-progress"><i style={{width:((completedBefore+1)/overall*100)+"%"}}/></div></div>
  <div className="guide-layout">
   <nav className="guide-timeline" aria-label="Patient journey stages"><h2>WORKFLOW</h2>{stages.map((s,i)=>{const I=s.icon;return <button key={s.id} className={i===stageIndex?"active":""} onClick={()=>chooseStage(i)}><span className="guide-timeline-icon"><I size={17}/></span><span><b>{s.label}</b><small>{s.subtitle}</small></span>{i===stageIndex&&<ArrowRight size={16}/>}</button>})}<div className="guide-timeline-note">Follow the sequence for a typical patient visit. Some patients may need a different clinically appropriate pathway.</div></nav>
   <section className="guide-content">
    <div className="guide-stage-heading"><div className="guide-stage-icon"><Icon size={20}/></div><div><small>STAGE {stageIndex+1} OF {stages.length}</small><h2>{stage.label.replace(/^\d+\. /,"")}</h2><p>{stage.subtitle}</p></div></div>
    <div className="guide-step-tabs">{stage.steps.map((s,i)=><button key={s.title} className={i===stepIndex?"active":""} onClick={()=>setStepIndex(i)}><span>{String(i+1).padStart(2,"0")}</span>{s.title}</button>)}</div>
    <div className="guide-step-card"><div className="guide-step-copy"><div className="guide-step-kicker">WHAT TO DO NOW · STEP {stepIndex+1}</div><h3>{step.title}</h3><p className="guide-purpose">{step.purpose}</p><h4>Follow these actions</h4><ol>{step.actions.map((a,i)=><li key={i}><span>{i+1}</span>{a}</li>)}</ol><div className="guide-check"><CheckCircle2 size={18}/><div><b>Before moving on</b><p>{step.check}</p></div></div>{step.caution&&<div className="guide-caution"><ShieldCheck size={17}/><p>{step.caution}</p></div>}<Link href={step.route} className="guide-open-module">Open relevant module <ArrowRight size={16}/></Link></div><ScreenIllustration step={step}/></div>
    <div className="guide-step-footer"><button onClick={back} disabled={stageIndex===0&&stepIndex===0}><ArrowLeft size={16}/> Previous step</button><span>{stepIndex+1} / {stage.steps.length} in this stage</span><button className="primary" onClick={next}>{stageIndex===stages.length-1&&stepIndex===stage.steps.length-1?"Journey complete":"Next step"} <ArrowRight size={16}/></button></div>
   </section>
  </div>
  <section className="guide-footer-note"><div><ShieldCheck size={20}/><div><b>Clinical responsibility and patient privacy come first</b><p>This guide explains software operations. It does not diagnose, prescribe, replace clinical judgment, or confirm that an action has been saved or a message has been sent.</p></div></div><Link href="/help/POCKETDENTAL_PRO_Product_Guidance_and_Module_Walkthrough.pdf" target="_blank">Open PDF handbook <BookOpen size={15}/></Link></section>
 </main>;
}
