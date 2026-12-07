"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowDown, ArrowLeft, ArrowRight, BookOpen, CircleHelp, X } from "lucide-react";

type HelpStep = { title: string; body: string; target?: string };

const guide: Record<string, { title: string; intro: string; steps: HelpStep[] }> = {
  "/": { title: "Clinic overview", intro: "Your dashboard summarises the clinic's saved activity. Use the navigation to open each module.", steps: [
    { title: "Clinic navigation", body: "Open Patients, Appointments, Clinical records, Billing, Laboratory, Inventory, Reports, Team or Settings here.", target: ".side-nav" },
    { title: "Today's activity", body: "Review today's appointment count, active patient records and active team members.", target: ".stats-grid" },
    { title: "Daily schedule", body: "Check the appointment list and open Appointments to update a visit's status.", target: ".schedule-panel" },
    { title: "Quick module access", body: "Use these shortcuts to start common clinic tasks.", target: ".quick-panel" }
  ]},
  "/setup/clinic": { title: "Clinic setup", intro: "Set up your clinic identity and main branch before routine use.", steps: [
    { title: "Clinic profile", body: "Enter the official clinic name and clinic-controlled contact details.", target: "form" },
    { title: "Branch details", body: "Add a recognisable branch name and complete address. Avoid duplicate branches.", target: "input" }
  ]},
  "/patients": { title: "Patient registration", intro: "Create one reliable patient identity and reuse it for every visit.", steps: [
    { title: "Search first", body: "Check the existing patient list before registering. If a likely match exists, open and verify it instead of creating a duplicate.", target: ".patient-table" },
    { title: "Patient name", body: "Enter the patient's confirmed full name.", target: "#p-name" },
    { title: "Mobile number", body: "Enter and verify the correct 10-digit number. Confirm who owns the phone.", target: "#p-phone" },
    { title: "Required details", body: "Full name, mobile number and gender are required by this form. Add optional details only when verified.", target: "#p-gender" },
    { title: "Save and open the record", body: "Review spelling and digits before registering. Use the patient code as the reliable internal reference.", target: ".patient-submit" }
  ]},
  "/appointments": { title: "Appointments & reception", intro: "Use appointments to organise the day's work and keep visit status current.", steps: [
    { title: "Choose the patient", body: "Select the correct existing patient record. Register the patient first if no record exists.", target: "#a-patient" },
    { title: "Branch and dentist", body: "Select the location where the visit will happen and assign the treating dentist when known.", target: "#a-branch" },
    { title: "Date, time and duration", body: "Enter the confirmed date and India local time. Choose a realistic slot.", target: "#a-start" },
    { title: "Visit reason", body: "Use a short neutral description. Keep sensitive clinical details in the clinical record.", target: "#a-reason" },
    { title: "Update status", body: "Use Scheduled, Arrived, In treatment, Completed, No show or Cancelled accurately.", target: ".appointment-table" }
  ]},
  "/clinical-records": { title: "Clinical records", intro: "Clinical documentation belongs in the correct patient's workspace and must reflect what was actually reported, examined and decided.", steps: [
    { title: "Patient context", body: "Confirm the correct patient before entering clinical information.", target: "main" },
    { title: "Clinical note", body: "Separate the patient's complaint, observed findings, clinician assessment, plan and prescription summary.", target: "form" },
    { title: "Unsigned entries", body: "New notes are unsigned by default. Review and follow the clinic's signing procedure; do not treat an unsigned note as final.", target: "button" }
  ]},
  "/treatment-plans": { title: "Treatment plans & sittings", intro: "Create a plan from the clinician's verified assessment. An estimate is not consent or completed treatment.", steps: [
    { title: "Select patient and source", body: "Confirm the patient and verify any prefilled tooth or chart finding.", target: "select" },
    { title: "Describe the plan", body: "Use a readable plan title, specific procedure and FDI tooth number when applicable.", target: "input" },
    { title: "Fee, tax and sittings", body: "Use clinic-approved pricing and tax settings. Do not guess.", target: "form" },
    { title: "Consent and progress", body: "Record consent only after it is actually obtained. Update sitting progress as care proceeds.", target: "button" }
  ]},
  "/billing": { title: "Billing & payments", intro: "Issue accurate invoices and record each actual receipt as a separate payment event.", steps: [
    { title: "Select patient", body: "Confirm the patient receiving the invoice and check any chart-linked prefill.", target: "select" },
    { title: "Invoice description and amount", body: "Match the service description and agreed amount to the clinic's approved charge.", target: "input" },
    { title: "Check GST and total", body: "Review subtotal and tax before issuing the invoice.", target: "form" },
    { title: "Record actual payment", body: "Enter only money actually received now, with method and reference where available. Never record an expected payment as received.", target: "button" },
    { title: "Reconcile balance", body: "Compare receipts with actual cash, UPI or bank settlement. Never enter one receipt twice.", target: "main" }
  ]},
  "/laboratory": { title: "Laboratory management", intro: "A lab order should identify the patient, external lab, work requested, tooth/shade and expected delivery.", steps: [
    { title: "Patient and laboratory", body: "Confirm the correct patient and select the external lab/vendor.", target: "select" },
    { title: "Work type(s)", body: "Choose all required work items. Avoid vague descriptions such as 'dental work'.", target: "input" },
    { title: "Tooth, shade and instructions", body: "Use exact clinical instructions confirmed by the dentist.", target: "form" },
    { title: "Delivery and handoff status", body: "Use the lab's confirmed delivery date and update Sent, Received and Fitted only when each event occurs.", target: "main" }
  ]},
  "/inventory": { title: "Inventory & suppliers", intro: "Inventory becomes reliable only when every purchase, usage and adjustment is recorded consistently.", steps: [
    { title: "Create stock item", body: "Use a clear item name, category and unit. Set the low-stock alert in the same unit.", target: "form" },
    { title: "Record movement", body: "Choose the exact item and record the actual quantity moved.", target: "button" },
    { title: "Understand stock direction", body: "Purchases increase stock; usage and stock-out adjustments reduce it. Never use a purchase to hide an unexplained shortage.", target: "main" }
  ]},
  "/team": { title: "Team, roles & access", intro: "Each staff member should use their own invited account and only the access needed for their job.", steps: [
    { title: "Invite staff", body: "Enter the staff member's own email address and select the correct clinic role.", target: "form" },
    { title: "Review permissions", body: "If a module or action is missing, ask an active owner/administrator to review role access. Never share logins.", target: "main" },
    { title: "Protect access", body: "Deactivate access when employment ends and never send passwords or patient exports in WhatsApp groups.", target: "main" }
  ]},
  "/settings": { title: "Clinic settings & branches", intro: "Owners and administrators manage the clinic profile and branch locations.", steps: [
    { title: "Clinic profile", body: "Use the official clinic/practice name and clinic-controlled contact details.", target: "form" },
    { title: "Branch locations", body: "Give each physical location a distinct name and complete address. Do not create duplicate branches.", target: "main" },
    { title: "Active location", body: "Confirm the correct branch is available before booking visits or assigning branch-specific stock.", target: "main" }
  ]},
  "/reports": { title: "Reports & daily close", intro: "Reports summarise saved activity. They are only as accurate as the entries made by the team.", steps: [
    { title: "Choose a reporting period", body: "Review the available 7-day, 30-day and 90-day views.", target: "main" },
    { title: "Check source records", body: "Compare totals against invoices, receipts, appointments and stock movement history.", target: "main" },
    { title: "Daily close", body: "Review appointment outcomes, clinical notes, plan progress, lab handoffs, stock movements and actual receipts.", target: "main" }
  ]}
};

