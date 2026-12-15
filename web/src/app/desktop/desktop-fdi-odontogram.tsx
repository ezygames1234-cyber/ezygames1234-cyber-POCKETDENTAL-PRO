"use client";

type ChartItem = {
  id: string;
  dentitionType: string;
  fdiCode: string;
  surfaceCode: string;
  findingCode: string;
  lifecycleState: string;
  createdAt?: string;
  updatedAt?: string;
};

type Props = {
  items: ChartItem[];
  dentitionType: string;
  selectedTooth: string;
  selectedSurface: string;
  disabled?: boolean;
  onSelect: (dentitionType: string, fdiCode: string, surfaceCode: string) => void;
};

const ADULT_UPPER = ["18","17","16","15","14","13","12","11","21","22","23","24","25","26","27","28"];
const ADULT_LOWER = ["48","47","46","45","44","43","42","41","31","32","33","34","35","36","37","38"];
const PRIMARY_UPPER = ["55","54","53","52","51","61","62","63","64","65"];
const PRIMARY_LOWER = ["85","84","83","82","81","71","72","73","74","75"];

const stateFill: Record<string,string> = {
  BASELINE: "#D7E3F2",
  PLANNED: "#FDE68A",
  COMPLETED: "#86EFAC",
};

function Tooth({ code, dentition, items, selectedTooth, selectedSurface, disabled, onSelect }: {
  code: string; dentition: string; items: ChartItem[]; selectedTooth: string;
  selectedSurface: string; disabled: boolean;
  onSelect: (dentition: string, code: string, surface: string) => void;
}) {
  const anterior = Number(code[1]) <= 3;
  const upper = ["1","2","5","6"].includes(code[0]);
  const sideSurface = upper ? "P" : "L";
  const centerSurface = anterior ? "I" : "O";
  const facialSurface = anterior ? "F" : "B";
  // FDI mesial direction follows the patient midline: it flips on the
  // opposite side of each arch. The SVG is viewed from the front.
  const mesialOnRight = ["1","4","5","8"].includes(code[0]);
  const leftSurface = "2,2 14,8 14,22 2,28";
  const rightSurface = "26,2 38,2 38,28 26,22";
  const surfaces = [
    {code:"M",points:mesialOnRight?rightSurface:leftSurface},
    {code:"D",points:mesialOnRight?leftSurface:rightSurface},
    {code:centerSurface,points:"14,8 26,8 26,22 14,22"},
    {code:facialSurface,points:"2,2 14,8 26,8 38,2 26,0 14,0"},
    {code:sideSurface,points:"2,28 14,22 26,22 38,28 26,34 14,34"},
  ];
  const toothItems = items.filter(item=>item.dentitionType===dentition && item.fdiCode===code);
  const active = selectedTooth===code;
  const status = toothItems.reduce((latest,item)=>item.lifecycleState==="COMPLETED"?"COMPLETED":latest==="COMPLETED"?latest:item.lifecycleState==="PLANNED"?"PLANNED":latest,"BASELINE");
  const fill = stateFill[status] || "#FFFFFF";
  return <div style={{minWidth:42,textAlign:"center",padding:"4px 2px",borderRadius:7,background:active?"#DBEAFE":"transparent",border:active?"1px solid #2563EB":"1px solid transparent"}}>
    <small style={{display:"block",fontWeight:700,fontSize:11,color:"#17365D"}}>{code}</small>
    <svg viewBox="0 0 40 36" role="group" aria-label={`Tooth ${code} surfaces`} style={{width:"100%",maxWidth:48,display:"block",margin:"2px auto"}}>
      {surfaces.map(surface=>{
        const recorded=toothItems.filter(item=>item.surfaceCode===surface.code || item.surfaceCode==="WHOLE");
        const latest=recorded.sort((a,b)=>(b.updatedAt||b.createdAt||"").localeCompare(a.updatedAt||a.createdAt||""))[0];
        return <polygon key={surface.code} points={surface.points} fill={latest?stateFill[latest.lifecycleState]||fill:"#FFFFFF"} stroke={active&&selectedSurface===surface.code?"#1D4ED8":"#64748B"} strokeWidth={active&&selectedSurface===surface.code?2.5:1}
          role="button" tabIndex={disabled?-1:0} aria-label={`Tooth ${code}, surface ${surface.code}`} aria-pressed={active&&selectedSurface===surface.code}
          onClick={()=>!disabled&&onSelect(dentition,code,surface.code)}
          onKeyDown={event=>{if(!disabled&&(event.key==="Enter"||event.key===" ")){event.preventDefault();onSelect(dentition,code,surface.code);}}}
          className="desktop-fdi-surface" style={{cursor:disabled?"default":"pointer"}}><title>{`Tooth ${code} · ${surface.code}${latest?" · "+latest.findingCode+" · "+latest.lifecycleState:""}`}</title></polygon>;
      })}
    </svg>
    <small style={{fontSize:9,color:"#52627A"}}>{toothItems.length?toothItems.length+" finding(s)":""}</small>
  </div>;
}

export default function DesktopFdiOdontogram({items,dentitionType,selectedTooth,selectedSurface,disabled=false,onSelect}:Props) {
  const upper=dentitionType==="PRIMARY"?PRIMARY_UPPER:ADULT_UPPER;
  const lower=dentitionType==="PRIMARY"?PRIMARY_LOWER:ADULT_LOWER;
  const grid=(codes:string[])=> <div style={{display:"grid",gridTemplateColumns:`repeat(${codes.length},minmax(0,1fr))`,gap:2,alignItems:"center"}}>
    {codes.map(code=><Tooth key={code} code={code} dentition={dentitionType} items={items} selectedTooth={selectedTooth} selectedSurface={selectedSurface} disabled={disabled} onSelect={onSelect}/>)}
  </div>;
  return <div>
    <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center",marginBottom:10}}>
      <span style={{fontSize:12,fontWeight:700,color:"#17365D"}}>{dentitionType==="PRIMARY"?"Primary dentition":"Permanent dentition"}</span>
      <span style={{fontSize:11,color:"#52627A"}}>Blue = selected · Yellow = planned · Green = completed · Grey = baseline</span>
    </div>
    <div style={{overflowX:"auto",paddingBottom:4}}>
      <div style={{minWidth:dentitionType==="PRIMARY"?500:760}}>
        {grid(upper)}
        <div style={{height:12,borderBottom:"1px solid #CBD5E1",margin:"2px 0 8px"}}/>
        {grid(lower)}
      </div>
    </div>
    <p style={{fontSize:12,marginBottom:0,color:"#334155"}}>Selected: {selectedTooth} · Surface: {selectedSurface}. Change the dentition using the editor below.</p>
  </div>;
}
