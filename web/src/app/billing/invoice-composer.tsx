"use client";

import { useMemo, useState } from "react";
import { createInvoice } from "./actions";

type Patient = { id: string; full_name: string; patient_code: string | null };
type Plan = { id: string; patient_id: string; title: string; procedure_name: string; fdi_code: string; unit_fee_paise: number; gst_bps: number; status: string };
type Line = { key: string; planId?: string; description: string; amount: string };
const money = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);
const rupees = (paise: number) => (paise / 100).toFixed(2);
const parsePaise = (value: string) => {
  const normalized = value.trim().replace(/[₹,\s]/g, "");
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(normalized)) return 0;
  return Math.round(Number(normalized) * 100);
};

export default function InvoiceComposer({ practiceId, patients, plans, prefilledPatientId, sourceSurfaceItemId, initialDescription, dueDateMin }: {
  practiceId: string; patients: Patient[]; plans: Plan[]; prefilledPatientId?: string; sourceSurfaceItemId?: string; initialDescription?: string; dueDateMin: string;
}) {
  const [patientId, setPatientId] = useState(prefilledPatientId ?? "");
  const [selected, setSelected] = useState<Line[]>([]);
  const [extras, setExtras] = useState<Line[]>([]);
  const [gst, setGst] = useState("0");
  const [dueDate, setDueDate] = useState("");
  const [description, setDescription] = useState(initialDescription ?? "");
  const [customAmount, setCustomAmount] = useState("");
  const patientPlans = useMemo(() => plans.filter(p => p.patient_id === patientId), [plans, patientId]);
  const allLines = [...selected, ...extras];
  const subtotal = allLines.reduce((sum, item) => sum + parsePaise(item.amount), 0);
  const tax = Math.round(subtotal * (Number(gst) || 0) / 100);
  const serialized = JSON.stringify(allLines.map(item => ({ plan_id: item.planId ?? null, description: item.description, amount_paise: parsePaise(item.amount) })));
  const setPlan = (plan: Plan, checked: boolean) => {
    setSelected(current => checked
      ? [...current, { key: plan.id, planId: plan.id, description: [plan.procedure_name, plan.fdi_code ? "FDI " + plan.fdi_code : ""].filter(Boolean).join(" · "), amount: rupees(plan.unit_fee_paise) }]
      : current.filter(item => item.planId !== plan.id));
  };
  const updateLine = (key: string, amount: string, isExtra: boolean) => {
    const setter = isExtra ? setExtras : setSelected;
    setter(current => current.map(item => item.key === key ? { ...item, amount } : item));
  };
  const addExtra = () => {
    if (!description.trim() || parsePaise(customAmount) <= 0) return;
    setExtras(current => [...current, { key: "extra-" + Date.now(), description: description.trim(), amount: customAmount }]);
    setDescription("");
    setCustomAmount("");
  };
  const summary = allLines.map(line => line.description).join("; ");
  return <section className="patients-card">
    <div className="patients-card-head"><div><h2>Create invoice</h2><p>Choose a patient, bring in their treatment-plan estimates, then adjust fees or add other clinic charges.</p></div></div>
    <form action={createInvoice} className="patient-form">
      <input type="hidden" name="practice_id" value={practiceId}/>
      <input type="hidden" name="source_surface_item_id" value={sourceSurfaceItemId ?? ""}/>
      <input type="hidden" name="items_json" value={serialized}/>
      <input type="hidden" name="description" value={summary || "Dental treatment and clinic charges"}/>
      <input type="hidden" name="subtotal_rupees" value={rupees(subtotal)}/>
      <div className="patient-wide"><label>Patient *</label><select name="patient_id" required value={patientId} onChange={event => { setPatientId(event.target.value); setSelected([]); }}><option value="">Select patient</option>{patients.map(p => <option key={p.id} value={p.id}>{p.full_name} · {p.patient_code ?? "No code"}</option>)}</select></div>
      {patientId && <div className="patient-wide">
        <h3>Planned procedures &amp; estimated fees</h3>
        {patientPlans.length ? <div className="clinical-note-list">{patientPlans.map(plan => {
          const checked = selected.some(item => item.planId === plan.id);
          const total = plan.unit_fee_paise + Math.round(plan.unit_fee_paise * plan.gst_bps / 10000);
          return <div className="clinical-note" key={plan.id}>
            <label className="invoice-plan-choice"><input type="checkbox" checked={checked} onChange={event => setPlan(plan, event.target.checked)}/><span><b>{plan.procedure_name}</b><small>{plan.title} · {plan.fdi_code ? "FDI " + plan.fdi_code : "No tooth number"} · {plan.status}</small><small>Estimate incl. plan GST: {money(total)}</small></span></label>
            {checked && <label>Invoice amount before GST (₹)<input inputMode="decimal" value={selected.find(item => item.planId === plan.id)?.amount ?? ""} onChange={event => updateLine(plan.id, event.target.value, false)} required/></label>}
          </div>;
        })}</div> : <p className="patient-empty">No treatment plans are recorded for this patient yet. You can still add charges below.</p>}
      </div>}
      <div className="patient-wide"><h3>Additional charges</h3><p className="patients-subtitle">Add consultation, X-ray, materials, laboratory or any other charge. Each amount is editable.</p>
        <div className="billing-extra-row"><input aria-label="Additional charge description" value={description} onChange={event => setDescription(event.target.value)} maxLength={180} placeholder="e.g. Consultation / X-ray / laboratory charge"/><input aria-label="Additional charge amount in rupees" inputMode="decimal" value={customAmount} onChange={event => setCustomAmount(event.target.value)} placeholder="Amount ₹"/><button type="button" className="patient-submit" onClick={addExtra}>Add charge</button></div>
        {extras.map(item => <div className="billing-extra-row" key={item.key}><b>{item.description}</b><label>₹ <input inputMode="decimal" value={item.amount} onChange={event => updateLine(item.key, event.target.value, true)}/></label><button type="button" className="patient-secondary" onClick={() => setExtras(current => current.filter(line => line.key !== item.key))}>Remove</button></div>)}
      </div>
      <div><label>GST (%)</label><input name="gst_percent" type="number" min="0" max="28" step="0.01" value={gst} onChange={event => setGst(event.target.value)} required/></div>
      <div><label>Due date</label><input name="due_date" type="date" min={dueDateMin} value={dueDate} onChange={event => setDueDate(event.target.value)}/></div>
      <div className="patient-wide billing-total-preview"><p>Procedures &amp; additional charges: <b>{money(subtotal)}</b></p><p>GST / Tax: <b>{money(tax)}</b></p><h3>Invoice total: {money(subtotal + tax)}</h3></div>
      <div className="patient-wide"><button className="patient-submit" type="submit" disabled={!patientId || subtotal <= 0 || allLines.some(item => !item.description.trim() || parsePaise(item.amount) <= 0)}>Create and issue invoice</button><p className="patients-subtitle">Treatment-plan estimates are not changed when you edit an invoice amount.</p></div>
    </form>
  </section>;
}
