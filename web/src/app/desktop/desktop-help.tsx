"use client";

import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";

const topics = [
  { match: "/patients", title: "Patients", steps: ["Search by name, mobile number or patient code before registering.", "Confirm identity and enter only verified demographic and medical-alert details.", "Open the patient record to review clinical notes, examinations, RVG images and treatment history."] },
  { match: "/appointments", title: "Appointments", steps: ["Select the correct patient, branch and dentist.", "Enter the confirmed visit date, local time and duration.", "Update arrival, completion, cancellation or rescheduling only when it actually occurs."] },
  { match: "/clinical-records", title: "Clinical records", steps: ["Open the correct patient and dated examination.", "Record findings and notes based on the actual clinical assessment.", "Review and sign records only after checking their accuracy."] },
  { match: "/treatment-plans", title: "Treatment plans", steps: ["Choose a predefined procedure or enter a custom procedure.", "Confirm the FDI tooth, quantity, fee and clinical notes.", "Activate only after discussion with the patient; complete only after work is done."] },
  { match: "/laboratory", title: "Laboratory", steps: ["Select the patient and one or more work types.", "Confirm material, tooth, shade, lab, technician, due date and instructions.", "Update status at each real handoff and record material consumption against the order."] },
  { match: "/billing", title: "Billing & payments", steps: ["Review the patient and treatment-plan line items before issuing an invoice.", "Record payment only after funds are received, using the actual payment method.", "Check the outstanding balance and payment history."] },
  { match: "/inventory", title: "Inventory", steps: ["Create items with consistent names, units and reorder thresholds.", "Record purchases as stock-in and actual use as stock-out.", "Review low-stock levels and keep a reason for adjustments."] },
  { match: "/reports", title: "Reports", steps: ["Choose the reporting date range in India local time.", "Review the operational summaries and verify the period.", "Export CSV only to a secure location because reports may contain patient information."] },
  { match: "/team", title: "Team & access", steps: ["Create a separate local account for each staff member.", "Grant only the role and access needed for their duties.", "Deactivate access when a staff member no longer works at the clinic."] },
  { match: "/settings", title: "Settings & backup", steps: ["Verify clinic profile, branch details, timezone and currency.", "Create encrypted backups regularly and keep the passphrase separately.", "Store backups away from the computer and periodically verify recovery."] },
  { match: "/desktop", title: "Daily workflow", steps: ["Confirm the active clinic, branch and staff access.", "Find the patient before creating a new record.", "Book the visit, document the examination, plan treatment, bill accurately and review stock and reports."] }
];

export default function DesktopHelp() {
  const pathname = usePathname();
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const openerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  useEffect(() => {
    let active = true;
    const runtime = window.pocketDental;
    if (!runtime?.getRuntimeInfo) {
      // Browser/PWA users can use the same contextual guide and offline handbook.
      setEnabled(true);
      return () => { active = false; };
    }
    void runtime.getRuntimeInfo().then(info => {
      if (active) setEnabled(info.platform === "win32" && info.mode === "desktop-web-shell");
    }).catch(() => { if (active) setEnabled(false); });
    return () => { active = false; };
  }, []);
  const handleDialogKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key !== "Tab") return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )).filter(element => element.getAttribute("aria-hidden") !== "true");
    if (!focusable.length) {
      event.preventDefault();
      dialog.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
      event.preventDefault();
      first.focus();
    }
  };
  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      openerRef.current?.focus();
    };
  }, [open]);
  if (!enabled) return null;
  const topic = topics.find(item => pathname.startsWith(item.match)) || topics[topics.length - 1];
  return <>
    <button ref={openerRef} type="button" onClick={() => setOpen(true)} aria-label="Open POCKETDENTAL PRO help" style={{ position: "fixed", right: 20, bottom: 20, zIndex: 900, border: 0, borderRadius: 999, padding: "11px 17px", background: "#007BFF", color: "#fff", fontWeight: 700, boxShadow: "0 5px 20px rgba(11,31,68,.25)", cursor: "pointer" }}>Help & walkthrough</button>
    {open && <div role="presentation" onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 1200, background: "rgba(11,31,68,.5)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="desktop-global-help-title" aria-describedby="desktop-global-help-description" tabIndex={-1} onKeyDown={handleDialogKeyDown} onClick={event => event.stopPropagation()} style={{ width: "min(620px,100%)", maxHeight: "85vh", overflow: "auto", background: "#fff", borderRadius: 14, padding: 22, color: "#17365D", boxShadow: "0 24px 80px rgba(11,31,68,.3)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div><small style={{ color: "#007BFF", fontWeight: 700, letterSpacing: 1 }}>SVANAM SOFTS · CLINIC WORKSPACE GUIDE</small><h2 id="desktop-global-help-title" style={{ margin: "5px 0" }}>{topic.title} · Help</h2></div>
          <button ref={closeRef} type="button" onClick={() => setOpen(false)} style={{ border: "1px solid #CBD5E1", borderRadius: 8, background: "#fff", padding: "8px 12px", cursor: "pointer" }}>Close</button>
        </div>
        <ol style={{ paddingLeft: 22, lineHeight: 1.75 }}>{topic.steps.map(step => <li key={step} style={{ marginBottom: 9 }}>{step}</li>)}</ol>
        <p id="desktop-global-help-description" style={{ marginBottom: 10, padding: 12, background: "#F5F7FA", borderRadius: 8, color: "#52627A", fontSize: 12 }}>Training guidance adapted from the POCKETDENTAL PRO Product Guidance & Module Walkthrough. Protect patient confidentiality and follow clinic policy and the treating dentist's clinical judgment.</p><Link href="/desktop/handbook" style={{display:"inline-flex",padding:"10px 14px",borderRadius:8,background:"#007BFF",color:"#fff",fontWeight:700,textDecoration:"none"}}>Open offline product handbook →</Link>
      </section>
    </div>}
  </>;
}
