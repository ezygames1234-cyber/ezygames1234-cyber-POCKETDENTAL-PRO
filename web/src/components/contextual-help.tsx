"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Bot, CheckCircle2, CircleHelp, X } from "lucide-react";

type GuideStep = {
  title: string;
  why: string;
  instruction: string;
  route: string;
  selector: string;
  targetText?: string;
  action: string;
};

const journey: GuideStep[] = [
  { title: "Start with patient registration", why: "Every appointment, examination, treatment plan and invoice must belong to the correct patient record.", instruction: "Open Patients and search for an existing patient first. If no matching record exists, enter the patient's verified details. Do not create a duplicate.", route: "/patients", selector: "#p-name", action: "Find the patient registration form" },
  { title: "Book the appointment", why: "The appointment connects the patient, clinic branch, dentist and visit time.", instruction: "Choose the patient you just verified, select the branch, assign a dentist when appropriate, then set the date, time and visit reason.", route: "/appointments", selector: "#a-patient", action: "Select the patient for this appointment" },
  { title: "Review the clinical record", why: "Clinical findings and decisions need to be traceable to the correct patient and visit.", instruction: "Open the patient's workspace from the patient list. Review history and allergies, record the examination and findings, and attach relevant images. Only the treating clinician should enter or approve clinical findings.", route: "/patients", selector: ".patient-table", action: "Open the patient list and select the correct record" },
  { title: "Prepare the treatment plan", why: "The patient should understand the proposed procedures, fees and planned sittings before treatment proceeds.", instruction: "Select the patient, enter the clinician-approved procedure, tooth number, fee and planned sittings. Explain the plan and record consent only after it is actually obtained.", route: "/treatment-plans", selector: 'select[name="patient_id"]', action: "Choose the patient for the treatment plan" },
  { title: "Create the invoice", why: "Billing should match the services agreed and actually provided.", instruction: "Select the patient, describe the service, confirm the amount and tax, then review before issuing the invoice.", route: "/billing", selector: 'select[name="patient_id"]', action: "Choose the patient for billing" },
  { title: "Record the payment", why: "A receipt must represent money actually received, not an expected payment.", instruction: "Find the issued invoice and record the amount received, payment method and reference. For part-payments, record only the amount received.", route: "/billing", selector: ".clinical-note-list", action: "Find the invoice and its payment controls" },
  { title: "Arrange follow-up", why: "A clear next appointment helps the clinic continue care and reduce missed visits.", instruction: "Return to Appointments, select the patient, and schedule the review or next sitting. Confirm the date and time with the patient. Automated SMS or WhatsApp reminders are not assumed to be available in this release; verify any actual send status or use your clinic's approved manual process.", route: "/appointments", selector: "#a-start", action: "Set the next appointment date and time" },
  { title: "Review clinic settings and daily operations", why: "Accurate clinic details and controlled staff access support safe daily operations.", instruction: "Review the clinic profile, branches, team permissions and daily reports. Keep patient information private and use individual staff accounts.", route: "/settings", selector: "#clinic-name", action: "Review the clinic profile" }
];

function routeMatches(pathname: string, route: string) {
  return route === "/" ? pathname === "/" : pathname === route || pathname.startsWith(route + "/");
}

