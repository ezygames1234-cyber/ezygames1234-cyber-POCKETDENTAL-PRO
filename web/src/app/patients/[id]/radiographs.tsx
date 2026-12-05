"use client";

import { useState } from "react";
import { uploadPatientRadiograph } from "./radiograph-actions";

type Radiograph = {
  id:string; original_file_name:string; mime_type:string; file_size_bytes:number;
  fdi_code:string; notes:string; created_at:string; signed_url:string;
};

export default function PatientRadiographs({patientId,items,canUpload}:{
  patientId:string;items:Radiograph[];canUpload:boolean;
}) {
  const [brightness,setBrightness]=useState(100);
  const [contrast,setContrast]=useState(100);
  const [invert,setInvert]=useState(false);
  const [active,setActive]=useState<string|null>(items[0]?.id??null);
  const selected=items.find(item=>item.id===active)??items[0];
  const filter="brightness("+brightness+"%) contrast("+contrast+"%) "+(invert?"invert(1)":"");
  return <section className="rvg-workspace">
    {canUpload&&<form action={uploadPatientRadiograph} className="rvg-upload-form">
      <input type="hidden" name="patient_id" value={patientId}/>
      <label>RVG / X-ray image <input type="file" name="radiograph" accept="image/jpeg,image/png,image/webp" required/></label>
      <label>FDI tooth (optional) <input name="fdi_code" inputMode="numeric" maxLength={2} placeholder="e.g. 36"/></label>
      <label>Clinical note <input name="notes" maxLength={1000} placeholder="e.g. Pre-operative periapical view"/></label>
      <button className="patient-submit" type="submit">Upload private image</button>
      <small>JPEG, PNG or WebP · Maximum 20 MB · Private clinic storage</small>
    </form>}
    {items.length===0?<p className="patient-empty">No X-ray images uploaded for this patient yet.</p>:<div className="rvg-viewer-layout">
      <aside className="rvg-image-list"><h3>Patient images ({items.length})</h3>
        {items.map(item=><button type="button" key={item.id} className={selected?.id===item.id?"active":""} onClick={()=>{setActive(item.id);setBrightness(100);setContrast(100);setInvert(false);}}>
          <b>{item.fdi_code?"FDI "+item.fdi_code:"Unassigned tooth"}</b><span>{item.original_file_name}</span><small>{new Date(item.created_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})}</small>
        </button>)}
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
