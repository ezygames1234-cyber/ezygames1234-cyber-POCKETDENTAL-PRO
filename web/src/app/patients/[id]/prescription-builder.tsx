"use client";

import { useEffect, useMemo, useState } from "react";
import SearchablePicker from "../../components/SearchablePicker";
import { savePatientPrescription, savePrescriptionProfile, addPrescriptionBrand, removePrescriptionBrand } from "./actions";

type Brand={id:string;brand_name:string;strength:string};
type Profile={clinic_address:string;clinic_phone:string;doctor_name:string;qualification:string;registration_number:string};
type Item={name:string;strength:string;frequency:string;quantity:string;instructions:string};
type SavedPrescription={items:any[]|null;instructions:string|null;next_visit_date:string|null;clinic_address?:string|null;clinic_phone?:string|null;doctor_name?:string|null;doctor_qualification?:string|null;registration_number?:string|null};
const frequencies=["Select frequency","Daily once","Daily twice","Daily thrice","At bedtime","As needed","Other (specify)"];
const instructionOptions=[
 "Take after food",
 "Take before food",
 "Take with plenty of water",
 "Dissolve in water before use",
 "Chew gently as directed",
 "Do not chew; swallow whole",
 "Rinse mouth after use",
 "Use a soft toothbrush",
 "Avoid hot and cold foods",
 "Avoid hard or sticky foods",
 "Maintain oral hygiene",
 "Apply locally as directed",
 "Complete the prescribed course",
 "Return if pain or swelling increases",
 "Eat soft foods and chew on the opposite side",
 "Avoid smoking and tobacco during healing",
 "Do not disturb the extraction site or blood clot",
 "Avoid rinsing, spitting or using a straw for 24 hours after extraction",
 "Begin warm saline rinses after 24 hours if advised",
 "Apply a cold pack externally as advised",
 "Use the prescribed mouth rinse as directed",
 "Keep the crown, bridge or denture clean",
 "Use an interdental brush or floss as demonstrated",
 "Avoid biting hard objects with the treated tooth",
 "Attend the scheduled suture removal appointment",
 "Return for review if fever, persistent bleeding or increasing swelling occurs",
 "Custom instruction"
];
const today=()=>new Date().toLocaleDateString("en-IN",{day:"2-digit",month:"long",year:"numeric"});
function localDatePlus(days:number){const d=new Date();d.setDate(d.getDate()+days);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");}

export default function PrescriptionBuilder({patientId,patientName,patientPhone,clinicName,doctorName,canPrescribe,brands,profile,savedPrescription}:{patientId:string;patientName:string;patientPhone:string;clinicName:string;doctorName:string;canPrescribe:boolean;brands:Brand[];profile:Profile;savedPrescription?:SavedPrescription|null}){
 const [tab,setTab]=useState<"prescribe"|"brands"|"profile">("prescribe");
 const [items,setItems]=useState<Item[]>(()=>Array.isArray(savedPrescription?.items)?savedPrescription!.items!.map((item:any)=>({name:String(item.name??""),strength:String(item.strength??""),frequency:String(item.frequency??""),quantity:String(item.quantity??""),instructions:String(item.instructions??"")})):[]);
 const [medicineName,setMedicineName]=useState("");
 const [selectedMedicineName,setSelectedMedicineName]=useState("");
 const [medicinePickerKey,setMedicinePickerKey]=useState(0);
 const [printFormat,setPrintFormat]=useState<"a4"|"a5"|"thermal-80"|"thermal-58">("a5");
 const [medicineStrength,setMedicineStrength]=useState("");
 const [frequency,setFrequency]=useState("Select frequency");
 const [quantity,setQuantity]=useState("");
 const [nextDate,setNextDate]=useState(savedPrescription?.next_visit_date??localDatePlus(7));
 const [instructionChoice,setInstructionChoice]=useState("");
 const [customInstruction,setCustomInstruction]=useState("");
 const [instructionItems,setInstructionItems]=useState<string[]>(()=>String(savedPrescription?.instructions??"").split(/\r?\n/).map(value=>value.trim()).filter(Boolean).slice(0,4));
 const [customPhone,setCustomPhone]=useState("");
 const [error,setError]=useState("");
 const [clinicAddress,setClinicAddress]=useState(savedPrescription?.clinic_address??profile.clinic_address);
 const [clinicPhone,setClinicPhone]=useState(savedPrescription?.clinic_phone??profile.clinic_phone);
 const [doctor,setDoctor]=useState(savedPrescription?.doctor_name??profile.doctor_name??doctorName);
 const [qualification,setQualification]=useState(savedPrescription?.doctor_qualification??profile.qualification);
 const [registration,setRegistration]=useState(savedPrescription?.registration_number??profile.registration_number);
 const matchingBrand=brands.find(b=>b.brand_name.toLowerCase()===medicineName.trim().toLowerCase());
 const summary=useMemo(()=>items.map((x,i)=>(i+1)+". "+x.name+" "+x.strength+(x.frequency&&x.frequency!=="Select frequency"?" · "+x.frequency:"")+(x.quantity?" · Qty "+x.quantity:"")+(x.instructions?"\n   "+x.instructions:"")).join("\n"),[items]);
 const add=()=>{const name=(selectedMedicineName||medicineName).trim();if(!name){setError("Enter or select a medicine.");return;}if(frequency==="Select frequency"){setError("Select the frequency for this medicine.");return;}setItems(old=>[...old,{name,strength:medicineStrength.trim()||matchingBrand?.strength||"",frequency,quantity:quantity.trim(),instructions:""}]);setMedicineName("");setSelectedMedicineName("");setMedicinePickerKey(key=>key+1);setMedicineStrength("");setFrequency("Select frequency");setQuantity("");setError("");};
 const addDentalInstruction=()=>{const value=(instructionChoice==="Custom instruction"?customInstruction:instructionChoice).trim();if(!value)return;if(instructionItems.length>=4){setError("A prescription can contain up to 4 dental instructions.");return;}setInstructionItems(old=>old.includes(value)?old:[...old,value]);setInstructionChoice("");setCustomInstruction("");setError("");};
 const print=()=>window.print();
 const share=()=>{const phone=(customPhone||patientPhone).replace(/\D/g,"");const normalized=phone.length===10?"91"+phone:phone.startsWith("0")?"91"+phone.slice(1):phone;const msg=["Prescription from "+clinicName,clinicAddress,"Doctor: "+doctor+" · "+qualification,"Patient: "+patientName,"Date: "+today(),"",summary,"Dental instructions: "+instructionItems.join("; "),"Next visit: "+nextDate,"","PDF: please attach the downloaded prescription PDF."].join("\n");window.open("https://wa.me/"+normalized+"?text="+encodeURIComponent(msg),"_blank","noopener,noreferrer");};
 useEffect(()=>{const key="rx-scroll:"+patientId;const saved=window.sessionStorage.getItem(key);if(saved!==null){window.sessionStorage.removeItem(key);const y=Number(saved);requestAnimationFrame(()=>requestAnimationFrame(()=>window.scrollTo(0,y)));}},[patientId]);
 const validate=(e:React.FormEvent<HTMLFormElement>)=>{if(!items.length){e.preventDefault();setError("Add at least one medicine.");return;}window.sessionStorage.setItem("rx-scroll:"+patientId,String(window.scrollY));};
 return <section className="patients-card prescription-builder">
  <div className="patients-card-head"><div><h2>Prescription pad</h2><p>Prepare a clear, compact prescription for this patient.</p></div></div>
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
    <div className="rx-add-panel rx-compact-entry">
     <h3>Medicine</h3>
     <div className="rx-entry-fields rx-entry-compact">
      <SearchablePicker key={medicinePickerKey} name="medicine_name_picker" label="Medicine name" options={brands.map(b=>b.brand_name)} placeholder="Search, select or type a medicine" maxLength={300} onValueChange={value=>{setMedicineName(value);setSelectedMedicineName("");const match=brands.find(b=>b.brand_name.toLowerCase()===value.trim().toLowerCase());setMedicineStrength(match?.strength??"");}} onSelect={value=>{setSelectedMedicineName(value);setMedicineName("");const match=brands.find(b=>b.brand_name.toLowerCase()===value.trim().toLowerCase());setMedicineStrength(match?.strength??"");setMedicinePickerKey(key=>key+1);}} hint="Choose a saved brand or type a custom medicine name." />
      <label>Strength (optional)<input value={medicineStrength} onChange={e=>setMedicineStrength(e.target.value)} maxLength={300} placeholder="e.g. 500 mg"/></label>
      <label>Frequency<select value={frequency} onChange={e=>setFrequency(e.target.value)}>{frequencies.map(f=><option key={f}>{f}</option>)}</select></label>
      <label>Quantity (optional)<input value={quantity} onChange={e=>setQuantity(e.target.value)} placeholder="e.g. 10 tablets"/></label>
     </div>
     <button type="button" className="patient-submit" onClick={add}>+ Add medicine</button>
    </div>
    {items.map((x,i)=><article className="rx-item" key={i}><div><strong>{i+1}. {x.name}</strong><span>{x.strength}{x.frequency&&x.frequency!=="Select frequency"?" · "+x.frequency:""}{x.quantity?" · "+x.quantity:""}</span><button type="button" onClick={()=>setItems(old=>old.filter((_,n)=>n!==i))}>Remove</button></div></article>)}
    <form action={savePatientPrescription} onSubmit={validate} className="clinical-form rx-prescription-form"><input type="hidden" name="patient_id" value={patientId}/><input type="hidden" name="items_json" value={JSON.stringify(items)}/><input type="hidden" name="next_visit_date" value={nextDate}/><input type="hidden" name="doctor_qualification" value={qualification}/><input type="hidden" name="registration_number" value={registration}/><input type="hidden" name="instructions" value={instructionItems.join("\n")}/>
     <div className="rx-instruction-grid"><label>Dental instruction<select value={instructionChoice} onChange={e=>setInstructionChoice(e.target.value)}><option value="">Choose a common instruction</option>{instructionOptions.map(option=><option key={option}>{option}</option>)}</select></label><label>Or add a custom instruction<input value={customInstruction} onChange={e=>{setCustomInstruction(e.target.value);setInstructionChoice("Custom instruction");}} maxLength={220} placeholder="Type your own dental instruction"/></label><button type="button" className="patient-submit" onClick={addDentalInstruction} disabled={instructionItems.length>=4}>Add instruction ({instructionItems.length}/4)</button></div><div className="rx-selected-instructions">{instructionItems.map((value,index)=><div key={value}><span>{index+1}. {value}</span><button type="button" onClick={()=>setInstructionItems(old=>old.filter(item=>item!==value))} aria-label={"Remove instruction "+(index+1)}>Remove</button></div>)}{!instructionItems.length&&<p className="rx-hint">Add up to 4 instructions. They will print at the lower-left of the prescription.</p>}</div>
     <label className="rx-next-visit">Next visit<input type="date" min={localDatePlus(0)} value={nextDate} onChange={e=>setNextDate(e.target.value)}/></label>
     {error&&<p role="alert" className="patients-error">{error}</p>}<button type="submit" className="patient-submit">Save prescription</button>
    </form>
    {items.length>0&&<div className="prescription-actions"><label className="rx-print-format">Print format<select value={printFormat} onChange={e=>setPrintFormat(e.target.value as typeof printFormat)}><option value="a4">A4 full page</option><option value="a5">A4 half page (A5)</option><option value="thermal-80">Thermal receipt · 80 mm</option><option value="thermal-58">Thermal receipt · 58 mm</option></select></label><button type="button" className="patient-submit" onClick={print}>Print / Save PDF</button><label>WhatsApp number<input value={customPhone} onChange={e=>setCustomPhone(e.target.value)} placeholder={patientPhone||"Registered or custom number"}/></label><button type="button" className="patient-submit" onClick={share} disabled={!/\d{10,15}/.test((customPhone||patientPhone).replace(/\D/g,""))}>Share on WhatsApp</button></div>}
    <div className={`prescription-print rx-print rx-page-${printFormat}`}><header><h1>{clinicName}</h1><p>{clinicAddress}</p><p>{clinicPhone}</p><h2>MEDICAL PRESCRIPTION</h2></header><div className="rx-doctor-row"><div><b>{doctor}</b><br/>{qualification}<br/>Reg. No. {registration}</div><div>Date: {today()}</div></div><p><b>Patient:</b> {patientName}</p><h2 className="rx-symbol">℞</h2><pre>{summary}</pre><p><b>Next visit:</b> {nextDate}</p><div className="rx-print-instructions"><b>Dental instructions</b><ul>{(instructionItems.length?instructionItems:["As advised by your dentist."]).map((value,index)=><li key={index}>{value}</li>)}</ul></div><footer>{doctor}<br/>Signature</footer><div className="rx-developer-credit">Developer: <a href="https://www.svanamsofts.com" target="_blank" rel="noopener noreferrer">www.svanamsofts.com</a></div></div>
   </>}
  </>}
 </section>;
}
