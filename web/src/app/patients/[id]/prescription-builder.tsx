"use client";

import { useMemo, useState } from "react";
import { savePatientPrescription, savePrescriptionProfile, addPrescriptionBrand, removePrescriptionBrand } from "./actions";

type Brand={id:string;brand_name:string;strength:string};
type Profile={clinic_address:string;clinic_phone:string;doctor_name:string;qualification:string;registration_number:string};
type Item={name:string;strength:string;dose:string;frequency:string;duration:string;quantity:string;instructions:string};
const frequencies=["Daily once","Daily twice","Daily thrice","At bedtime","As needed","Other (specify)"];
const today=()=>new Date().toLocaleDateString("en-IN",{day:"2-digit",month:"long",year:"numeric"});
function localDatePlus(days:number){const d=new Date();d.setDate(d.getDate()+days);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");}

export default function PrescriptionBuilder({patientId,patientName,patientPhone,clinicName,doctorName,canPrescribe,brands,profile}:{patientId:string;patientName:string;patientPhone:string;clinicName:string;doctorName:string;canPrescribe:boolean;brands:Brand[];profile:Profile}){
 const [tab,setTab]=useState<"prescribe"|"brands"|"profile">("prescribe");
 const [items,setItems]=useState<Item[]>([]);
 const [selected,setSelected]=useState("");
 const [dose,setDose]=useState("");
 const [frequency,setFrequency]=useState("Daily twice");
 const [duration,setDuration]=useState("");
 const [quantity,setQuantity]=useState("");
 const [nextDate,setNextDate]=useState(localDatePlus(7));
 const [instructions,setInstructions]=useState("");
 const [customPhone,setCustomPhone]=useState("");
 const [error,setError]=useState("");
 const [clinicAddress,setClinicAddress]=useState(profile.clinic_address);
 const [clinicPhone,setClinicPhone]=useState(profile.clinic_phone);
 const [doctor,setDoctor]=useState(profile.doctor_name||doctorName);
 const [qualification,setQualification]=useState(profile.qualification);
 const [registration,setRegistration]=useState(profile.registration_number);
 const selectedBrand=brands.find(b=>b.id===selected);
 const summary=useMemo(()=>items.map((x,i)=>`${i+1}. ${x.name} ${x.strength}\n   ${x.dose} · ${x.frequency} · ${x.duration}${x.quantity?" · Qty "+x.quantity:""}${x.instructions?"\n   "+x.instructions:""}`).join("\n"),[items]);
 const add=()=>{if(!selectedBrand){setError("Choose a brand from your clinic's brand list first.");return;}if(!dose.trim()||!frequency.trim()||!duration.trim()){setError("Enter dose, frequency and duration before adding this medicine.");return;}setItems(old=>[...old,{name:selectedBrand.brand_name,strength:selectedBrand.strength,dose:dose.trim(),frequency,duration:duration.trim(),quantity:quantity.trim(),instructions:""}]);setSelected("");setDose("");setFrequency("Daily twice");setDuration("");setQuantity("");setError("");};
 const update=(i:number,key:keyof Item,value:string)=>setItems(old=>old.map((x,n)=>n===i?{...x,[key]:value}:x));
 const print=()=>window.print();
 const share=()=>{const phone=(customPhone||patientPhone).replace(/\D/g,"");const normalized=phone.length===10?"91"+phone:phone.startsWith("0")?"91"+phone.slice(1):phone;const msg=`Prescription from ${clinicName}\n${clinicAddress}\nDoctor: ${doctor} · ${qualification}\nPatient: ${patientName}\nDate: ${today()}\n\n${summary}\nInstructions: ${instructions}\nNext visit: ${nextDate}\n\nPDF: please attach the downloaded prescription PDF.`;window.open("https://wa.me/"+normalized+"?text="+encodeURIComponent(msg),"_blank","noopener,noreferrer");};
 const validate=(e:React.FormEvent<HTMLFormElement>)=>{if(!items.length){e.preventDefault();setError("Add at least one medicine.");}};
 return <section className="patients-card prescription-builder">
  <div className="patients-card-head"><div><h2>Prescription pad</h2><p>Manage your clinic's prescription brands and issue a clear, printable prescription.</p></div></div>
  {!canPrescribe?<p className="patient-empty">Only clinic owners, administrators and dentists can issue prescriptions.</p>:<>
   <nav className="rx-tabs" aria-label="Prescription tasks">
    <button type="button" className={tab==="prescribe"?"active":""} onClick={()=>setTab("prescribe")}>New prescription</button>
    <button type="button" className={tab==="brands"?"active":""} onClick={()=>setTab("brands")}>Medicine brands</button>
    <button type="button" className={tab==="profile"?"active":""} onClick={()=>setTab("profile")}>Clinic & doctor profile</button>
   </nav>
   {tab==="brands"&&<div className="rx-panel"><h3>Your prescription brand list</h3><p>Only brand name and strength are stored here. This list is separate from stock and inventory.</p>
    <form action={addPrescriptionBrand} className="rx-brand-form"><input type="hidden" name="patient_id" value={patientId}/><label>Brand name<input name="brand_name" placeholder="e.g. Brand name" maxLength={120} required/></label><label>Strength<input name="strength" placeholder="e.g. 500 mg" maxLength={80} required/></label><button type="submit" className="patient-submit">Add to brand list</button></form>
    <div className="rx-brand-list">{brands.map(b=><div key={b.id}><strong>{b.brand_name}</strong><span>{b.strength}</span><form action={removePrescriptionBrand}><input type="hidden" name="patient_id" value={patientId}/><input type="hidden" name="brand_id" value={b.id}/><button type="submit" aria-label={"Remove "+b.brand_name}>Remove</button></form></div>)}{!brands.length&&<p className="patient-empty">No brands yet. Add your clinic's commonly prescribed brands above.</p>}</div>
   </div>}
   {tab==="profile"&&<div className="rx-panel"><h3>Saved clinic and doctor details</h3><p>Save these once. They will appear automatically on future prescriptions for this clinic and doctor.</p>
    <form action={savePrescriptionProfile} className="rx-profile-form"><input type="hidden" name="patient_id" value={patientId}/><label>Clinic name<input value={clinicName} readOnly/></label><label>Clinic address<textarea name="clinic_address" value={clinicAddress} onChange={e=>setClinicAddress(e.target.value)} maxLength={500} rows={2}/></label><label>Clinic contact number<input name="clinic_phone" value={clinicPhone} onChange={e=>setClinicPhone(e.target.value)} maxLength={30}/></label><label>Doctor name<input name="doctor_name" value={doctor} onChange={e=>setDoctor(e.target.value)} maxLength={160} required/></label><label>Qualification<input name="qualification" value={qualification} onChange={e=>setQualification(e.target.value)} maxLength={120} placeholder="BDS, MDS etc."/></label><label>Registration number<input name="registration_number" value={registration} onChange={e=>setRegistration(e.target.value)} maxLength={80}/></label><button type="submit" className="patient-submit">Save profile details</button></form>
   </div>}
   {tab==="prescribe"&&<>
    <div className="rx-add-panel"><div><h3>Add medicine</h3><p>Select a saved brand, then specify the clinical instructions.</p></div><label>Brand · strength<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Select from your brand list</option>{brands.map(b=><option key={b.id} value={b.id}>{b.brand_name} · {b.strength}</option>)}</select></label>
     <div className="rx-entry-fields"><label>Dose<input value={dose} onChange={e=>setDose(e.target.value)} placeholder="Doctor specifies dose"/></label><label>Frequency<select value={frequency} onChange={e=>setFrequency(e.target.value)}>{frequencies.map(f=><option key={f}>{f}</option>)}</select></label><label>Duration<input value={duration} onChange={e=>setDuration(e.target.value)} placeholder="e.g. 5 days"/></label><label>Quantity (optional)<input value={quantity} onChange={e=>setQuantity(e.target.value)} placeholder="e.g. 10 tablets"/></label></div>
     <button type="button" className="patient-submit" onClick={add} disabled={!brands.length}>+ Add medicine to prescription</button>{!brands.length&&<p className="rx-hint">First add your own brands in the Medicine brands tab.</p>}
    </div>
    {items.map((x,i)=><article className="rx-item" key={i}><div><strong>{i+1}. {x.name}</strong><span>{x.strength}</span><button type="button" onClick={()=>setItems(old=>old.filter((_,n)=>n!==i))}>Remove</button></div><p>{x.dose} · {x.frequency} · {x.duration}{x.quantity?" · "+x.quantity:""}</p></article>)}
    <form action={savePatientPrescription} onSubmit={validate} className="clinical-form"><input type="hidden" name="patient_id" value={patientId}/><input type="hidden" name="items_json" value={JSON.stringify(items)}/><input type="hidden" name="next_visit_date" value={nextDate}/><input type="hidden" name="doctor_qualification" value={qualification}/><input type="hidden" name="registration_number" value={registration}/><input type="hidden" name="instructions" value={instructions}/>
     <label>General instructions<textarea value={instructions} onChange={e=>setInstructions(e.target.value)} maxLength={1500} rows={2} placeholder="Additional instructions for the patient"/></label>
     <label>Next visit date<input type="date" min={localDatePlus(0)} value={nextDate} onChange={e=>setNextDate(e.target.value)}/></label>
     {error&&<p role="alert" className="patients-error">{error}</p>}<button type="submit" className="patient-submit">Save prescription</button>
    </form>
    {items.length>0&&<div className="prescription-actions"><button type="button" className="patient-submit" onClick={print}>Print / Save PDF</button><label>WhatsApp number<input value={customPhone} onChange={e=>setCustomPhone(e.target.value)} placeholder={patientPhone||"Registered or custom number"}/></label><button type="button" className="patient-submit" onClick={share} disabled={!/\d{10,15}/.test((customPhone||patientPhone).replace(/\D/g,""))}>Share on WhatsApp</button></div>}
    <div className="prescription-print rx-print"><header><h1>{clinicName}</h1><p>{clinicAddress}</p><p>{clinicPhone}</p><h2>MEDICAL PRESCRIPTION</h2></header><div className="rx-doctor-row"><div><b>{doctor}</b><br/>{qualification}<br/>Reg. No. {registration}</div><div>Date: {today()}</div></div><p><b>Patient:</b> {patientName}</p><h2 className="rx-symbol">℞</h2><pre>{summary}</pre><p><b>Instructions:</b> {instructions||"As advised by your dentist."}</p><p><b>Next visit:</b> {nextDate}</p><footer>{doctor}<br/>Signature</footer></div>
   </>}
  </>}
 </section>;
}