function getGuide(pathname: string) {
  if (pathname.startsWith("/patients/")) return { title: "Patient workspace, dental chart & RVG", intro: "Confirm the patient and dated examination before charting, reviewing history or associating radiographs.", steps: [
    { title: "Confirm patient", body: "Check the patient identity at the top of the workspace before recording or viewing clinical information.", target: "main" },
    { title: "Dated examination", body: "Create the examination for the actual date. A copied chart is only a starting point; verify every carried-forward finding.", target: "button" },
    { title: "FDI tooth and surface", body: "Use the correct FDI tooth number and record only what the clinician has assessed. Review history before changing a finding.", target: "[data-help='fdi-chart']" },
    { title: "Radiographs / RVG", body: "Upload only to this patient's record and link the relevant examination/tooth when available. Match patient, tooth/region and image dates before comparing.", target: "[data-help='radiographs']" },
    { title: "Sign and lock", body: "Use sign/lock only after the clinician has reviewed the examination.", target: "button" }
  ]};
  return guide[pathname] ?? { title: "POCKETDENTAL PRO help", intro: "Use this screen's guide for the safe next step. If an action is not visible, your clinic role may not permit it.", steps: [
    { title: "Confirm your context", body: "Check that you are in the correct clinic, branch and patient record.", target: "main" },
    { title: "Find the action", body: "Look for the page heading, form and action buttons. Use the full handbook for the complete workflow.", target: "form" },
    { title: "Need access?", body: "If a button or field is missing, ask an active owner/administrator to verify your role. Never borrow another staff member's login.", target: "main" }
  ]};
}

