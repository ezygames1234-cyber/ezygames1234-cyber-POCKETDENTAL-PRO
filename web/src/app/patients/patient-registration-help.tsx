"use client";

import { useEffect, useState } from "react";

const steps = [
  { target: "p-name", title: "Full name", required: true, why: "Identifies the patient throughout the clinic record.", how: "Enter the patient's name as confirmed with them. At least 2 characters; maximum 120.", example: "Ananya Patil", next: "Next, enter a mobile number for contact and record matching." },
  { target: "p-phone", title: "Mobile number", required: true, why: "Provides a contact number and helps identify an existing patient record.", how: "Enter 10–13 digits. Families may share a number; duplicate checking uses the same name and number together.", example: "9876543210 (fictional)", next: "Then add date of birth if it is known." },
  { target: "p-dob", title: "Date of birth", required: false, why: "Helps identify the patient and maintain accurate demographic details.", how: "Choose the date from the date picker. A future date is not accepted.", example: "15/08/1995", next: "Select the patient's stated gender." },
  { target: "p-gender", title: "Gender", required: true, why: "Stores the demographic response selected by the patient.", how: "Choose Female, Male, Other or Prefer not to say. Do not guess.", example: "Choose the answer the patient gives.", next: "Choose a clinic branch if the patient belongs to one." },
  { target: "p-branch", title: "Branch", required: false, why: "Associates the patient with a location in this clinic.", how: "Choose an active branch belonging to this clinic, or leave No branch selected.", example: "Main Branch", next: "Tell the record whose phone number was entered." },
  { target: "p-relation", title: "Phone belongs to", required: false, why: "Clarifies whether the number belongs to the patient or a family member/guardian.", how: "Options are Self, Parent, Spouse, Child, Guardian and Other. Default is Self.", example: "Parent when registering a child using a parent's phone.", next: "Add the address if the patient provides it." },
  { target: "p-address", title: "Address", required: false, why: "Keeps contact and demographic information together.", how: "Enter house, street, area and city. Maximum 500 characters.", example: "Main Road, Vijayapura, Karnataka", next: "Add an emergency contact if supplied." },
  { target: "p-emergency", title: "Emergency contact", required: false, why: "Provides a person the clinic can contact if needed.", how: "Enter the contact person's name and phone number. Maximum 120 characters.", example: "Ramesh Patil – 9876501234", next: "Finally, record any confirmed medical alerts." },
  { target: "p-alerts", title: "Medical alerts", required: false, why: "Makes important short alerts visible in the patient record.", how: "Enter confirmed items separated by commas. Up to 20 items are stored. This is not a full medical history form.", example: "Penicillin allergy, Diabetes, High BP", next: "Review all details, then use Register patient." },
  { target: "patient-register-submit", title: "Register patient", required: true, why: "Submits the form and creates the patient record in the active clinic.", how: "Check spelling and contact details, then click once. The app validates access, required fields, duplicates and branch selection.", example: "Use fictional data during training.", next: "On success, you return to Patients and the new record appears in Recent patients." }
];

export default function PatientRegistrationHelp() {
  const [step, setStep] = useState<number | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    try {
      if (!window.localStorage.getItem("pd-patients-tour-v1")) {
        const timer = window.setTimeout(() => setStep(0), 700);
        return () => window.clearTimeout(timer);
      }
    } catch { /* Tour remains available from the Help button if storage is blocked. */ }
  }, []);

  useEffect(() => {
    if (step === null) return;
    const current = steps[step];
    const target = document.getElementById(current.target);
    document.querySelectorAll(".pd-help-highlight").forEach(node => node.classList.remove("pd-help-highlight"));
    if (target) {
      target.classList.add("pd-help-highlight");
      target.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
    }
    return () => target?.classList.remove("pd-help-highlight");
  }, [step]);

  function finish() {
    try { window.localStorage.setItem("pd-patients-tour-v1", "done"); } catch {}
    setStep(null);
  }
  function start() { setHelpOpen(false); setStep(0); }

  const current = step === null ? null : steps[step];
  const currentIndex = step ?? 0;
  return <>
    {current && <div className="pd-tour-card" role="dialog" aria-modal="false" aria-labelledby="pd-tour-title">
      <div className="pd-tour-top"><span>Patient registration guide · {currentIndex + 1} of {steps.length}</span><button type="button" aria-label="Close guide" onClick={finish}>×</button></div>
      <div className="pd-tour-progress"><i style={{ width: `${((currentIndex + 1) / steps.length) * 100}%` }}/></div>
      <h3 id="pd-tour-title">{current.title} <small>{current.required ? "Required" : "Optional"}</small></h3>
      <p>{current.why}</p>
      <p><b>How to use:</b> {current.how}</p>
      <p><b>Example:</b> {current.example}</p>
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
      {helpOpen && <div className="pd-help-menu" role="dialog" aria-label="Patients module help">
        <div className="pd-help-menu-head"><b>Patients help</b><button type="button" onClick={() => setHelpOpen(false)} aria-label="Close help">×</button></div>
        <p>Need a hand with patient registration?</p>
        <button type="button" onClick={start}>▶ Start / restart walkthrough</button>
        <a href="/guides/patient-registration" target="_blank" rel="noreferrer">Open printable guide · Save as PDF ↗</a>
        <small>Use fictional information while learning. Do not enter real patient data for practice.</small>
      </div>}
      <button type="button" className="pd-help-launcher" aria-expanded={helpOpen} onClick={() => setHelpOpen(!helpOpen)}>
        <span aria-hidden="true">?</span> Help
      </button>
    </div>
  </>;
}
