"use client";

import { useMemo, useState } from "react";
import { savePatientPrescription } from "./actions";

type Medicine = { name:string; strength:string; form:string; route:string };
type PrescriptionItem = Medicine & { dose:string; frequency:string; duration:string; quantity:string; instructions:string };
const catalogue:Medicine[] = [
  {name:"Amoxicillin",strength:"500 mg",form:"Capsule",route:"Oral"},
  {name:"Amoxicillin + Clavulanic acid",strength:"625 mg",form:"Tablet",route:"Oral"},
  {name:"Metronidazole",strength:"400 mg",form:"Tablet",route:"Oral"},
  {name:"Azithromycin",strength:"500 mg",form:"Tablet",route:"Oral"},
  {name:"Ibuprofen",strength:"400 mg",form:"Tablet",route:"Oral"},
  {name:"Paracetamol",strength:"500 mg",form:"Tablet",route:"Oral"},
  {name:"Chlorhexidine gluconate",strength:"0.2%",form:"Mouthwash",route:"Rinse"},
  {name:"Benzydamine",strength:"0.15%",form:"Mouthwash",route:"Rinse"},
  {name:"Diclofenac",strength:"50 mg",form:"Tablet",route:"Oral"},
  {name:"Lidocaine",strength:"2%",form:"Topical gel",route:"Topical"},
  {name:"Custom medicine",strength:"",form:"Other",route:"As directed"}
];
function localDatePlus(days:number){const d=new Date();d.setDate(d.getDate()+days);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");}
export default function PrescriptionBuilder({patientId,patientName,patientPhone,clinicName,doctorName,doctorEmail,canPrescribe}:{patientId:string;patientName:string;patientPhone:string;clinicName:string;doctorName:string;doctorEmail:string;canPrescribe:boolean}){
 const [items,setItems]=useState<PrescriptionItem[]>([]);
 const [selected,setSelected]=useState("0");
 const [nextMode,setNextMode]=useState("days");
 const [days,setDays]=useState("7");
 const [date,setDate]=useState(localDatePlus(7));
 const [qualification,setQualification]=useState("");
 const [registration,setRegistration]=useState("");
 const [instructions,setInstructions]=useState("");
 const [error,setError]=useState("");
 const [saved,setSaved]=useState(false);
 const add=()=>{const m=catalogue[Number(selected)];if(!m)return;setItems(old=>[...old,{...m,dose:"",frequency:"",duration:"",quantity:"",instructions:""}]);};
 const update=(i:number,key:keyof PrescriptionItem,value:string)=>setItems(old=>old.map((x,n)=>n===i?{...x,[key]:value}:x));
 const remove=(i:number)=>setItems(old=>old.filter((_,n)=>n!==i));
 const nextDate=useMemo(()=>nextMode==="days"&&/^\d+$/.test(days)&&Number(days)>0?localDatePlus(Number(days)):date,[nextMode,days,date]);
 const summary=useMemo(()=>items.map((x,i)=>`${i+1}. ${x.name} ${x.strength} (${x.form})\n   Dose: ${x.dose||"—"} | Frequency: ${x.frequency||"—"} | Duration: ${x.duration||"—"} | Qty: ${x.quantity||"—"}\n   ${x.route}${x.instructions?" · "+x.instructions:""}`).join("\n"),[items]);
 const whatsapp=()=>{const phone=patientPhone.replace(/\D/g,"");const full=phone.length===10?"91"+phone:phone.startsWith("0")?"91"+phone.slice(1):phone;const msg=`Prescription from ${clinicName}\nDoctor: ${doctorName}${qualification?" · "+qualification:""}\nPatient: ${patientName}\nDate: ${new Date().toLocaleDateString("en-IN")}\n\n${summary}\n\nGeneral instructions: ${instructions||"As advised by your dentist."}\nNext visit: ${nextDate||"To be scheduled"}\n\nPlease contact the clinic if you have questions.`;window.open(`https://wa.me/${full}?text=${encodeURIComponent(msg)}`,"_blank","noopener,noreferrer");};
 const print=()=>window.print();
 const handleSubmit=(e:React.FormEvent<HTMLFormElement>)=>{setError("");if(!items.length){e.preventDefault();setError("Add at least one medicine.");return;}if(items.some(x=>!x.name.trim()||!x.dose.trim()||!x.frequency.trim()||!x.duration.trim())){e.preventDefault();setError("Complete dose, frequency and duration for every medicine.");return;}if(nextMode==="days"&&(!/^\d+$/.test(days)||Number(days)<1||Number(days)>365)){e.preventDefault();setError("Enter a follow-up interval from 1 to 365 days.");return;}};
 return <section className="patients-card prescription-builder">
  <div className="patients-card-head"><div><h2>Prescription summary</h2><p>Build a structured prescription, review it, then save or share it with the patient.</p></div></div>
  {!canPrescribe?<p className="patient-empty">Only clinic owners, administrators and dentists can issue prescriptions.</p>:<>
   <div className="prescription-toolbar"><label>Choose medicine<select value={selected} onChange={e=>setSelected(e.target.value)}>{catalogue.map((m,i)=><option key={i} value={i}>{m.name} · {m.strength||"custom"} · {m.form}</option>)}</select></label><button type="button" className="patient-submit" onClick={add}>+ Add medicine</button></div>
   <form action={savePatientPrescription} onSubmit={handleSubmit} className="clinical-form">
    <input type="hidden" name="patient_id" value={patientId}/>
    <input type="hidden" name="items_json" value={JSON.stringify(items)}/>
    <input type="hidden" name="next_visit_date" value={nextDate}/>
    <div className="prescription-clinician-grid">
     <label>Doctor name<input value={doctorName} readOnly/></label>
     <label>Qualification (optional)<input value={qualification} onChange={e=>setQualification(e.target.value)} maxLength={120} placeholder="e.g. BDS, MDS"/></label>
     <label>Registration number (optional)<input value={registration} onChange={e=>setRegistration(e.target.value)} maxLength={80}/></label>
     <label>Clinic<input value={clinicName} readOnly/></label>
    </div>
    {items.map((x,i)=><article className="prescription-medicine" key={i}>
     <div className="prescription-medicine-head"><strong>{i+1}. {x.name} · {x.strength||"Custom strength"}</strong><button type="button" className="clinical-clear-selection" onClick={()=>remove(i)}>Remove</button></div>
     <div className="prescription-fields">
      <label>Medicine name<input value={x.name} onChange={e=>update(i,"name",e.target.value)} required/></label>
      <label>Strength<input value={x.strength} onChange={e=>update(i,"strength",e.target.value)} placeholder="e.g. 250 mg"/></label>
      <label>Form<input value={x.form} onChange={e=>update(i,"form",e.target.value)}/></label>
      <label>Route<input value={x.route} onChange={e=>update(i,"route",e.target.value)}/></label>
      <label>Dose<input value={x.dose} onChange={e=>update(i,"dose",e.target.value)} placeholder="Doctor to specify" required/></label>
      <label>Frequency<input value={x.frequency} onChange={e=>update(i,"frequency",e.target.value)} placeholder="e.g. as prescribed" required/></label>
      <label>Duration<input value={x.duration} onChange={e=>update(i,"duration",e.target.value)} placeholder="e.g. 3 days" required/></label>
      <label>Quantity<input value={x.quantity} onChange={e=>update(i,"quantity",e.target.value)} placeholder="e.g. 9 tablets"/></label>
      <label className="prescription-wide">Medicine instructions<input value={x.instructions} onChange={e=>update(i,"instructions",e.target.value)} placeholder="e.g. after food (if clinically appropriate)"/></label>
     </div>
    </article>)}
    <label>General instructions<textarea value={instructions} onChange={e=>setInstructions(e.target.value)} maxLength={1500} rows={2}/></label>
    <input type="hidden" name="doctor_qualification" value={qualification}/>
    <input type="hidden" name="registration_number" value={registration}/>
    <input type="hidden" name="instructions" value={instructions}/>
    <div className="prescription-followup"><h3>Next visit / review</h3><div className="prescription-followup-options"><label><input type="radio" checked={nextMode==="days"} onChange={()=>setNextMode("days")}/> After number of days</label><label><input type="radio" checked={nextMode==="date"} onChange={()=>setNextMode("date")}/> Select calendar date</label></div>{nextMode==="days"?<label>Review after (days)<input type="number" min="1" max="365" value={days} onChange={e=>setDays(e.target.value)}/></label>:<label>Next visit date<input type="date" min={localDatePlus(0)} value={date} onChange={e=>setDate(e.target.value)}/></label>}<p>Calculated next visit: <strong>{nextDate?new Date(nextDate+"T00:00:00").toLocaleDateString("en-IN",{dateStyle:"long"}):"Not set"}</strong></p></div>
    {error&&<p role="alert" className="patients-error">{error}</p>}
    <button type="submit" className="patient-submit">Save prescription</button>
   </form>
   {items.length>0&&<div className="prescription-actions"><button type="button" className="patient-submit" onClick={print}>Print / Save as PDF</button><button type="button" className="patient-submit" onClick={whatsapp} disabled={!/^\d{10,15}$/.test(patientPhone.replace(/\D/g,""))}>Share prescription text on WhatsApp</button></div>}
   <div className="prescription-print">
    <header><h1>{clinicName}</h1><p>Dental prescription</p><hr/></header>
    <p><b>Doctor:</b> {doctorName}{qualification?" · "+qualification:""} {registration?" · Reg. "+registration:""}</p>
    <p><b>Patient:</b> {patientName} <span> <b>Date:</b> {new Date().toLocaleDateString("en-IN")}</span></p>
    <h2>℞</h2><pre>{summary}</pre><p><b>Instructions:</b> {instructions||"As advised by your dentist."}</p><p><b>Next visit:</b> {nextDate||"To be scheduled"}</p><footer>{doctorName}<br/>Doctor's signature</footer>
   </div>
  </>}
 </section>;
}
