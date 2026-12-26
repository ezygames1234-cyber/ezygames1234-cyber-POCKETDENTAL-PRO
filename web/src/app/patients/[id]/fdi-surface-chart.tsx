"use client";

import { useEffect, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import Tooth3DViewer from "./tooth-3d-viewer";
import { saveToothSurfaceItem } from "./actions";

type Dentition = "ADULT" | "PRIMARY";
type PatientRadiograph = { id:string; original_file_name:string; fdi_code:string; notes:string; created_at:string; signed_url:string; };
type SurfaceItem = {
  id: string; dentition_type: string; fdi_code: string; surface_code: string;
  finding_code: string; lifecycle_state: string; notes: string | null; created_at: string; updated_at?: string;
};

const adultUpper = ["18","17","16","15","14","13","12","11","21","22","23","24","25","26","27","28"];
const adultLower = ["48","47","46","45","44","43","42","41","31","32","33","34","35","36","37","38"];
const primaryUpper = ["55","54","53","52","51","61","62","63","64","65"];
const primaryLower = ["85","84","83","82","81","71","72","73","74","75"];
const surfaces = ["M","D","O","I","B","F","L","P","WHOLE"];
const findings = [
  ["CARIES","Caries"],["RESTORATION","Existing restoration"],["FRACTURE","Fracture"],
  ["SEALANT","Sealant"],["RCT","Root canal"],["CROWN","Crown"],
  ["EXTRACTION","Extraction"],["IMPLANT","Implant"],["OTHER","Other"]
] as const;
const states = [["BASELINE","Existing / baseline"],["PLANNED","Recommended / planned"],["COMPLETED","Completed"]] as const;
const findingLabel = Object.fromEntries(findings) as Record<string,string>;
const stateLabel = Object.fromEntries(states) as Record<string,string>;
const patientFindingMeaning: Record<string,string> = {
  CARIES: "Tooth decay is recorded for this tooth. Your dentist will assess its depth and explain whether monitoring or treatment is appropriate.",
  RESTORATION: "A filling or other restoration is recorded for this tooth. Your dentist can check its condition and explain whether it needs attention.",
  FRACTURE: "A crack or fracture is recorded for this tooth. Your dentist needs to assess its extent before recommending care.",
  SEALANT: "A protective sealant is recorded for this tooth. It helps protect the chewing grooves, and should be checked during routine visits.",
  RCT: "Root canal treatment is recorded for this tooth. Your dentist can explain the treatment stage and any follow-up that may be needed.",
  CROWN: "A crown is recorded for this tooth. Your dentist can explain its status, fit and any follow-up care.",
  EXTRACTION: "Extraction is recorded for this tooth. The status below indicates whether it is planned or marked as completed.",
  IMPLANT: "An implant is recorded at this tooth position. Your dentist can explain the restoration and maintenance plan.",
  OTHER: "A dental finding is recorded for this tooth. Your dentist can explain the specific details."
};
const patientStatusMeaning: Record<string,string> = {
  BASELINE: "This is recorded as an existing finding. It is part of the current dental record.",
  PLANNED: "This is recorded as proposed care, not as completed treatment. Please discuss the options, timing and estimate with your dentist.",
  COMPLETED: "This is recorded as completed in the dental chart. Your dentist can confirm the result and any follow-up schedule."
};

function SaveChartButton({ selectedCount }: { selectedCount: number }) {
  const { pending } = useFormStatus();
  return <button className="patient-submit" type="submit" disabled={!selectedCount || pending}>{pending ? "Saving dental chart…" : `Save ${selectedCount || ""} selected tooth${selectedCount === 1 ? "" : "/teeth"}`}</button>;
}

export default function FdiSurfaceChart({ patientId, sessionId, sessionStatus, items, radiographs, canEdit, canBill, initialToothFilter = "", initialSelectedTeeth = "", initialSelectedDentition = "", initialSelectedSurface = "" }: {
  patientId: string; sessionId: string; sessionStatus: string; items: SurfaceItem[]; radiographs: PatientRadiograph[]; canEdit: boolean; canBill: boolean; initialToothFilter?: string; initialSelectedTeeth?: string; initialSelectedDentition?: string; initialSelectedSurface?: string;
}) {
  const canEditSession = canEdit && sessionStatus === "OPEN";
  const initialIsPrimary = primaryUpper.concat(primaryLower).includes(initialToothFilter);
  const initialIsAdult = adultUpper.concat(adultLower).includes(initialToothFilter);
  const restoredDentition: Dentition = initialSelectedDentition === "PRIMARY" ? "PRIMARY" : initialSelectedDentition === "ADULT" ? "ADULT" : initialIsPrimary ? "PRIMARY" : "ADULT";
  const validRestoredCodes = restoredDentition === "ADULT" ? adultUpper.concat(adultLower) : primaryUpper.concat(primaryLower);
  const restoredTeeth = initialSelectedTeeth.split(",").filter(code => validRestoredCodes.includes(code)).slice(0,32);
  const [dentitionView,setDentitionView] = useState<"ADULT"|"PRIMARY"|"MIXED">(restoredTeeth.length ? restoredDentition : initialIsPrimary ? "PRIMARY" : "ADULT");
  const [selected,setSelected] = useState<string[]>(restoredTeeth.length ? restoredTeeth : initialIsPrimary || initialIsAdult ? [initialToothFilter] : []);
  const [selectedType,setSelectedType] = useState<Dentition>(restoredTeeth.length ? restoredDentition : initialIsPrimary ? "PRIMARY" : "ADULT");
  const [surface,setSurface] = useState(surfaces.includes(initialSelectedSurface) ? initialSelectedSurface : "O");
  const [finding,setFinding] = useState("CARIES");
  const [lifecycle,setLifecycle] = useState("PLANNED");
  const [notes,setNotes] = useState("");
  const [explanationItem,setExplanationItem] = useState<SurfaceItem|null>(null);
  const [activeXrayId,setActiveXrayId] = useState<string|null>(null);
  const selectedSet = useMemo(()=>new Set(selected),[selected]);
  // Restrict selectable surfaces to those anatomically applicable to every
  // selected tooth. FDI second digit 1-3 denotes anterior; 4-8 posterior.
  const availableSurfaces = useMemo(() => {
    if (!selected.length) return surfaces;
    const applicable = (code: string, surfaceCode: string) => {
      if (surfaceCode === "WHOLE") return true;
      const anterior = Number(code[1]) <= 3;
      const upper = ["1","2","5","6"].includes(code[0]);
      const lingual = upper ? "P" : "L";
      const allowed = anterior
        ? ["M","D","I","F",lingual]
        : ["M","D","O","B",lingual];
      return allowed.includes(surfaceCode);
    };
    return surfaces.filter(code => selected.every(tooth => applicable(tooth, code)));
  }, [selected]);
  useEffect(() => {
    if (selected.length && !availableSurfaces.includes(surface)) {
      setSurface(availableSurfaces[0] ?? "WHOLE");
    }
  }, [selected, availableSurfaces, surface]);
  const openSelectedExplanation = () => {
    if (selected.length !== 1) return;
    const toothCode = selected[0];
    const now = new Date().toISOString();
    setExplanationItem({
      id: "unsaved-selection",
      dentition_type: selectedType,
      fdi_code: toothCode,
      surface_code: surface,
      finding_code: finding,
      lifecycle_state: lifecycle,
      notes: notes.trim() || null,
      created_at: now,
      updated_at: now
    });
    setActiveXrayId(radiographs.find(image => image.fdi_code === toothCode)?.id ?? null);
  };
  const visible = dentitionView === "ADULT" ? [{name:"Adult · upper arch",type:"ADULT" as const,codes:adultUpper},{name:"Adult · lower arch",type:"ADULT" as const,codes:adultLower}]
    : dentitionView === "PRIMARY" ? [{name:"Primary · upper arch",type:"PRIMARY" as const,codes:primaryUpper},{name:"Primary · lower arch",type:"PRIMARY" as const,codes:primaryLower}]
    : [{name:"Adult · upper arch",type:"ADULT" as const,codes:adultUpper},{name:"Adult · lower arch",type:"ADULT" as const,codes:adultLower},{name:"Primary · upper arch",type:"PRIMARY" as const,codes:primaryUpper},{name:"Primary · lower arch",type:"PRIMARY" as const,codes:primaryLower}];
  const toggle = (type:Dentition,code:string,surfaceCode?:string) => {
    if (surfaceCode && surfaceCode !== surface) {
      setSurface(surfaceCode);
      setSelectedType(type);
      setSelected([code]);
      return;
    }
    if (selectedType !== type) { setSelectedType(type); setSelected([code]); return; }
    setSelected(current=>current.includes(code) ? current.filter(x=>x!==code) : [...current,code]);
    if (type !== dentitionView && dentitionView !== "MIXED") setDentitionView(type);
  };
  return <section className="fdi-surface-workspace">
    <div className="fdi-chart-toolbar">
      <div><h3>FDI surface chart</h3><p>Choose one or more teeth from the same dentition (adult or primary), then record a surface finding and its treatment state. In Mixed view, switch dentition to start a separate selection.</p></div>
      <div className="fdi-view-switch" role="group" aria-label="Dentition view">
        {(["ADULT","PRIMARY","MIXED"] as const).map(view=><button type="button" key={view} className={dentitionView===view?"is-active":""} onClick={()=>{setDentitionView(view);setSelected([]);setSelectedType(view==="PRIMARY"?"PRIMARY":"ADULT");}}>{view==="MIXED"?"Mixed":view==="PRIMARY"?"Pediatric":"Adult"}</button>)}
      </div>
    </div>
    <div className="fdi-status-legend">
      <span><i className="fdi-dot baseline"/>Existing / baseline</span>
      <span><i className="fdi-dot planned"/>Planned</span>
      <span><i className="fdi-dot completed"/>Completed</span>
      <span><i className="fdi-dot recorded"/>Has chart entries</span>
    </div>
    {visible.map(arch=><div className="fdi-arch" key={arch.name}>
      <p>{arch.name}</p>
      <div className="fdi-tooth-grid" data-count={arch.codes.length}>
        {arch.codes.map(code=>{
          const active=selectedSet.has(code);
          const toothItems=items.filter(item=>item.dentition_type===arch.type && item.fdi_code===code);
          const has=toothItems.length>0;
          const anterior=Number(code[1])<=3;
          const upper=["1","2","5","6"].includes(code[0]);
          const mesialLeft=["2","3","6","7"].includes(code[0]);
          const buccal=anterior?"F":"B";
          const center=anterior?"I":"O";
          const lingual=upper?"P":"L";
          const mesialShape=mesialLeft?"4,11 13,11 13,35 4,35":"27,11 36,11 36,35 27,35";
          const distalShape=mesialLeft?"27,11 36,11 36,35 27,35":"4,11 13,11 13,35 4,35";
          const shape=[[buccal,"8,3 32,3 36,11 4,11"],["M",mesialShape],[center,"13,11 27,11 27,35 13,35"],["D",distalShape],[lingual,"4,35 36,35 32,43 8,43"]] as const;
          return <div key={code} className={["fdi-tooth",active?"selected":"",has?"has-records":""].filter(Boolean).join(" ")}>
            <b>{code}</b>
            <svg viewBox="0 0 40 46" role="group" aria-label={`Tooth ${code} surfaces`}>
              {shape.map(([surfaceCode,points])=>{
                // Show the latest lifecycle state on the surface while exposing
                // every recorded finding to keyboard and pointer users.
                const surfaceItems=toothItems.filter(item=>item.surface_code===surfaceCode);
                const wholeToothItems=toothItems.filter(item=>item.surface_code==="WHOLE");
                const applicableItems=[...surfaceItems,...wholeToothItems];
                // A whole-tooth finding applies to every displayed surface unless
                // a newer surface-specific entry supersedes it.
                const latestSurfaceItem=applicableItems.sort((a,b)=>
                  (b.updated_at??b.created_at).localeCompare(a.updated_at??a.created_at) ||
                  Number(a.surface_code==="WHOLE")-Number(b.surface_code==="WHOLE") ||
                  a.id.localeCompare(b.id)
                )[0];
                const historyLabel=applicableItems.map(item=>
                  `${item.surface_code==="WHOLE"?"Whole tooth":surfaceCode}: ${findingLabel[item.finding_code]??item.finding_code} · ${stateLabel[item.lifecycle_state]??item.lifecycle_state}`
                ).join("; ");
                return <polygon key={surfaceCode} points={points}
                  className={[surface===surfaceCode && active?"surface-active":"",latestSurfaceItem?.lifecycle_state.toLowerCase()??""].filter(Boolean).join(" ")}
                  role="button" tabIndex={0}
                  aria-pressed={active && surface===surfaceCode}
                  aria-label={`Tooth ${code}, surface ${surfaceCode}, ${applicableItems.length} applicable finding(s)${latestSurfaceItem?"; latest "+(stateLabel[latestSurfaceItem.lifecycle_state]??latestSurfaceItem.lifecycle_state):""}`}
                  onClick={()=>toggle(arch.type,code,surfaceCode)}
                  onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();toggle(arch.type,code,surfaceCode);}}}>
                  <title>{historyLabel || `Tooth ${code} · ${surfaceCode} · no finding recorded`}</title>
                </polygon>;
              })}
            </svg>
            <button type="button" className={surface==="WHOLE"&&active?"fdi-whole-tooth is-active":"fdi-whole-tooth"} onClick={()=>toggle(arch.type,code,"WHOLE")} aria-pressed={surface==="WHOLE"&&active}>Whole tooth</button>
            <small>{has?`${toothItems.length} entr${toothItems.length===1?"y":"ies"}`:"Select a surface"}</small>
          </div>;
        })}
      </div>
    </div>)}
    <div className="fdi-selection-summary">
      <span>{selected.length} tooth{selected.length===1?"":"/teeth"} selected · Surface {surface}</span>
      <button type="button" onClick={()=>setSelected([])} disabled={!selected.length}>Clear selection</button>
      {selected.length===1&&<Link className="fdi-handoff-link" href={`/patients/${patientId}?rvgTooth=${selected[0]}#rvg-images`}>View X-rays for tooth #{selected[0]} →</Link>}
    </div>
    {selected.length===1&&<section className="fdi-selection-actions" aria-label="Actions for selected tooth">
      <div><h4>Next steps for tooth #{selected[0]}</h4><p>These actions work with the clinical chart even when no X-ray is available. An X-ray is optional supporting information.</p></div>
      <div className="fdi-selection-action-buttons">
        <button type="button" className="patient-submit" onClick={openSelectedExplanation}>Explain to patient · tooth view</button>
        {canEditSession&&<Link className="patient-submit" href={`/treatment-plans?patient=${patientId}&tooth=${selected[0]}&procedure=${encodeURIComponent(({CARIES:"Composite restoration",RESTORATION:"Tooth-coloured filling",FRACTURE:"Composite restoration",SEALANT:"Pit and fissure sealant",RCT:"Root canal treatment (RCT)",CROWN:"Crown preparation and cementation",EXTRACTION:"Simple extraction",IMPLANT:"Dental implant placement",OTHER:"Oral examination and treatment planning"} as Record<string,string>)[finding]??findingLabel[finding]??finding)}&surface=${surface}`}>Create treatment estimate →</Link>}
      </div>
      {!canEditSession&&<p className="fdi-action-note">This examination is read-only. You can explain the selected tooth, but a new estimate must be created from an editable examination.</p>}
    </section>}
    {selected.length>1&&<p className="fdi-action-note">You can save findings for multiple teeth together. For a patient explanation or treatment estimate, select one tooth at a time so the correct tooth and surface are carried forward.</p>}
    {selected.length>0&&<section className="fdi-selected-findings" aria-live="polite" aria-label="Findings for selected teeth">
      <h4>Selected teeth · recorded findings</h4>
      {items.filter(item=>selected.includes(item.fdi_code)&&item.dentition_type===selectedType).length
        ? <ul>{items.filter(item=>selected.includes(item.fdi_code)&&item.dentition_type===selectedType).map(item=><li key={item.id}>
          <b>#{item.fdi_code} · {item.surface_code==="WHOLE"?"Whole tooth":item.surface_code}</b>
          <span>{findingLabel[item.finding_code]??item.finding_code}</span>
          <em data-state={item.lifecycle_state}>{stateLabel[item.lifecycle_state]??item.lifecycle_state}</em>
          {item.notes&&<small>{item.notes}</small>}
        </li>)}</ul>
        : <p>No findings recorded for the selected teeth yet.</p>}
    </section>}
    {canEditSession ? <form action={saveToothSurfaceItem} className="fdi-entry-form">
      <input type="hidden" name="patient_id" value={patientId}/>
      <input type="hidden" name="session_id" value={sessionId}/>
      <input type="hidden" name="dentition_type" value={selectedType}/>
      <input type="hidden" name="fdi_codes" value={JSON.stringify(selected)}/>
      <label>Surface
        <select name="surface_code" value={surface} onChange={e=>setSurface(e.target.value)}>
          {availableSurfaces.map(code=><option key={code} value={code}>{code==="WHOLE"?"Whole tooth":code}</option>)}
        </select>
      </label>
      <label>Finding / procedure
        <select name="finding_code" value={finding} onChange={e=>setFinding(e.target.value)}>
          {findings.map(([code,label])=><option key={code} value={code}>{label}</option>)}
        </select>
      </label>
      <label>Treatment state
        <select name="lifecycle_state" value={lifecycle} onChange={e=>setLifecycle(e.target.value)}>
          {states.map(([code,label])=><option key={code} value={code}>{label}</option>)}
        </select>
      </label>
      <label className="fdi-notes-field">Clinical notes
        <textarea name="notes" value={notes} onChange={e=>setNotes(e.target.value)} maxLength={1500} rows={2} placeholder="Optional surface-specific findings"/>
      </label>
      <SaveChartButton selectedCount={selected.length}/>
    </form> : <p className="patients-footnote" role="status">{sessionStatus === "SIGNED" ? "This examination is signed and locked. Its clinical findings cannot be edited. Create a new examination to record additional findings; the signed record remains unchanged." : "Your role has read-only access to surface-level charting."}</p>}
    <div className="fdi-history">
      <h4>Recorded surface findings</h4>
      {items.length ? <div className="fdi-history-list">{items.map(item=><article key={item.id}>
        <b>#{item.fdi_code} · {item.surface_code==="WHOLE"?"Whole tooth":item.surface_code}</b>
        <span>{findingLabel[item.finding_code]??item.finding_code}</span>
        <em data-state={item.lifecycle_state}>{stateLabel[item.lifecycle_state]??item.lifecycle_state}</em>
        {item.notes&&<small>{item.notes}</small>}
        <button type="button" className="fdi-handoff-link" onClick={()=>{setExplanationItem(item);setActiveXrayId(radiographs.find(image=>image.fdi_code===item.fdi_code)?.id??null);}}>Explain to patient · 2D + X-ray</button>
        {canEditSession&&item.lifecycle_state==="PLANNED"&&<Link className="fdi-handoff-link" href={`/treatment-plans?patient=${patientId}&tooth=${item.fdi_code}&procedure=${encodeURIComponent(findingLabel[item.finding_code]??item.finding_code)}&surface=${item.surface_code}&source=${item.id}`}>Create treatment estimate →</Link>}
        {canBill&&item.lifecycle_state==="COMPLETED"&&<Link className="fdi-handoff-link" href={`/billing?patient=${patientId}&description=${encodeURIComponent((findingLabel[item.finding_code]??item.finding_code)+" · FDI "+item.fdi_code+" · "+(item.surface_code==="WHOLE"?"Whole tooth":"Surface "+item.surface_code))}&source=${item.id}`}>Prepare invoice →</Link>}
      </article>)}</div> : <p className="patient-empty">No surface-level findings recorded yet.</p>}
    </div>

    {explanationItem&&<div className="patient-explain-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)setExplanationItem(null);}}>
      <section className="patient-explain-modal" role="dialog" aria-modal="true" aria-labelledby="patient-explain-title">
        <header><div><p className="patients-eyebrow">PATIENT EXPLANATION</p><h3 id="patient-explain-title">Tooth {explanationItem.fdi_code} · {explanationItem.surface_code==="WHOLE"?"Whole tooth":explanationItem.surface_code}</h3></div><button type="button" aria-label="Close explanation" onClick={()=>setExplanationItem(null)}>×</button></header>
        <p className="patient-explain-summary"><b>{findingLabel[explanationItem.finding_code]??explanationItem.finding_code}</b> · {stateLabel[explanationItem.lifecycle_state]??explanationItem.lifecycle_state}</p>
        <section className="patient-explain-panel patient-explain-meaning" aria-label="Plain-language explanation">
          <h4>What this chart entry means</h4>
          <p>{patientFindingMeaning[explanationItem.finding_code]??"A dental finding is recorded for this tooth. Your dentist can explain the details."}</p>
          <p><b>Care status:</b> {patientStatusMeaning[explanationItem.lifecycle_state]??"Please discuss this chart entry with your dentist."}</p>
        </section>
        <div className="patient-explain-grid">
          <article className="patient-explain-panel"><h4>Interactive 3D dental anatomy</h4><Tooth3DViewer fdiCode={explanationItem.fdi_code} surfaceCode={explanationItem.surface_code}/><p className="patient-explain-note">Educational anatomy only; the 3D model is not a diagnostic image. Its source dataset omits primary teeth and third molars and has not undergone clinical validation.</p></article>
          <article className="patient-explain-panel"><h4>Optional patient X-ray · same FDI tooth</h4>{radiographs.filter(image=>image.fdi_code===explanationItem.fdi_code).length?(()=>{const matches=radiographs.filter(image=>image.fdi_code===explanationItem.fdi_code);const chosen=matches.find(image=>image.id===activeXrayId)??matches[0];return <><label className="patient-explain-xray-select">Available images<select value={chosen.id} onChange={event=>setActiveXrayId(event.target.value)}>{matches.map(image=><option key={image.id} value={image.id}>{new Date(image.created_at).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"})} · {image.original_file_name}</option>)}</select></label><div className="patient-explain-xray"><img src={chosen.signed_url} alt={"Patient X-ray for FDI "+explanationItem.fdi_code}/></div><p className="patient-explain-note">{chosen.notes||"No image note recorded."}</p></>;})():<div className="patient-explain-no-xray"><p>No X-ray is tagged to FDI {explanationItem.fdi_code}. You can still use the tooth illustration and clinical chart to explain the finding; an X-ray is not required.</p><Link href={`/patients/${patientId}?rvgTooth=${explanationItem.fdi_code}#rvg-images`}>Open X-ray section (optional) →</Link></div>}</article>
        </div>
        <footer><p>Review the actual radiograph clinically. The software does not automatically interpret or diagnose the image.</p><button type="button" className="patient-submit" onClick={()=>setExplanationItem(null)}>Close</button></footer>
      </section>
    </div>}
  </section>;
}
