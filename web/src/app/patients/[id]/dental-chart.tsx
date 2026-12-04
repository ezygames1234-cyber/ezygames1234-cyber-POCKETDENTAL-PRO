"use client";

import { useState } from "react";
import { saveToothState } from "./actions";

type Dentition = "ADULT" | "PRIMARY";
type ToothState = { dentition_type: string; fdi_code: string; condition_code: string; surface_notes: string | null };
type Selection = { dentition: Dentition; code: string };

const adultUpper = ["18","17","16","15","14","13","12","11","21","22","23","24","25","26","27","28"];
const adultLower = ["48","47","46","45","44","43","42","41","31","32","33","34","35","36","37","38"];
const primaryUpper = ["55","54","53","52","51","61","62","63","64","65"];
const primaryLower = ["85","84","83","82","81","71","72","73","74","75"];
const conditions = ["HEALTHY","CARIES","RCT","CROWN","FILLING","EXTRACTED","IMPLANT","WATCH"];
const labels: Record<string,string> = {HEALTHY:"Healthy",CARIES:"Caries",RCT:"RCT",CROWN:"Crown",FILLING:"Filling",EXTRACTED:"Extracted",IMPLANT:"Implant",WATCH:"Observe"};

export default function DentalChart({patientId,toothStates,canEdit}:{patientId:string;toothStates:ToothState[];canEdit:boolean}) {
  const [selected,setSelected] = useState<Selection | null>(null);
  const [condition,setCondition] = useState("HEALTHY");
  const [notes,setNotes] = useState("");
  const stateFor = (dentition:Dentition,code:string) => toothStates.find(t=>t.dentition_type===dentition && t.fdi_code===code);
  const choose = (dentition:Dentition,code:string) => {
    const existing=stateFor(dentition,code);
    setSelected({dentition,code});
    setCondition(existing?.condition_code ?? "HEALTHY");
    setNotes(existing?.surface_notes ?? "");
  };
  const renderArch = (codes:string[],dentition:Dentition,title:string) => <div className="clinical-arch-block">
    <p className="clinical-arch-label">{title}</p>
    <div className="clinical-tooth-arch" data-count={codes.length}>
      {codes.map(code=>{
        const current=stateFor(dentition,code);
        const currentCondition=current?.condition_code ?? "HEALTHY";
        const active=selected?.dentition===dentition && selected.code===code;
        return <button type="button" key={dentition+code} className={"clinical-tooth condition-"+currentCondition.toLowerCase()+(active?" is-selected":"")} onClick={()=>choose(dentition,code)} aria-pressed={active} aria-label={dentition+" tooth "+code+", "+(labels[currentCondition]??currentCondition)}>
          <strong>{code}</strong><small>{labels[currentCondition]??currentCondition}</small>{current?.surface_notes && <span title={current.surface_notes}>Note</span>}
        </button>;
      })}
    </div>
  </div>;
  return <div className="clinical-chart">
    <div className="clinical-chart-legend"><span><i className="legend-healthy"/>Healthy</span><span><i className="legend-attention"/>Needs attention / treated</span><span><i className="legend-extracted"/>Extracted</span></div>
    {renderArch(adultUpper,"ADULT","ADULT · UPPER ARCH")}
    {renderArch(adultLower,"ADULT","ADULT · LOWER ARCH")}
    <div className="clinical-chart-divider"/>
    {renderArch(primaryUpper,"PRIMARY","PRIMARY · UPPER ARCH")}
    {renderArch(primaryLower,"PRIMARY","PRIMARY · LOWER ARCH")}
    {selected ? <div className="clinical-tooth-editor" aria-live="polite">
      <div className="clinical-editor-heading"><div><span>SELECTED TOOTH</span><h3>{selected.dentition==="ADULT"?"Adult":"Primary"} tooth {selected.code}</h3></div><button type="button" className="clinical-clear-selection" onClick={()=>setSelected(null)}>Close</button></div>
      {canEdit ? <form action={saveToothState} className="clinical-form clinical-tooth-form">
        <input type="hidden" name="patient_id" value={patientId}/>
        <input type="hidden" name="dentition_type" value={selected.dentition}/>
        <input type="hidden" name="fdi_code" value={selected.code}/>
        <label>Tooth condition<select name="condition_code" value={condition} onChange={e=>setCondition(e.target.value)}>{conditions.map(c=><option key={c} value={c}>{labels[c]}</option>)}</select></label>
        <label>Surface findings / notes<textarea name="surface_notes" value={notes} onChange={e=>setNotes(e.target.value)} maxLength={1000} rows={2} placeholder="Optional clinical findings for this tooth"/></label>
        <button className="patient-submit" type="submit">Save tooth {selected.code}</button>
      </form> : <div className="clinical-readonly-detail"><b>{labels[condition]??condition}</b><p>{notes || "No additional tooth notes recorded."}</p></div>}
    </div> : <p className="clinical-chart-hint">Choose a tooth in the chart to see its condition and details.</p>}
  </div>;
}
