"use client";

import { useEffect, useState } from "react";

const steps = [
  { target: "cw-patient-overview", title: "Patient identity and overview", why: "Confirm that you are working in the correct patient's clinical record before entering findings or issuing a prescription.", how: "Check the patient's name, patient code, mobile number, gender, address, emergency contact and medical alerts. Items marked Not recorded or None recorded have not been supplied in this record.", example: "Before treating a patient, confirm the patient code and ask whether the displayed medical alerts are complete and current.", next: "After confirming identity, review the dated dental examination." },
  { target: "cw-examinations", title: "Dated dental examinations", why: "Each examination keeps its own dated chart findings so the patient's dental condition can be reviewed over time.", how: "Select an existing examination from the dated examination links when available. Open · editable means ordinary chart edits are allowed; Signed means the examination has been locked.", example: "A routine check-up today and a review visit next month should be recorded as separate dated examinations.", next: "You can create a new examination or review the current one before signing." },
  { target: "cw-examination-create", title: "Create or copy an examination", why: "A new examination gives today's findings their own dated record. Copy-forward can save time when earlier findings are still relevant.", how: "Choose the examination date, select a ready-made title or Other, then choose a source examination or Start with a blank chart. Review every copied finding before saving or signing.", example: "For a follow-up, copy the previous examination, then update only the surfaces that have changed. The earlier examination is not overwritten.", next: "Once the correct examination is selected, use the FDI chart to record tooth findings." },
  { target: "cw-sign-examination", title: "Sign and lock this examination", why: "Signing freezes the selected examination to protect the recorded clinical history.", how: "First review the examination date, title, copied findings, notes and treatment states. Only sign when the record is complete and accurate. Ordinary edits will no longer be allowed after signing.", example: "Do not sign while a copied finding still needs review or a surface has the wrong treatment state.", next: "Continue charting in an open examination, or create a new dated examination for later changes." },
  { target: "cw-fdi-chart", title: "FDI surface dental chart", why: "The chart records findings against the correct tooth and, where applicable, its individual surface.", how: "Choose Adult for permanent teeth, Pediatric for primary teeth, or Mixed when both dentitions are present. Select one or more teeth from the same dentition, then choose the surface and finding/procedure. Use Mixed view to switch dentition and start a separate selection.", example: "For a cavity on the buccal surface of tooth 14, select tooth 14, choose surface B, choose the appropriate finding such as Caries, and record its treatment state.", next: "Choose whether the entry is baseline, planned or completed, add a note if useful, and save the selected tooth or teeth." },
  { target: "cw-fdi-chart", title: "Finding status and saving chart entries", why: "Treatment state distinguishes what is already present from what is recommended and what has been completed.", how: "Existing / baseline records the observed starting condition; Planned records recommended or intended treatment; Completed records treatment already carried out. Confirm the selected tooth, surface, finding and state before using Save selected tooth/teeth.", example: "A carious surface that has not yet been treated can be recorded as Caries with Recommended / planned. After treatment, record the completed state according to the clinic's workflow.", next: "Saved entries appear in Recorded surface findings and can be used to explain the condition to the patient." },
  { target: "cw-rvg-images", title: "RVG and dental imaging", why: "Patient-linked images help the clinician review radiographs alongside the same patient's FDI chart.", how: "Choose an exported JPEG, PNG or WebP image (maximum 20 MB), optionally enter its FDI tooth number and a clinical note, then upload it. Images are stored privately and linked to the patient and selected open examination.", example: "Tag a pre-operative periapical image with tooth 36 and add the note 'Pre-operative periapical view'.", next: "Review the uploaded image and its tooth tag alongside the chart. Direct USB sensor capture and DICOM viewing are not enabled in this web MVP." },
  { target: "cw-comparison", title: "Examination comparison", why: "Comparison helps identify changes between the selected examination and an earlier dated examination.", how: "When an earlier examination exists, review the before-and-after chart and associated images. If there is no earlier examination, create another dated examination before expecting a comparison.", example: "Compare a tooth's baseline finding with its later completed treatment record.", next: "Use the patient-wide chart change history to trace recorded chart events." },
  { target: "cw-chart-history", title: "FDI chart change history", why: "The audit history provides a patient-wide timeline of chart events and identifies the dated examination for each event.", how: "Review the tooth and surface, finding, treatment state, date/time and examination link. Use Open this examination chart to return to the examination that owns the event.", example: "If tooth 14 surface B was recorded as Caries, the history identifies the examination in which that entry was recorded.", next: "After reviewing chart findings, prepare a prescription if clinically appropriate." },
  { target: "cw-prescription", title: "Prescription pad", why: "The prescription builder prepares a patient-specific medicine list and dental instructions.", how: "Select a saved medicine brand or type a medicine name. Enter strength, frequency and quantity where appropriate, add each medicine, choose up to four dental instructions or enter custom instructions, and set the next visit date if needed. Check the clinic and doctor profile details before saving.", example: "Choose a medicine from the saved brands, confirm its strength and frequency against your clinical decision, enter the required quantity, then click Add medicine.", next: "Save the prescription and review the saved entry in Prescription History." },
  { target: "cw-prescription-history", title: "Prescription history", why: "Previously issued prescriptions are preserved so the clinician can refer to earlier prescriptions.", how: "Open Prescription History and select the relevant saved prescription for review. Confirm the date and patient before using any available document actions.", example: "At a follow-up visit, review the previous prescription before deciding whether a new prescription is needed.", next: "Record the patient's complaint, examination findings, assessment and plan in a clinical note." },
  { target: "cw-add-note", title: "Add a clinical note", why: "A structured note separates what the patient reports from what the clinician observes, assesses and plans.", how: "Subjective is the patient's complaint; Objective is your examination findings; Assessment is your clinical impression/diagnosis; Plan records the intended next steps. Save unsigned clinical note creates a new unsigned entry. Existing notes are not overwritten.", example: "Subjective: pain while chewing. Objective: record the findings you actually observe. Assessment: enter your clinical assessment. Plan: document the proposed care and follow-up.", next: "The saved note appears in Clinical history. Review the history to confirm it was recorded." },
  { target: "cw-clinical-history", title: "Clinical history", why: "Clinical history keeps the latest notes in an append-only list, preserving earlier entries.", how: "Review the date/time, signed or unsigned status, and available Subjective, Objective, Assessment, Plan and prescription summary details. The page displays the latest 30 entries.", example: "Before a review appointment, read the latest note to understand the previous complaint, findings and plan.", next: "You have completed the Clinical Workspace walkthrough. Use Help any time to repeat it." }
];

