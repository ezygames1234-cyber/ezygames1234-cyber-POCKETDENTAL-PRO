"use client";

type Item = {
  id:string; dentition_type:string; fdi_code:string; surface_code:string;
  finding_code:string; lifecycle_state:string; notes:string|null; updated_at?:string;
};
type Session = {id:string;examination_date:string;title:string;status:string;created_at:string};
type Radiograph = {id:string;fdi_code:string;original_file_name:string;created_at:string;signed_url:string};

const adultUpper=["18","17","16","15","14","13","12","11","21","22","23","24","25","26","27","28"];
const adultLower=["48","47","46","45","44","43","42","41","31","32","33","34","35","36","37","38"];
const primaryUpper=["55","54","53","52","51","61","62","63","64","65"];
const primaryLower=["85","84","83","82","81","71","72","73","74","75"];

function MiniFdiChart({items,caption,includePrimary}:{items:Item[];caption:string;includePrimary:boolean}) {
  const arches=[{name:"Adult upper",codes:adultUpper,dentition:"ADULT"},{name:"Adult lower",codes:adultLower,dentition:"ADULT"},
    ...(includePrimary?[{name:"Primary upper",codes:primaryUpper,dentition:"PRIMARY"},{name:"Primary lower",codes:primaryLower,dentition:"PRIMARY"}]:[])];
  return <div className="fdi-mini-chart">
    <h5>{caption}</h5>
    <div className="fdi-mini-legend"><span><i className="baseline"/>Existing</span><span><i className="planned"/>Planned</span><span><i className="completed"/>Completed</span><span><i className="empty"/>No entry</span></div>
    {arches.map(arch=><section className="fdi-mini-arch" key={arch.name}>
      <b>{arch.name}</b><div className="fdi-mini-grid" data-count={arch.codes.length}>
        {arch.codes.map(code=>{
          const toothItems=items.filter(item=>item.dentition_type===arch.dentition&&item.fdi_code===code);
          const anterior=Number(code[1])<=3;
          const upper=["1","2","5","6"].includes(code[0]);
          const mesialLeft=["2","3","6","7"].includes(code[0]);
          const buccal=anterior?"F":"B",center=anterior?"I":"O",lingual=upper?"P":"L";
          const mesial=mesialLeft?"4,11 13,11 13,35 4,35":"27,11 36,11 36,35 27,35";
          const distal=mesialLeft?"27,11 36,11 36,35 27,35":"4,11 13,11 13,35 4,35";
          const shapes:[[string,string],[string,string],[string,string],[string,string],[string,string]]=[
            [buccal,"8,3 32,3 36,11 4,11"],["M",mesial],[center,"13,11 27,11 27,35 13,35"],["D",distal],[lingual,"4,35 36,35 32,43 8,43"]];
          const whole=toothItems.filter(item=>item.surface_code==="WHOLE").sort((a,b)=>(b.updated_at??"").localeCompare(a.updated_at??""));
          return <div className="fdi-mini-tooth" key={code} title={toothItems.length?toothItems.map(item=>item.finding_code+" · "+item.surface_code+" · "+item.lifecycle_state).join("; "):"No chart entry"}>
            <b>{code}</b><svg viewBox="0 0 40 46" role="img" aria-label={"FDI tooth "+code}>
              {shapes.map(([surface,points])=>{
                const found=toothItems.filter(item=>item.surface_code===surface);
                const candidates=[...found,...whole].sort((a,b)=>(b.updated_at??"").localeCompare(a.updated_at??"")||Number(a.surface_code==="WHOLE")-Number(b.surface_code==="WHOLE")||a.id.localeCompare(b.id));
                const latest=candidates[0];
                const source=latest?.surface_code==="WHOLE"?"Whole tooth":surface;
                return <polygon key={surface} points={points} className={latest?latest.lifecycle_state.toLowerCase():""}><title>{source}: {latest?latest.finding_code+" · "+latest.lifecycle_state:"No entry"}{found.length>1?" · "+found.length+" surface findings":""}</title></polygon>;
              })}
            </svg>
            <small>{toothItems.length?toothItems.length+" item(s)":"—"}{whole.length?" · Whole ×"+whole.length:""}</small>
          </div>;
        })}
      </div>
    </section>)}
  </div>;
}

type Entry = {key:string;tooth:string;surface:string;finding:string;before?:Item;after?:Item;kind:"NEW"|"NOT_RECORDED"|"CHANGED"|"UNCHANGED"};