export default function ContextualHelp() {
  const pathname = usePathname() || "/";
  const [open, setOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [intro, setIntro] = useState(false);
  const [spot, setSpot] = useState<DOMRect | null>(null);
  const [targetMissing, setTargetMissing] = useState(false);
  const current = useMemo(() => getGuide(pathname), [pathname]);
  const step = current.steps[Math.min(stepIndex, current.steps.length - 1)];

  const refreshSpot = useCallback(() => {
    if (!open || !step?.target) { setSpot(null); setTargetMissing(false); return; }
    const el = document.querySelector(step.target);
    if (!el) { setSpot(null); setTargetMissing(true); return; }
    el.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
    const rect = el.getBoundingClientRect();
    setSpot(new DOMRect(rect.x - 6, rect.y - 6, rect.width + 12, rect.height + 12));
    setTargetMissing(false);
  }, [open, step]);

  const start = useCallback((welcome = false) => {
    setStepIndex(0);
    setIntro(welcome);
    setOpen(true);
  }, []);

  useEffect(() => {
    if (pathname === "/login" || pathname.startsWith("/forgot-password") || pathname.startsWith("/reset-password")) return;
    try {
      if (!sessionStorage.getItem("pdp-help-welcomed")) {
        sessionStorage.setItem("pdp-help-welcomed", "1");
        start(true);
      }
    } catch { /* Help remains available if storage is disabled. */ }
  }, [pathname, start]);

  useEffect(() => {
    const listener = () => start(false);
    window.addEventListener("pocketdental:help", listener);
    return () => window.removeEventListener("pocketdental:help", listener);
  }, [start]);

  useEffect(() => {
    if (!open || intro) return;
    const id = window.setTimeout(refreshSpot, 180);
    const onResize = () => refreshSpot();
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onResize, true);
    return () => { window.clearTimeout(id); window.removeEventListener("resize", onResize); window.removeEventListener("scroll", onResize, true); };
  }, [open, intro, refreshSpot]);

  if (pathname === "/login" || pathname.startsWith("/forgot-password") || pathname.startsWith("/reset-password")) return null;

  function close() { setOpen(false); setIntro(false); setSpot(null); }
  function next() {
    if (stepIndex < current.steps.length - 1) setStepIndex(i => i + 1);
    else close();
  }

  return <>
    <button className="context-help-launcher" type="button" onClick={() => start(false)} aria-label={`Help for ${current.title}`} title={`Help for ${current.title}`}>
      <CircleHelp size={20}/><span>Help</span>
    </button>
    {open && <div className="context-help-layer" role="presentation">
      {!intro && spot && <div className="context-help-spotlight" style={{top:spot.top,left:spot.left,width:spot.width,height:spot.height}} aria-hidden="true"><span>{stepIndex + 1}</span></div>}
      {!intro && spot && <svg className="context-help-arrow" aria-hidden="true"><defs><marker id="help-arrow-head" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3 z" fill="#087cf0"/></marker></defs><line x1={Math.max(16, spot.left + spot.width/2)} y1={Math.max(16, spot.top + spot.height/2)} x2={Math.max(16, window.innerWidth - 190)} y2={Math.max(16, window.innerHeight - 180)} stroke="#087cf0" strokeWidth="3" strokeDasharray="7 5" markerEnd="url(#help-arrow-head)"/></svg>}
      <section className={`context-help-card ${intro ? "context-help-intro" : ""}`} role="dialog" aria-modal="true" aria-labelledby="context-help-title">
        <header><div className="context-help-heading"><span className="context-help-icon"><BookOpen size={18}/></span><div><small>POCKETDENTAL PRO GUIDE</small><h2 id="context-help-title">{intro ? "Welcome — let's get you started" : current.title}</h2></div></div><button type="button" onClick={close} aria-label="Close help"><X size={19}/></button></header>
        {intro ? <><p className="context-help-copy">This guide is available on every module. Tap Help whenever you are unsure; it will explain the current screen and point to the relevant controls.</p><div className="context-help-actions"><button className="context-help-primary" onClick={() => { setIntro(false); setStepIndex(0); }}>Start guided tour <ArrowRight size={16}/></button><a href="/help/POCKETDENTAL_PRO_Product_Guidance_and_Module_Walkthrough.pdf" target="_blank" rel="noopener noreferrer">Open complete handbook <BookOpen size={15}/></a></div></> : <>
          <div className="context-help-progress"><span>STEP {stepIndex + 1} OF {current.steps.length}</span><div><i style={{width:`${((stepIndex+1)/current.steps.length)*100}%`}}/></div></div>
          <h3>{step.title}</h3><p className="context-help-copy">{step.body}</p>
          {targetMissing && <p className="context-help-note"><ArrowDown size={14}/> This control is not visible in the current view. Scroll or open the relevant section; the guidance still applies.</p>}
          <footer><button className="context-help-text" onClick={() => window.open("/help/POCKETDENTAL_PRO_Product_Guidance_and_Module_Walkthrough.pdf","_blank","noopener,noreferrer")}>Full handbook <BookOpen size={14}/></button><div><button className="context-help-back" onClick={() => setStepIndex(i => Math.max(0,i-1))} disabled={stepIndex===0}><ArrowLeft size={15}/> Back</button><button className="context-help-primary" onClick={next}>{stepIndex===current.steps.length-1 ? "Finish" : "Next"} <ArrowRight size={15}/></button></div></footer>
        </>}
      </section>
    </div>}
  </>;
}