export default function ContextualHelp() {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [targetFound, setTargetFound] = useState(false);

  const currentIndex = useMemo(() => {
    if (routeMatches(pathname, journey[stepIndex].route)) return stepIndex;
    const match = journey.findIndex(step => routeMatches(pathname, step.route));
    return match >= 0 ? match : 0;
  }, [pathname, stepIndex]);
  const step = journey[currentIndex];
  const targetSelector = pathname.startsWith("/patients/") && currentIndex === 2 ? ".patient-chart-rvg-card" : step.selector;

  const openGuide = useCallback(() => {
    const match = pathname.startsWith("/patients/") ? 2 : journey.findIndex(item => routeMatches(pathname, item.route));
    const start = match >= 0 ? match : 0;
    setStepIndex(start);
    setOpen(true);
    if (!routeMatches(pathname, journey[start].route)) router.push(journey[start].route);
  }, [pathname]);

  useEffect(() => {
    const listener = () => openGuide();
    window.addEventListener("pocketdental:help", listener);
    return () => window.removeEventListener("pocketdental:help", listener);
  }, [openGuide]);

  useEffect(() => {
    if (!open) return;
    document.querySelectorAll(".ai-guide-target").forEach(el => el.classList.remove("ai-guide-target"));
    const candidates = Array.from(document.querySelectorAll<HTMLElement>(targetSelector));
    const target = step.targetText
      ? candidates.find(el => (el.textContent || "").includes(step.targetText!))
      : candidates[0];
    if (target) {
      target.classList.add("ai-guide-target");
      target.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
      setTargetFound(true);
    } else {
      setTargetFound(false);
    }
    return () => target?.classList.remove("ai-guide-target");
  }, [open, currentIndex, pathname, step, targetSelector]);

  useEffect(() => () => {
    document.querySelectorAll(".ai-guide-target").forEach(el => el.classList.remove("ai-guide-target"));
  }, []);

  function goTo(index: number) {
    const bounded = Math.max(0, Math.min(journey.length - 1, index));
    setStepIndex(bounded);
    const next = journey[bounded];
    if (!routeMatches(pathname, next.route)) router.push(next.route);
  }

  if (pathname === "/login" || pathname.startsWith("/forgot-password") || pathname.startsWith("/reset-password") || pathname === "/help") return null;

  return <>
    <button className="context-help-launcher" type="button" onClick={() => open ? setOpen(false) : openGuide()} aria-label="Open guided help" title="Open the in-app guided assistant">
      <Bot size={19} /><span>Guided Help</span>
    </button>
    {open && <div className="ai-guide-layer">
      <button className="ai-guide-scrim" aria-label="Close guided help" onClick={() => setOpen(false)} />
      <aside className="ai-guide-panel" role="dialog" aria-modal="true" aria-label="POCKETDENTAL PRO guided assistant">
        <header className="ai-guide-head"><div className="ai-guide-avatar"><Bot size={20}/></div><div><b>POCKETDENTAL Guide</b><small>Interactive, screen-aware walkthrough</small></div><button onClick={() => setOpen(false)} aria-label="Close guide"><X size={18}/></button></header>
        <div className="ai-guide-progress"><span>Patient journey · {currentIndex + 1} of {journey.length}</span><div><i style={{width: ((currentIndex + 1) / journey.length * 100) + "%"}}/></div></div>
        <div className="ai-guide-body"><span className="ai-guide-kicker">YOUR NEXT STEP</span><h2>{step.title}</h2><p>{step.why}</p><div className="ai-guide-instruction"><b>What to do</b><p>{step.instruction}</p></div><div className={targetFound ? "ai-guide-target-status found" : "ai-guide-target-status"}>{targetFound ? <CheckCircle2 size={16}/> : <CircleHelp size={16}/>}<span>{targetFound ? "I have highlighted the relevant control on this screen." : "I could not find that control on this screen. Use the module link below to open the right page."}</span></div><button className="ai-guide-module" onClick={() => { if (!routeMatches(pathname, step.route)) router.push(step.route); }}>{step.action}<ArrowRight size={15}/></button></div>
        <footer className="ai-guide-footer"><button onClick={() => goTo(currentIndex - 1)} disabled={currentIndex === 0}><ArrowLeft size={15}/> Back</button><button className="next" onClick={() => currentIndex === journey.length - 1 ? setOpen(false) : goTo(currentIndex + 1)}>{currentIndex === journey.length - 1 ? "Finish guide" : "Next step"} <ArrowRight size={15}/></button></footer>
        <p className="ai-guide-disclaimer">Guidance helps navigate the software; clinical decisions, consent and confirmation that data was saved remain with the clinic team.</p>
      </aside>
    </div>}
  </>;
}