const label=(value:string)=>value.replaceAll("_"," ").toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());
const keyOf=(item:Item)=>[item.dentition_type,item.fdi_code,item.surface_code,item.finding_code].join("|");
const sessionLabel=(session:Session)=>{
  const date=new Date(session.examination_date+"T00:00:00").toLocaleDateString("en-IN");
  const time=new Date(session.created_at).toLocaleTimeString("en-IN",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit"});
  return [date,session.title?.trim(),time].filter(Boolean).join(" · ");
};

export default function FdiChartComparison({current,previous,currentItems,previousItems,currentRadiographs,previousRadiographs}:{
  current:Session;previous:Session|null;currentItems:Item[];previousItems:Item[];
  currentRadiographs:Radiograph[];previousRadiographs:Radiograph[];
}) {
  if(!previous) return <section className="fdi-history"><h4>Examination comparison</h4><p className="patient-empty">There is no earlier dated examination to compare. Create another examination after this one to enable before-and-after comparison.</p></section>;
  const includePrimary=[...currentItems,...previousItems].some(item=>item.dentition_type==="PRIMARY");
  const before=new Map(previousItems.map(item=>[keyOf(item),item]));
  const after=new Map(currentItems.map(item=>[keyOf(item),item]));
  const keys=[...new Set([...before.keys(),...after.keys()])];
  const entries:Entry[]=keys.map(key=>{
    const oldItem=before.get(key),newItem=after.get(key);
    const kind:Entry["kind"]=!oldItem?"NEW":!newItem?"NOT_RECORDED":
      oldItem.lifecycle_state!==newItem.lifecycle_state||((oldItem.notes??"")!==(newItem.notes??""))?"CHANGED":"UNCHANGED";
    const item=newItem??oldItem!;
    return {key,tooth:item.fdi_code,surface:item.surface_code,finding:item.finding_code,before:oldItem,after:newItem,kind};
  }).sort((a,b)=>a.tooth.localeCompare(b.tooth)||a.surface.localeCompare(b.surface)||a.finding.localeCompare(b.finding));
  const counts={NEW:0,NOT_RECORDED:0,CHANGED:0,UNCHANGED:0};
  entries.forEach(entry=>counts[entry.kind]++);
  const renderValue=(item:Item|undefined)=><>{item?<><strong>{label(item.finding_code)}</strong><span>{item.surface_code==="WHOLE"?"Whole tooth":"Surface "+item.surface_code} · {label(item.lifecycle_state)}</span>{item.notes&&<small>{item.notes}</small>}</>:<span className="fdi-compare-absent">Not recorded in this examination</span>}</>;
  return <section className="fdi-history fdi-chart-comparison" aria-label="Dated examination comparison">
    <h4>2D chart comparison · Previous vs current</h4>
    <p className="patients-footnote">Compare findings by dentition, FDI tooth, surface and finding. “Not recorded” does not mean clinically resolved.</p>
    <div className="fdi-compare-counts" aria-label="Comparison totals">
      <span><b>{counts.NEW}</b> New</span><span><b>{counts.CHANGED}</b> Changed</span>
      <span><b>{counts.NOT_RECORDED}</b> Not recorded now</span><span><b>{counts.UNCHANGED}</b> Unchanged</span>
    </div>
    <div className="fdi-compare-head">
      <div><b>Previous examination</b><span>{new Date(previous.examination_date+"T00:00:00").toLocaleDateString("en-IN")} · {previous.title||previous.status}</span></div>
      <div><b>Current examination</b><span>{new Date(current.examination_date+"T00:00:00").toLocaleDateString("en-IN")} · {current.title||current.status}</span></div>
    </div>
    <div className="fdi-compare-visual" aria-label="Visual FDI chart comparison">
      <MiniFdiChart items={previousItems} includePrimary={includePrimary} caption={"Previous · "+sessionLabel(previous)}/>
      <MiniFdiChart items={currentItems} includePrimary={includePrimary} caption={"Current · "+sessionLabel(current)}/>
    </div>
    <section className="fdi-radiograph-comparison" aria-label="Dated radiograph comparison">
      <h4>Same-patient X-ray comparison</h4>
      <p className="patients-footnote">Only images explicitly linked to each examination appear here. Earlier uploads are left unassigned rather than given an assumed examination date.</p>
      {previousRadiographs.length||currentRadiographs.length?<div className="fdi-rvg-compare-columns">
        <div><b>Previous · {sessionLabel(previous)} · {previousRadiographs.length} image(s)</b>
          {previousRadiographs.length?previousRadiographs.map(image=><figure key={image.id}><img src={image.signed_url} alt={"Previous examination radiograph "+(image.fdi_code||"unassigned tooth")}/><figcaption>{image.fdi_code?"FDI "+image.fdi_code:"Unassigned tooth"} · {image.original_file_name} · {new Date(image.created_at).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"})}</figcaption></figure>):<p className="patient-empty">No X-ray linked to the previous examination.</p>}
        </div>
        <div><b>Current · {sessionLabel(current)} · {currentRadiographs.length} image(s)</b>
          {currentRadiographs.length?currentRadiographs.map(image=><figure key={image.id}><img src={image.signed_url} alt={"Current examination radiograph "+(image.fdi_code||"unassigned tooth")}/><figcaption>{image.fdi_code?"FDI "+image.fdi_code:"Unassigned tooth"} · {image.original_file_name} · {new Date(image.created_at).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"})}</figcaption></figure>):<p className="patient-empty">No X-ray linked to the current examination.</p>}
        </div>
      </div>:<p className="patient-empty">No radiographs have been linked to these two dated examinations yet. When uploading an X-ray, keep the selected examination active to attach it.</p>}
    </section>
    {entries.length?<div className="fdi-compare-list">{entries.map(entry=><article key={entry.key}>
      <header><b>Tooth {entry.tooth} · {entry.surface==="WHOLE"?"Whole tooth":entry.surface} · {label(entry.finding)}</b><em data-state={entry.kind}>{entry.kind==="NOT_RECORDED"?"NOT RECORDED NOW":entry.kind}</em></header>
      <div className="fdi-compare-columns"><div>{renderValue(entry.before)}</div><div>{renderValue(entry.after)}</div></div>
    </article>)}</div>:<p className="patient-empty">Both examinations contain no surface-level findings.</p>}
  </section>;
}
