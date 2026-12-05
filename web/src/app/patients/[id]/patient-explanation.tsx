"use client";

import { createElement, useEffect, useMemo, useState } from "react";
import Link from "next/link";

type ExplanationImage = {
  id: string;
  original_file_name: string;
  fdi_code: string;
  notes: string;
  created_at: string;
  signed_url: string;
};

const MODEL_VIEWER_SCRIPT = "https://cdn.jsdelivr.net/npm/@google/model-viewer@4.4.0/dist/model-viewer.min.js";
const MODEL_VIEWER_INTEGRITY = "sha384-wjsPzEO+lXOf7d9csIDfAQpPt2OKuUU3m0K9qsdKIuzX4N8czSF6hdh23eAbZa3p";
const MODELS = {
  molar: "https://cdn.mint.gg/owned-artifacts/dc283d10f225286ff4da0f85c9dc19dc19d9dc46a9088d85359c1846d9b45271",
  premolar: "https://cdn.mint.gg/owned-artifacts/09fb254d66348129813583a76aa8d3f44009cd2c74d090fef8c1addaa1716307",
  anterior: "https://cdn.mint.gg/owned-artifacts/55c08f2f63e65ded5148c909cffe416b875707cf07ea421a48e426ec64838ae6",
  caries: "https://cdn.mint.gg/owned-artifacts/6f3ca2e6bec5be82e827d9d35dd67948fadde22a4d9c6fb262e35d69212707ca",
} as const;

const surfaceNames: Record<string, string> = {
  M: "Mesial", D: "Distal", O: "Occlusal", I: "Incisal",
  B: "Buccal", F: "Facial", L: "Lingual", P: "Palatal", WHOLE: "Whole tooth",
};
const patientExplanations: Record<string, string> = {
  CARIES: "Caries means an area of tooth decay. The dentist will assess how deep it is and explain whether a filling or another treatment is appropriate.",
  RESTORATION: "A previous filling or restoration is recorded on this tooth. The dentist can check its condition and whether it needs maintenance.",
  FRACTURE: "A crack or break has been recorded. The dentist will examine its depth and stability before recommending care.",
  SEALANT: "A sealant is a protective coating placed on the chewing surface to help protect grooves from decay.",
  RCT: "Root canal treatment cleans the inside of a tooth when its pulp is damaged or infected, then the tooth is sealed and restored.",
  CROWN: "A crown is a protective cover shaped to fit over a tooth when extra strength or coverage is needed.",
  EXTRACTION: "Removal of the tooth is recorded as a possible or completed treatment. The dentist will explain the reason and replacement options.",
  IMPLANT: "A dental implant is a replacement root placed in the jaw to support a replacement tooth.",
  OTHER: "The dentist has recorded a finding for this tooth and can explain the details and available options.",
};
const findingNames: Record<string, string> = {
  CARIES: "Caries", RESTORATION: "Existing restoration", FRACTURE: "Fracture",
  SEALANT: "Sealant", RCT: "Root canal treatment", CROWN: "Crown",
  EXTRACTION: "Extraction", IMPLANT: "Implant", OTHER: "Other finding",
};

function modelFor(tooth: string, finding: string, dentitionType: string) {
  if (finding === "CARIES") return { src: MODELS.caries, label: "Tooth decay cross-section (educational model)", sourceUrl: "https://mint.gg/free-3d-models/tooth-decay-model" };
  const position = Number(tooth[1]);
  if (position >= 6 || (dentitionType === "PRIMARY" && position >= 4)) return { src: MODELS.molar, label: "Representative molar anatomy", sourceUrl: "https://mint.gg/free-3d-models/human-molar-tooth" };
  if (position >= 4) return { src: MODELS.premolar, label: "Representative premolar anatomy", sourceUrl: "https://mint.gg/free-3d-models/human-premolar-tooth" };
  return { src: MODELS.anterior, label: "Representative tooth anatomy", sourceUrl: "https://mint.gg/free-3d-models/cartoon-tooth" };
}

function SurfaceDiagram({ surface }: { surface: string }) {
  const cells = [
    { code: "B", points: "12,3 28,3 34,10 6,10" },
    { code: "M", points: "3,12 10,12 10,28 3,28" },
    { code: "O", points: "12,12 28,12 28,28 12,28" },
    { code: "D", points: "30,12 37,12 37,28 30,28" },
    { code: "L", points: "6,30 34,30 28,37 12,37" },
  ];
  return <svg className="explain-surface-map" viewBox="0 0 40 40" role="img" aria-label={"Selected surface: " + (surfaceNames[surface] ?? surface)}>
    {cells.map(cell => <polygon key={cell.code} points={cell.points} className={(surface === cell.code || (cell.code === "B" && surface === "F") || (cell.code === "L" && surface === "P") || (cell.code === "O" && surface === "I") || surface === "WHOLE") ? "active" : ""} />)}
  </svg>;
}

