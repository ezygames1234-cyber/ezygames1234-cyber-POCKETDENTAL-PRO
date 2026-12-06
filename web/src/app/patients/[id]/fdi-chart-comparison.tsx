"use client";

type Item = {
  id:string; dentition_type:string; fdi_code:string; surface_code:string;
  finding_code:string; lifecycle_state:string; notes:string|null;
};
type Session = {id:string;examination_date:string;title:string;status:string};
type Entry = {key:string;tooth:string;surface:string;finding:string;before?:Item;after?:Item;kind:"NEW"|"NOT_RECORDED"|"CHANGED"|"UNCHANGED"};

const label=(value:string)=>value.replaceAll("_"," ").toLowerCase().replace(/\\b\\w/g,c=>c.toUpperCase());
const keyOf=(item:Item)=>[item.dentition_type,item.fdi_code,item.surface_code,item.finding_code].join("|");

export default function FdiChartComparison({current,previous,currentItems,previousItems}:{
  current:Session;previous:Session|null;currentItems:Item[];previousItems:Item[];
}) {
  if(!previous) return <section className="fdi-history"><h4>Examination comparison</h4><p className="patient-empty">There is no earlier dated examination to compare. Create another examination after this one to enable before-and-after comparison.</p></section>;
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
    {entries.length?<div className="fdi-compare-list">{entries.map(entry=><article key={entry.key}>
      <header><b>Tooth {entry.tooth} · {entry.surface==="WHOLE"?"Whole tooth":entry.surface} · {label(entry.finding)}</b><em data-state={entry.kind}>{entry.kind==="NOT_RECORDED"?"NOT RECORDED NOW":entry.kind}</em></header>
      <div className="fdi-compare-columns"><div>{renderValue(entry.before)}</div><div>{renderValue(entry.after)}</div></div>
    </article>)}</div>:<p className="patient-empty">Both examinations contain no surface-level findings.</p>}
  </section>;
}
