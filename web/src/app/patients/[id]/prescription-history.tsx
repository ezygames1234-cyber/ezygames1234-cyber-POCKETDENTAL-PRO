"use client";

import { useState } from "react";

type PrescriptionRow = { id:string; created_at:string };

export default function PrescriptionHistory({prescriptions,unavailable}:{prescriptions:PrescriptionRow[];unavailable:boolean}) {
  const [open,setOpen]=useState(false);
  return <section className="patients-card">
    <div className="patients-card-head">
      <div>
        <h2>Prescription history</h2>
        <p>Previously issued prescriptions are preserved.</p>
      </div>
      <button type="button" className="patient-submit" onClick={()=>setOpen(value=>!value)} aria-expanded={open}>
        {open?"Hide history":"Prescription History"}
      </button>
    </div>
    {open && (unavailable
      ? <p className="patient-empty" role="alert">Prescription history is temporarily unavailable. Please retry later.</p>
      : prescriptions.length
        ? <div className="clinical-note-list">{prescriptions.map(rx=><article className="clinical-note" key={rx.id}>
            <div><strong>Prescription</strong><span>{new Date(rx.created_at).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium"})}</span></div>
          </article>)}</div>
        : <p className="patient-empty">No structured prescriptions have been issued yet.</p>)}
  </section>;
}