export default function PatientExplanation({
  patientId, sourceItemId, toothCode, dentitionType, surfaceCode, findingCode, lifecycleState, notes, radiographs,
}: {
  patientId: string;
  sourceItemId: string;
  toothCode: string;
  dentitionType: string;
  surfaceCode: string;
  findingCode: string;
  lifecycleState: string;
  notes: string;
  radiographs: ExplanationImage[];
}) {
  const [open, setOpen] = useState(false);
  const [viewerReady, setViewerReady] = useState(false);
  const [viewerFailed, setViewerFailed] = useState(false);
  const matchingImages = useMemo(() => radiographs.filter(image => image.fdi_code === toothCode), [radiographs, toothCode]);
  const [activeImageId, setActiveImageId] = useState<string | null>(null);
  const activeImage = matchingImages.find(image => image.id === activeImageId) ?? matchingImages[0] ?? null;
  const model = modelFor(toothCode, findingCode, dentitionType);

  useEffect(() => {
    if (!open) return;
    if (customElements.get("model-viewer")) {
      setViewerReady(true);
      return;
    }
    let script = document.querySelector<HTMLScriptElement>('script[data-pocketdental-model-viewer="true"]');
    if (!script) {
      script = document.createElement("script");
      script.type = "module";
      script.src = MODEL_VIEWER_SCRIPT;
      script.dataset.pocketdentalModelViewer = "true";
      script.integrity = MODEL_VIEWER_INTEGRITY;
      script.crossOrigin = "anonymous";
      document.head.appendChild(script);
    }
    const ready = () => setViewerReady(true);
    const failed = () => setViewerFailed(true);
    script.addEventListener("load", ready);
    script.addEventListener("error", failed);
    if (customElements.get("model-viewer")) setViewerReady(true);
    return () => { script?.removeEventListener("load", ready); script?.removeEventListener("error", failed); };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  const viewer = viewerReady
    ? createElement("model-viewer", {
        src: model.src,
        alt: model.label,
        "camera-controls": true,
        "auto-rotate": true,
        "touch-action": "pan-y",
        "shadow-intensity": "0.8",
        "exposure": "1.05",
        style: { width: "100%", height: "330px", background: "#f5f7f5", borderRadius: "10px" },
      })
    : <div className="explain-viewer-loading">{viewerFailed ? "The 3D viewer could not load. Check the internet connection and reopen this explanation." : "Loading interactive 3D tooth model…"}</div>;

  return <>
    <button type="button" className="fdi-explain-button" onClick={() => { setViewerFailed(false); setOpen(true); }}>3D Explain + X-ray</button>
    {open && <div className="explain-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section className="explain-modal" role="dialog" aria-modal="true" aria-labelledby={"explain-title-" + toothCode}>
        <header className="explain-modal-header">
          <div><span className="patients-eyebrow">PATIENT EXPLANATION</span><h2 id={"explain-title-" + toothCode}>FDI tooth {toothCode} · {surfaceNames[surfaceCode] ?? surfaceCode}</h2><p>{findingNames[findingCode] ?? findingCode} · {lifecycleState === "PLANNED" ? "Recommended treatment" : lifecycleState === "COMPLETED" ? "Completed treatment" : "Existing finding"}</p></div>
          <button type="button" className="explain-close" onClick={() => setOpen(false)} aria-label="Close explanation">×</button>
        </header>
        <div className="explain-comparison">
          <article className="explain-panel">
            <div className="explain-panel-title"><b>3D anatomy</b><span>Drag to rotate · Pinch / scroll to zoom</span></div>
            {viewer}
            <div className="explain-surface-row"><SurfaceDiagram surface={surfaceCode}/><div><b>{surfaceNames[surfaceCode] ?? surfaceCode} surface selected</b><p>The 2D surface map identifies the recorded area. The 3D model is a representative teaching model, not a scan of this patient's tooth.</p></div></div>
            <p className="explain-model-caption">{model.label} · Educational illustration · <a href={model.sourceUrl} target="_blank" rel="noreferrer">Model source (CC0 1.0)</a></p>
          </article>
          <article className="explain-panel">
            <div className="explain-panel-title"><b>Patient's RVG / X-ray</b><span>{matchingImages.length} matching image{matchingImages.length === 1 ? "" : "s"}</span></div>
            {activeImage ? <>
              <div className="explain-xray-frame"><img src={activeImage.signed_url} alt={"Patient X-ray for FDI tooth " + toothCode}/></div>
              <div className="explain-xray-meta"><b>{activeImage.original_file_name}</b><span>{new Date(activeImage.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</span>{activeImage.notes && <small>{activeImage.notes}</small>}</div>
              {matchingImages.length > 1 && <label className="explain-image-select">Choose image<select value={activeImage.id} onChange={event => setActiveImageId(event.target.value)}>{matchingImages.map(image => <option key={image.id} value={image.id}>{new Date(image.created_at).toLocaleDateString("en-IN")} · {image.original_file_name}</option>)}</select></label>}
              <a className="explain-open-image" href={activeImage.signed_url} target="_blank" rel="noreferrer">Open original X-ray ↗</a>
            </> : <div className="explain-no-xray"><b>No X-ray available for FDI {toothCode}</b><p>Only images uploaded for this patient and tagged to this exact tooth appear here.</p><Link href={"/patients/" + patientId + "#rvg-images"} onClick={() => setOpen(false)}>Upload or tag this patient's X-ray →</Link></div>}
          </article>
        </div>
        <div className="explain-summary">
          <div><b>Finding · {lifecycleState === "PLANNED" ? "Planned" : lifecycleState === "COMPLETED" ? "Completed" : "Existing"}</b><span>{findingNames[findingCode] ?? findingCode}</span></div>
          <div><b>Patient-friendly explanation</b><span>{patientExplanations[findingCode] ?? patientExplanations.OTHER}</span></div>
          <div><b>Clinical note</b><span>{notes || "No additional note recorded."}</span></div>
          {lifecycleState === "PLANNED" && <Link href={"/treatment-plans?patient=" + patientId + "&tooth=" + toothCode + "&procedure=" + encodeURIComponent(findingNames[findingCode] ?? findingCode) + "&source=" + sourceItemId} onClick={() => setOpen(false)}>Open treatment estimate →</Link>}
        </div>
        <p className="explain-disclaimer">For discussion and education only. The 3D illustration does not represent the patient's actual anatomy, and diagnosis must be based on clinical examination and the patient's original imaging.</p>
      </section>
    </div>}
  </>;
}
