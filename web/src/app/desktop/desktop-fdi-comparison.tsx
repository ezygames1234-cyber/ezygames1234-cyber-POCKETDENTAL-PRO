"use client";

type Item = {id:string;dentitionType:string;fdiCode:string;surfaceCode:string;findingCode:string;lifecycleState:string;notes?:string|null};
type Session = {id:string;examinationDate:string;title:string;status:string};
type Props = {previousItems:Item[];currentItems:Item[];previousImages:any[];currentImages:any[];previousSession?:Session;currentSession?:Session};

const adultUpper=["18","17","16","15","14","13","12","11","21","22","23","24","25","26","27","28"];
const adultLower=["48","47","46","45","44","43","42","41","31","32","33","34","35","36","37","38"];
const primaryUpper=["55","54","53","52","51","61","62","63","64","65"];
const primaryLower=["85","84","83","82","81","71","72","73","74","75"];
const colors:Record<string,string>={BASELINE:"#CBD5E1",PLANNED:"#FCD34D",COMPLETED:"#86EFAC"};
const key=(x:Item)=>[x.dentitionType,x.fdiCode,x.surfaceCode,x.findingCode].join("|");
const label=(x:string)=>x.replaceAll("_"," ").toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());

function Arch({items,title,showPrimary}:{items:Item[];title:string;showPrimary:boolean}) {
  const groups=[{name:"Adult upper",codes:adultUpper,dentition:"ADULT"},{name:"Adult lower",codes:adultLower,dentition:"ADULT"},
    {name:"Primary upper",codes:primaryUpper,dentition:"PRIMARY"},{name:"Primary lower",codes:primaryLower,dentition:"PRIMARY"}];
  return <div style={{minWidth:0}}>
    <b style={{fontSize:13}}>{title}</b>
    {groups.filter(g=>g.dentition==="ADULT"||showPrimary).map(g=><section key={g.name} style={{marginTop:8}}>
      <small style={{color:"#52627A"}}>{g.name}</small>
      <div style={{display:"grid",gridTemplateColumns:`repeat(${g.codes.length},minmax(0,1fr))`,gap:2}}>
        {g.codes.map(code=>{
          const found=items.filter(x=>x.dentitionType===g.dentition&&x.fdiCode===code);
          const state=found.some(x=>x.lifecycleState==="COMPLETED")?"COMPLETED":found.some(x=>x.lifecycleState==="PLANNED")?"PLANNED":found.length?"BASELINE":"";
          return <div key={code} title={found.map(x=>x.surfaceCode+" · "+x.findingCode+" · "+x.lifecycleState).join("\n")||"No recorded findings"}
            style={{background:state?colors[state]:"#fff",border:"1px solid #94A3B8",borderRadius:4,textAlign:"center",padding:"4px 0",fontSize:10,fontWeight:700,color:"#17365D"}}>{code}</div>;
        })}
      </div>
    </section>)}
  </div>;
}

export default function DesktopFdiComparison({previousItems,currentItems,previousImages,currentImages,previousSession,currentSession}:Props) {
  if(!previousSession||!currentSession) return <p>Choose two valid examination sessions.</p>;
  const before=new Map(previousItems.map(x=>[key(x),x]));
  const after=new Map(currentItems.map(x=>[key(x),x]));
  const entries=[...new Set([...before.keys(),...after.keys()])].map(k=>{
    const old=before.get(k),now=after.get(k),item=now||old!;
    const status: "NEW"|"NOT_RECORDED"|"CHANGED"|"UNCHANGED" = !old?"NEW":!now?"NOT_RECORDED":old.lifecycleState!==now.lifecycleState||((old.notes||"")!==(now.notes||""))?"CHANGED":"UNCHANGED";
    return {item,old,now,status};
  }).sort((a,b)=>a.item.fdiCode.localeCompare(b.item.fdiCode)||a.item.surfaceCode.localeCompare(b.item.surfaceCode));
  const counts={NEW:0,NOT_RECORDED:0,CHANGED:0,UNCHANGED:0};
  entries.forEach(x=>counts[x.status]++);
  // Keep both comparison columns structurally identical when either exam
  // contains primary-dentition findings; empty arches remain visibly empty.
  const showPrimary=previousItems.some(x=>x.dentitionType==="PRIMARY")||currentItems.some(x=>x.dentitionType==="PRIMARY");
  return <div style={{marginTop:14}}>
    <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:12}}>
      <Arch items={previousItems} title={previousSession.examinationDate+" · "+previousSession.title} showPrimary={showPrimary}/>
      <Arch items={currentItems} title={currentSession.examinationDate+" · "+currentSession.title} showPrimary={showPrimary}/>
    </div>
    <div style={{display:"flex",gap:12,flexWrap:"wrap",margin:"14px 0",fontSize:12}}>
      <span>New: <b>{counts.NEW}</b></span><span>Changed: <b>{counts.CHANGED}</b></span>
      <span>Not recorded now: <b>{counts.NOT_RECORDED}</b></span><span>Unchanged: <b>{counts.UNCHANGED}</b></span>
    </div>
    <section style={{margin:"14px 0",padding:12,border:"1px solid #CBD5E1",borderRadius:8}}>
      <b style={{fontSize:13}}>Examination-linked X-ray comparison</b>
      <p style={{fontSize:12,color:"#52627A"}}>Only images explicitly linked to these examinations are shown. Older unassigned images are not given an assumed examination date.</p>
      <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:10}}>
        {[{title:"Previous",images:previousImages},{title:"Current",images:currentImages}].map(group=><div key={group.title}>
          <b style={{fontSize:12}}>{group.title} · {group.images.length} image(s)</b>
          {group.images.length?group.images.map((image:any)=><figure key={image.id} style={{margin:"8px 0"}}>
            <img src={"data:"+image.mimeType+";base64,"+image.base64} alt={image.label} style={{display:"block",maxWidth:"100%",maxHeight:220,objectFit:"contain",background:"#F1F5F9"}}/>
            <figcaption style={{fontSize:11,color:"#52627A"}}>{image.label} · {image.fdiCode?"FDI "+image.fdiCode:"Unassigned tooth"}</figcaption>
          </figure>):<p style={{fontSize:12,color:"#64748B"}}>No X-rays linked to this examination.</p>}
        </div>)}
      </div>
    </section>
    <div style={{display:"grid",gap:7}}>
      {entries.length?entries.map(({item,old,now,status})=><article key={key(item)} style={{border:"1px solid #E2E8F0",borderRadius:8,padding:9}}>
        <div style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}>
          <b style={{fontSize:12}}>FDI {item.fdiCode} · {item.surfaceCode==="WHOLE"?"Whole tooth":item.surfaceCode} · {label(item.findingCode)}</b>
          <b style={{fontSize:11,color:status==="NOT_RECORDED"?"#9A3412":status==="NEW"?"#1D4ED8":"#334155"}}>{status==="NOT_RECORDED"?"NOT RECORDED NOW":status}</b>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8,fontSize:12,marginTop:6}}>
          <div><b>Previous:</b> {old?label(old.lifecycleState):"Not recorded"}{old?.notes?" · "+old.notes:""}</div>
          <div><b>Current:</b> {now?label(now.lifecycleState):"Not recorded"}{now?.notes?" · "+now.notes:""}</div>
        </div>
      </article>):<p>No surface findings exist in either selected examination.</p>}
    </div>
  </div>;
}
