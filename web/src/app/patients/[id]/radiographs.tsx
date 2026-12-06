"use client";

import { useState } from "react";
import { uploadPatientRadiograph } from "./radiograph-actions";

type Radiograph = {
  id:string; original_file_name:string; mime_type:string; file_size_bytes:number;
  fdi_code:string; notes:string; created_at:string; signed_url:string;
};

export default function PatientRadiographs({patientId,items,canUpload,initialToothFilter,activeSessionId}:{
  patientId:string;items:Radiograph[];canUpload:boolean;initialToothFilter:string;activeSessionId:string;
}) {
  const [brightness,setBrightness]=useState(100);
  const [contrast,setContrast]=useState(100);
  const [invert,setInvert]=useState(false);
  const [toothFilter,setToothFilter]=useState(initialToothFilter);
  const visibleItems=toothFilter?items.filter(item=>item.fdi_code===toothFilter):items;
  const [active,setActive]=useState<string|null>(items.find(item=>item.fdi_code===initialToothFilter)?.id??items[0]?.id??null);
  const selected=visibleItems.find(item=>item.id===active)??visibleItems[0];
  const filter="brightness("+brightness+"%) contrast("+contrast+"%) "+(invert?"invert(1)":"");
  return <section className="rvg-workspace">
    {canUpload&&<form action={uploadPatientRadiograph} className="rvg-upload-form">
      <input type="hidden" name="patient_id" value={patientId}/>
      {activeSessionId&&<input type="hidden" name="tooth_chart_session_id" value={activeSessionId}/>}
      <label>RVG / X-ray image <input type="file" name="radiograph" accept="image/jpeg,image/png,image/webp" required/></label>
      <label>FDI tooth (optional) <input name="fdi_code" inputMode="numeric" maxLength={2} value={toothFilter} onChange={e=>setToothFilter(e.target.value.replace(/[^0-9]/g,"").slice(0,2))} placeholder="e.g. 36"/></label>
      <label>Clinical note <input name="notes" maxLength={1000} placeholder="e.g. Pre-operative periapical view"/></label>
      <button className="patient-submit" type="submit">Upload private image</button>
      <small>JPEG, PNG or WebP · Maximum 20 MB · Private clinic storage{activeSessionId?" · Linked to the selected examination":" · Not linked to a dated examination"}</small>
    </form>}
    {items.length===0?<p className="patient-empty">No X-ray images uploaded for this patient yet.</p>:<div className="rvg-viewer-layout">
      <aside className="rvg-image-list"><h3>Patient images ({visibleItems.length})</h3>
        <label className="rvg-tooth-filter">Filter by FDI tooth<input value={toothFilter} maxLength={2} inputMode="numeric" placeholder="All teeth" onChange={e=>{const value=e.target.value.replace(/[^0-9]/g,"").slice(0,2);setToothFilter(value);setActive(items.find(item=>item.fdi_code===value)?.id??null);}}/></label>
        {toothFilter&&<button type="button" className="rvg-clear-filter" onClick={()=>{setToothFilter("");setActive(items[0]?.id??null);}}>Show all images</button>}
        {visibleItems.map(item=><button type="button" key={item.id} className={selected?.id===item.id?"active":""} onClick={()=>{setActive(item.id);setBrightness(100);setContrast(100);setInvert(false);}}>
          <b>{item.fdi_code?"FDI "+item.fdi_code:"Unassigned tooth"}</b><span>{item.original_file_name}</span><small>{new Date(item.created_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})}</small>
        </button>)}
        {visibleItems.length===0&&<p className="patient-empty">No images tagged to this FDI tooth.</p>}
      </aside>
      {selected&&<div className="rvg-image-stage">
        <div className="rvg-image-tools">
          <label>Brightness <input type="range" min="50" max="200" value={brightness} onChange={e=>setBrightness(Number(e.target.value))}/><output>{brightness}%</output></label>
          <label>Contrast <input type="range" min="50" max="250" value={contrast} onChange={e=>setContrast(Number(e.target.value))}/><output>{contrast}%</output></label>
          <button type="button" onClick={()=>setInvert(v=>!v)} aria-pressed={invert}>{invert?"Disable negative":"Invert / negative"}</button>
          <button type="button" onClick={()=>{setBrightness(100);setContrast(100);setInvert(false);}}>Reset view</button>
        </div>
        <div className="rvg-image-canvas"><img src={selected.signed_url} alt={"Patient radiograph "+(selected.fdi_code||"")} style={{filter}}/></div>
        <p>{selected.original_file_name} · {(selected.file_size_bytes/1024/1024).toFixed(2)} MB {selected.notes?"· "+selected.notes:""}</p>
        <a href={selected.signed_url} target="_blank" rel="noreferrer">Open original image in a new tab</a>
      </div>}
    </div>}
    <p className="patients-footnote">Images are stored privately and linked to this clinic and patient. This web MVP supports exported JPEG, PNG and WebP files; direct USB sensor capture and DICOM viewing require a compatible local RVG bridge and are not enabled here.</p>
  </section>;
}