export default function ClinicalWorkspaceHelp() {
  const [step, setStep] = useState<number | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    try {
      if (!window.localStorage.getItem("pd-clinical-workspace-tour-v1")) {
        const timer = window.setTimeout(() => setStep(0), 700);
        return () => window.clearTimeout(timer);
      }
    } catch { /* Help remains available if browser storage is blocked. */ }
  }, []);

  useEffect(() => {
    if (step === null) return;
    const target = document.getElementById(steps[step].target);
    document.querySelectorAll(".pd-help-highlight").forEach(node => node.classList.remove("pd-help-highlight"));
    if (target) {
      target.classList.add("pd-help-highlight");
      target.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
    }
    return () => target?.classList.remove("pd-help-highlight");
  }, [step]);

  function finish() {
    try { window.localStorage.setItem("pd-clinical-workspace-tour-v1", "done"); } catch {}
    setStep(null);
  }
  function start() { setHelpOpen(false); setStep(0); }

  const current = step === null ? null : steps[step];
  const currentIndex = step ?? 0;
  return <>
    {current && <div className="pd-tour-card" role="dialog" aria-modal="false" aria-labelledby="pd-cw-tour-title">
      <div className="pd-tour-top"><span>Clinical Workspace guide · {currentIndex + 1} of {steps.length}</span><button type="button" aria-label="Close guide" onClick={finish}>×</button></div>
      <div className="pd-tour-progress"><i style={{ width: `${((currentIndex + 1) / steps.length) * 100}%` }}/></div>
      <h3 id="pd-cw-tour-title">{current.title}</h3>
      <p>{current.why}</p>
      <p><b>How to use:</b> {current.how}</p>
      <p><b>Clinic example:</b> {current.example}</p>
      <p className="pd-tour-next"><b>What happens next:</b> {current.next}</p>
      <div className="pd-tour-actions">
        <button type="button" className="pd-tour-text" onClick={finish}>Skip tour</button>
        <span/>
        <button type="button" className="pd-tour-secondary" disabled={step === 0} onClick={() => setStep(currentIndex - 1)}>Back</button>
        {step === steps.length - 1
          ? <button type="button" className="pd-tour-primary" onClick={finish}>Finish</button>
          : <button type="button" className="pd-tour-primary" onClick={() => setStep(currentIndex + 1)}>Next</button>}
      </div>
    </div>}
    <div className="pd-help-dock">
      {helpOpen && <div className="pd-help-menu" role="dialog" aria-label="Clinical Workspace help">
        <div className="pd-help-menu-head"><b>Clinical Workspace help</b><button type="button" onClick={() => setHelpOpen(false)} aria-label="Close help">×</button></div>
        <p>Need help with this patient's clinical record?</p>
        <button type="button" onClick={start}>▶ Start / restart walkthrough</button>
        <a href="/guides/clinical-workspace" target="_blank" rel="noreferrer">Open printable guide · Save as PDF ↗</a>
        <small>Use fictional patient information while learning. Follow your clinic's clinical and record-signing procedures.</small>
      </div>}
      <button type="button" className="pd-help-launcher" aria-expanded={helpOpen} onClick={() => setHelpOpen(!helpOpen)}>
        <span aria-hidden="true">?</span> Help
      </button>
    </div>
  </>;
}
